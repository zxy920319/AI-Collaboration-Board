export function composerState(session,ticket){
 if(!session||session.binding_mode!=='managed'||!session.thread_id)return {allowed:false,code:'MANAGED_THREAD_REQUIRED',busy:false};
 if(ticket?.session_id!==session.id||ticket.assignee?.kind!=='agent'||ticket.assignee.id!==session.agent_id)return {allowed:false,code:'ASSIGNMENT_CHANGED',busy:false};
 if(session.writer_state!=='held')return {allowed:false,code:'THREAD_WRITER_CONFLICT',busy:false};
 if(session.provider_auth!=='authenticated')return {allowed:false,code:'PROVIDER_AUTH_REQUIRED',busy:false};
 if(['unknown','waiting_input'].includes(session.runtime))return {allowed:false,code:session.runtime==='waiting_input'?'PROVIDER_REQUEST_PENDING':'PROVIDER_DISCONNECTED',busy:false};
 const busy=session.runtime==='running',allowed=!!(busy?session.capabilities.turn_steer:session.capabilities.turn_start);return {allowed,code:allowed?null:session.capabilities.unavailable_reason??'CAPABILITY_UNAVAILABLE',busy};
}
export function conversationPayload(session,ticket,snapshotId,text,mode){
 if(mode==='wait')return null;const state=composerState(session,ticket);if(!state.allowed)throw Error(state.code??'CAPABILITY_UNAVAILABLE');if(!text.trim())throw Error('EMPTY_MESSAGE');if(state.busy&&mode!=='steer'||!state.busy&&mode!=='start')throw Error('PROVIDER_BUSY');if(mode==='steer'&&!session.expected_turn_id)throw Error('EXPECTED_TURN_MISMATCH');return {ticket_id:ticket.id,decision_id:null,text,mode,expected_thread_id:session.thread_id,expected_turn_id:mode==='steer'?session.expected_turn_id:null,expected_assignment_epoch:ticket.assignment_epoch,snapshot_id:snapshotId};
}
export function submitShortcut(event){return event.key==='Enter'&&(event.ctrlKey||event.metaKey)&&!event.isComposing&&event.keyCode!==229;}

export function compareMessages(a,b){if(Number.isSafeInteger(a.sort_order)&&Number.isSafeInteger(b.sort_order))return a.sort_order-b.sort_order;return a.created_at.localeCompare(b.created_at)||a.id.localeCompare(b.id);}

export function decisionSendPayload(decision,session,ticket,mode){if(decision.status==='superseded')throw Error('DECISION_SUPERSEDED');if(decision.session_id!==session?.id||decision.thread_id!==session.thread_id||decision.directory_grant_id!==session.directory_grant_id||decision.assignment_epoch!==ticket.assignment_epoch)throw Error('DECISION_BINDING_CHANGED');if(mode==='steer'&&decision.expected_turn_id!==session.expected_turn_id)throw Error('EXPECTED_TURN_MISMATCH');return {...conversationPayload(session,ticket,decision.snapshot_id,decision.body,mode),decision_id:decision.id};}
export function decisionRecovery(delivery){return ['unknown','sending'].includes(delivery?.status)?'reconcile':delivery?.status==='failed'&&delivery.retry_policy==='explicit_retry'?'retry':'none';}
