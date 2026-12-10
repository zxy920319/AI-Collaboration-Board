import {t,onLocaleChange} from './locale.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const executionScopes=[['publish','instruction:publish','permissions.publish'],['review','review:write','permissions.review'],['claim','claim','identity.scope.claim'],['start','execution:start','identity.scope.start'],['report','execution:report','identity.scope.report'],['complete','execution:complete','identity.scope.complete']];
export function identityForm(state,active,message=()=>state.error??''){
    if(state.result){
      const result=state.result,secret=result.token_secret;
      return `<div class="dialog-top"><h2 id="form-title">${t('identity.issued')}</h2></div><p>${t('identity.secretHelp')}</p><p>${t('identity.prefix')}${esc(result.prefix)}</p>${secret?`<div class="live-field"><label for="issued-secret">${t('identity.oneTime')}</label><textarea id="issued-secret" readonly autocomplete="off" autocorrect="off" spellcheck="false" rows="3">
${esc(secret)}</textarea></div><p class="form-note">${t('identity.secretOnce')}</p>`:`<p class="form-error">${t('identity.replay')}</p>`}<p id="form-error" class="form-error" role="alert">${esc(state.errorContext?message(state.errorContext):state.errorKey?t(state.errorKey):state.error??'')}</p><button type="button" class="primary" data-identity="close">${t('identity.savedClose')}</button>`;
    }
    const kind=state.kind,v=state.values,record=state.record;
    const titles={'managed-new':t('identity.createManaged'),'agent-new':t('identity.add'),'token-new':t('identity.issueTool'),'agent-state':record?.disabled?t('identity.enable'):t('identity.disable'),'token-state':t('identity.revokeTool')};
    const submit=kind==='managed-new'?t('identity.createManaged'):kind==='agent-new'?t('identity.confirmAdd'):kind.endsWith('-new')?t('identity.confirmIssue'):kind==='agent-state'?t('identity.confirmChange'):t('identity.confirmRevoke');
    let fields='';
    if(kind==='agent-new')fields=`<div class="live-field"><label for="identity-name">${t('identity.name')}</label><input id="identity-name" name="name" required maxlength="200" value="${esc(v.name)}"></div>`;
    if(kind==='managed-new')fields=`<div class="live-field"><label for="managed-agent">${t('identity.agent')}</label><select id="managed-agent" name="agent_id" required><option value="">${t('identity.chooseTool')}</option>${active.agents.filter(agent=>!agent.disabled).map(agent=>`<option value="${agent.id}" ${v.agent_id===agent.id?'selected':''}>${esc(agent.name)}</option>`).join('')}</select></div><p class="form-note">${t('identity.managedHelp')}</p>`;
    if(kind==='token-new')fields=`<p>${t('identity.toolPrefix')}${esc(record.name)}</p><p>${t('identity.projectPrefix')}${esc(active.project.name)}</p><p class="form-note">${t('identity.tokenHelp')}</p><div class="spec-reference"><input id="token-plan" name="plan" type="checkbox" ${v.plan?'checked':''}><label for="token-plan">${t('identity.planning')}</label></div>${executionScopes.map(([name,scope,label])=>`<div class="spec-reference"><input id="token-${name}" name="${name}" type="checkbox" ${v[name]?'checked':''}><label for="token-${name}">${t(label)}</label></div>`).join('')}<p class="form-note">${t('identity.scopesHelp')}</p>`;
    if(kind==='agent-state')fields=`<p>${record.disabled?t('identity.enableHelp'):t('identity.disableHelp')}</p>`;
    if(kind==='token-state')fields=`<p>${t('identity.credentialPrefix')}${esc(record.prefix)}</p><p class="form-note">${t('identity.revokeHelp')}${record.project_grants?.length>1?t('identity.projectCount',{count:record.project_grants.length}):''}</p><div class="live-field"><label for="revoke-reason">${t('identity.reason')}</label><textarea id="revoke-reason" name="reason" required maxlength="4000">
${esc(v.reason)}</textarea></div>`;
    return `<div class="dialog-top"><h2 id="form-title">${titles[kind]}</h2><button type="button" data-identity="close" aria-label="${t('identity.close')}">×</button></div><form id="identity-form" method="post" action="/api/v1${state.path}" aria-labelledby="form-title"><fieldset ${state.pending?'disabled':''}><legend class="sr-only">${t('identity.permissions')}</legend>${fields}</fieldset><p id="form-error" class="form-error" role="alert" tabindex="-1">${esc(state.errorContext?message(state.errorContext):state.errorKey?t(state.errorKey):state.error??'')}</p>${state.conflict?`<p class="conflict">${t('identity.conflict')}</p><button type="button" data-identity="rebase">${t('identity.review')}</button>`:''}<div class="live-actions"><button type="button" data-identity="close">${t('identity.cancel')}</button><button type="submit" class="primary" ${state.conflict?'disabled':''}>${state.pending?t('identity.retry'):submit}</button></div></form>`;
  }
export const identityPanel=(project,data,instruction)=>`<section class="spec-index" data-identity-panel aria-label="${t('identity.title')}"><div class="row spread"><h2>${t('identity.title')}</h2><div class="row"><button type="button" data-identity="agent-new">${t('identity.add')}</button>${project.archived?'':`<button type="button" data-identity="managed-new">${t('identity.createManaged')}</button>`}</div></div><p class="form-note">${t('identity.help')}</p>${data.agents.map(agent=>`<article><h3>${esc(agent.name)}${agent.disabled?t('identity.disabledSuffix'):''}</h3><div class="row"><button type="button" data-identity="agent-state" data-id="${agent.id}">${t(agent.disabled?'identity.enable':'identity.disable')}</button>${agent.disabled?'':`<button type="button" data-identity="token-new" data-id="${agent.id}" aria-label="${t('identity.issueTool')} ${esc(agent.name)}">${t('identity.issueTool')}</button>`}</div>${data.tokens.filter(token=>token.agent_id===agent.id&&token.project_grants?.some(grant=>grant.project_id===project.id)).map(token=>`<p class="credential-meta">${esc(token.prefix)} · ${token.revoked?t('identity.revoked'):Date.parse(token.expires_at)<=Date.now()?t('identity.expired'):t('identity.valid')}${token.revoked?'':` <button type="button" data-identity="token-state" data-id="${token.id}">${t('identity.revokeTool')}</button>`}</p>`).join('')}</article>`).join('')}${data.sessions.map(session=>{const ack=data.acks.find(value=>value.session_id===session.id),published=instruction.published,valid=ack&&published&&ack.revision===published.revision&&ack.sha256===published.sha256;return `<article data-session="${session.id}"><h3>${esc(data.agents.find(agent=>agent.id===session.agent_id)?.name??t('identity.tool'))} · ${session.id.slice(0,8)}</h3><p class="form-note">${session.provider==='external'?t('identity.providerExternal'):session.binding_mode==='unbound'?t('identity.unbound'):t('identity.linked')} · ${t('identity.runtimeUnknown')}</p><p>${valid?t('identity.currentAck',{version:published.revision}):ack&&published?t('identity.staleAck',{before:ack.revision,after:published.revision}):t('identity.notChecked')}</p></article>`;}).join('')}</section>`;
export function createIdentityUI({api,drafts,dialog,formContent,onSaved,announce,message}){
  let active,state;
  async function all(path){const items=[];let cursor;do{const result=await api.read(path+'?limit=100'+(cursor?'&cursor='+cursor:''));items.push(...result.data);cursor=result.page.next_cursor;}while(cursor);return items;}
  function remember(){if(state&&!state.result)void drafts.set(state.key,JSON.stringify({values:state.values,etag:state.etag,pending:state.pending,uncertain:state.uncertain}));}
  function capture(){if(state&&!state.pending&&!state.result){const data=new FormData(formContent.querySelector('form'));state.values=Object.fromEntries(data.entries());state.values.plan=data.has('plan');for(const [name]of executionScopes)state.values[name]=data.has(name);remember();}}
  function draw(){formContent.innerHTML=identityForm(state,active,message);if(state.result)formContent.querySelector('textarea')?.select();}
  async function open(kind,id){
    if(!['agent-new','managed-new','token-new','agent-state','token-state'].includes(kind))return;
    const record=kind==='token-new'||kind==='agent-state'?active.agents.find(item=>item.id===id):kind==='token-state'?active.tokens.find(item=>item.id===id):null;
    const key=`acb:draft:v1:${kind==='managed-new'?'session-edit':kind}:${active.project.id}:${id??'root'}`;
    let saved;try{saved=JSON.parse(drafts.get(key)??'null');}catch{}
    const path=kind==='managed-new'?'/projects/'+active.project.id+'/sessions':kind==='agent-new'?'/agents':kind==='token-new'?'/agents/'+id+'/tokens':kind==='agent-state'?'/agents/'+id:'/tokens/'+id+'/revoke';
    state={kind,key,record,path,values:saved?.values??{name:'',agent_id:active.agents.find(agent=>!agent.disabled)?.id??'',token_id:'',reason:'',plan:false},etag:kind.endsWith('-new')?undefined:saved?.etag??record?.etag,pending:saved?.pending??null,uncertain:saved?.uncertain??false};
    if(!kind.endsWith('-new')&&record&&saved?.etag&&saved.etag!==record.etag&&!saved.pending)state.conflict=true;
    draw();dialog.showModal();formContent.querySelector('input,select,textarea,button[type=submit]')?.focus();
  }
  async function close(){
    if(!state||state.busy)return;const local=state;
    if(local.result){
      const key=local.key;formContent.querySelectorAll('textarea,input').forEach(element=>{element.value='';});local.result.token_secret=null;local.result=null;
      dialog.close();formContent.replaceChildren();state=null;
      void drafts.set(key,null).catch(()=>announce(t('identity.cleared')));
      void onSaved();return;
    }
    capture();
    try{if(local.result)await drafts.set(local.key,null);else await drafts.flush(local.key);if(state!==local)return;dialog.close();formContent.replaceChildren();state=null;if(local.result)await onSaved();}
    catch{if(state===local)formContent.querySelector('#form-error').textContent=t('identity.closeWait');}
  }
  function body(){const v=state.values,kind=state.kind;
    if(kind==='agent-new')return {name:v.name};
    if(kind==='managed-new')return {agent_id:v.agent_id,provider:'codex',binding_mode:'managed',directory_grant_id:null};
    if(kind==='token-new')return {project_grants:[{project_id:active.project.id,scopes:['read',...(v.plan?['plan:write']:[]),...executionScopes.filter(([name])=>v[name]).map(([,scope])=>scope)]}]};
    if(kind==='agent-state')return {disabled:!state.record.disabled};
    return {reason:v.reason};
  }
  async function send(){
    if(!state||state.busy||state.conflict)return;const local=state;local.busy=true;remember();formContent.querySelectorAll('button,input,textarea,select').forEach(element=>{element.disabled=true;});
    try{
      await drafts.flush(local.key);if(state!==local)return;const result=await api.send(local.pending);if(state!==local)return;
      if(local.kind==='token-new'){local.result=result.data;local.busy=false;draw();void drafts.set(local.key,null).catch(()=>{if(state===local){local.errorContext=null;local.errorKey='identity.issuedCleanup';local.error=t(local.errorKey);draw();}});return;}
      await drafts.set(local.key,null);dialog.close();formContent.replaceChildren();state=null;announce(t('identity.saved'));await onSaved();
    }catch(error){if(state!==local)return;local.busy=false;local.errorContext=error.code?error:null;local.errorKey=error.code?null:'identity.draftWait';local.error=error.code?message(error):t(local.errorKey);if(error.code==='DELIVERY_UNKNOWN')local.uncertain=true;if(error.code&&error.code!=='DELIVERY_UNKNOWN'&&!local.uncertain)local.pending=null;if(error.status===412)local.conflict=true;remember();draw();formContent.querySelector('#form-error')?.focus();}
  }
  document.addEventListener('click',event=>{
    const button=event.target.closest('button[data-identity]');if(!button)return;const kind=button.dataset.identity;
    if(kind==='close')void close();
    else if(kind==='rebase'&&state&&!state.busy)void(async()=>{const local=state;capture();local.busy=true;formContent.querySelectorAll('button,input,textarea,select').forEach(element=>{element.disabled=true;});try{let record;if(local.kind==='agent-state')record=(await api.read('/agents/'+local.record.id)).data;else{const path='/agents/'+local.record.agent_id+'/tokens';record=(await all(path)).find(item=>item.id===local.record.id);}if(!record)throw new Error('NOT_FOUND');local.record=record;local.etag=record.etag;local.pending=null;local.uncertain=false;local.conflict=false;local.errorContext=null;local.errorKey=null;local.error='';remember();await drafts.flush(local.key);}catch(error){if(state===local){local.errorContext=error;local.error=message(error);}}finally{if(state===local){local.busy=false;draw();}}})();
    else if(kind!=='rebase')void open(kind,button.dataset.id).catch(error=>announce(message(error)));
  });
  formContent.addEventListener('input',()=>{if(state)capture();});formContent.addEventListener('change',()=>{if(state)capture();});
  formContent.addEventListener('submit',event=>{if(event.target.id!=='identity-form')return;event.preventDefault();if(!state||state.busy||state.conflict)return;if(!state.pending){if(!event.target.reportValidity())return;capture();state.pending=api.operation(state.kind==='agent-state'?'PATCH':'POST',state.path,body(),state.etag);}void send();});
  onLocaleChange(()=>{if(state&&!state.busy&&dialog.open&&(state.result||formContent.querySelector('#identity-form'))){capture();draw();}});
  dialog.addEventListener('cancel',event=>{if(state){event.preventDefault();void close();}});
  document.addEventListener('workspace-locked',()=>{state=null;});
  return {
    activate:view=>{active=view;},
    async read(project){const [agents,sessions,acks]=await Promise.all([all('/agents'),all('/projects/'+project.id+'/sessions'),all('/projects/'+project.id+'/instruction/acks')]);const tokens=(await Promise.all(agents.map(agent=>all('/agents/'+agent.id+'/tokens')))).flat();return {agents,sessions,acks,tokens};},
    render:identityPanel,
  };
}
