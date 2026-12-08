import {readFileSync,writeFileSync,renameSync,existsSync,unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {profilePrincipal,type ProfileAccess} from './profile.ts';
import {request,ProtocolError} from './protocol.ts';

type TicketState={etag:string;epoch:number;snapshot:string;execution?:string};
type Pending={ticketId:string;command:string;path:string;body:Record<string,unknown>;etag?:string;key:string};
type State={principal:string;tickets:Record<string,TicketState>;pending?:Pending};

export function loadState(access:ProfileAccess):State {
  const principal=profilePrincipal(access.identity);
  const file=join(access.directory,'state.dpapi');
  if(!existsSync(file))return {principal,tickets:{}};
  const state=JSON.parse(access.crypt(readFileSync(file),true).toString('utf8')) as State;
  if(state.principal===createHash('sha256').update(access.credential).digest('hex')) {state.principal=principal;saveState(access,state);}
  return state.principal===principal?state:{principal,tickets:{}};
}
export function saveState(access:ProfileAccess,state:State):void {
  const file=join(access.directory,'state.dpapi'),temporary=join(access.directory,randomUUID()+'.tmp');
  writeFileSync(temporary,access.crypt(Buffer.from(JSON.stringify(state)),false),{flag:'wx',mode:0o600});
  try {renameSync(temporary,file);} finally {if(existsSync(temporary))unlinkSync(temporary);}
}

function fileInput(args:string[]):Record<string,unknown> {
  if(args.length!==2||args[0]!=='--from-file')throw Error('INPUT_FILE_REQUIRED');
  const value=JSON.parse(readFileSync(args[1]!,'utf8')) as Record<string,unknown>;
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('INVALID_INPUT');
  return value;
}

export async function runCommand(access:ProfileAccess,argv:string[]):Promise<unknown> {
  const [command,id,...args]=argv;
  if(command!=='retry'&&(!id||!/^\b[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)))throw Error('TICKET_OR_EXECUTION_UUID_REQUIRED');
  if(!['context','claim','start','progress','complete','block','ack','resume','instruction-ack','retry'].includes(command!))throw Error('UNKNOWN_COMMAND');
  const state=loadState(access);
  async function context(ticket:string) {
    const data=await request(access,'GET','/tickets/'+ticket+'/context');
    const previous=state.tickets[ticket];
    state.tickets[ticket]={etag:data.ticket.etag,epoch:data.content.ticket.assignment_epoch,snapshot:data.snapshot_id,...(previous?.execution?{execution:previous.execution}:{})};
    saveState(access,state);return data;
  }
  async function send(pending:Pending) {
    let result;
    try {result=await request(access,'POST',pending.path,pending.body,pending.etag,pending.key);}
    catch(error) {
      if(error instanceof ProtocolError&&error.status>=400&&error.status<500&&error.status!==429&&error.status!==408) {
        delete state.pending;saveState(access,state);
        if(error.status===412)await context(pending.ticketId);
      }
      throw error;
    }
    const current=result.ticket??(pending.command==='claim'?result:null);
    const ticket=state.tickets[pending.ticketId];
    if(current&&ticket) {
      ticket.etag=current.etag;ticket.epoch=current.assignment_epoch;
      if(result.execution)ticket.execution=result.execution.id;
      if(pending.command==='complete')delete ticket.execution;
    }
    delete state.pending;saveState(access,state);return result;
  }
  if(command==='retry') {
    if(id||args.length)throw Error('INVALID_ARGUMENTS');
    if(!state.pending)throw Error('NO_PENDING_OPERATION');
    return send(state.pending);
  }
  if(command==='instruction-ack') {
    if(state.pending)throw Error('PENDING_OPERATION_REQUIRES_RETRY');
    if(args.length!==4||args[0]!=='--revision'||args[2]!=='--sha256'||!/^[1-9][0-9]*$/.test(args[1]!)||!/^[a-f0-9]{64}$/.test(args[3]!))throw Error('INVALID_ARGUMENTS');
    state.pending={ticketId:id!,command,path:'/projects/'+id+'/instruction/acks',body:{session_id:access.identity.session.id,revision:Number(args[1]),sha256:args[3]},key:randomUUID()};
    saveState(access,state);return send(state.pending);
  }
  if(command==='context') {
    if(args.length)throw Error('INVALID_ARGUMENTS');
    return context(id!);
  }
  if(state.pending)throw Error('PENDING_OPERATION_REQUIRES_RETRY');
  const executionCommand=['progress','complete','block','ack','resume'].includes(command!);
  const entry=executionCommand?Object.entries(state.tickets).find(([,ticket])=>ticket.execution===id):[id!,state.tickets[id!]] as const;
  if(!entry?.[1])throw Error('CONTEXT_REQUIRED');
  const ticketId=entry[0],ticket=entry[1];
  let body:Record<string,unknown>;
  if(command==='claim') {
    if(args.length)throw Error('INVALID_ARGUMENTS');
    body={session_id:access.identity.session.id,snapshot_id:ticket.snapshot,expected_assignment_epoch:ticket.epoch};
  } else if(command==='start') {
    let report:Record<string,unknown>;
    if(args[0]==='--from-file')report=fileInput(args);
    else {
      if(args.length!==6||args[0]!=='--host'||args[2]!=='--workspace'||args[4]!=='--checks')throw Error('WORKSPACE_REPORT_REQUIRED');
      report={host_label:args[1],workspace_label:args[3],checks_summary:args[5],workspace_mode:'logical'};
    }
    body={workspace_report:report,snapshot_id:ticket.snapshot,expected_assignment_epoch:ticket.epoch};
  } else if(command==='resume') {
    if(args.length)throw Error('INVALID_ARGUMENTS');
    body={snapshot_id:ticket.snapshot,expected_assignment_epoch:ticket.epoch};
  } else if(command==='ack') {
    body={workspace_report:fileInput(args),snapshot_id:ticket.snapshot,expected_assignment_epoch:ticket.epoch};
  } else {
    body=fileInput(args);
    const allowed=command==='block'?['reason','unblock_condition','next_step']:command==='progress'?['summary','next_step','evidence','client_reported_at']:['summary','acceptance_results','result','review_requested'];
    if(Object.keys(body).some(key=>!allowed.includes(key)))throw Error('INVALID_INPUT_FIELD');
    body={...body,expected_assignment_epoch:ticket.epoch,...(command==='complete'?{snapshot_id:ticket.snapshot}:{})};
  }
  const path=executionCommand?'/executions/'+id+'/'+command:'/tickets/'+id+'/'+command;
  state.pending={ticketId,command:command!,path,body,key:randomUUID(),...(command==='progress'?{}:{etag:ticket.etag})};
  saveState(access,state);
  return send(state.pending);
}
