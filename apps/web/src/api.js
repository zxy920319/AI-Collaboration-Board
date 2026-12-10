import {validToolIntent} from './tool-sync-recovery.js';
import {attachmentBytes} from './reference-model.js';
import {matchRecoveryFile,validRecoveryReport,validRecoveryPreview} from './recovery-model.js';
import {validLocalApp} from './locale-model.js';
export class ApiError extends Error {
  constructor(status,code,details) {super(code);this.status=status;this.code=code;this.details=details;}
}
export function createApi(fetcher=globalThis.fetch.bind(globalThis)) {
  let csrf,beforeMutation;const localPending=new Map();
  async function request(path,options={},mutation=false) {
    let response;
    try {response=await fetcher('/api/v1'+path,{...options,credentials:'same-origin',cache:'no-store'});}
    catch {throw new ApiError(0,mutation?'DELIVERY_UNKNOWN':'SERVICE_UNAVAILABLE');}
    let body;
    try {body=await response.json();} catch {throw new ApiError(response.status,mutation?'DELIVERY_UNKNOWN':'INVALID_RESPONSE');}
    if(!response.ok) {
      if(response.status===401) csrf=undefined;
      const error=new ApiError(response.status,response.status>=500&&mutation?'DELIVERY_UNKNOWN':body?.error?.code??'SERVICE_UNAVAILABLE',body?.error?.details);
      error.mutationResponse=mutation;throw error;
    }
    if(!body||typeof body!=='object'||Array.isArray(body)||!Object.hasOwn(body,'data')) throw new ApiError(response.status,mutation?'DELIVERY_UNKNOWN':'INVALID_RESPONSE');
    return body;
  }
  return {
    read:path=>request(path),
    observeConnection(status){const pending=localPending.get('POST:/local/codex-connection');if(pending&&(status.authorized===true||status.connected===true)){const expected=JSON.parse(pending.body).management_scopes;if(expected===undefined||expected.length===(status.scopes??[]).filter(s=>['project:create','instruction:publish','review:write'].includes(s)).length&&expected.every(s=>status.scopes?.includes(s)))localPending.delete('POST:/local/codex-connection');}if(status.authorized===false)localPending.delete('DELETE:/local/codex-connection');},
    observeStartup(status){const pending=localPending.get('POST:/local/startup');if(pending&&status.available&&JSON.parse(pending.body).enabled===status.enabled)localPending.delete('POST:/local/startup');},
    async localAction(method,path,body,etag){
      const valid=method==='POST'&&/^\/(?:sessions\/[a-f0-9-]{36}\/open-original|tickets\/[a-f0-9-]{36}\/session-handoff|local\/(?:codex-connection|startup))$/.test(path)||method==='DELETE'&&path==='/local/codex-connection';if(!valid)throw Error('INVALID_OPERATION');
      const signature=method+':'+path,retain=['/local/codex-connection','/local/startup'].includes(path),serialized=JSON.stringify(body),previous=retain?localPending.get(signature):null;if(previous&&previous.body!==serialized)throw new ApiError(409,'PENDING_OPERATION_REQUIRES_RETRY');const operation=previous??{method,path,body:serialized,key:crypto.randomUUID(),etag};if(retain)localPending.set(signature,operation);
      try{await beforeMutation?.(operation);csrf??=(await request('/auth/csrf')).data.csrf_token;
      const result=await request(path,{method,headers:{'Content-Type':'application/json','X-CSRF-Token':csrf,'Idempotency-Key':operation.key,...(operation.etag?{'If-Match':operation.etag}:{})},body:operation.body},true);
      if(path==='/local/startup'&&(typeof result.data?.enabled!=='boolean'||typeof result.data?.available!=='boolean'||typeof result.data?.etag!=='string'))throw new ApiError(200,'DELIVERY_UNKNOWN');
      if(path.endsWith('/open-original')&&typeof result.data?.opened!=='boolean'||path.endsWith('/session-handoff')&&(typeof result.data?.body!=='string'||!Number.isFinite(Date.parse(result.data?.generated_at)))||path==='/local/codex-connection'&&(typeof result.data?.connected!=='boolean'||typeof result.data?.etag!=='string'))throw new ApiError(200,'DELIVERY_UNKNOWN');if(retain)localPending.delete(signature);return result;
      }catch(error){if(retain&&error.mutationResponse&&error.code!=='DELIVERY_UNKNOWN'&&error.status>=400&&error.status<500&&![408,429].includes(error.status))localPending.delete(signature);throw error;}
    },
    async exportFile(path){
      if(!/^\/(?:workspace|projects\/[a-f0-9-]{36})\/export(?:\?format=(?:json|markdown))?$/.test(path))throw Error('INVALID_OPERATION');
      let response;try{response=await fetcher('/api/v1'+path,{credentials:'same-origin',cache:'no-store'});}catch{throw new ApiError(0,'SERVICE_UNAVAILABLE');}
      if(!response.ok){let error;try{error=(await response.json()).error;}catch{}throw new ApiError(response.status,error?.code??'SERVICE_UNAVAILABLE');}
      if(path.endsWith('format=markdown'))return {blob:new Blob([await response.text()],{type:'text/markdown;charset=utf-8'}),extension:'md'};
      let body;try{body=await response.json();}catch{throw new ApiError(200,'INVALID_RESPONSE');}if(body?.data?.schema_version!==2||!Array.isArray(body.data.manifest)||!body.data.payload)throw new ApiError(200,'INVALID_RESPONSE');return {blob:new Blob([JSON.stringify(body.data)],{type:'application/json'}),extension:'json'};
    },
    async applyRecovery(operation,file){
      const prepared=await matchRecoveryFile(operation,file);await beforeMutation?.(operation);
      try{csrf??=(await request('/auth/csrf')).data?.csrf_token;if(typeof csrf!=='string')throw Error('INVALID_CSRF');}catch(error){if(error.status===401)throw error;throw new ApiError(error.status??0,'DELIVERY_UNKNOWN');}
      const result=await request(operation.path,{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf,'Idempotency-Key':operation.key},body:JSON.stringify({preview_hash:operation.preview_hash,import_bundle:prepared.bundle})},true);
      if(!validRecoveryReport(result.data))throw new ApiError(200,'DELIVERY_UNKNOWN');return result;
    },
    setBeforeMutation:callback=>{beforeMutation=callback;},
    operation(method,path,body,etag) {
      if(!['POST','PATCH'].includes(method)||!/^\/[a-z][a-z0-9/-]*$/i.test(path)) throw new Error('INVALID_OPERATION');
      return Object.freeze({method,path,body:JSON.stringify(body),etag,key:crypto.randomUUID()});
    },
    binaryOperation(path,descriptor){if(!/^\/projects\/[a-f0-9-]{36}\/attachments$/.test(path)||!descriptor||!Number.isSafeInteger(descriptor.size)||descriptor.size<1||descriptor.size>10485760||!['image/jpeg','image/png','image/webp'].includes(descriptor.media_type)||!/^[a-f0-9]{64}$/.test(descriptor.sha256))throw Error('INVALID_OPERATION');return Object.freeze({method:'POST',path,binary:true,key:crypto.randomUUID(),descriptor:Object.freeze({...descriptor})});},
    async upload(operation,file){
      let prepared;try{prepared=await attachmentBytes(file);}catch(error){throw new ApiError(0,error.message??'INVALID_IMAGE');}
      if(!operation?.binary||prepared.descriptor.sha256!==operation.descriptor.sha256||prepared.descriptor.size!==operation.descriptor.size||prepared.descriptor.media_type!==operation.descriptor.media_type)throw new ApiError(0,'FILE_CONTENT_CHANGED');
      await beforeMutation?.(operation);try{csrf??=(await request('/auth/csrf')).data?.csrf_token;if(typeof csrf!=='string')throw Error('INVALID_CSRF');}catch(error){if(error.status===401)throw error;throw new ApiError(error.status??0,'DELIVERY_UNKNOWN');}
      const result=await request(operation.path,{method:'POST',headers:{'Content-Type':operation.descriptor.media_type,'X-CSRF-Token':csrf,'Idempotency-Key':operation.key},body:prepared.bytes},true),d=result.data;
      if(!d||typeof d.id!=='string'||!/^[a-f0-9-]{36}$/.test(d.id)||typeof d.etag!=='string'||d.project_id!==operation.path.split('/')[2]||d.sha256!==operation.descriptor.sha256||d.byte_length!==operation.descriptor.size||d.media_type!==operation.descriptor.media_type||!Number.isSafeInteger(d.width)||d.width<1||!Number.isSafeInteger(d.height)||d.height<1||!Number.isSafeInteger(d.frames)||d.frames<1||d.frames>100||!Number.isFinite(Date.parse(d.created_at)))throw new ApiError(200,'DELIVERY_UNKNOWN');return result;
    },
    async send(operation) {
      await beforeMutation?.(operation);
      try {csrf??=(await request('/auth/csrf')).data?.csrf_token;if(typeof csrf!=='string')throw new Error('INVALID_CSRF');}
      catch(error){if(error.status===401)throw error;throw new ApiError(error.status??0,'DELIVERY_UNKNOWN');}
      const headers={'Content-Type':'application/json','X-CSRF-Token':csrf,'Idempotency-Key':operation.key};
      if(operation.etag) headers['If-Match']=operation.etag;
      if(operation.prefer==='retry-unsent')headers.Prefer='retry-unsent';
      const result=await request(operation.path,{method:operation.method,headers,body:operation.body},true);
      {
        const data=result.data;
        if(/^\/tickets\/[a-f0-9-]{36}\/(?:assessment-reports|acceptance-waivers|user-close)$/.test(operation.path)){if(!data||typeof data.id!=='string'||typeof data.etag!=='string'||!Number.isInteger(data.required)||!Number.isInteger(data.passed)||typeof data.disposition!=='string')throw new ApiError(200,'DELIVERY_UNKNOWN');return result;}
        if(/^\/tool-sync-intents\/[a-f0-9-]{36}\/reconcile$/.test(operation.path)){if(!validToolIntent(data))throw new ApiError(200,'DELIVERY_UNKNOWN');return result;}
        if(operation.path==='/local/preferences'){if(!validLocalApp(data))throw new ApiError(200,'DELIVERY_UNKNOWN');return result;}
        if(operation.path==='/workspace/import/preview'){if(!validRecoveryPreview(data))throw new ApiError(200,'INVALID_RESPONSE');return result;}
        const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value);
        if(operation.path==='/local/directories/pick'){if(!data||!uuid(data.id)||typeof data.display_label!=='string'||!['read','read_write'].includes(data.access)||typeof data.revoked!=='boolean')throw new ApiError(200,'DELIVERY_UNKNOWN');return result;}
        if(operation.path==='/local/codex/login/cancel'){if(!data||typeof data.cancelled!=='boolean')throw new ApiError(200,'DELIVERY_UNKNOWN');return result;}
        if(operation.path==='/local/codex/login'){let url;try{url=new URL(data?.verification_url);}catch{}if(!data||typeof data.login_id!=='string'||typeof data.user_code!=='string'||data.status!=='pending'||url?.protocol!=='https:'||url.hostname!=='auth.openai.com'||url.pathname!=='/codex/device')throw new ApiError(200,'DELIVERY_UNKNOWN');return result;}
        if(/^\/sessions\/[a-f0-9-]{36}\/(?:binding|resume)$/.test(operation.path)){if(!data||!uuid(data.id)||typeof data.etag!=='string'||data.binding_mode!=='managed'||typeof data.thread_id!=='string'||typeof data.runtime!=='string'||typeof data.provider_auth!=='string'||!data.capabilities)throw new ApiError(200,'DELIVERY_UNKNOWN');return result;}
        if(/^\/(?:projects\/[a-f0-9-]{36}\/references|references\/[a-f0-9-]{36}(?:\/check-source)?)$/.test(operation.path)){const project=operation.path.startsWith('/projects/'),id=operation.path.split('/')[2];if(!data||!uuid(data.id)||typeof data.etag!=='string'||!uuid(data.project_id)||(project?data.project_id!==id:data.id!==id)||typeof data.archived!=='boolean'||!['url','file','model','image','book','document'].includes(data.kind)||['title','locator','provenance','access_condition','language'].some(k=>typeof data[k]!=='string'||!data[k].trim())||!['reference_only','available','missing','denied','unavailable'].includes(data.availability)||!Array.isArray(data.ticket_ids)||!Array.isArray(data.spec_ids)||[...data.ticket_ids,...data.spec_ids].some(id=>!uuid(id))||!(data.attachment_id===null||uuid(data.attachment_id))||!(data.local_source===null||data.local_source&&uuid(data.local_source.directory_grant_id)&&typeof data.local_source.relative_path==='string'))throw new ApiError(200,'DELIVERY_UNKNOWN');return result;}
        if(/^\/sessions\/[a-f0-9-]{36}\/history\/sync$/.test(operation.path)){if(!data||typeof data.complete!=='boolean'||!Number.isInteger(data.items_observed)||data.items_observed<0||data.items_observed>1000||!Number.isInteger(data.omitted_items)||data.omitted_items<0||data.omitted_items>data.items_observed||typeof data.observed_at!=='string'||!Number.isFinite(Date.parse(data.observed_at)))throw new ApiError(200,'DELIVERY_UNKNOWN');return result;}
        if(/^\/tickets\/[a-f0-9-]{36}\/decisions$/.test(operation.path)){const input=JSON.parse(operation.body);if(!data||!uuid(data.id)||typeof data.etag!=='string'||data.ticket_id!==operation.path.split('/')[2]||data.body!==input.body||data.session_id!==input.session_id||data.assignment_epoch!==input.expected_assignment_epoch||!uuid(data.snapshot_id)||!Number.isSafeInteger(data.version)||data.version<1)throw new ApiError(200,'DELIVERY_UNKNOWN');return result;}
        if(/^\/deliveries\/[a-f0-9-]{36}\/reconcile$/.test(operation.path)){if(!data||data.id!==operation.path.split('/')[2]||typeof data.etag!=='string'||data.thread_id!==JSON.parse(operation.body).expected_thread_id||!['saved','sending','accepted','failed','unknown'].includes(data.status))throw new ApiError(200,'DELIVERY_UNKNOWN');return result;}
        if(/^\/sessions\/[a-f0-9-]{36}\/(?:send|requests\/[a-f0-9-]{36}\/reply)$/.test(operation.path)){const input=JSON.parse(operation.body),sid=operation.path.split('/')[2],reply=operation.path.endsWith('/reply');if(!data||!uuid(data.id)||typeof data.etag!=='string'||data.session_id!==sid||!uuid(data.ticket_id)||data.thread_id!==input.expected_thread_id||!['saved','sending','accepted','failed','unknown'].includes(data.status)||!['start','steer','provider_reply'].includes(data.mode)||!reply&&(data.ticket_id!==input.ticket_id||data.snapshot_id!==input.snapshot_id||data.expected_assignment_epoch!==input.expected_assignment_epoch)||reply&&(data.mode!=='provider_reply'||data.provider_request_id!==input.provider_request_id))throw new ApiError(200,'DELIVERY_UNKNOWN');return result;}
        if(/\/(?:specs\/[0-9a-f-]{36}|instruction)\/publish$/.test(operation.path)){if(!data||typeof data.id!=='string'||!Number.isInteger(data.revision)||typeof data.body!=='string'||!/^[a-f0-9]{64}$/.test(data.sha256))throw new ApiError(200,'DELIVERY_UNKNOWN');return result;}
        if(/\/instruction$/.test(operation.path)){if(!data||typeof data.project_id!=='string'||typeof data.etag!=='string'||typeof data.draft_body!=='string')throw new ApiError(200,'DELIVERY_UNKNOWN');return result;}
        if(/^\/(?:agents(?:\/[a-f0-9-]{36})?|agents\/[a-f0-9-]{36}\/tokens|tokens\/[a-f0-9-]{36}\/revoke|sessions\/[a-f0-9-]{36}\/credentials|session-credentials\/[a-f0-9-]{36}\/revoke|projects\/[a-f0-9-]{36}\/sessions)$/.test(operation.path)){
          if(!data||typeof data.id!=='string'||typeof data.etag!=='string')throw new ApiError(200,'DELIVERY_UNKNOWN');
          if(operation.path.includes('tokens')||operation.path.includes('credentials')){if(!Object.hasOwn(data,'token_secret')||typeof data.revoked!=='boolean'||!(data.token_secret===null||typeof data.token_secret==='string'&&/^ac[bs]_[a-f0-9]{64}$/.test(data.token_secret)))throw new ApiError(200,'DELIVERY_UNKNOWN');}
          else if(operation.path.endsWith('/sessions')){if(!data.capabilities||typeof data.binding_mode!=='string')throw new ApiError(200,'DELIVERY_UNKNOWN');}
          else if(typeof data.disabled!=='boolean')throw new ApiError(200,'DELIVERY_UNKNOWN');
          return result;
        }
        if(/^\/tickets\/[a-f0-9-]{36}\/(?:start|split)$/.test(operation.path)||/^\/executions\/[a-f0-9-]{36}\/(?:ack|block|resume|stop|handoff|complete)$/.test(operation.path)){
          const split=operation.path.endsWith('/split'),ticket=split?data?.parent:data?.ticket,execution=split?data?.ended_execution:data?.execution;if(!ticket||typeof ticket.id!=='string'||typeof ticket.etag!=='string'||!execution||typeof execution.id!=='string'||typeof execution.state!=='string'||split&&!Array.isArray(data.children))throw new ApiError(200,'DELIVERY_UNKNOWN');return result;
        }
        if(/^\/executions\/[a-f0-9-]{36}\/progress$/.test(operation.path)){if(!data||typeof data.id!=='string'||typeof data.etag!=='string'||typeof data.created_at!=='string'||typeof data.context_stale!=='boolean'||!Array.isArray(data.evidence))throw new ApiError(200,'DELIVERY_UNKNOWN');return result;}
        if(/^\/tickets\/[a-f0-9-]{36}\/(?:closure|confirmations)$/.test(operation.path)){if(!data||typeof data.id!=='string'||typeof data.etag!=='string'||typeof data.ticket_id!=='string')throw new ApiError(200,'DELIVERY_UNKNOWN');return result;}
        if(/^\/executions\/[a-f0-9-]{36}\/delivery-reports$/.test(operation.path)){if(!data||typeof data.id!=='string'||typeof data.etag!=='string'||!['owner_reported','session_reported'].includes(data.source))throw new ApiError(200,'DELIVERY_UNKNOWN');return result;}
        if(/\/tools(?:\/(?:sync|sync-grants))?$/.test(operation.path)||/^\/(?:sessions\/[a-f0-9-]{36}\/tool-reports|tool-sync-grants\/[a-f0-9-]{36}\/revoke)$/.test(operation.path)){
          const manifest=operation.path.endsWith('/tools');if(!data||typeof data.project_id!=='string'||typeof data.etag!=='string'||(manifest? !Number.isInteger(data.revision)||!Array.isArray(data.entries)||!/^[a-f0-9]{64}$/.test(data.sha256):typeof data.id!=='string'))throw new ApiError(200,'DELIVERY_UNKNOWN');return result;
        }
        if(/\/ticket-order$/.test(operation.path)){if(!data||typeof data.etag!=='string'||!Array.isArray(data.items)||data.items.some(item=>typeof item.id!=='string'||typeof item.etag!=='string'||!Number.isSafeInteger(item.position)))throw new ApiError(200,'DELIVERY_UNKNOWN');return result;}
        if(/^\/(?:projects\/[a-f0-9-]{36}\/knowledge-candidates|knowledge-candidates\/[a-f0-9-]{36}\/(?:review|implementation))$/.test(operation.path)){
          const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i,parts=operation.path.split('/'),input=JSON.parse(operation.body);
          if(!data||!uuid.test(data.id)||!uuid.test(data.project_id)||typeof data.etag!=='string'||!Number.isSafeInteger(data.revision)||data.revision<1||!['proposed','approved','rejected','implemented','retired'].includes(data.state)||!uuid.test(data.source?.retro_id)||!Number.isSafeInteger(data.source?.revision)||data.source.revision<1||!/^[a-f0-9]{64}$/.test(data.source?.sha256)||!['not_approved','pending','applied_to_revision','retired_original','pending_external_verification','ticket_created','applied_to_completion'].includes(data.implementation?.status)||parts[1]==='projects'&&data.project_id!==parts[2]||parts[1]==='knowledge-candidates'&&data.id!==parts[2]||typeof input.body==='string'&&data.body!==input.body)throw new ApiError(200,'DELIVERY_UNKNOWN');
          const unknown=()=>{throw new ApiError(200,'DELIVERY_UNKNOWN');};
          if(parts[1]==='projects'&&((input.retro_id!==undefined&&data.source.retro_id!==input.retro_id)||(input.retro_revision!==undefined&&data.source.revision!==input.retro_revision)||(input.proposal_key!==undefined&&data.proposal_key!==input.proposal_key)))unknown();
          if(parts[3]==='review'){
            const approval=data.approval,targetMatches=input.target===null?approval?.target===null:approval?.target?.kind===input.target?.kind&&approval?.target?.document_id===input.target?.document_id;
            if(data.state!==(input.decision==='approve'?'approved':'rejected')||approval?.decision!==input.decision||approval?.classification!==input.classification||approval?.receipt!==input.receipt||!targetMatches)unknown();
          }
          if(parts[3]==='implementation'){
            const proof=data.implementation;if(proof.receipt!==input.receipt)unknown();
            if(input.kind==='publication'&&(data.state!=='implemented'||proof.status!==(input.excerpt===null?'retired_original':'applied_to_revision')||proof.revision!==input.revision||proof.sha256!==input.sha256||proof.excerpt!==input.excerpt))unknown();
            if(input.kind==='repository_report'&&(data.state!=='approved'||proof.status!=='pending_external_verification'||proof.repository_report?.commit!==input.commit||proof.repository_report?.path!==input.path||proof.repository_report?.evidence!==input.evidence))unknown();
            if(input.kind==='completion'&&(data.state!=='implemented'||proof.status!=='applied_to_completion'||proof.ticket_id!==input.ticket_id||proof.completion_id!==input.completion_id||proof.closure_id!==input.closure_id))unknown();
          }
          return result;
        }
        if(/^\/(?:projects\/[a-f0-9-]{36}\/retrospectives|retrospectives\/[a-f0-9-]{36})$/.test(operation.path)){
          const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i,parts=operation.path.split('/'),input=JSON.parse(operation.body);
          if(!data||!uuid.test(data.id)||!uuid.test(data.project_id)||typeof data.etag!=='string'||!['draft','recorded'].includes(data.state)||!Number.isSafeInteger(data.revision)||data.revision<1||typeof data.body!=='string'||!['owner_confirmed','session_reported'].includes(data.provenance?.source)||!uuid.test(data.provenance?.actor_id)||parts[1]==='projects'&&data.project_id!==parts[2]||parts[1]==='retrospectives'&&data.id!==parts[2]||typeof input.body==='string'&&data.body!==input.body)throw new ApiError(200,'DELIVERY_UNKNOWN');
          return result;
        }
        if(/^\/tickets\/[a-f0-9-]{36}\/(?:integration\/(?:prepare|verify)|pull-request)$/.test(operation.path)){if(!data||!uuid(data.id)||typeof data.etag!=='string'||data.ticket_id!==operation.path.split('/')[2])throw new ApiError(200,'DELIVERY_UNKNOWN');return result;}
        if(!data||typeof data!=='object'||!/^([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i.test(data.id)||typeof data.etag!=='string'||typeof data.archived!=='boolean')
          throw new ApiError(200,'DELIVERY_UNKNOWN');
        if(/^\/projects(?:\/[0-9a-f-]{36})?$/.test(operation.path)&&(typeof data.name!=='string'||typeof data.key!=='string'))throw new ApiError(200,'DELIVERY_UNKNOWN');
      }
      return result;
    },
    async logout() {csrf??=(await request('/auth/csrf')).data.csrf_token;return request('/auth/logout',{method:'POST',headers:{'X-CSRF-Token':csrf}});},
  };
}
