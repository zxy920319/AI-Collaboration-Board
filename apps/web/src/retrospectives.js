import {ApiError} from './api.js';
import {documentNavigation} from './document-pages.js';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
export function retrospectiveEntry(project,ticketId,nodeId) {
  return '/projects/'+project.id+'?section=retrospectives'+(ticketId?'&scope_ticket='+ticketId:nodeId?'&scope_node='+nodeId:'');
}
export function createRetrospectives({api,drafts,message,onUnauthorized}) {
  let active;
  const root=()=>document.querySelector('.retrospectives-page');
  const current=c=>active===c&&root()?.dataset.key===c.key;
  const indexURL=c=>'/projects/'+c.project.id+'?section=retrospectives';
  const detailURL=(c,id)=>indexURL(c)+'&retro='+id;
  const note=(c,text)=>{if(current(c))root().querySelector('[data-retro-status]').textContent=text;};
  const persist=c=>drafts.set(c.key,JSON.stringify({values:c.values,original:c.original,pending:c.pending}));
  const reportValues=record=>({title:record?.title??'',body:record?.body??'',unknowns:record?.unknowns?.join('\n')??'',receipt:record?.receipt??''});
  const draftKey=(project,id,ticket,node)=>'acb:draft:v1:'+(id?'retrospective-edit':ticket?'retrospectiveticket-new':'retrospectiveboard-new')+':'+project+':'+(id??ticket??node??'root');
  function controls(c) {
    if(!current(c))return;
    const closed=c.original?.state==='recorded';
    root().querySelector('#retro-fields').disabled=!!(c.busy||c.pending||c.conflict||closed||c.project.archived);
    root().querySelector('[data-retro-retry]').hidden=!c.pending;
    root().querySelector('[data-retro-retry]').disabled=c.busy;
    root().querySelector('[data-retro-rebase]').hidden=!c.conflict;
    for(const button of root().querySelectorAll('[data-retro-submit]'))button.disabled=!!(c.busy||c.pending||c.conflict||closed||c.project.archived);
    root().querySelector('[data-retro-create]').hidden=!!c.id;
    root().querySelector('[data-retro-propose]').hidden=!c.id;
    root().querySelector('[data-retro-propose]').href='/projects/'+c.project.id+'?section=experience&retro='+c.id;
    root().querySelector('[data-retro-save]').hidden=!c.id;
    root().querySelector('[data-retro-record]').hidden=!c.id;
    root().querySelector('[data-retro-history-button]').hidden=!c.id;
    root().querySelector('[data-retro-instruction-field]').hidden=!!c.id;
    root().querySelector('#retro-instruction').required=!c.id;
    root().querySelector('[data-retro-closed]').hidden=!closed;
    root().querySelector('[data-retro-conflict]').hidden=!c.conflict;
    root().querySelector('[data-retro-latest]').textContent=c.conflict?'标题：'+c.latest.title+'\n\n正文：\n'+c.latest.body+'\n\n尚不清楚的材料：\n'+(c.latest.unknowns.join('\n')||'未列出')+'\n\n收尾回执：\n'+(c.latest.receipt||'未填写')+'\n\n状态：'+(c.latest.state==='recorded'?'已记录（只读）':'开放复盘'):'';
    const scope=root().querySelector('[data-retro-provenance]');
    scope.textContent=c.original?'发起来源：'+(c.original.provenance.source==='owner_confirmed'?'用户确认':'会话自报（不代表用户确认）')+' · 当前修订 '+c.original.revision+' · '+new Date(c.original.updated_at).toLocaleString()+'。各次回写的身份来源见修订历史。':'';
  }
  function values(c){for(const [field,id]of Object.entries({title:'retro-title',body:'retro-body',unknowns:'retro-unknowns',receipt:'retro-receipt',user_instruction:'retro-instruction'}))root().querySelector('#'+id).value=c.values[field]??'';controls(c);}
  function capture(c){if(!current(c)||c.pending||c.conflict||c.original?.state==='recorded')return;for(const [field,id]of Object.entries({title:'retro-title',body:'retro-body',unknowns:'retro-unknowns',receipt:'retro-receipt',user_instruction:'retro-instruction'}))c.values[field]=root().querySelector('#'+id).value;}
  const workURL=c=>'/projects/'+c.project.id+(c.ticketId?'/tickets/'+c.ticketId:c.nodeId?'?node='+c.nodeId:'');
  function sourceLinks(c) {
    if(!current(c))return;
    root().querySelector('[data-retro-sources]').innerHTML=c.original?.sources.map(source=>`<li>${source.kind==='ticket'?`<a href="/projects/${c.project.id}/tickets/${source.id}">读取原始任务记录</a>`:source.kind==='reference'?`<a href="/projects/${c.project.id}?section=references&ref=${source.id}">读取原始来源</a>`:`${esc({execution:'执行',completion:'完成证据',closure:'收口证据',decision:'用户决定'}[source.kind])} · ${esc(source.id.slice(0,8))}`} · 记录版本 ${esc(source.version)}</li>`).join('')||'<li>未附加来源；缺失材料请明确列为未知。</li>';
  }
  async function render(project) {
    const params=new URL(location.href).searchParams,id=params.get('retro'),ticket=params.get('scope_ticket'),node=params.get('scope_node'),cursor=params.get('cursor');
    if([id,ticket,node].some(value=>value&&!uuid.test(value))||ticket&&node)throw new ApiError(404,'NOT_FOUND');
    const original=id?(await api.read('/retrospectives/'+id)).data:null;
    if(original&&original.project_id!==project.id)throw new ApiError(404,'NOT_FOUND');
    const ticketId=original?.ticket_id??ticket,nodeId=original?.node_id??node;
    if(ticketId){const task=(await api.read('/tickets/'+ticketId)).data;if(task.project_id!==project.id)throw new ApiError(404,'NOT_FOUND');}
    const scoped=!id&&(ticketId||nodeId)?'&'+(ticketId?'ticket_id='+ticketId:'node_id='+nodeId):'';
    const list=await api.read('/projects/'+project.id+'/retrospectives?limit=30'+scoped+(cursor?'&cursor='+encodeURIComponent(cursor):''));
    const key=draftKey(project.id,id,ticketId,nodeId);let saved;try{saved=JSON.parse(drafts.get(key)??'null');}catch{}
    const c={project,id,ticketId,nodeId,key,original:saved?.original??original,latest:original,
      values:saved?.values??{title:original?.title??'',body:original?.body??'',unknowns:original?.unknowns?.join('\n')??'',receipt:original?.receipt??'',user_instruction:''},
      pending:saved?.pending??null,busy:false,conflict:!!(saved?.original&&original&&saved.original.etag!==original.etag&&!saved.pending)};
    const index=indexURL(c),heading=id?'工作复盘详情':ticketId?'当前任务复盘':nodeId?'当前分类看板复盘':'项目复盘索引';
    const html=`<header class="page-head"><div><span class="project-key">${esc(project.key)}</span><h1>${heading}</h1></div><a href="${index}">项目复盘索引</a></header>${documentNavigation(project,'retrospectives')}
      <section class="retrospectives-page" data-key="${key}"><p>复盘保存指定工作的历史经验，不改变任务进度，也不会自动调用 AI。只有已发布的原件才是当前要求。</p>
      <a href="${workURL(c)}">返回原工作范围</a>
      <section class="spec-index retrospective-index" aria-label="复盘索引"><h2>关联复盘记录</h2>${list.data.map(r=>`<article data-retro-id="${r.id}"><a href="${detailURL(c,r.id)}">${esc(r.title)}</a> · ${r.state==='draft'?'开放复盘':'已记录'} · ${r.scope==='ticket'?'任务':r.node_id?'分类看板':'根看板'}</article>`).join('')||'<p>此范围尚无复盘。填写下方内容后明确发起。</p>'}${list.page.has_more?`<a href="${retrospectiveEntry(project,!id?ticketId:null,!id?nodeId:null)}&cursor=${encodeURIComponent(list.page.next_cursor)}">下一页复盘</a>`:''}</section>
      <section class="spec-index"><h2 id="retro-editor-heading">${id?'复盘原件':'明确发起本范围复盘'}</h2><p data-retro-provenance></p><p data-retro-closed hidden>本次复盘已记录，原件只读。后续新发现可另行明确发起复盘。</p>
      <form id="retro-form" method="post" action="/api/v1${id?'/retrospectives/'+id:'/projects/'+project.id+'/retrospectives'}" aria-labelledby="retro-editor-heading">
      <fieldset id="retro-fields"><legend>原文与已知材料</legend><div class="live-field"><label for="retro-title">复盘标题（必填）</label><input id="retro-title" name="title" required maxlength="200" aria-describedby="retro-error"></div>
      <div class="live-field"><label for="retro-body">复盘正文（可空）</label><textarea id="retro-body" name="body" maxlength="200000" rows="8" aria-describedby="retro-help retro-error"></textarea><small id="retro-help">只写有用信息；没有新发现时，用简短回执收尾即可。</small></div>
      <div class="live-field"><label for="retro-unknowns">尚不清楚的材料（每行一项）</label><textarea id="retro-unknowns" name="unknowns" maxlength="100000" rows="3" aria-describedby="retro-error"></textarea></div>
      <div class="live-field" data-retro-instruction-field><label for="retro-instruction">本次明确发起的要求（必填）</label><textarea id="retro-instruction" name="user_instruction" required maxlength="4000" rows="3" aria-describedby="retro-error"></textarea></div>
      <div class="live-field"><label for="retro-receipt">简短收尾回执（零产出时必填）</label><textarea id="retro-receipt" name="receipt" maxlength="4000" rows="2" aria-describedby="retro-error"></textarea></div></fieldset>
      <p id="retro-error" class="form-error" role="alert" tabindex="-1"></p><p data-retro-status role="status" aria-live="polite"></p>
      <div class="row"><button type="submit" data-retro-create data-retro-submit value="create">发起本范围复盘</button><button type="submit" data-retro-save data-retro-submit value="save">保存复盘草稿</button><button type="submit" data-retro-record data-retro-submit value="record">完成本次复盘</button></div></form>
      <button type="button" data-retro-retry hidden>核对原复盘请求</button><section data-retro-conflict hidden><h3>其他窗口保存的最新原文</h3><pre data-retro-latest></pre><p>你的改动保留在编辑器中，尚未覆盖最新内容。</p><button type="button" data-retro-rebase>核对后保留我的复盘改动</button></section><a data-retro-existing hidden>打开已有复盘</a><p><a data-retro-propose hidden>提出经验或改进候选</a></p>
      <h3>已关联来源</h3><ul data-retro-sources></ul><button type="button" data-retro-history-button>读取复盘修订历史</button><section data-retro-history aria-label="复盘修订历史"></section></section></section>`;
    return {project,section:'retrospectives',html,retrospective:c};
  }
  function activate(view){active=null;if(view.section!=='retrospectives')return;active=view.retrospective;values(active);sourceLinks(active);}
  function error(c,text){if(!current(c))return;const el=root().querySelector('#retro-error');el.textContent=text;note(c,'输入与已有原文已保留。');el.focus();}
  async function submit(c,intent) {
    if(!current(c)||c.busy||c.conflict||c.original?.state==='recorded')return;
    c.busy=true;
    try{
      if(!c.pending){capture(c);const v=c.values;
        if(intent==='record'&&!v.body.trim()&&!v.receipt.trim()){root().querySelector('#retro-receipt').setCustomValidity('零产出时请填写简短回执。');root().querySelector('#retro-receipt').reportValidity();return;}
        const unknowns=v.unknowns.split('\n').filter(line=>line.trim());
        if(unknowns.length>50||unknowns.some(line=>line.length>2000)){error(c,'未知材料最多50项，每项不超过2000字。');return;}
        const common={title:v.title,body:v.body,unknowns};
        c.pending=c.id?api.operation('PATCH','/retrospectives/'+c.id,{...common,state:intent==='record'?'recorded':'draft',receipt:v.receipt},c.original.etag):
          api.operation('POST','/projects/'+c.project.id+'/retrospectives',{...common,scope:c.ticketId?'ticket':'board',ticket_id:c.ticketId??null,node_id:c.nodeId??null,source_ids:c.ticketId?[c.ticketId]:[],user_instruction:v.user_instruction});
      }
      controls(c);note(c,'正在保存复盘原文…');await persist(c);if(!current(c))return;
      const result=await api.send(c.pending);if(!current(c))return;
      const oldKey=c.key;c.original=result.data;c.latest=result.data;c.pending=null;c.id=result.data.id;
      c.key=draftKey(c.project.id,c.id,c.ticketId,c.nodeId);root().dataset.key=c.key;
      if(oldKey!==c.key)await drafts.set(oldKey,null);
      await persist(c);if(!current(c))return;
      history.replaceState(history.state,'',detailURL(c,c.id));sourceLinks(c);
      document.querySelector('.page-head h1').textContent='工作复盘详情';
      root().querySelector('#retro-editor-heading').textContent='复盘原件';
      const index=root().querySelector('.retrospective-index');let item=index.querySelector('[data-retro-id="'+c.id+'"]');
      if(!item){item=document.createElement('article');item.dataset.retroId=c.id;index.querySelector('p')?.remove();index.append(item);}
      item.innerHTML=`<a href="${detailURL(c,c.id)}">${esc(c.original.title)}</a> · ${c.original.state==='draft'?'开放复盘':'已记录'} · ${c.ticketId?'任务':c.nodeId?'分类看板':'根看板'}`;
      root().querySelector('#retro-error').textContent='';note(c,result.data.state==='recorded'?'复盘已记录，保留原始修订。':'复盘已保存，不改变任务进度。');
      if(result.data.state==='recorded'){controls(c);const closed=root().querySelector('[data-retro-closed]');closed.tabIndex=-1;closed.focus({preventScroll:true});}
    }catch(e){if(!current(c))return;if(e.status===401){onUnauthorized();return;}
      if(e.status===412){c.pending=null;c.latest=(await api.read('/retrospectives/'+c.id)).data;c.conflict=true;await persist(c);error(c,'复盘在其他窗口变化。原输入已保留，请核对后再保存。');}
      else if(e.code==='RETROSPECTIVE_OPEN'){c.pending=null;await persist(c);note(c,'此范围已有一份开放复盘；原输入保留，请先读取已有复盘。');const link=root().querySelector('[data-retro-existing]');link.href=detailURL(c,e.details.object_id);link.hidden=false;}
      else{if(e.status&&e.status<500&&e.code!=='DELIVERY_UNKNOWN')c.pending=null;await persist(c).catch(()=>{});error(c,e.code==='DELIVERY_UNKNOWN'?'结果尚未确认，原请求与原文已保留；请明确核对原请求。':message(e));}
    }finally{c.busy=false;controls(c);}
  }
  document.addEventListener('submit',e=>{const c=active;if(!c||!current(c)||e.target.id!=='retro-form')return;e.preventDefault();if(e.target.reportValidity())void submit(c,e.submitter?.value??(c.id?'save':'create'));});
  document.addEventListener('input',e=>{const c=active;if(!c||!current(c)||!e.target.closest('#retro-form'))return;e.target.setCustomValidity('');e.target.removeAttribute('aria-invalid');capture(c);if(!c.pending)void persist(c);});
  document.addEventListener('invalid',e=>{if(e.target.closest('#retro-form'))e.target.setAttribute('aria-invalid','true');},true);
  document.addEventListener('click',e=>{const c=active;if(!c||!current(c))return;
    if(e.target.closest('[data-retro-retry]'))void submit(c,'retry');
    if(e.target.closest('[data-retro-rebase]')){const before=reportValues(c.original),latest=reportValues(c.latest);for(const field of Object.keys(before))if(c.values[field]===before[field])c.values[field]=latest[field];c.original=c.latest;c.conflict=false;void persist(c);values(c);root().querySelector('#retro-error').textContent='';note(c,'已核对最新版本：保留你的改动，并采用未修改字段的最新值。请明确保存。');}
    if(e.target.closest('[data-retro-history-button]'))void historyPage(c);
  });
  async function historyPage(c){try{const area=root().querySelector('[data-retro-history]'),cursor=c.historyCursor;
    const response=await api.read('/retrospectives/'+c.id+'/revisions?limit=10'+(cursor?'&cursor='+encodeURIComponent(cursor):''));if(!current(c))return;
    if(!cursor)area.replaceChildren();for(const revision of response.data){const article=document.createElement('article');article.innerHTML=`<h3>修订 ${revision.revision} · ${revision.provenance.source==='owner_confirmed'?'用户确认':'会话自报'}</h3><pre></pre><p></p>`;article.querySelector('pre').textContent=revision.record.body;article.querySelector('p').textContent=revision.record.receipt;area.append(article);}
    c.historyCursor=response.page.next_cursor;root().querySelector('[data-retro-history-button]').textContent=c.historyCursor?'读取下一页复盘修订':'重新读取复盘修订历史';
  }catch(e){if(current(c))error(c,message(e));}}
  return {render,activate,changed:async(events,{reset=false}={})=>{const c=active;if(c&&current(c)&&!c.busy&&(reset||events.some(event=>event.object_type==='retrospective'&&event.object_id===c.id&&event.after_version>c.original?.revision)))note(c,'其他窗口更新了复盘；你的原输入保留，保存时核对版本。');}};
}
