import {diffMarkup,captureDocumentFields} from './document-model.js';
import {t,onLocaleChange} from './locale.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function specImportPreview({title,body,source_label,raw,normalized}){return `<section aria-label="${t('spec.previewTitle')}"><h3>${esc(title)}</h3><p>${t('spec.source')}${esc(source_label??t('spec.pastedText'))} · ${t('spec.notImported')}</p><p class="document-hash">${t('spec.sourceHash')} ${raw}<br>${t('spec.normalizedHash')} ${normalized}</p><pre class="published-body">
${esc(body)}</pre></section>`;}
export function specForm(state,message=()=>state.error??''){
    const publish=state.mode==='publish',v=state.values,instruction=state.instruction;
    return `<div class="dialog-top"><h2 id="form-title">${instruction?publish?t('spec.publishInstructions'):t('spec.editInstructions'):publish?t('spec.publishSpec'):state.doc?t('spec.editSpec'):t('spec.import')}</h2><button type="button" data-spec="close" aria-label="${t('spec.close')}">×</button></div><form id="spec-form" method="post" action="/api/v1${state.path}" aria-labelledby="form-title"><fieldset ${state.pending?'disabled':''}><legend class="sr-only">${t('spec.content')}</legend>${publish?`<p>${t('spec.publishDraft')}${esc(instruction?t('spec.projectInstructions'):state.doc.title)}</p><pre class="published-body">
${esc(state.doc.draft_body)}</pre>${diffMarkup(state.published?.body??'',state.doc.draft_body??'')}<div class="live-field"><label for="spec-note">${t('spec.note')}</label><textarea id="spec-note" name="change_note" required maxlength="4000">
${esc(v.change_note)}</textarea></div>`:`${instruction?'':`${!state.doc?`<input type="hidden" name="source_reference_id" value="${esc(v.source_reference_id??'')}">${state.sourceReference?`<p>${t('spec.sourcePrefix')}${esc(state.sourceReference.title)}${t('spec.referenceHelp')}</p>`:''}<div class="live-field"><label for="spec-source-language">${t('spec.sourceLanguage')}</label><input id="spec-source-language" name="language" maxlength="64" value="${esc(v.language??'und')}" autocapitalize="none" spellcheck="false"></div><div class="live-field"><label for="spec-source-label">${t('spec.sourceLabel')}</label><input id="spec-source-label" name="source_label" maxlength="200" value="${esc(v.source_label??t('spec.pastedText'))}"></div>`:''}<div class="live-field"><label for="spec-title">${t('spec.title')}</label><input id="spec-title" name="title" value="${esc(v.title)}" required maxlength="200"></div>`}<div class="live-field"><label for="spec-body">${t('spec.body',{kind:instruction?'Instructions':'Spec'})}</label><textarea id="spec-body" name="body" required maxlength="32768" rows="12">
${esc(v.body)}</textarea></div><p class="form-note">${t('spec.draftHelp')}</p>${!instruction&&!state.doc?`<button type="button" data-spec="preview">${t('spec.preview')}</button><div data-import-preview>${state.preview?specImportPreview(state.preview):''}</div>`:''}`}</fieldset>${state.published?`<details open><summary>${t('spec.current',{revision:state.published.revision})}</summary><pre class="published-body">
${esc(state.published.body)}</pre><small>SHA-256 ${esc(state.published.sha256)}</small></details>`:''}<p id="form-error" class="form-error" role="alert" tabindex="-1">${esc(state.errorContext?message(state.errorContext):state.errorKey?t(state.errorKey):state.error??'')}</p>${state.conflict?`<section class="conflict"><p>${t('spec.conflict')}</p><pre>
${esc(state.latest?.draft_body??'')}</pre><button type="button" data-spec="rebase">${t('spec.review')}</button></section>`:''}<div class="live-actions">${!instruction&&state.doc&&state.mode!=='publish'&&!state.pending?`<button type="button" data-spec="archive">${t('spec.archive')}</button>`:''}<button type="button" data-spec="close">${t('spec.cancel')}</button><button type="submit" class="primary" ${state.conflict?'disabled':''}>${state.pending?t('spec.retry'):publish?t('spec.confirm'):t('spec.save')}</button></div></form>`;
  }
export function specMutationBody(state){const v=state.values;return state.mode==='publish'?{change_note:v.change_note}:state.instruction?{body:v.body}:state.doc?{title:v.title,body:v.body}:{title:v.title,body:v.body,source_reference_id:v.source_reference_id||null,language:v.language||'und',source_label:v.source_label?.trim()||t('spec.pastedText')};}
export function createSpecUI({api,drafts,dialog,formContent,onSaved,announce,message}){
  let active,state;
  const key=(id,mode,instruction,sourceReferenceId)=>`acb:draft:v1:${instruction?'instruction':'spec'}-${mode==='publish'?'state':id?'edit':'new'}:${active.project.id}:${id??(!instruction?sourceReferenceId:null)??'root'}`;
  function remember(){if(state)void drafts.set(state.key,JSON.stringify({values:state.values,etag:state.etag,pending:state.pending,uncertain:state.uncertain,mode:state.mode}));}
  function capture(){if(state&&!state.pending){const before=state.values,changed=captureDocumentFields(state,Object.fromEntries(new FormData(formContent.querySelector('form')).entries()));if(state.values.body!==before.body||state.values.title!==before.title||state.values.source_label!==before.source_label){state.preview=null;formContent.querySelector('[data-import-preview]')?.replaceChildren();}if(changed)remember();}}
  function draw(){formContent.innerHTML=specForm(state,message);state.renderedValues=Object.fromEntries(new FormData(formContent.querySelector('form')).entries());}
  const adapt=(doc,instruction)=>instruction?{...doc,id:doc.project_id,title:t('spec.projectInstructions'),published_revision:doc.published?.revision}:doc;
  async function open(id,mode,sourceReferenceId){
    const instruction=mode.startsWith('instruction-');mode=mode.replace('instruction-','');
    const readPath=instruction?'/projects/'+active.project.id+'/instruction':'/specs/'+id;
    const raw=id?(await api.read(readPath)).data:null,doc=adapt(raw,instruction);

    let saved;try{saved=JSON.parse(drafts.get(key(id,mode,instruction,sourceReferenceId))??'null');}catch{}
    mode=saved?.mode??mode;
    state={doc,mode,instruction,readPath,key:key(id,mode,instruction,sourceReferenceId),values:saved?.values??{title:doc?.title??'',body:doc?.draft_body??'',change_note:'',source_label:t('spec.pastedText'),language:'und',source_reference_id:sourceReferenceId??null},etag:saved?.etag??doc?.etag,pending:saved?.pending??null,uncertain:saved?.uncertain??false,path:mode==='publish'?readPath+'/publish':id?readPath:'/projects/'+active.project.id+'/specs/import'};
    if(!instruction&&!doc&&state.values.source_reference_id){state.sourceReference=(await api.read('/references/'+state.values.source_reference_id)).data;if(state.sourceReference.project_id!==active.project.id)throw Error('NOT_FOUND');}
    if(doc?.published_revision)state.published=instruction?raw.published:(await api.read('/specs/'+id+'/revisions/'+doc.published_revision)).data;
    if(saved?.etag&&doc?.etag!==saved.etag&&!saved.pending){state.conflict=true;state.latest=doc;}
    draw();dialog.showModal();formContent.querySelector('input,textarea,button[type=submit]').focus();
  }
  async function close(){if(!state||state.busy)return;capture();try{await drafts.flush(state.key);dialog.close();state=null;}catch{formContent.querySelector('#form-error').textContent=t('spec.closeWait');}}
  async function send(){
    if(!state||state.busy||state.conflict)return;const local=state;state.busy=true;remember();formContent.querySelectorAll('button,input,textarea').forEach(element=>{element.disabled=true;});
    try{
      await drafts.flush(local.key);if(state!==local)return;await api.send(local.pending);if(state!==local)return;await drafts.set(local.key,null);if(state!==local)return;dialog.close();state=null;announce(t('spec.saved'));await onSaved();
    }catch(error){
      if(state!==local)return;state.busy=false;state.errorContext=error.code?error:null;state.errorKey=error.code?null:'spec.draftWait';state.error=error.code?message(error):t(state.errorKey);
      if(error.code==='DELIVERY_UNKNOWN')state.uncertain=true;
      if(error.code&&error.code!=='DELIVERY_UNKNOWN'&&!state.uncertain)state.pending=null;
      if(error.status===412){state.conflict=true;try{state.latest=adapt((await api.read(state.readPath)).data,state.instruction);}catch{}}
      remember();draw();formContent.querySelector('#form-error').focus();
    }
  }
  document.addEventListener('click',event=>{
    const button=event.target.closest('button[data-spec]');if(!button)return;
    if(['new','edit','publish','instruction-edit','instruction-publish'].includes(button.dataset.spec))void open(button.dataset.id,button.dataset.spec,button.dataset.sourceReference||null).catch(error=>announce(message(error)));
    if(button.dataset.spec==='preview'&&state&&!state.busy)void (async()=>{capture();const local=state,{title,body,source_label}=local.values,hash=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))).map(v=>v.toString(16).padStart(2,'0')).join('');const [raw,normalized]=await Promise.all([hash(body??''),hash((body??'').replace(/\r\n?/g,'\n'))]);if(state!==local||state.values.body!==body||state.values.title!==title||state.values.source_label!==source_label)return;const preview=formContent.querySelector('[data-import-preview]');local.preview={title,body,source_label,raw,normalized};if(preview)preview.innerHTML=specImportPreview(local.preview);})();
    if(button.dataset.spec==='close')void close();
    if(button.dataset.spec==='rebase'&&state&&!state.busy)void (async()=>{
      const local=state;capture();local.busy=true;formContent.querySelectorAll('button,input,textarea,select').forEach(element=>{element.disabled=true;});
      try{const latest=adapt((await api.read(local.readPath)).data,local.instruction);if(state!==local)return;local.published=latest.published_revision?(local.instruction?latest.published:(await api.read('/specs/'+latest.id+'/revisions/'+latest.published_revision)).data):null;local.doc=latest;local.etag=latest.etag;local.pending=null;local.uncertain=false;local.conflict=false;local.errorContext=null;local.errorKey=null;local.error='';remember();await drafts.flush(local.key);}
      catch(error){if(state===local){local.errorContext=error;local.error=message(error);local.conflict=true;}}
      finally{if(state===local){local.busy=false;draw();}}
    })();
    if(button.dataset.spec==='archive'&&state&&!state.busy){capture();state.pending=api.operation('PATCH','/specs/'+state.doc.id,{archived:true},state.etag);void send();}
  });
  formContent.addEventListener('input',()=>{if(state)capture();});
  formContent.addEventListener('submit',event=>{
    if(event.target.id!=='spec-form')return;event.preventDefault();if(!state||state.busy||state.conflict)return;
    if(!state.pending){if(!event.target.reportValidity())return;capture();const v=state.values;
      const body=specMutationBody(state);
      state.pending=api.operation(state.mode==='publish'||!state.doc?'POST':'PATCH',state.path,body,state.etag);
    }
    void send();
  });
  document.addEventListener('workspace-locked',()=>{state=null;});
  onLocaleChange(()=>{if(state&&!state.busy&&dialog.open&&formContent.querySelector('#spec-form')){capture();draw();}});
  dialog.addEventListener('cancel',event=>{if(state){event.preventDefault();void close();}});
  return {
    activate:view=>{active=view;},
    instruction:(project,instruction)=>`<section class="spec-index" data-instruction-panel aria-label="${t('spec.projectInstructions')}"><div class="row spread"><h2>${t('spec.projectInstructions')}</h2><button type="button" data-spec="instruction-edit" data-id="${project.id}">${t('spec.editInstructions')}</button></div><p>${instruction.published?t('spec.instructionsVersion',{revision:instruction.published.revision}):t('spec.unpublished')}</p><p class="form-note">${t('spec.ackHelp')}</p>${instruction.default_body?`<details><summary>${t('branch.defaultGuide')}</summary><pre>${esc(instruction.default_body)}</pre></details>`:''}${project.archived?'':`<button type="button" data-spec="instruction-publish" data-id="${project.id}">${t('spec.publishInstructions')}</button>`}</section>`,
    render:(project,docs)=>`<section class="spec-index" data-spec-panel aria-label="${t('spec.projectSpecs')}"><div class="row spread"><h2>${t('spec.projectSpecs')}</h2>${project.archived?'':`<button type="button" data-spec="new">${t('spec.import')}</button>`}</div>${docs.length?docs.map(doc=>`<article><h3>${esc(doc.title)}</h3><span>${doc.published_revision?t('spec.publishedVersion',{revision:doc.published_revision}):t('spec.draft')}</span><div class="row"><button type="button" data-spec="edit" data-id="${doc.id}" aria-label="${t('spec.editSpec')} ${esc(doc.title)}">${t('spec.viewEdit')}</button>${project.archived?'':`<button type="button" data-spec="publish" data-id="${doc.id}" aria-label="${t('spec.publishSpec')} ${esc(doc.title)}">${t('spec.publish')}</button>`}</div></article>`).join(''):`<p class="form-note">${t('spec.empty')}</p>`}</section>`,
  };
}
