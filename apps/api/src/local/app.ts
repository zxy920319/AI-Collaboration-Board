import {registerLocalStartup,type StartupOptions} from './local-startup.ts';
import {registerSessionHistory} from './session-history.ts';
import {registerBrowserSession} from './browser-session.ts';
import {registerNativeBrowser,type NativeBridge} from './native-browser.ts';
import {registerCodexConnection,type CodexConnectionOptions} from './codex-connection.ts';
import {registerTicketAssessment} from './ticket-assessment.ts';
import {registerTicketSessions} from './ticket-sessions.ts';
import {registerGitIntegration} from './git-integration.ts';
import {registerBackgrounds} from './backgrounds.ts';
import {localAppInfo,registerLocalPreferences} from './local-preferences.ts';
import {registerExports} from './exports.ts';
import {registerImports} from './imports.ts';
import {registerRetrospectiveActions} from './retrospective-actions.ts';
import {registerCandidates} from './candidates.ts';
import {registerRetrospectives} from './retrospectives.ts';
import {registerAttention} from './attention.ts';
import {registerDecisions} from './decisions.ts';
import {registerAttachments} from './attachments.ts';
import {registerReferences} from './references.ts';
import {registerConversationNative,type ConversationNativeOptions} from './conversation-native.ts';
import {registerConversations} from './conversations.ts';
import {registerActivity} from './activity.ts';
import {registerMutationFunctions} from './mutation-audit.ts';
import {registerBoard} from './board.ts';
import {registerDelivery} from './delivery.ts';
import {registerCompletions} from './completions.ts';
import {registerLifecycle} from './lifecycle.ts';
import {registerExecutions} from './executions.ts';
import {registerProjectTools} from './tools.ts';
import {registerContext} from './context.ts';
import {registerAuthorityCheck} from './authority-check.ts';
import {registerSessions} from './sessions.ts';
import {agentAuthority} from './agents.ts';
import {CommandError,reject} from './commands.ts';
import {registerInstructions} from './instructions.ts';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import {registerSpecs} from './specs.ts';
import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import type { Store } from './store.ts';
import { registerProjects } from './projects.ts';
import { registerHierarchy } from './hierarchy.ts';

const DAY=24*60*60*1000;
export const hash=(value:string)=>createHash('sha256').update(value).digest('hex');
const token=()=>randomBytes(32).toString('hex');
const equal=(a:string,b:string)=>timingSafeEqual(Buffer.from(hash(a)),Buffer.from(hash(b)));
export function fail(reply:FastifyReply,status:number,code:string) {
  return reply.code(status).send({error:{code,message:code,retryable:status===503},meta:{request_id:reply.request.id}});
}
function cookie(request:FastifyRequest,name:string):string {
  const found=(request.headers.cookie??'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(name+'='));
  return found.length===1 ? found[0]!.slice(name.length+1) : '';
}
export type LocalOptions={startup?:StartupOptions;browserAccess?:boolean;nativeBridge?:NativeBridge;codexConnection?:CodexConnectionOptions;store:Store;pairingCode:string;clock?:()=>number;testPort?:number;tokenPepper?:string;native?:ConversationNativeOptions;nativeBackup?:boolean;installation?:'development'|'installer'};

export function buildLocalApp(options:LocalOptions) {
  if(!/^[a-f0-9]{64}$/.test(options.pairingCode)) throw new Error('PAIRING_CODE_INVALID');
  const {store}=options;const ownerCookieName=options.browserAccess?'witchup_'+store.identity.workspace_id.replaceAll('-','').slice(0,16):'session';const ownerToken=(request:FastifyRequest)=>cookie(request,ownerCookieName);const clock=options.clock??Date.now;registerMutationFunctions(store.db,clock);
  const authority=agentAuthority(store,options.tokenPepper??(options.testPort?'e'.repeat(64):''),clock);
  const started=clock();let pairingHash=hash(options.pairingCode);
  const pending=new Map<string,{csrf:string;expires:number}>();
  const root=Fastify({logger:false,genReqId:()=>randomUUID(),bodyLimit:512*1024,trustProxy:false,ajv:{customOptions:{removeAdditional:false,coerceTypes:false}}});
  if(options.browserAccess)root.addHook('onRequest',async(request,reply)=>{
   if(request.method!=='GET'||request.url.startsWith('/api/v1')||!/^\/(?:projects\/[a-f0-9-]{36}(?:\/tickets\/[a-f0-9-]{36})?)?(?:\?.*)?$/.test(request.url))return;
   const port=request.raw.socket.localPort??options.testPort;if(request.headers.host!=='127.0.0.1:'+port)return reply.code(403).send('Forbidden');const value=ownerToken(request),session=value?store.db.prepare('SELECT * FROM owner_sessions WHERE token_hash=?').get(hash(value)):null;
   if(!session||session.revoked||Number(session.created_at)+30*DAY<=clock()||Number(session.last_seen_at)+7*DAY<=clock())return reply.redirect('/api/v1/local/browser-session?return_to='+encodeURIComponent(request.url));
  });
  void root.register(async app=>{
  const wrap=(request:FastifyRequest,data:unknown)=>({data,meta:{request_id:request.id}});
  app.setErrorHandler((error,_request,reply)=>{
    const status=(error as {statusCode?:number}).statusCode??500;
    return fail(reply,status===500?503:status,status===413?'PAYLOAD_TOO_LARGE':status===500?'SERVICE_UNAVAILABLE':'VALIDATION_FAILED');
  });
  app.addHook('onRequest',async(request,reply)=>{
    reply.header('Cache-Control','no-store').header('X-Content-Type-Options','nosniff');
    const port=request.raw.socket.localPort??options.testPort;
    const host=`127.0.0.1:${port}`;
    const expectedOrigin=`http://${host}`;
    if(!['127.0.0.1','::ffff:127.0.0.1'].includes(request.ip) || request.headers.host!==host)
      return fail(reply,403,'INVALID_ORIGIN');
    const origin=request.headers.origin;
    if(origin!==undefined && origin!==expectedOrigin) return fail(reply,403,'INVALID_ORIGIN');
    const write=!['GET','HEAD'].includes(request.method);
    if(write && origin!==expectedOrigin) return fail(reply,403,'INVALID_ORIGIN');
    const path=request.url.split('?')[0]!.slice('/api/v1'.length);
    if(request.headers.authorization!==undefined){try{authority.authorizeRead(request,path);return;}catch(error){if(error instanceof CommandError){if(error.status===429)reply.header('Retry-After','60');return reject(reply,error.status,error.message);}throw error;}}
    if(path==='/auth/csrf' && request.method==='GET'||path==='/local/browser-session'&&request.method==='GET') return;
    if(path==='/health/live' || path==='/health/ready') return;
    if(path==='/local/bootstrap' && request.method==='POST') {
      const pre=hash(cookie(request,'acb_pair'));
      const entry=pending.get(pre);
      if(!entry || entry.expires<=clock() || typeof request.headers['x-csrf-token']!=='string' || !equal(entry.csrf,request.headers['x-csrf-token']))
        return fail(reply,403,'FORBIDDEN');
      return;
    }
    const ownerCookie=ownerToken(request);
    const session=store.db.prepare('SELECT * FROM owner_sessions WHERE token_hash=?').get(hash(ownerCookie));
    if(!ownerCookie || !session || session.revoked || Number(session.created_at)+30*DAY<=clock() || Number(session.last_seen_at)+7*DAY<=clock())
      return fail(reply,401,'UNAUTHENTICATED');
    if(write && (typeof request.headers['x-csrf-token']!=='string' || !equal(hash(ownerCookie+':csrf'),request.headers['x-csrf-token'])))
      return fail(reply,403,'FORBIDDEN');
    registerAuthorityCheck(request,()=>{const live=store.db.prepare('SELECT * FROM owner_sessions WHERE token_hash=?').get(hash(ownerCookie));if(!live||live.revoked||Number(live.created_at)+30*DAY<=clock()||Number(live.last_seen_at)+7*DAY<=clock())throw new CommandError(401,'UNAUTHENTICATED');});
    store.db.prepare('UPDATE owner_sessions SET last_seen_at=? WHERE token_hash=?').run(clock(),hash(ownerCookie));
  });
  app.addHook('preValidation',async(request,reply)=>{try{authority.checkFields(request);}catch(error){if(error instanceof CommandError)return reject(reply,error.status,error.message);throw error;}});
  registerLocalStartup(app,options.startup);registerBrowserSession(app,store,clock,ownerCookieName,options.browserAccess===true);registerNativeBrowser(app,options.nativeBridge,ownerToken);
  app.get('/health/live',async()=>({status:'ok'}));
  app.get('/health/ready',async()=>{store.db.prepare('SELECT 1').get();return {status:'ready'};});
  app.get('/auth/csrf',async(request,reply)=>{
    const ownerCookie=ownerToken(request);
    const session=ownerCookie && store.db.prepare('SELECT * FROM owner_sessions WHERE token_hash=?').get(hash(ownerCookie));
    if(session && !session.revoked && Number(session.created_at)+30*DAY>clock() && Number(session.last_seen_at)+7*DAY>clock())
      return wrap(request,{csrf_token:hash(ownerCookie+':csrf')});
    for(const [key,value] of pending) if(value.expires<=clock()) pending.delete(key);
    if(pending.size>=256) return fail(reply,429,'RATE_LIMITED');
    const pre=token();const csrf=token();pending.set(hash(pre),{csrf,expires:clock()+10*60*1000});
    reply.header('Set-Cookie',`acb_pair=${pre}; HttpOnly; SameSite=Strict; Path=/; Max-Age=600`);
    return wrap(request,{csrf_token:csrf});
  });
  app.post<{Body:{pairing_code:string;locale:'en'|'zh-CN'}}>('/local/bootstrap',{
    schema:{body:{type:'object',additionalProperties:false,required:['pairing_code','locale'],properties:{pairing_code:{type:'string',minLength:16,maxLength:256},locale:{enum:['en','zh-CN']}}}},
  },async(request,reply)=>{
    if(clock()-started>=5*60*1000 || !pairingHash || !equal(hash(request.body.pairing_code),pairingHash))
      return fail(reply,401,'PAIRING_EXPIRED');
    const value=token();const now=clock();
    store.db.exec('BEGIN IMMEDIATE');
    try {
      store.db.prepare('INSERT INTO owner_sessions(token_hash,created_at,last_seen_at) VALUES (?,?,?)').run(hash(value),now,now);
      store.db.prepare('UPDATE local_identity SET locale=? WHERE singleton=1').run(request.body.locale);
      store.db.exec('COMMIT');
    } catch(error) {store.db.exec('ROLLBACK');throw error;}
    pairingHash='';pending.delete(hash(cookie(request,'acb_pair')));
    reply.header('Set-Cookie',[
      `${ownerCookieName}=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${30*24*60*60}`,
      'acb_pair=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0',
    ]);
    return reply.code(201).send(wrap(request,{authenticated:true,csrf_token:hash(value+':csrf'),owner_id:store.identity.owner_id,expires_at:new Date(now+30*DAY).toISOString()}));
  });
  app.post('/auth/logout',async(request,reply)=>{
    store.db.prepare('UPDATE owner_sessions SET revoked=1 WHERE token_hash=?').run(hash(ownerToken(request)));
    reply.header('Set-Cookie',ownerCookieName+'=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
    return wrap(request,{accepted:true});
  });
  app.get('/local/app',async(request,reply)=>{
    const challenge=request.headers['x-local-challenge'];
    if(typeof challenge==='string'&&/^[a-f0-9]{64}$/.test(challenge))
      reply.header('X-Local-Proof',createHmac('sha256',options.pairingCode).update('native:'+challenge+':'+store.identity.owner_id).digest('hex'));
    const data=localAppInfo(store,options.nativeBackup===true,{installation:options.installation??'development',native:!!options.native,nativeDirectoryPicker:typeof options.native?.pickDirectory==='function'});reply.header('ETag',data.etag);
    if(request.headers['if-none-match']===data.etag)return reply.code(304).send();
    return wrap(request,data);
  });
  registerProjects(app,store,clock);
  registerLocalPreferences(app,store,options.nativeBackup===true,{installation:options.installation??'development',native:!!options.native,nativeDirectoryPicker:typeof options.native?.pickDirectory==='function'});
  registerBackgrounds(app,store);
  const hierarchy=registerHierarchy(app,store,clock);
  registerRetrospectives(app,store,clock,hierarchy);
  const candidates=registerCandidates(app,store,clock);
  registerRetrospectiveActions(app,store,clock,hierarchy,candidates);
  registerBoard(app,store,clock);registerActivity(app,store,clock);
  registerAttachments(app,store,clock);registerReferences(app,store,clock);registerSpecs(app,store,clock);
  registerInstructions(app,store,clock);
  authority.register(app);registerCodexConnection(app,store,clock,authority.verifier,options.codexConnection);
  registerSessions(app,store,clock,authority.verifier);const conversations=registerConversations(app,store,clock);
  const context=registerContext(app,store,clock);registerSessionHistory(app,store,clock,context,options.nativeBridge,ownerToken);
  registerAttention(app,store,clock);
  const decisions=registerDecisions(app,store,clock,hierarchy,context);
  const tools=registerProjectTools(app,store,clock,options.native);
  registerConversationNative(app,store,clock,hierarchy,context,conversations,decisions,options.native,tools);
  registerTicketSessions(app,store,clock);
  const execution=registerExecutions(app,store,clock,hierarchy,context,tools);
  registerLifecycle(app,store,clock,hierarchy,context,execution);
  const completions=registerCompletions(app,store,clock,hierarchy,context,execution);
  const assessment=registerTicketAssessment(app,store,clock,hierarchy,context,execution,completions);
  completions.setOnCompleted(assessment.reassess);
  registerDelivery(app,store,clock,hierarchy,context,completions,assessment.reassess);registerGitIntegration(app,store,clock,hierarchy,context,assessment.reassess);
  registerExports(app,store,clock);
  registerImports(app,store);
  },{prefix:'/api/v1'});
  return root;
}
