import {diffMarkup} from './document-model.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function createSpecUI({api,drafts,dialog,formContent,onSaved,announce,message}){
  let active,state;
  const key=(id,mode,instruction,sourceReferenceId)=>`acb:draft:v1:${instruction?'instruction':'spec'}-${mode==='publish'?'state':id?'edit':'new'}:${active.project.id}:${id??(!instruction?sourceReferenceId:null)??'root'}`;
  function remember(){if(state)void drafts.set(state.key,JSON.stringify({values:state.values,etag:state.etag,pending:state.pending,uncertain:state.uncertain,mode:state.mode}));}
  function capture(){if(state&&!state.pending){const values=Object.fromEntries(new FormData(formContent.querySelector('form')).entries());if(values.body!==state.values.body||values.title!==state.values.title||values.source_label!==state.values.source_label){state.preview=null;formContent.querySelector('[data-import-preview]')?.replaceChildren();}state.values=values;remember();}}
  function draw(){
    const publish=state.mode==='publish',v=state.values,instruction=state.instruction;
    formContent.innerHTML=`<div class="dialog-top"><h2 id="form-title">${instruction?publish?'发布 Instructions':'编辑 Instructions':publish?'发布 Spec':state.doc?'编辑 Spec':'导入 Spec 文本'}</h2><button type="button" data-spec="close" aria-label="关闭">×</button></div><form id="spec-form" method="post" action="/api/v1${state.path}" aria-labelledby="form-title"><fieldset ${state.pending?'disabled':''}><legend class="sr-only">Spec 内容</legend>${publish?`<p>发布保存的草稿：${esc(state.doc.title)}</p><pre class="published-body">
${esc(state.doc.draft_body)}</pre>${diffMarkup(state.published?.body??'',state.doc.draft_body??'')}<div class="live-field"><label for="spec-note">发布说明（必填）</label><textarea id="spec-note" name="change_note" required maxlength="4000">
${esc(v.change_note)}</textarea></div>`:`${instruction?'':`${!state.doc?`<input type="hidden" name="source_reference_id" value="${esc(v.source_reference_id??'')}">${state.sourceReference?'<p>来源资料：'+esc(state.sourceReference.title)+'；保存引用与出处，不自动读取原文。</p>':''}<div class="live-field"><label for="spec-source-label">来源说明（可选）</label><input id="spec-source-label" name="source_label" maxlength="200" value="${esc(v.source_label??'粘贴文本')}"></div>`:''}<div class="live-field"><label for="spec-title">Spec 标题（必填）</label><input id="spec-title" name="title" value="${esc(v.title)}" required maxlength="200"></div>`}<div class="live-field"><label for="spec-body">${instruction?'Instructions':'Spec'} 正文（必填）</label><textarea id="spec-body" name="body" required maxlength="32768" rows="12">
${esc(v.body)}</textarea></div><p class="form-note">保存为草稿；发布需要单独确认。粘贴的正文会原样保留。</p>${!instruction&&!state.doc?'<button type="button" data-spec="preview">预览导入原件</button><div data-import-preview></div>':''}`}</fieldset>${state.published?`<details open><summary>当前已发布 v${state.published.revision}</summary><pre class="published-body">
${esc(state.published.body)}</pre><small>SHA-256 ${esc(state.published.sha256)}</small></details>`:''}<p id="form-error" class="form-error" role="alert" tabindex="-1">${esc(state.error??'')}</p>${state.conflict?`<section class="conflict"><p>Spec 已在其他窗口变化，草稿已保留。</p><pre>
${esc(state.latest?.draft_body??'')}</pre><button type="button" data-spec="rebase">核对后保留我的草稿继续</button></section>`:''}<div class="live-actions">${!instruction&&state.doc&&state.mode!=='publish'&&!state.pending?'<button type="button" data-spec="archive">归档 Spec</button>':''}<button type="button" data-spec="close">取消</button><button type="submit" class="primary" ${state.conflict?'disabled':''}>${state.pending?'使用原请求重试':publish?'确认发布':'保存草稿'}</button></div></form>`;
  }
  const adapt=(doc,instruction)=>instruction?{...doc,id:doc.project_id,title:'项目 Instructions',published_revision:doc.published?.revision}:doc;
  async function open(id,mode,sourceReferenceId){
    const instruction=mode.startsWith('instruction-');mode=mode.replace('instruction-','');
    const readPath=instruction?'/projects/'+active.project.id+'/instruction':'/specs/'+id;
    const raw=id?(await api.read(readPath)).data:null,doc=adapt(raw,instruction);

    let saved;try{saved=JSON.parse(drafts.get(key(id,mode,instruction,sourceReferenceId))??'null');}catch{}
    mode=saved?.mode??mode;
    state={doc,mode,instruction,readPath,key:key(id,mode,instruction,sourceReferenceId),values:saved?.values??{title:doc?.title??'',body:doc?.draft_body??'',change_note:'',source_label:'粘贴文本',source_reference_id:sourceReferenceId??null},etag:saved?.etag??doc?.etag,pending:saved?.pending??null,uncertain:saved?.uncertain??false,path:mode==='publish'?readPath+'/publish':id?readPath:'/projects/'+active.project.id+'/specs/import'};
    if(!instruction&&!doc&&state.values.source_reference_id){state.sourceReference=(await api.read('/references/'+state.values.source_reference_id)).data;if(state.sourceReference.project_id!==active.project.id)throw Error('NOT_FOUND');}
    if(doc?.published_revision)state.published=instruction?raw.published:(await api.read('/specs/'+id+'/revisions/'+doc.published_revision)).data;
    if(saved?.etag&&doc?.etag!==saved.etag&&!saved.pending){state.conflict=true;state.latest=doc;}
    draw();dialog.showModal();formContent.querySelector('input,textarea,button[type=submit]').focus();
  }
  async function close(){if(!state||state.busy)return;capture();try{await drafts.flush(state.key);dialog.close();state=null;}catch{formContent.querySelector('#form-error').textContent='尚未保存草稿，请重试后再关闭。';}}
  async function send(){
    if(!state||state.busy||state.conflict)return;const local=state;state.busy=true;remember();formContent.querySelectorAll('button,input,textarea').forEach(element=>{element.disabled=true;});
    try{
      await drafts.flush(local.key);if(state!==local)return;await api.send(local.pending);if(state!==local)return;await drafts.set(local.key,null);if(state!==local)return;dialog.close();state=null;announce('Spec 已保存在本机。');await onSaved();
    }catch(error){
      if(state!==local)return;state.busy=false;state.error=error.code?message(error):'草稿尚未存到本机，请重试并保留当前窗口。';
      if(error.code==='DELIVERY_UNKNOWN')state.uncertain=true;
      if(error.code&&error.code!=='DELIVERY_UNKNOWN'&&!state.uncertain)state.pending=null;
      if(error.status===412){state.conflict=true;try{state.latest=adapt((await api.read(state.readPath)).data,state.instruction);}catch{}}
      remember();draw();formContent.querySelector('#form-error').focus();
    }
  }
  document.addEventListener('click',event=>{
    const button=event.target.closest('button[data-spec]');if(!button)return;
    if(['new','edit','publish','instruction-edit','instruction-publish'].includes(button.dataset.spec))void open(button.dataset.id,button.dataset.spec,button.dataset.sourceReference||null).catch(error=>announce(message(error)));
    if(button.dataset.spec==='preview'&&state&&!state.busy)void (async()=>{capture();const local=state,{title,body,source_label}=local.values,hash=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))).map(v=>v.toString(16).padStart(2,'0')).join('');const [raw,normalized]=await Promise.all([hash(body??''),hash((body??'').replace(/\r\n?/g,'\n'))]);if(state!==local||state.values.body!==body||state.values.title!==title||state.values.source_label!==source_label)return;const preview=formContent.querySelector('[data-import-preview]');if(preview)preview.innerHTML=`<section aria-label="导入预览"><h3>${esc(title)}</h3><p>来源：${esc(source_label??'粘贴文本')} · 尚未导入或发布</p><p class="document-hash">原稿 SHA-256 ${raw}<br>统一 LF 后 SHA-256 ${normalized}</p><pre class="published-body">
${esc(body)}</pre></section>`;})();
    if(button.dataset.spec==='close')void close();
    if(button.dataset.spec==='rebase'&&state&&!state.busy)void (async()=>{
      const local=state;capture();local.busy=true;formContent.querySelectorAll('button,input,textarea,select').forEach(element=>{element.disabled=true;});
      try{const latest=adapt((await api.read(local.readPath)).data,local.instruction);if(state!==local)return;local.published=latest.published_revision?(local.instruction?latest.published:(await api.read('/specs/'+latest.id+'/revisions/'+latest.published_revision)).data):null;local.doc=latest;local.etag=latest.etag;local.pending=null;local.uncertain=false;local.conflict=false;local.error='';remember();await drafts.flush(local.key);}
      catch(error){if(state===local){local.error=message(error);local.conflict=true;}}
      finally{if(state===local){local.busy=false;draw();}}
    })();
    if(button.dataset.spec==='archive'&&state&&!state.busy){capture();state.pending=api.operation('PATCH','/specs/'+state.doc.id,{archived:true},state.etag);void send();}
  });
  formContent.addEventListener('input',()=>{if(state)capture();});
  formContent.addEventListener('submit',event=>{
    if(event.target.id!=='spec-form')return;event.preventDefault();if(!state||state.busy||state.conflict)return;
    if(!state.pending){if(!event.target.reportValidity())return;capture();const v=state.values;
      const body=state.mode==='publish'?{change_note:v.change_note}:state.instruction?{body:v.body}:state.doc?{title:v.title,body:v.body}:{title:v.title,body:v.body,source_reference_id:v.source_reference_id||null,language:document.documentElement.lang,source_label:v.source_label?.trim()||'粘贴文本'};
      state.pending=api.operation(state.mode==='publish'||!state.doc?'POST':'PATCH',state.path,body,state.etag);
    }
    void send();
  });
  document.addEventListener('workspace-locked',()=>{state=null;});
  dialog.addEventListener('cancel',event=>{if(state){event.preventDefault();void close();}});
  return {
    activate:view=>{active=view;},
    instruction:(project,instruction)=>`<section class="spec-index" aria-label="项目 Instructions"><div class="row spread"><h2>项目 Instructions</h2><button type="button" data-spec="instruction-edit" data-id="${project.id}">编辑 Instructions</button></div><p>${instruction.published?'Instructions 当前版本 v'+instruction.published.revision:'Instructions 尚未发布'}</p><p class="form-note">每个 session 需要分别核对发布版本；阅读或复制不会自动确认。</p>${project.archived?'':`<button type="button" data-spec="instruction-publish" data-id="${project.id}">发布 Instructions</button>`}</section>`,
    render:(project,docs)=>`<section class="spec-index" aria-label="项目 Spec"><div class="row spread"><h2>项目 Spec</h2>${project.archived?'':'<button type="button" data-spec="new">导入 Spec 文本</button>'}</div>${docs.length?docs.map(doc=>`<article><h3>${esc(doc.title)}</h3><span>${doc.published_revision?'已发布 v'+doc.published_revision:'仅草稿'}</span><div class="row"><button type="button" data-spec="edit" data-id="${doc.id}" aria-label="编辑 Spec ${esc(doc.title)}">查看 / 编辑</button>${project.archived?'':`<button type="button" data-spec="publish" data-id="${doc.id}" aria-label="发布 Spec ${esc(doc.title)}">发布</button>`}</div></article>`).join(''):'<p class="form-note">还没有 Spec。一般事务可以不引用 Spec。</p>'}</section>`,
  };
}
