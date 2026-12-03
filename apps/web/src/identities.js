const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const executionScopes=[['claim','claim','允许认领指定任务'],['start','execution:start','允许开始执行'],['report','execution:report','允许执行与交付上报'],['complete','execution:complete','允许完成与父卡验收']];
const scopeName=scope=>({read:'读取','plan:write':'规划',claim:'认领','execution:start':'开始','execution:report':'上报','execution:complete':'完成'}[scope]??scope);
export function createIdentityUI({api,drafts,dialog,formContent,onSaved,announce,message}){
  let active,state;
  async function all(path){const items=[];let cursor;do{const result=await api.read(path+'?limit=100'+(cursor?'&cursor='+cursor:''));items.push(...result.data);cursor=result.page.next_cursor;}while(cursor);return items;}
  function credentialStatus(item,data){
    const parent=data.tokens.find(token=>token.id===item.token_id),agent=data.agents.find(agent=>agent.id===item.agent_id);
    if(item.revoked)return '已撤销';
    if(agent?.disabled)return '工具已停用';
    if(!parent)return '父工具凭据不可用';
    if(parent.revoked)return '父工具凭据已撤销';
    if(Date.parse(item.expires_at)<=Date.now()||Date.parse(parent.expires_at)<=Date.now())return '已到期';
    return '有效';
  }
  function remember(){if(state&&!state.result)void drafts.set(state.key,JSON.stringify({values:state.values,etag:state.etag,pending:state.pending,uncertain:state.uncertain}));}
  function capture(){if(state&&!state.pending&&!state.result){const data=new FormData(formContent.querySelector('form'));state.values=Object.fromEntries(data.entries());state.values.plan=data.has('plan');for(const [name]of executionScopes)state.values[name]=data.has(name);remember();}}
  function draw(){
    if(state.result){
      const result=state.result,secret=result.token_secret;
      formContent.innerHTML=`<div class="dialog-top"><h2 id="form-title">凭据已签发</h2></div><p>仅授权当前项目。请保存在你的工具安全配置中，不要放进聊天或项目文档。</p><p>标识：${esc(result.prefix)}</p>${secret?`<div class="live-field"><label for="issued-secret">一次性凭据（请立即保存）</label><textarea id="issued-secret" readonly autocomplete="off" autocorrect="off" spellcheck="false" rows="3">
${esc(secret)}</textarea></div><p class="form-note">关闭后无法再次读取明文。</p>`:'<p class="form-error">这是已签发请求的重放，明文无法再次读取。请关闭后撤销此凭据，再明确签发一份。</p>'}<p id="form-error" class="form-error" role="alert">${esc(state.error??'')}</p><button type="button" class="primary" data-identity="close">已保存，关闭</button>`;
      formContent.querySelector('textarea')?.select();return;
    }
    const kind=state.kind,v=state.values,record=state.record;
    const titles={'agent-new':'添加工具身份','session-new':'登记协作 session','token-new':'签发工具凭据','credential-new':'签发会话凭据','agent-state':record?.disabled?'启用工具':'停用工具','token-state':'撤销工具凭据','credential-state':'撤销会话凭据'};
    const submit=kind==='agent-new'?'确认添加':kind==='session-new'?'确认登记':kind.endsWith('-new')?'确认签发':kind==='agent-state'?'确认变更':'确认撤销';
    let fields='';
    if(kind==='agent-new')fields=`<div class="live-field"><label for="identity-name">工具名称（必填）</label><input id="identity-name" name="name" required maxlength="200" value="${esc(v.name)}"></div>`;
    if(kind==='session-new')fields=`<div class="live-field"><label for="session-agent">所属工具（必填）</label><select id="session-agent" name="agent_id" required><option value="">选择工具</option>${active.agents.filter(agent=>!agent.disabled).map(agent=>`<option value="${agent.id}" ${v.agent_id===agent.id?'selected':''}>${esc(agent.name)}</option>`).join('')}</select></div><p class="form-note">登记独立协作身份。Codex 连接尚未接入，登记不会自动启动对话或领取任务。</p>`;
    if(kind==='token-new')fields=`<p>工具：${esc(record.name)}</p><p>项目：${esc(active.project.name)}</p><p class="form-note">允许读取当前项目。凭据默认 90 天到期，随时可撤销。</p><div class="spec-reference"><input id="token-plan" name="plan" type="checkbox" ${v.plan?'checked':''}><label for="token-plan">允许规划任务与 Spec</label></div>${executionScopes.map(([name,scope,label])=>`<div class="spec-reference"><input id="token-${name}" name="${name}" type="checkbox" ${v[name]?'checked':''}><label for="token-${name}">${label}</label></div>`).join('')}<p class="form-note">按需单独授权，不会自动开始任务。</p>`;
    if(kind==='credential-new')fields=`<div class="live-field"><label for="credential-parent">使用的工具凭据（必填）</label><select id="credential-parent" name="token_id" required><option value="">选择有效凭据</option>${active.tokens.filter(token=>token.agent_id===record.agent_id&&!token.revoked&&Date.parse(token.expires_at)>Date.now()&&token.project_grants?.some(grant=>grant.project_id===active.project.id)).map(token=>`<option value="${token.id}" ${v.token_id===token.id?'selected':''}>${esc(token.prefix)} · ${token.project_grants.find(grant=>grant.project_id===active.project.id).scopes.map(scopeName).join(' / ')}</option>`).join('')}</select></div><p class="form-note">仅此 session 可使用这份凭据。工具凭据到期、撤销或工具停用后，它也会失效。</p>`;
    if(kind==='agent-state')fields=`<p>${record.disabled?'启用后仍需使用有效、未撤销的凭据。':'停用将立即拒绝其全部凭据；不会代替你停止外部 AI。'}</p>`;
    if(['token-state','credential-state'].includes(kind))fields=`<p>凭据：${esc(record.prefix)}</p>${kind==='token-state'?`<p class="form-note">撤销将使此工具凭据及其派生会话凭据失效。${record.project_grants?.length>1?'该凭据涉及 '+record.project_grants.length+' 个项目。':''}</p>`:''}<div class="live-field"><label for="revoke-reason">撤销原因（必填）</label><textarea id="revoke-reason" name="reason" required maxlength="4000">
${esc(v.reason)}</textarea></div>`;
    formContent.innerHTML=`<div class="dialog-top"><h2 id="form-title">${titles[kind]}</h2><button type="button" data-identity="close" aria-label="关闭">×</button></div><form id="identity-form" method="post" action="/api/v1${state.path}" aria-labelledby="form-title"><fieldset ${state.pending?'disabled':''}><legend class="sr-only">授权内容</legend>${fields}</fieldset><p id="form-error" class="form-error" role="alert" tabindex="-1">${esc(state.error??'')}</p>${state.conflict?'<p class="conflict">此对象已变化，输入已保留。核对最新状态后继续。</p><button type="button" data-identity="rebase">核对最新状态并保留输入</button>':''}<div class="live-actions"><button type="button" data-identity="close">取消</button><button type="submit" class="primary" ${state.conflict?'disabled':''}>${state.pending?'使用原请求重试':submit}</button></div></form>`;
  }
  async function open(kind,id){
    const record=kind==='token-new'||kind==='agent-state'?active.agents.find(item=>item.id===id):kind==='credential-new'?active.sessions.find(item=>item.id===id):kind==='token-state'?active.tokens.find(item=>item.id===id):kind==='credential-state'?active.credentials.find(item=>item.id===id):null;
    const key=`acb:draft:v1:${kind}:${active.project.id}:${id??'root'}`;
    let saved;try{saved=JSON.parse(drafts.get(key)??'null');}catch{}
    const path=kind==='agent-new'?'/agents':kind==='session-new'?'/projects/'+active.project.id+'/sessions':kind==='token-new'?'/agents/'+id+'/tokens':kind==='credential-new'?'/sessions/'+id+'/credentials':kind==='agent-state'?'/agents/'+id:kind==='token-state'?'/tokens/'+id+'/revoke':'/session-credentials/'+id+'/revoke';
    state={kind,key,record,path,values:saved?.values??{name:'',agent_id:'',token_id:'',reason:'',plan:false},etag:kind.endsWith('-new')?undefined:saved?.etag??record?.etag,pending:saved?.pending??null,uncertain:saved?.uncertain??false};
    if(!kind.endsWith('-new')&&record&&saved?.etag&&saved.etag!==record.etag&&!saved.pending)state.conflict=true;
    draw();dialog.showModal();formContent.querySelector('input,select,textarea,button[type=submit]')?.focus();
  }
  async function close(){
    if(!state||state.busy)return;const local=state;
    if(local.result){
      const key=local.key;formContent.querySelectorAll('textarea,input').forEach(element=>{element.value='';});local.result.token_secret=null;local.result=null;
      dialog.close();formContent.replaceChildren();state=null;
      void drafts.set(key,null).catch(()=>announce('凭据已从页面清除，本机请求记录尚未清理。请核对凭据列表后重试。'));
      void onSaved();return;
    }
    capture();
    try{if(local.result)await drafts.set(local.key,null);else await drafts.flush(local.key);if(state!==local)return;dialog.close();formContent.replaceChildren();state=null;if(local.result)await onSaved();}
    catch{if(state===local)formContent.querySelector('#form-error').textContent='尚未完成本机草稿清理，请重试后再关闭。';}
  }
  function body(){const v=state.values,kind=state.kind;
    if(kind==='agent-new')return {name:v.name};
    if(kind==='session-new')return {agent_id:v.agent_id,provider:'codex',binding_mode:'managed',directory_grant_id:null};
    if(kind==='token-new')return {project_grants:[{project_id:active.project.id,scopes:['read',...(v.plan?['plan:write']:[]),...executionScopes.filter(([name])=>v[name]).map(([,scope])=>scope)]}]};
    if(kind==='credential-new')return {token_id:v.token_id};
    if(kind==='agent-state')return {disabled:!state.record.disabled};
    return {reason:v.reason};
  }
  async function send(){
    if(!state||state.busy||state.conflict)return;const local=state;local.busy=true;remember();formContent.querySelectorAll('button,input,textarea,select').forEach(element=>{element.disabled=true;});
    try{
      await drafts.flush(local.key);if(state!==local)return;const result=await api.send(local.pending);if(state!==local)return;
      if(['token-new','credential-new'].includes(local.kind)){local.result=result.data;local.busy=false;draw();void drafts.set(local.key,null).catch(()=>{if(state===local){local.error='凭据已签发，本机请求记录尚未清理。保存凭据后可安全关闭。';draw();}});return;}
      await drafts.set(local.key,null);dialog.close();formContent.replaceChildren();state=null;announce('授权设置已保存在本机。');await onSaved();
    }catch(error){if(state!==local)return;local.busy=false;local.error=error.code?message(error):'本机草稿尚未存好，请保留当前窗口并重试。';if(error.code==='DELIVERY_UNKNOWN')local.uncertain=true;if(error.code&&error.code!=='DELIVERY_UNKNOWN'&&!local.uncertain)local.pending=null;if(error.status===412)local.conflict=true;remember();draw();formContent.querySelector('#form-error')?.focus();}
  }
  document.addEventListener('click',event=>{
    const button=event.target.closest('button[data-identity]');if(!button)return;const kind=button.dataset.identity;
    if(kind==='close')void close();
    else if(kind==='rebase'&&state&&!state.busy)void(async()=>{const local=state;capture();local.busy=true;formContent.querySelectorAll('button,input,textarea,select').forEach(element=>{element.disabled=true;});try{let record;if(local.kind==='agent-state')record=(await api.read('/agents/'+local.record.id)).data;else{const path=local.kind==='token-state'?'/agents/'+local.record.agent_id+'/tokens':'/sessions/'+local.record.session_id+'/credentials';record=(await all(path)).find(item=>item.id===local.record.id);}if(!record)throw new Error('NOT_FOUND');local.record=record;local.etag=record.etag;local.pending=null;local.uncertain=false;local.conflict=false;remember();await drafts.flush(local.key);}catch(error){if(state===local){local.error=message(error);}}finally{if(state===local){local.busy=false;draw();}}})();
    else if(kind!=='rebase')void open(kind,button.dataset.id).catch(error=>announce(message(error)));
  });
  formContent.addEventListener('input',()=>{if(state)capture();});formContent.addEventListener('change',()=>{if(state)capture();});
  formContent.addEventListener('submit',event=>{if(event.target.id!=='identity-form')return;event.preventDefault();if(!state||state.busy||state.conflict)return;if(!state.pending){if(!event.target.reportValidity())return;capture();state.pending=api.operation(state.kind==='agent-state'?'PATCH':'POST',state.path,body(),state.etag);}void send();});
  dialog.addEventListener('cancel',event=>{if(state){event.preventDefault();void close();}});
  document.addEventListener('workspace-locked',()=>{state=null;});
  return {
    activate:view=>{active=view;},
    async read(project){const [agents,sessions,acks]=await Promise.all([all('/agents'),all('/projects/'+project.id+'/sessions'),all('/projects/'+project.id+'/instruction/acks')]);const [tokens,credentials]=await Promise.all([Promise.all(agents.map(agent=>all('/agents/'+agent.id+'/tokens'))),Promise.all(sessions.map(session=>all('/sessions/'+session.id+'/credentials')))]);return {agents,sessions,acks,tokens:tokens.flat(),credentials:credentials.flat()};},
    render:(project,data,instruction)=>`<section class="spec-index" aria-label="协作身份与凭据"><div class="row spread"><h2>协作身份与凭据</h2><div class="row"><button type="button" data-identity="agent-new">添加工具身份</button>${project.archived?'':'<button type="button" data-identity="session-new">登记协作 session</button>'}</div></div><p class="form-note">工具身份、每条对话身份与 Codex 连接分别记录。</p>${data.agents.map(agent=>`<article><h3>${esc(agent.name)}${agent.disabled?'（已停用）':''}</h3><div class="row"><button type="button" data-identity="agent-state" data-id="${agent.id}">${agent.disabled?'启用':'停用'}工具</button>${agent.disabled?'':`<button type="button" data-identity="token-new" data-id="${agent.id}" aria-label="签发工具凭据 ${esc(agent.name)}">签发工具凭据</button>`}</div>${data.tokens.filter(token=>token.agent_id===agent.id&&token.project_grants?.some(grant=>grant.project_id===project.id)).map(token=>`<p class="credential-meta">${esc(token.prefix)} · ${token.revoked?'已撤销':Date.parse(token.expires_at)<=Date.now()?'已到期':'有效'}${token.revoked?'':` <button type="button" data-identity="token-state" data-id="${token.id}">撤销工具凭据</button>`}</p>`).join('')}</article>`).join('')}${data.sessions.map(session=>{const ack=data.acks.find(value=>value.session_id===session.id),published=instruction.published,valid=ack&&published&&ack.revision===published.revision&&ack.sha256===published.sha256;return `<article data-session="${session.id}"><h3>${esc(data.agents.find(agent=>agent.id===session.agent_id)?.name??'工具')} · ${session.id.slice(0,8)}</h3><p class="form-note">${session.binding_mode==='unbound'?'尚未连接 Codex':'仅记录外部关联'} · 运行状态未知</p><p>${valid?'已核对当前 v'+published.revision:ack&&published?'上次核对 v'+ack.revision+'，需核对 v'+published.revision:'尚未核对发布版本'}</p><button type="button" data-identity="credential-new" data-id="${session.id}" aria-label="签发会话凭据 ${session.id.slice(0,8)}">签发会话凭据</button>${data.credentials.filter(item=>item.session_id===session.id).map(item=>`<p class="credential-meta">${esc(item.prefix)} · ${credentialStatus(item,data)}${item.revoked?'':` <button type="button" data-identity="credential-state" data-id="${item.id}">撤销会话凭据</button>`}</p>`).join('')}</article>`;}).join('')}</section>`,
  };
}
