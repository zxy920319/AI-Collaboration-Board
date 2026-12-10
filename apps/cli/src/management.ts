import {existsSync, readFileSync, renameSync, unlinkSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import type {ProfileAccess} from './profile.ts';
import {profilePrincipal} from './profile.ts';
import {request, ProtocolError} from './protocol.ts';

type Operation = {method:'GET'|'POST'|'PATCH'; path:string; readback?:string; scope:string; version?:boolean};
const operations:Record<string,Operation> = {
  'project.list': {method:'GET',path:'/projects',scope:'read'},
  'project.get': {method:'GET',path:'/projects/:project',scope:'read'},
  'project.create': {method:'POST',path:'/projects',readback:'/projects/:result',scope:'project:create'},
  'project.update': {method:'PATCH',path:'/projects/:project',readback:'/projects/:project',scope:'plan:write',version:true},
  'node.list': {method:'GET',path:'/projects/:project/nodes',scope:'read'},
  'node.get': {method:'GET',path:'/nodes/:id',scope:'read'},
  'node.create': {method:'POST',path:'/projects/:project/nodes',readback:'/nodes/:result',scope:'plan:write'},
  'node.update': {method:'PATCH',path:'/nodes/:id',readback:'/nodes/:id',scope:'plan:write',version:true},
  'ticket.list': {method:'GET',path:'/projects/:project/tickets',scope:'read'},
  'ticket.get': {method:'GET',path:'/tickets/:id',scope:'read'},
  'ticket.children': {method:'GET',path:'/tickets/:id/children',scope:'read'},
  'ticket.create': {method:'POST',path:'/projects/:project/tickets',readback:'/tickets/:result',scope:'plan:write'},
  'ticket.update': {method:'PATCH',path:'/tickets/:id',readback:'/tickets/:id',scope:'plan:write',version:true},
  'ticket.transition': {method:'POST',path:'/tickets/:id/transition',readback:'/tickets/:id',scope:'plan:write',version:true},
  'ticket.order': {method:'GET',path:'/projects/:project/ticket-order',scope:'read'},
  'ticket.reorder': {method:'POST',path:'/projects/:project/ticket-order',readback:'/projects/:project/ticket-order',scope:'plan:write',version:true},
  'instruction.get': {method:'GET',path:'/projects/:project/instruction',scope:'read'},
  'instruction.update': {method:'PATCH',path:'/projects/:project/instruction',readback:'/projects/:project/instruction',scope:'plan:write',version:true},
  'instruction.publish': {method:'POST',path:'/projects/:project/instruction/publish',readback:'/projects/:project/instruction/revisions/:revision',scope:'instruction:publish',version:true},
  'instruction.revision': {method:'GET',path:'/projects/:project/instruction/revisions/:revision',scope:'read'},
  'spec.list': {method:'GET',path:'/projects/:project/specs',scope:'read'},
  'spec.get': {method:'GET',path:'/specs/:id',scope:'read'},
  'spec.source': {method:'GET',path:'/specs/:id/source',scope:'plan:write'},
  'spec.create': {method:'POST',path:'/projects/:project/specs',readback:'/specs/:result',scope:'plan:write'},
  'spec.import': {method:'POST',path:'/projects/:project/specs/import',readback:'/specs/:result',scope:'plan:write'},
  'spec.update': {method:'PATCH',path:'/specs/:id',readback:'/specs/:id',scope:'plan:write',version:true},
  'spec.publish': {method:'POST',path:'/specs/:id/publish',readback:'/specs/:id/revisions/:revision',scope:'plan:write',version:true},
  'spec.revision': {method:'GET',path:'/specs/:id/revisions/:revision',scope:'read'},
  'reference.list': {method:'GET',path:'/projects/:project/references',scope:'read'},
  'reference.get': {method:'GET',path:'/references/:id',scope:'read'},
  'reference.create': {method:'POST',path:'/projects/:project/references',readback:'/references/:result',scope:'plan:write'},
  'reference.update': {method:'PATCH',path:'/references/:id',readback:'/references/:id',scope:'plan:write',version:true},
  'reference.check': {method:'POST',path:'/references/:id/check-source',readback:'/references/:id',scope:'plan:write',version:true},
  'retrospective.list': {method:'GET',path:'/projects/:project/retrospectives',scope:'read'},
  'retrospective.get': {method:'GET',path:'/retrospectives/:id',scope:'read'},
  'retrospective.revisions': {method:'GET',path:'/retrospectives/:id/revisions',scope:'read'},
  'retrospective.create': {method:'POST',path:'/projects/:project/retrospectives',readback:'/retrospectives/:result',scope:'plan:write'},
  'retrospective.update': {method:'PATCH',path:'/retrospectives/:id',readback:'/retrospectives/:id',scope:'plan:write',version:true},
  'retrospective.action': {method:'POST',path:'/retrospectives/:id/actions',readback:'/tickets/:result',scope:'plan:write',version:true},
  'candidate.list': {method:'GET',path:'/projects/:project/knowledge-candidates',scope:'read'},
  'candidate.get': {method:'GET',path:'/knowledge-candidates/:id',scope:'read'},
  'candidate.revisions': {method:'GET',path:'/knowledge-candidates/:id/revisions',scope:'read'},
  'candidate.result': {method:'GET',path:'/knowledge-candidates/:id/action-result',scope:'read'},
  'candidate.create': {method:'POST',path:'/projects/:project/knowledge-candidates',readback:'/knowledge-candidates/:result',scope:'plan:write'},
  'candidate.review': {method:'POST',path:'/knowledge-candidates/:id/review',readback:'/knowledge-candidates/:id',scope:'review:write',version:true},
  'candidate.implementation': {method:'POST',path:'/knowledge-candidates/:id/implementation',readback:'/knowledge-candidates/:id',scope:'review:write',version:true},
  'tools.get': {method:'GET',path:'/projects/:project/tools',scope:'read'},
  'tools.update': {method:'PATCH',path:'/projects/:project/tools',readback:'/projects/:project/tools',scope:'plan:write',version:true},
  'activity.list': {method:'GET',path:'/projects/:project/activity',scope:'read'},
  'progress.get': {method:'GET',path:'/projects/:project/progress',scope:'read'},
};

type Input = {operation:string;id?:string;revision?:number;body?:Record<string,unknown>;query?:Record<string,string>;etag?:string;reason?:string};
type Pending = {input:Input;project:string;key:string;deliveryUnknown?:boolean;result?:any};
type State = {principal:string;pending?:Pending};
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
function statePath(access:ProfileAccess){return join(access.directory,'management.dpapi');}
function load(access:ProfileAccess):State {
  if(!existsSync(statePath(access)))return {principal:profilePrincipal(access.identity)};
  const state=JSON.parse(access.crypt(readFileSync(statePath(access)),true).toString('utf8')) as State;
  if(state.principal!==profilePrincipal(access.identity))throw Error('PROFILE_IDENTITY_CHANGED');
  return state;
}
function save(access:ProfileAccess,state:State){
  const target=statePath(access),temporary=target+'.'+randomUUID()+'.tmp';
  writeFileSync(temporary,access.crypt(Buffer.from(JSON.stringify(state)),false),{flag:'wx',mode:0o600});
  try {renameSync(temporary,target);}finally{if(existsSync(temporary))unlinkSync(temporary);}
}
export function managementPending(access:ProfileAccess){return !!load(access).pending;}
function route(template:string,project:string,input:Input,result?:any){
  return template.replace(/:(project|id|result|revision)\b/g,(_match,name:string)=>{
    const value=name==='project'?project:name==='result'?result?.id:name==='revision'?(result?.revision??input.revision):input.id;
    if(name==='revision'){if(!Number.isSafeInteger(value)||value<1)throw Error('REVISION_REQUIRED');}
    else if(typeof value!=='string'||!uuid.test(value))throw Error('OBJECT_UUID_REQUIRED');
    return String(value);
  });
}
function queryString(query:Record<string,string>={}){
  if(!query||typeof query!=='object'||Array.isArray(query)||Object.values(query).some(value=>typeof value!=='string'))throw Error('INVALID_QUERY');
  const encoded=new URLSearchParams(query).toString();return encoded?'?'+encoded:'';
}
function validate(input:Input){
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['operation','id','revision','body','query','etag','reason'].includes(k)))throw Error('INVALID_INPUT');
  const operation=Object.hasOwn(operations,input.operation)?operations[input.operation]:undefined;if(!operation)throw Error('UNKNOWN_MANAGEMENT_OPERATION');
  if(operation.method==='GET'){
    if(input.body!==undefined||input.etag!==undefined)throw Error('INVALID_INPUT');
  } else {
    if(!input.body||typeof input.body!=='object'||Array.isArray(input.body))throw Error('INPUT_BODY_REQUIRED');
    if(typeof input.reason!=='string'||!input.reason.trim())throw Error('PLANNING_REASON_REQUIRED');
    if(operation.version&&(typeof input.etag!=='string'||!input.etag.trim()))throw Error('OBJECT_ETAG_REQUIRED');
    if(input.query!==undefined)throw Error('INVALID_INPUT');
  }
  return operation;
}
export async function runManagement(access:ProfileAccess,project:string,args:string[]):Promise<unknown>{
  if(project!==access.identity.project.id)throw Error('PROJECT_IDENTITY_MISMATCH');
  if(args.length===1&&args[0]==='--capabilities')return Object.entries(operations).map(([operation,value])=>({operation,method:value.method,scope:value.scope,authorized:(value.scope==='project:create'?access.identity.workspace_scopes??[]:access.identity.scopes).includes(value.scope),requires_etag:!!value.version}));
  const state=load(access);
  if(args.length===1&&args[0]==='--retry'){
    if(!state.pending)throw Error('NO_PENDING_OPERATION');
    return send(state.pending);
  }
  if(args.length!==2||args[0]!=='--from-file')throw Error('INPUT_FILE_REQUIRED');
  const input=JSON.parse(readFileSync(args[1]!,'utf8')) as Input,operation=validate(input);
  const path=route(operation.path,project,input);
  if(operation.method==='GET')return request(access,'GET',path+queryString(input.query),undefined,undefined,undefined,{envelope:true});
  if(state.pending)throw Error('PENDING_MANAGEMENT_REQUIRES_RETRY');
  if(access.offline)throw Error('BRIDGE_NOT_RUNNING');
  state.pending={project,input,key:randomUUID()};save(access,state);
  return send(state.pending);

  async function send(pending:Pending){
    if(pending.project!==project)throw Error('PROJECT_IDENTITY_MISMATCH');
    const operation=validate(pending.input),input=pending.input;
    if(pending.result===undefined){
      const alreadyUncertain=!!pending.deliveryUnknown;
      pending.deliveryUnknown=true;
      save(access,state);
      try {
        pending.result=await request(access,operation.method,route(operation.path,project,input),input.body,input.etag,pending.key,{planningReason:input.reason!});
        save(access,state);
      }catch(error){
        if(error instanceof ProtocolError&&(error.message==='DELIVERY_UNKNOWN'||error.status>=500||error.status===408)){
          pending.deliveryUnknown=true;
          save(access,state);
        }
        if(!alreadyUncertain&&error instanceof ProtocolError&&error.message!=='DELIVERY_UNKNOWN'&&error.status>=400&&error.status<500&&![408,429].includes(error.status)){
          delete state.pending;save(access,state);
        }
        throw error;
      }
    }
    let path=route(operation.readback!,project,input,pending.result);
    if(input.operation==='ticket.reorder'){
      const {ordered_ids:_,...scope}=input.body!;
      path+=queryString(Object.fromEntries(Object.entries(scope).filter(([,v])=>v!==null).map(([k,v])=>[k,String(v)])));
    }
    const readback=await request(access,'GET',path);
    const expected=pending.result;
    if((readback.id??readback.project_id)!==(expected.id??expected.project_id))throw Error('READBACK_OBJECT_MISMATCH');
    const sameVersion = readback.etag && expected.etag
      ? readback.etag===expected.etag
      : readback.sha256 && readback.sha256===expected.sha256;
    // A successful original response proves delivery. Another writer may already
    // have advanced this object. Return that observation without replaying a write.
    const readbackMatches=!!sameVersion;
    delete state.pending;save(access,state);
    return {delivery_confirmed:true,readback_matches:readbackMatches,result:expected,readback};
  }
}
