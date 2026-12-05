import {createActivityUI,activityPanel} from './activity.js';
import {startPolling} from './polling.js';
import {createApi} from './api.js';
import {createRecoveryUI} from './recovery.js';
import {createBackupUI} from './backup.js';
import {createDrafts} from './drafts.js';
import {createBoardUI} from './hierarchy.js';
import {createBackgroundUI,paintBackground,coverImage} from './backgrounds.js';

const api=createApi();
const main=document.querySelector('#main');
const dialog=document.querySelector('#project-dialog');
const formContent=document.querySelector('#form-content');
const prefix='acb:draft:v1:';
let projects=[];
let archived=false;
let current=null;
let navigation=0;
let formState=null;
let toastTimer;
const drafts=createDrafts(async(key,value)=>{
  if(!window.__acbPersistDraft)throw new Error('DRAFT_STORE_UNAVAILABLE');
  await window.__acbPersistDraft(key,value);
},()=>{const error=document.querySelector('#form-error');if(error)error.textContent='草稿尚未存到本机，请重试后再关闭。';document.querySelector('#connection').textContent='草稿未保存，请保留当前窗口';});
const boards=createBoardUI({api,drafts,dialog,formContent,onSaved:()=>load(),announce,message,onUnauthorized:lock});
const backgrounds=createBackgroundUI({api,drafts,onSaved:()=>load(),announce,message,onUnauthorized:lock});
const recovery=createRecoveryUI({api,drafts,onSaved:()=>load(),message,onUnauthorized:lock});
createBackupUI();
async function updateBackground(){const id=current?.id,version=navigation;if(!id)return;const project=(await api.read('/projects/'+id)).data;if(current?.id!==id||navigation!==version)return;current=project;paintBackground(main,project.background,id);}
const activity=createActivityUI({api,onDelta:async events=>{await boards.applyActivity(events);if(events.some(e=>e.object_type==='project'))await updateBackground();},onReset:async()=>{await boards.resetSnapshot();await updateBackground();},onUnauthorized:lock});
api.setBeforeMutation(()=>activity.beforeMutation());
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const statusMessages={MERGE_CONFIRMATION_REQUIRED:'当前成果还缺少 owner 对确切 commit 的合并确认。',ANCESTOR_CLOSURE_STALE:'后代成果已变化，请重新检查父卡收口依据。',EXECUTION_ENDED:'此执行已结束，不能继续写入。请核对当前归属。',TOOLS_NOT_READY:'必需工具尚未就绪，请先核对当前清单。',WORKSPACE_BUSY:'此主机的工作目录已被其他执行占用。',ASSIGNMENT_CHANGED:'执行归属已变化，请重新核对任务。',ACTIVE_EXECUTION:'已有活跃执行，请先处理当前归属。',PARENT_NOT_EXECUTABLE:'聚合父卡不能直接执行，请选择叶子任务。',VALIDATION_FAILED:'请检查项目标识是否重复，或填写内容是否符合要求。',VERSION_MISMATCH:'项目已在其他窗口更新。请核对最新内容后继续。',ARCHIVED:'项目已归档，请先恢复后再修改。',IDEMPOTENCY_KEY_REUSED:'这次操作的内容与原请求不一致，请保留草稿并重新打开。',DELIVERY_UNKNOWN:'尚未确认保存结果。请使用原请求重试，避免重复创建。',UNAUTHENTICATED:'本机会话已失效，请从启动入口重新打开。',SERVICE_UNAVAILABLE:'暂时无法连接本机服务。你的输入已保留。',CAPABILITY_UNAVAILABLE:'当前还不能使用这项操作。',CONTEXT_TOO_LARGE:'当前上下文超出大小限制，请拆分任务或缩小引用范围。',DEPENDENCY_NOT_DONE:'依赖尚未完成，请先接收依赖成果。',CONTEXT_STALE:'上下文已变化，请重新读取并核对。',CONNECTION_STALE:'尚未取得最新本机记录，已保留输入；请先重新连接并核对。',SYNC_CATCHING_UP:'正在读取积累的变化，完成核对后再保存。',CURSOR_EXPIRED:'活动游标已过期，请重新读取当前记录。',RATE_LIMITED:'请求过多，请稍后重试；输入已保留。',PAYLOAD_TOO_LARGE:'正文超过本机接口限额，请缩小内容后重试。'};
function message(error){if(error.details?.field==='instruction')return '请先发布项目 Instructions，再读取当前上下文。';const fields={acceptance_results:'每条验收的状态和依据，强制项必须通过',result:'可定位成果、仓库基线与验证依据','result.body':'可独立验收的成果正文','definition.description':'任务说明','definition.acceptance':'至少一条内容完整的验收','repository':'项目主仓库','reason':'操作原因','unblock_condition':'解除条件','depends_on_ids':'有效的本项目依赖任务标识'};if(error.code==='VALIDATION_FAILED'&&fields[error.details?.field])return '请补充'+fields[error.details.field]+'。';return statusMessages[error.code]??'没有完成这次操作。你的输入已保留，请稍后重试。';}
function draftKey(id){return prefix+(id??'new-project');}
function readDraft(id){try{return JSON.parse(drafts.get(draftKey(id))??'null');}catch{return null;}}
function storeDraft(){
  if(!formState)return;
  try {
    const key=draftKey(formState.id);const value=JSON.stringify({values:formState.values,etag:formState.etag,pending:formState.pending,uncertain:formState.uncertain});
    void drafts.set(key,value);
  }
  catch {document.querySelector('#form-error').textContent='浏览器无法保存草稿，请先复制未保存内容，再关闭窗口。';}
}
function announce(text){const toast=document.querySelector('#toast');clearTimeout(toastTimer);toast.textContent=text;toast.hidden=false;toastTimer=setTimeout(()=>{toast.hidden=true;},5000);}
function lock(){
  navigation++;main.inert=false;main.removeAttribute('aria-busy');
  paintBackground(main,null,null);
  current=null;activity.activate(null);projects=[];document.querySelector('#logout').hidden=true;
  if(dialog.open)dialog.close();formContent.replaceChildren();document.dispatchEvent(new Event('workspace-locked'));formState=null;
  main.innerHTML='<section class="live-empty"><div class="live-empty-art" aria-hidden="true">⌂</div><h1>打开你的本机工作空间</h1><p>请从本机启动入口打开。无需注册账号或支付，项目保存在你的电脑上。</p><button type="button" data-action="reload">重新连接</button></section>';
  document.querySelector('#connection').textContent='会话未连接';
}
function failure(error){
  if(error.status===401){lock();return;}
  paintBackground(main,null,null);
  main.innerHTML=`<section class="live-empty"><h1>暂时无法打开工作空间</h1><p>${esc(message(error))}</p><button type="button" data-action="reload">重新连接</button></section>`;
}
function paintColors(){
  for(const node of main.querySelectorAll('[data-project-color]')) {
    const color=node.dataset.projectColor;if(/^#[0-9a-f]{6}$/i.test(color))node.style.backgroundColor=color;
  }
}
function home(){
  current=null;activity.activate(null);document.title='项目 · 协作工作台';document.body.classList.remove('has-board','chat-only');
  paintBackground(main,null,null);
  const visible=projects.filter(project=>project.archived===archived);
  main.innerHTML=`<header class="page-head"><div><h1>${archived?'已归档项目':'项目'}</h1><p>把目标、AI 会话和工作成果组织在一起。</p></div><div class="row"><button type="button" data-action="backup">加密备份与恢复</button><button type="button" data-action="recovery">导出与恢复</button><button type="button" data-action="archive-list">${archived?'返回项目':'已归档'}</button><button type="button" class="primary" data-action="create">＋ 创建项目</button></div></header>${visible.length?`<div class="section-title"><h2>${archived?'可恢复的项目':'所有项目'}</h2><span class="meta">${visible.length} 个项目</span></div><div class="project-grid">${visible.map(project=>`<article class="live-project"><a class="project-card" href="/projects/${project.id}" data-project="${project.id}"><div class="project-cover live-cover" data-project-color="${esc(project.background.color)}"><span aria-hidden="true">▦</span><span class="cover-corner">${project.archived?'已归档':'私有'}</span></div><div class="project-meta"><span class="project-key">${esc(project.key)}</span><h2>${esc(project.name)}</h2><p>${esc(project.description||'尚未添加项目说明')}</p><small>最近进展：${project.work_summary?.last_report_at?esc(new Date(project.work_summary.last_report_at).toLocaleString()):'尚无记录'}</small><div class="project-card-foot"><span>${project.work_summary?.done_leaves??project.counts.done} / ${project.work_summary?.effective_leaves??(project.counts.todo+project.counts.in_progress+project.counts.done)} 份叶子工作 · 阻塞 ${project.work_summary?.blocked_leaves??0}</span><span aria-hidden="true">↗</span></div></div></a><button type="button" class="project-settings" data-action="edit" data-id="${project.id}" aria-label="设置 ${esc(project.name)}">···</button></article>`).join('')}</div>`:`<section class="live-empty"><div class="live-empty-art" aria-hidden="true">＋</div><h2>${archived?'没有已归档项目':'从第一个项目开始'}</h2><p>${archived?'归档后的项目会保留在这里，你可以随时恢复。':'创建一个项目卡片，点击进入它的三栏看板。无需先配置 AI 或工具。'}</p>${archived?'':'<button type="button" class="primary" data-action="create">＋ 创建项目</button>'}</section>`}`;
  paintColors();for(const project of visible){const cover=main.querySelector('[data-project="'+project.id+'"] .project-cover');if(cover)cover.insertAdjacentHTML('afterbegin',coverImage(project.background,project.id));}
}
function board(project,view,boundary){
  current=project;document.title=project.name+' · 协作工作台';document.body.classList.add('has-board');
  polling.setFast(false);main.innerHTML=view.html;const navigation=main.querySelector('.project-navigation');if(navigation)navigation.insertAdjacentHTML('afterend',activityPanel(view.parent?.id));else main.insertAdjacentHTML('afterbegin',activityPanel(view.parent?.id));boards.activate(view);activity.activate(project.id,boundary);void activity.refresh().catch(()=>{});
  paintBackground(main,project.background,project.id);
  const head=main.querySelector('.page-head .row');if(head)head.insertAdjacentHTML('afterbegin','<button type="button" data-action="recovery" data-project-id="'+project.id+'">导出与恢复</button>');if(head&&!project.archived)head.insertAdjacentHTML('afterbegin','<button type="button" data-action="background">更换背景</button>');
}

async function load(focus=false){
  const version=++navigation;
  backgrounds.invalidate();
  main.inert=true;main.setAttribute('aria-busy','true');
  try {
    await api.read('/local/app');
    document.querySelector('#logout').hidden=false;
    document.querySelector('#connection').textContent='已连接 · 本地保存';
    const match=location.pathname.match(/^\/projects\/([0-9a-f-]{36})(?:\/tickets\/([0-9a-f-]{36}))?$/);
    const all=[];let cursor;
    do {const response=await api.read('/projects?limit=100'+(cursor?'&cursor='+encodeURIComponent(cursor):''));all.push(...response.data);cursor=response.page.next_cursor;}while(cursor);
    if(version!==navigation)return;
    projects=all;main.style.removeProperty('background-color');
    if(match){const boundary=await api.read('/projects/'+match[1]+'/activity?limit=100');const project=(await api.read('/projects/'+match[1])).data;const view=await boards.render(project,match[2]??null,new URL(location.href).searchParams.get('node'));if(version!==navigation)return;board(project,view,boundary);}else home();
    main.inert=false;main.removeAttribute('aria-busy');if(focus)main.focus({preventScroll:true});
  }catch(error){if(version===navigation)failure(error);}
  finally{if(version===navigation){main.inert=false;main.removeAttribute('aria-busy');}}
}
function valuesFromForm(form){return Object.fromEntries(new FormData(form).entries());}
function renderForm(){
  const state=formState;const values=state.values;const edit=!!state.id;const unknown=!!state.pending;
  formContent.innerHTML=`<div class="dialog-top"><h2 id="form-title">${edit?'项目设置':'创建项目'}</h2><button type="button" data-action="close-form" aria-label="关闭">×</button></div><form id="project-form" action="/api/v1/projects${edit?'/'+state.id:''}" method="post" aria-labelledby="form-title"><fieldset ${unknown?'disabled':''}><legend class="sr-only">项目内容</legend><div class="live-field"><label for="project-name">项目名称（必填）</label><input id="project-name" name="name" value="${esc(values.name)}" maxlength="200" required autocomplete="off"></div><div class="live-field"><label for="project-key">项目标识${edit?'':'（必填）'}</label><input id="project-key" name="key" value="${esc(values.key)}" required minlength="2" maxlength="16" pattern="[A-Z][A-Z0-9]{1,15}" ${edit?'readonly':''} autocorrect="off" autocapitalize="characters" spellcheck="false" aria-describedby="key-help"><small id="key-help">2–16 位大写字母或数字，字母开头；创建后不变。</small></div><div class="live-field"><label for="project-description">项目说明（可选）</label><textarea id="project-description" name="description">
${esc(values.description)}</textarea></div>${edit?`<div class="live-field"><label for="project-repository">主仓库地址（代码任务需要）</label><input id="project-repository" name="repository_url" value="${esc(values.repository_url)}" maxlength="2000"><label for="project-branch">整合分支</label><input id="project-branch" name="repository_branch" value="${esc(values.repository_branch??'main')}" maxlength="200">${state.project.background.kind==='solid'?`<label for="project-color">项目底色</label><input type="color" id="project-color" name="color" value="${esc(values.color)}">`:'<p>已使用摄影背景，可在工作区“更换背景”。</p>'}</div>`:`<fieldset><legend>默认任务类型</legend><div class="live-types"><div class="live-type"><input type="radio" name="default_ticket_type" id="type-general" value="general" ${values.default_ticket_type!=='code'?'checked':''}><label for="type-general">通用工作</label></div><div class="live-type"><input type="radio" name="default_ticket_type" id="type-code" value="code" ${values.default_ticket_type==='code'?'checked':''}><label for="type-code">代码工作</label></div></div></fieldset>`}</fieldset><p id="form-error" class="form-error" role="alert" tabindex="-1">${esc(state.error??'')}</p>${unknown?'<p class="form-note">上次提交的结果尚未确认。重试会使用原请求，不会另建一份。</p>':''}${state.conflict?`<section class="conflict"><p>当前保存的名称：${esc(state.conflict.name)}</p><p>当前说明：${esc(state.conflict.description)}</p><p>当前底色：${esc(state.conflict.background.color)}</p><p>你的草稿：${esc(values.name)}</p><p>草稿说明：${esc(values.description)}</p><p>草稿底色：${esc(values.color)}</p><p>草稿已保留，尚未覆盖最新内容。</p><button type="button" data-action="review-latest">保留草稿，基于最新版本继续编辑</button></section>`:''}<div class="live-actions">${edit&&!unknown?`<button type="button" data-action="archive-project">${state.project.archived?'恢复项目':'归档项目'}</button>`:''}<button type="button" data-action="close-form">${unknown?'暂时关闭':'取消'}</button><button type="submit" class="primary" ${state.conflict?'disabled':''}>${unknown?'使用原请求重试':edit?'保存更改':'创建项目'}</button></div></form>`;
}
async function openForm(id){
  let project;
  if(id){try{project=(await api.read('/projects/'+id)).data;}catch(error){announce(message(error));return;}}
  const saved=readDraft(id);
  const defaults=project?{name:project.name,key:project.key,description:project.description,color:project.background.color??'#f5f2eb',repository_url:project.repository?.canonical_url??'',repository_branch:project.repository?.integration_branch??'main'}:{name:'',key:'',description:'',default_ticket_type:'general'};
  formState={id,project,values:saved?.values??defaults,etag:saved?.etag??project?.etag,pending:saved?.pending??null,uncertain:saved?.uncertain??false};
  if(project&&saved?.etag&&saved.etag!==project.etag&&!saved.pending)formState.conflict=project;
  renderForm();dialog.showModal();document.querySelector('#project-name').focus();
}
function captureDraft(){const form=document.querySelector('#project-form');if(!formState||!form||formState.pending)return;formState.values=valuesFromForm(form);storeDraft();}
async function closeForm(){captureDraft();try{await drafts.flush(draftKey(formState.id));}catch{document.querySelector('#form-error').textContent='尚未保存草稿，请重试后再关闭。';return;}dialog.close();formState=null;}
async function submitProject(event){
  event.preventDefault();const state=formState;if(!state||state.busy||state.conflict)return;
  const form=event.target;
  if(!state.pending){
    if(!form.reportValidity())return;
    state.values=valuesFromForm(form);
    if(!state.values.name.trim()){document.querySelector('#project-name').setCustomValidity('请输入项目名称。');form.reportValidity();return;}
    const body=state.id?{name:state.values.name,description:state.values.description}:{name:state.values.name,key:state.values.key,description:state.values.description,default_ticket_type:state.values.default_ticket_type};
    if(state.id&&state.project.background.kind==='solid'&&state.values.color!==state.project.background.color)body.background={kind:'solid',asset_id:null,color:state.values.color,shade_percent:0,photographer:null,source_url:null};
    if(state.id&&state.values.repository_url?.trim())body.repository={...(state.project.repository??{}),canonical_url:state.values.repository_url.trim(),integration_branch:state.values.repository_branch?.trim()||'main'};
    state.pending=api.operation(state.id?'PATCH':'POST',state.id?'/projects/'+state.id:'/projects',body,state.etag);storeDraft();
  }
  await sendPending(state);
}
async function sendPending(state){
  if(state.busy)return;storeDraft();state.busy=true;let accepted=false;
  formContent.querySelectorAll('button,input,textarea').forEach(element=>{element.disabled=true;});
  const errorNode=document.querySelector('#form-error');errorNode.textContent='正在保存…';
  try {
    // The exact body/key must be durable before any server-side effect starts.
    await drafts.flush(draftKey(state.id));
    const result=await api.send(state.pending);
    accepted=true;
    const created=state.pending.method==='POST';
    const pendingBody=JSON.parse(state.pending.body);
    const archiveAction=state.id&&Object.keys(pendingBody).length===1&&Object.hasOwn(pendingBody,'archived');
    if(archiveAction){state.etag=result.data.etag;state.pending=null;state.uncertain=false;storeDraft();await drafts.flush(draftKey(state.id));}
    else {
      await drafts.set(draftKey(state.id),null);
    }
    dialog.close();formState=null;
    announce(created?'项目已创建，点击卡片进入看板。':archiveAction?(result.data.archived?'项目已归档，可从已归档中恢复。':'项目已恢复。'):'项目已保存。');
    await load();
    if(created) main.querySelector(`[data-project="${CSS.escape(result.data.id)}"]`)?.focus();
  }catch(error){
    state.error=error.code?message(error):accepted?'项目已保存，但草稿清理未完成。请保留当前窗口并重试。':'草稿尚未存到本机，这次请求没有继续发送。请重试并保留当前窗口。';
    if(error.code==='DELIVERY_UNKNOWN')state.uncertain=true;
    if(error.code&&error.code!=='DELIVERY_UNKNOWN'&&error.status!==401&&!state.uncertain)state.pending=null;
    if(error.status===412&&state.id){try{state.conflict=(await api.read('/projects/'+state.id)).data;}catch{}}
    state.busy=false;storeDraft();
    if(error.status===401){lock();return;}
    renderForm();document.querySelector('#form-error').focus();
  }
}
async function archiveProject(){
  const state=formState;if(!state||state.pending||state.busy)return;
  captureDraft();state.pending=api.operation('PATCH','/projects/'+state.id,{archived:!state.project.archived},state.etag);storeDraft();await sendPending(state);
}
document.addEventListener('click',async event=>{
  const link=event.target.closest('a[href]');
  if(link&&!link.target&&!link.download&&(/^\/$/.test(link.pathname)||/^\/projects\/[a-f0-9-]{36}(?:\/tickets\/[a-f0-9-]{36})?$/.test(link.pathname))&&link.origin===location.origin&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&event.button===0){event.preventDefault();try{await drafts.flush();}catch{announce('输入尚未保存到本机，保留当前页面。');return;}history.replaceState({...history.state,acbScroll:{x:scrollX,y:scrollY}},'',location.pathname+location.search+location.hash);history.pushState(null,'',link.pathname+link.search+link.hash);await load(true);return;}
  const button=event.target.closest('button[data-action]');if(!button)return;
  if(button.dataset.action==='create')await openForm();
  if(button.dataset.action==='edit')await openForm(button.dataset.id);
  if(button.dataset.action==='background'&&current)await backgrounds.open(current.id);
  if(button.dataset.action==='close-form'&&!formState?.busy)await closeForm();
  if(button.dataset.action==='reload')await load(true);
  if(button.dataset.action==='archive-list'){archived=!archived;history.pushState(null,'','/');home();}
  if(button.dataset.action==='archive-project')await archiveProject();
  if(button.dataset.action==='review-latest'){formState.etag=formState.conflict.etag;formState.project=formState.conflict;formState.conflict=null;formState.pending=null;formState.uncertain=false;formState.error='';storeDraft();renderForm();}
});
formContent.addEventListener('submit',event=>{if(event.target.id==='project-form')void submitProject(event);});
formContent.addEventListener('input',event=>{event.target.setCustomValidity?.('');captureDraft();});
dialog.addEventListener('cancel',event=>{if(!formState)return;event.preventDefault();if(!formState.busy)void closeForm();});
document.querySelector('#logout').addEventListener('click',async()=>{
  try {await drafts.flush();await api.logout();try{await window.__acbClearDrafts?.();drafts.clearMemory();}catch{announce('会话已退出；私有目录中的草稿尚未清理。');}lock();}
  catch(error){announce(message(error));}
});
window.addEventListener('popstate',()=>void load(true));
window.addEventListener('online',()=>{document.querySelector('#connection').textContent='连接已恢复，正在核对最新记录…';});
window.addEventListener('offline',()=>{activity.offline();document.querySelector('#connection').textContent='连接中断 · 显示上次记录';});
async function start(){
  if(window.__acbReadDrafts){
    try {const saved=await window.__acbReadDrafts();drafts.hydrate(saved.drafts);}
    catch(error){failure({code:'SERVICE_UNAVAILABLE'});return;}
  }
  await load();
}
const polling=startPolling({enabled:()=>!!current&&!dialog.open&&!backgrounds.interacting()&&!main.inert&&!boards.interacting()&&navigator.onLine!==false&&document.visibilityState==='visible',refresh:()=>activity.refresh(),onError:error=>{activity.offline();if(error.status===401)lock();}});
document.addEventListener('click',event=>{if(event.target.closest('[data-sync-now]'))void polling.refresh();});
document.addEventListener('change',event=>{if(event.target.matches('[data-sync-fast]'))polling.setFast(event.target.checked);});
void start();
