import type {ProfileAccess} from './profile.ts';

export class ProtocolError extends Error {
  status:number;
  requestId:string|null;
  constructor(code:string,status:number,requestId:string|null=null) {
    super(code);this.status=status;this.requestId=requestId;
  }
}

type Transport = {fetch?:typeof fetch;sleep?:(milliseconds:number)=>Promise<void>;planningReason?:string;expectedContext?:string;envelope?:boolean;clientReportedAt?:string};
export async function request(access:Pick<ProfileAccess,'credential'|'origin'>,method:string,path:string,body?:object,etag?:string,key?:string,transport:Transport={}):Promise<any> {
  const headers:Record<string,string>={authorization:'Bearer '+access.credential,origin:access.origin.origin};
  if(body){headers['content-type']='application/json';headers['idempotency-key']=key!;}
  if(transport.clientReportedAt)headers['x-client-reported-at']=transport.clientReportedAt;
  if(etag)headers['if-match']=etag;if(transport.expectedContext)headers['x-expected-context']=transport.expectedContext;
  if(transport.planningReason)headers['x-planning-reason']=encodeURIComponent(transport.planningReason);
  for(let attempt=0;attempt<2;attempt++) {
    let response:Response;
    try {
      response=await (transport.fetch??fetch)(new URL('/api/v1'+path,access.origin),{method,headers,...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(15000)});
    } catch {throw new ProtocolError('DELIVERY_UNKNOWN',0);}
    if(response.status===429&&attempt===0) {
      const retry=response.headers.get('retry-after');
      const seconds=Number(retry);
      const delay=retry&&Number.isFinite(seconds)&&seconds>=0?seconds*1000:60000;
      await response.body?.cancel();
      await (transport.sleep??(ms=>new Promise(resolve=>setTimeout(resolve,ms))))(delay);
      continue;
    }
    let result:{data:unknown;error?:{code:string};meta?:{request_id:string}};
    try {result=await response.json() as typeof result;}
    catch {throw new ProtocolError('DELIVERY_UNKNOWN',response.status);}
    if(!response.ok)throw new ProtocolError(result.error?.code??'REQUEST_FAILED',response.status,result.meta?.request_id??null);
    return transport.envelope?result:result.data;
  }
  throw new ProtocolError('RATE_LIMITED',429);
}
