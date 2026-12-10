import {mcpCredentialScope,readMcpCredential} from './mcp-credential.ts';
import {SecretVault} from './secrets.ts';
import {randomUUID} from 'node:crypto';
import type {FastifyInstance} from 'fastify';
import type {Store} from './store.ts';
import {auditIdentity,command,CommandError,match,reject} from './commands.ts';
import {agentActor} from './agents.ts';
import {contentHash} from './canonical.ts';
import {ifNoneMatch} from './conditional.ts';
import {pageQuery,stablePage} from './page.ts';
import {checkAuthority} from './authority-check.ts';
import {createNativeToolCache} from './native-tool-cache.ts';
import {createNativeToolSync} from './native-tool-sync.ts';
import {createNativeToolRuntime} from './native-tool-runtime.ts';

type Provider='codex'|'link_only';
type EntryInput={id?:string;kind:'skill'|'mcp';name:string;version:string;source:string;content_sha256:string;required:boolean;purpose:string;adapters?:Provider[]};
type Entry=Omit<EntryInput,'id'|'adapters'>&{id:string;etag:string;adapters:Provider[]};
type Observation={entry_id:string;availability:'available'|'missing'|'unsupported'|'error';observed_version:string|null;observed_sha256:string|null;auth_state:'unknown'|'not_required'|'authenticated'|'missing'|'expired'};
type Source='session_reported'|'owner_confirmed'|'unobserved'|'native_observed';
type Session={id:string;project_id:string;agent_id:string;provider:Provider;active:boolean};
const params={type:'object',additionalProperties:false,required:['id'],properties:{id:{type:'string',format:'uuid'}}};

/** Requirements and reported observations are independent; this module launches no tools. */
export function registerProjectTools(app:FastifyInstance,store:Store,clock:()=>number,native?:{dataDirectory:string}){
  const {db,identity}=store;
  const cache=native?createNativeToolCache(native.dataDirectory):undefined,nativeSync=cache?createNativeToolSync(store,cache,clock):undefined;
  const runtime=cache&&nativeSync?createNativeToolRuntime(store,cache,nativeSync):undefined;
  const now=()=>new Date(clock()).toISOString();
  function project(id:string,write=false){const row=db.prepare('SELECT * FROM projects WHERE id=? AND workspace_id=?').get(id,identity.workspace_id);if(!row)throw new CommandError(404,'NOT_FOUND');if(write&&row.archived)throw new CommandError(409,'ARCHIVED');return row;}
  function session(id:string,projectId?:string):Session{const row=db.prepare('SELECT s.record,s.project_id FROM collaboration_sessions s JOIN projects p ON p.id=s.project_id WHERE s.id=? AND p.workspace_id=?').get(id,identity.workspace_id);if(!row||projectId&&row.project_id!==projectId)throw new CommandError(404,'NOT_FOUND');return JSON.parse(String(row.record)) as Session;}
  function current(id:string){const row=project(id),entries=JSON.parse(String(row.tool_manifest)) as Entry[];return {project_id:id,revision:Number(row.tool_manifest_revision),etag:`"tools-${id}-v${row.tool_manifest_revision}"`,sha256:contentHash(entries),entries};}
  function revision(id:string,no:number){project(id);const row=db.prepare('SELECT * FROM tool_manifest_revisions WHERE project_id=? AND revision=?').get(id,no);if(!row)throw new CommandError(404,'NOT_FOUND');const entries=JSON.parse(String(row.entries)) as Entry[];if(contentHash(entries)!==row.sha256)throw new CommandError(409,'CHECKSUM_MISMATCH');return {project_id:id,revision:no,etag:`"tools-${id}-v${no}"`,sha256:String(row.sha256),entries};}
  function sameRevision(id:string,no:number){const manifest=current(id);if(manifest.revision!==no)throw new CommandError(409,'CONTEXT_STALE',{field:'manifest_revision'});return manifest;}
  function audit(id:string,actorId:string,action:string,payload:object){db.prepare('INSERT INTO identity_events(object_id,actor_id,action,created_at,payload) VALUES (?,?,?,?,?)').run(id,actorId,action,now(),JSON.stringify(payload));}
  function normalize(input:EntryInput,existing:Entry[]){
    if(!input.name.trim()||input.name.length>200||!input.purpose.trim()||input.purpose.length>1000||!input.version.trim()||input.version!==input.version.trim()||input.version.length>128||/[\s|*~^<>]/.test(input.version)||/(?:^|\.)x(?:\.|$)/i.test(input.version)||/^(?:latest|head|main|master|stable|\*)$/i.test(input.version)||/^[~^<>]/.test(input.version))throw new CommandError(422,'VALIDATION_FAILED',{field:'entries'});
    let url:URL;try{url=new URL(input.source);}catch{throw new CommandError(422,'VALIDATION_FAILED',{field:'source'});}
    if(input.source.length>2048||url.password||(url.protocol!=='ssh:'&&url.username)||url.search||url.hash||!['https:','http:','ssh:','git:','file:','npm:','pypi:','registry:','skill:','reference:'].includes(url.protocol))throw new CommandError(422,'VALIDATION_FAILED',{field:'source'});
    if(input.id&&!existing.some(entry=>entry.id===input.id))throw new CommandError(404,'NOT_FOUND');
    const value={id:input.id??randomUUID(),kind:input.kind,name:input.name,version:input.version,source:input.source,content_sha256:input.content_sha256,required:input.required,purpose:input.purpose,adapters:[...new Set(input.adapters??['codex','link_only'])].sort() as Provider[]};
    return {...value,etag:`"tool-${value.id}-${contentHash(value)}"`};
  }
  function compare(manifest:ReturnType<typeof current>,s:Session,observations:Observation[],source:Source,reportId:string|null){
    const items=manifest.entries.map(entry=>{
      const observation=observations.find(item=>item.entry_id===entry.id),applicable=entry.adapters.includes(s.provider),auth_state=entry.kind==='skill'?'not_required':observation?.auth_state??'unknown';
      let state='unknown',detail='尚未收到当前清单版本的环境报告。';
      if(!applicable){state='unsupported';detail='此要求不适用于当前适配器。';}
      else if(observation){
        if(observation.availability==='unsupported'){state='unsupported';detail='当前环境报告不支持此工具。';}
        else if(observation.availability==='missing'){state='missing';detail='环境报告缺少此工具。';}
        else if(observation.availability==='error'){state='error';detail='环境报告无法完成此项核对。';}
        else if(observation.observed_version!==entry.version||observation.observed_sha256!==entry.content_sha256){state='version_mismatch';detail='报告版本或内容校验值与固定要求不一致。';}
        else if(entry.kind==='mcp'&&!['authenticated','not_required'].includes(auth_state)){state='auth_required';detail='工具内容匹配，仍需在原生工具中独立完成认证核对。';}
        else{state='ready';detail='当前环境报告的版本、内容与认证要求匹配。';}
      }
      return {entry_id:entry.id,state,auth_state,detail,observed_version:observation?.observed_version??null,observed_sha256:observation?.observed_sha256??null,applicable,required:entry.required&&applicable};
    });
    return {project_id:manifest.project_id,session_id:s.id,manifest_revision:manifest.revision,checked_at:now(),items,required_ready:items.filter(item=>item.required).every(item=>item.state==='ready'),source,source_report_id:reportId};
  }
  function readiness(projectId:string,sessionId:string){
    const manifest=current(projectId),s=session(sessionId,projectId);
    const report=db.prepare('SELECT * FROM tool_environment_reports WHERE session_id=? AND manifest_revision=? ORDER BY sequence DESC LIMIT 1').get(sessionId,manifest.revision);
    const nativeReport=report?.source==='native_observed';
    const observations:Observation[]=report&&(!nativeReport||runtime?.current(s))?JSON.parse(String(report.observations)):[];
    if(nativeReport&&cache&&native){
      for(const observation of observations){
        if(observation.auth_state!=='authenticated')continue;
        const entry=manifest.entries.find(e=>e.id===observation.entry_id);
        if(!entry)continue;
        const artifact=cache.inspect(projectId,entry);
        if(artifact?.kind==='mcp'&&artifact.auth==='oauth'){
          const scope=mcpCredentialScope(projectId,sessionId,manifest.revision,entry.id,entry.content_sha256,artifact.url);
          if(!readMcpCredential(new SecretVault(native.dataDirectory),scope))observation.auth_state='expired';
        }
      }
    }
    return compare(manifest,s,observations,report?String(report.source) as Source:'unobserved',report?String(report.id):null);
  }
  function reportRecord(id:string){const row=db.prepare('SELECT r.* FROM tool_environment_reports r JOIN projects p ON p.id=r.project_id WHERE r.id=? AND p.workspace_id=?').get(id,identity.workspace_id);if(!row)throw new CommandError(404,'NOT_FOUND');return {id:String(row.id),etag:`"tool-report-${row.id}"`,project_id:String(row.project_id),session_id:String(row.session_id),manifest_revision:Number(row.manifest_revision),actor_id:String(row.actor_id),source:String(row.source),reported_at:String(row.reported_at),observations:JSON.parse(String(row.observations)),readiness:JSON.parse(String(row.readiness))};}
  function grantRecord(id:string){const row=db.prepare('SELECT g.* FROM tool_sync_grants g JOIN projects p ON p.id=g.project_id WHERE g.id=? AND p.workspace_id=?').get(id,identity.workspace_id);if(!row)throw new CommandError(404,'NOT_FOUND');return {id:String(row.id),etag:`"tool-sync-grant-${id}-v${row.row_version}"`,project_id:String(row.project_id),manifest_revision:Number(row.manifest_revision),entry_ids:JSON.parse(String(row.entry_ids)),created_at:String(row.created_at),revoked:!!row.revoked};}
  const handle=(reply:Parameters<typeof reject>[0],error:unknown)=>{if(error instanceof CommandError)return reject(reply,error.status,error.message,error.details);throw error;};
  app.get<{Params:{id:string}}>('/projects/:id/tool-sync-intents',{schema:{params,querystring:pageQuery,response:{200:{$ref:'NativeToolSyncIntentListResponse#'}}}},async(request,reply)=>{try{project(request.params.id);const items=nativeSync?db.prepare('SELECT id FROM native_tool_sync_intents WHERE project_id=? ORDER BY rowid DESC').all(request.params.id).map(row=>nativeSync.get(String(row.id))):[];return stablePage(store,clock,request,'native-tool-sync-intents:'+request.params.id,items);}catch(error){return handle(reply,error);}});
  app.get<{Params:{id:string}}>('/tool-sync-intents/:id',{schema:{params,response:{200:{$ref:'NativeToolSyncIntentResponse#'}}}},async(request,reply)=>{try{if(!nativeSync)throw new CommandError(404,'NOT_FOUND');const data=nativeSync.get(request.params.id);reply.header('ETag',data.etag);return {data,meta:{request_id:request.id}};}catch(error){return handle(reply,error);}});
  app.post<{Params:{id:string}}>('/tool-sync-intents/:id/reconcile',{schema:{params,body:{$ref:'NativeToolSyncReconcileRequest#'},response:{200:{$ref:'NativeToolSyncIntentResponse#'}}}},async(request,reply)=>command(store,request,reply,200,()=>{if(!nativeSync)throw new CommandError(404,'NOT_FOUND');const old=nativeSync.get(request.params.id);match(request,old.etag);return nativeSync.reconcile(old.id,old.etag);}));

  app.get<{Params:{id:string}}>('/projects/:id/tools',{schema:{params,response:{200:{$ref:'ToolManifestResponse#'}}}},async(request,reply)=>{try{const data=current(request.params.id);reply.header('ETag',data.etag);if(ifNoneMatch(request.headers['if-none-match'],data.etag))return reply.code(304).send();return {data,meta:{request_id:request.id}};}catch(error){return handle(reply,error);}});
  app.patch<{Params:{id:string};Body:{entries:EntryInput[]}}>('/projects/:id/tools',{schema:{params,body:{$ref:'ToolManifestUpdate#'},response:{200:{$ref:'ToolManifestResponse#'}}}},async(request,reply)=>command(store,request,reply,200,()=>{
    project(request.params.id,true);const old=current(request.params.id);match(request,old.etag);
    const entries=request.body.entries.map(input=>normalize(input,old.entries)).sort((a,b)=>a.id.localeCompare(b.id));
    if(new Set(entries.map(entry=>entry.id)).size!==entries.length)throw new CommandError(422,'VALIDATION_FAILED');
    for(let i=0;i<entries.length;i++)for(let j=i+1;j<entries.length;j++){const a=entries[i]!,b=entries[j]!;if(a.kind===b.kind&&a.name===b.name&&a.adapters.some(provider=>b.adapters.includes(provider)))throw new CommandError(422,'VALIDATION_FAILED',{field:'entries'});}
    const hash=contentHash(entries);if(hash===old.sha256)return old;const no=old.revision+1;
    db.prepare('UPDATE projects SET tool_manifest=?,tool_manifest_revision=?,row_version=row_version+1 WHERE id=?').run(JSON.stringify(entries),no,old.project_id);
    db.prepare('INSERT INTO tool_manifest_revisions VALUES (?,?,?,?,?,?)').run(old.project_id,no,hash,JSON.stringify(entries),now(),auditIdentity(store).actor_id);audit(old.project_id,auditIdentity(store).actor_id,'tools.manifest_updated',{revision:no,sha256:hash});
    for(const row of db.prepare('SELECT id,record,active_execution_id FROM tickets WHERE project_id=?').all(old.project_id)){const card=JSON.parse(String(row.record));if(row.active_execution_id!==null||card.state==='in_progress'){card.attention={kind:'context_changed',summary:'工具清单已更新，请重新核对环境与上下文'};card.row_version++;card.etag=`"ticket-${card.id}-v${card.row_version}"`;db.prepare('UPDATE tickets SET record=? WHERE id=?').run(JSON.stringify(card),card.id);}}
    return current(old.project_id);
  }));
  app.get<{Params:{id:string;revision:string}}>('/projects/:id/tools/revisions/:revision',{schema:{params:{...params,required:['id','revision'],properties:{...params.properties,revision:{type:'string',pattern:'^(?:0|[1-9][0-9]{0,8})$'}}},response:{200:{$ref:'ToolManifestResponse#'}}}},async(request,reply)=>{try{const data=revision(request.params.id,Number(request.params.revision));reply.header('ETag',data.etag);if(ifNoneMatch(request.headers['if-none-match'],data.etag))return reply.code(304).send();return {data,meta:{request_id:request.id}};}catch(error){return handle(reply,error);}});
  app.get<{Params:{id:string};Querystring:{session_id:string}}>('/projects/:id/tools/readiness',{schema:{params,querystring:{type:'object',additionalProperties:false,required:['session_id'],properties:{session_id:{type:'string',format:'uuid'}}},response:{200:{$ref:'ToolReadinessResponse#'}}}},async(request,reply)=>{try{return {data:readiness(request.params.id,request.query.session_id),meta:{request_id:request.id}};}catch(error){return handle(reply,error);}});
  app.post<{Params:{id:string};Body:{session_id:string;manifest_revision:number}}>('/projects/:id/tools/readiness',{schema:{params,body:{$ref:'ToolReadinessRequest#'},response:{200:{$ref:'ToolReadinessResponse#'}}}},async(request,reply)=>command(store,request,reply,200,()=>{sameRevision(request.params.id,request.body.manifest_revision);const data=readiness(request.params.id,request.body.session_id);return {...data,etag:`"readiness-${data.session_id}-${data.manifest_revision}-${data.source_report_id??'none'}"`};}));
  app.post<{Params:{id:string};Body:{manifest_revision:number;observations:Observation[]}}>('/sessions/:id/tool-reports',{schema:{params,body:{$ref:'ToolReportRequest#'},response:{201:{$ref:'ToolEnvironmentReportResponse#'}}}},async(request,reply)=>command(store,request,reply,201,()=>{
    const s=session(request.params.id);project(s.project_id,true);if(!s.active)throw new CommandError(409,'CAPABILITY_UNAVAILABLE');const actor=agentActor(request);if(actor&&actor.sessionId!==s.id)throw new CommandError(403,'FORBIDDEN');
    const manifest=sameRevision(s.project_id,request.body.manifest_revision),observations=request.body.observations;
    if(new Set(observations.map(item=>item.entry_id)).size!==observations.length)throw new CommandError(422,'VALIDATION_FAILED');for(const item of observations)if(!manifest.entries.some(entry=>entry.id===item.entry_id))throw new CommandError(404,'NOT_FOUND');
    const id=randomUUID(),source:Source=actor?'session_reported':'owner_confirmed',checked=compare(manifest,s,observations,source,id);
    db.prepare('INSERT INTO tool_environment_reports(id,project_id,session_id,manifest_revision,actor_id,source,reported_at,observations,readiness) VALUES (?,?,?,?,?,?,?,?,?)').run(id,s.project_id,s.id,manifest.revision,actor?.id??identity.owner_id,source,now(),JSON.stringify(observations),JSON.stringify(checked));audit(id,actor?.id??identity.owner_id,'tools.environment_reported',{session_id:s.id,manifest_revision:manifest.revision,source});return reportRecord(id);
  }));
  app.get<{Params:{id:string}}>('/sessions/:id/tool-reports',{schema:{params,querystring:pageQuery,response:{200:{$ref:'ToolEnvironmentReportListResponse#'}}}},async(request,reply)=>{try{const s=session(request.params.id),items=db.prepare('SELECT id FROM tool_environment_reports WHERE session_id=? ORDER BY sequence').all(s.id).map(row=>({id:String(row.id),etag:`"tool-report-${row.id}"`}));const page=stablePage(store,clock,request,'tool-reports:'+s.id,items);return {...page,data:page.data.map(item=>reportRecord(item.id))};}catch(error){return handle(reply,error);}});
  app.post<{Params:{id:string};Body:{manifest_revision:number;entry_ids:string[]}}>('/projects/:id/tools/sync-grants',{schema:{params,body:{$ref:'ToolSyncGrantRequest#'},response:{201:{$ref:'ToolSyncGrantResponse#'}}}},async(request,reply)=>command(store,request,reply,201,()=>{
    project(request.params.id,true);const manifest=sameRevision(request.params.id,request.body.manifest_revision);for(const id of request.body.entry_ids)if(!manifest.entries.some(entry=>entry.id===id))throw new CommandError(404,'NOT_FOUND');
    const id=randomUUID(),created_at=now();db.prepare('INSERT INTO tool_sync_grants(id,project_id,manifest_revision,entry_ids,created_at,actor_id) VALUES (?,?,?,?,?,?)').run(id,manifest.project_id,manifest.revision,JSON.stringify(request.body.entry_ids),created_at,identity.owner_id);audit(id,identity.owner_id,'tools.sync_authorized',{project_id:manifest.project_id,manifest_revision:manifest.revision,entry_ids:request.body.entry_ids});return grantRecord(id);
  }));
  app.get<{Params:{id:string}}>('/projects/:id/tools/sync-grants',{schema:{params,querystring:pageQuery,response:{200:{$ref:'ToolSyncGrantListResponse#'}}}},async(request,reply)=>{try{project(request.params.id);const items=db.prepare('SELECT id FROM tool_sync_grants WHERE project_id=? ORDER BY created_at,id').all(request.params.id).map(row=>grantRecord(String(row.id)));return stablePage(store,clock,request,'tool-sync-grants:'+request.params.id,items);}catch(error){return handle(reply,error);}});
  app.post<{Params:{id:string};Body:{reason:string}}>('/tool-sync-grants/:id/revoke',{schema:{params,body:{$ref:'ReasonRequest#'},response:{200:{$ref:'ToolSyncGrantResponse#'}}}},async(request,reply)=>command(store,request,reply,200,()=>{const old=grantRecord(request.params.id);match(request,old.etag);db.prepare('UPDATE tool_sync_grants SET revoked=1,row_version=row_version+1 WHERE id=? AND revoked=0').run(old.id);audit(old.id,identity.owner_id,'tools.sync_authorization_revoked',{reason:request.body.reason,project_id:old.project_id});return grantRecord(old.id);}));
  app.post<{Params:{id:string};Body:{session_id:string;manifest_revision:number;entry_ids:string[];authorization:'existing_project_grant'|'owner_once'}}>('/projects/:id/tools/sync',{schema:{params,body:{$ref:'ToolSyncRequest#'},response:{200:{$ref:'ToolSyncResponse#'}}}},async(request,reply)=>{
    if(nativeSync){try{
      checkAuthority(request);project(request.params.id,true);const input=request.body,manifest=revision(request.params.id,input.manifest_revision),s=session(input.session_id,manifest.project_id);
      if(!input.entry_ids.length||new Set(input.entry_ids).size!==input.entry_ids.length)throw new CommandError(422,'VALIDATION_FAILED');
      const entries=input.entry_ids.map(id=>{const entry=manifest.entries.find(e=>e.id===id);if(!entry)throw new CommandError(404,'NOT_FOUND');return entry;});
      const authorize=()=>{checkAuthority(request);project(manifest.project_id,true);sameRevision(manifest.project_id,manifest.revision);const live=session(s.id,s.project_id);if(!live.active||live.provider!=='codex')throw new CommandError(409,'CAPABILITY_UNAVAILABLE');
        if(entries.some(e=>!e.adapters.includes(live.provider)))throw new CommandError(409,'TOOL_FORMAT_UNSUPPORTED');
        if(input.authorization==='existing_project_grant'){const ids=db.prepare('SELECT entry_ids FROM tool_sync_grants WHERE project_id=? AND manifest_revision=? AND revoked=0').all(manifest.project_id,manifest.revision).flatMap(row=>JSON.parse(String(row.entry_ids)) as string[]);if(entries.some(e=>!ids.includes(e.id)))throw new CommandError(403,'TOOL_AUTHORIZATION_REQUIRED');}
      };
      const intent=await nativeSync.run(String(request.headers['idempotency-key']??''),{project_id:manifest.project_id,session_id:s.id,manifest_revision:manifest.revision,entries,authorization:input.authorization},authorize),data=intent.sync_result;
      return reply.header('ETag',data.etag).send({data,meta:{request_id:request.id}});
    }catch(error){return handle(reply,error);}}
    return command(store,request,reply,200,()=>{
    project(request.params.id,true);const input=request.body,manifest=sameRevision(request.params.id,input.manifest_revision);session(input.session_id,manifest.project_id);if(!input.entry_ids.length||new Set(input.entry_ids).size!==input.entry_ids.length)throw new CommandError(422,'VALIDATION_FAILED',{field:'entry_ids'});
    const checked=readiness(manifest.project_id,input.session_id),grants=db.prepare('SELECT entry_ids FROM tool_sync_grants WHERE project_id=? AND manifest_revision=? AND revoked=0').all(manifest.project_id,manifest.revision).flatMap(row=>JSON.parse(String(row.entry_ids)) as string[]);
    const outcomes=input.entry_ids.map(id=>{
      const entry=manifest.entries.find(entry=>entry.id===id);if(!entry)throw new CommandError(404,'NOT_FOUND');const item=checked.items.find(item=>item.entry_id===id)!,authorized=input.authorization==='owner_once'||grants.includes(id),matches=item.observed_version===entry.version&&item.observed_sha256===entry.content_sha256&&['ready','auth_required'].includes(item.state);
      return {entry_id:id,source:entry.source,expected_version:entry.version,observed_version:item.observed_version,expected_sha256:entry.content_sha256,observed_sha256:item.observed_sha256,download_state:matches?'not_needed':authorized?'failed':'not_authorized',install_state:matches||authorized?'not_needed':'not_authorized',auth_state:item.auth_state,readiness:item.state,observation_source:checked.source,detail:matches?'按当前环境报告，无需下载或安装；认证仍单独核对。':authorized?'原生同步能力尚不可用；未下载或安装，保留当前环境缺口。':'缺少当前清单条目的同步授权，未下载或安装。'};
    });
    const id=randomUUID(),data={id,etag:`"tool-sync-${id}"`,project_id:manifest.project_id,session_id:input.session_id,manifest_revision:manifest.revision,authorization:input.authorization,created_at:now(),outcomes};db.prepare('INSERT INTO tool_syncs VALUES (?,?,?)').run(id,manifest.project_id,JSON.stringify(data));audit(id,identity.owner_id,'tools.sync_attempted',{project_id:manifest.project_id,manifest_revision:manifest.revision,authorization:input.authorization});return data;
  });});
  app.get<{Params:{id:string}}>('/tool-syncs/:id',{schema:{params,response:{200:{$ref:'ToolSyncResponse#'}}}},async(request,reply)=>{try{const row=db.prepare('SELECT s.record FROM tool_syncs s JOIN projects p ON p.id=s.project_id WHERE s.id=? AND p.workspace_id=?').get(request.params.id,identity.workspace_id);if(!row)throw new CommandError(404,'NOT_FOUND');const data=JSON.parse(String(row.record));reply.header('ETag',data.etag);return {data,meta:{request_id:request.id}};}catch(error){return handle(reply,error);}});
  function observeNative(s:{id:string;project_id:string},prepared:NonNullable<ReturnType<typeof runtimePrepare>>,statuses:any[]){
    const manifest=sameRevision(s.project_id,prepared.revision),id=randomUUID(),observations:Observation[]=manifest.entries.map(entry=>{
      const pin=prepared.pins.find(p=>p.id===entry.id),artifact=pin?cache!.inspect(s.project_id,pin):null;
      if(!artifact)return {entry_id:entry.id,availability:'missing',observed_version:null,observed_sha256:null,auth_state:entry.kind==='skill'?'not_required':'unknown'};
      if(artifact.kind==='skill')return {entry_id:entry.id,availability:'available',observed_version:entry.version,observed_sha256:entry.content_sha256,auth_state:'not_required'};
      if(artifact.auth==='oauth'&&!prepared.mcpOrigins['acb_'+artifact.name])return {entry_id:entry.id,availability:'available',observed_version:entry.version,observed_sha256:entry.content_sha256,auth_state:'missing'};
      const status=statuses.find(v=>v.name==='acb_'+artifact.name&&v.httpOrigin===prepared.mcpOrigins[v.name]),connected=status?.runtimeStatus==='connected'&&status?.toolsError===null,authenticated=['oAuth','bearerToken'].includes(status?.authStatus),missing=status?.authStatus==='notLoggedIn';
      return {entry_id:entry.id,availability:connected||missing?'available':'error',observed_version:entry.version,observed_sha256:entry.content_sha256,auth_state:authenticated||artifact.auth==='oauth'&&connected?'authenticated':missing?'missing':connected&&artifact.auth==='none'&&status.authStatus==='unsupported'?'not_required':'unknown'};
    });
    const checked=compare(manifest,session(s.id,s.project_id),observations,'native_observed',id);
    db.prepare('INSERT INTO tool_environment_reports(id,project_id,session_id,manifest_revision,actor_id,source,reported_at,observations,readiness) VALUES (?,?,?,?,?,?,?,?,?)').run(id,s.project_id,s.id,manifest.revision,identity.owner_id,'native_observed',now(),JSON.stringify(observations),JSON.stringify(checked));
  }
  function runtimePrepare(s:{id:string;project_id:string},thread:string|null){return runtime?.prepare(s,thread);}
  return {current,readiness,runtime,observeNative};
}
