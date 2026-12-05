import '../../../experiments/prepare-scratch.mjs';
import type {FastifyInstance} from 'fastify';
import type {TestContext} from 'node:test';
import {randomUUID} from 'node:crypto';
import {openStore} from '../src/local/store.ts';
import {buildLocalApp,type LocalOptions} from '../src/local/app.ts';

export async function localFixture(t:TestContext,clock:()=>number=Date.now,configure?:(app:FastifyInstance)=>void,options:Partial<LocalOptions>={}) {
  const store=options.store??openStore(':memory:');const app=buildLocalApp({...options,store,pairingCode:'d'.repeat(64),testPort:3210,clock});configure?.(app);
  t.after(async()=>{await app.close();store.close();});
  const base={host:'127.0.0.1:3210',origin:'http://127.0.0.1:3210'};
  const nonce=await app.inject({url:'/api/v1/auth/csrf',headers:base});
  const auth=await app.inject({method:'POST',url:'/api/v1/local/bootstrap',headers:{...base,cookie:String(nonce.headers['set-cookie']).split(';')[0]!,'x-csrf-token':nonce.json().data.csrf_token},payload:{pairing_code:'d'.repeat(64),locale:'en'}});
  const headers={...base,cookie:String((auth.headers['set-cookie'] as string[])[0]).split(';')[0]!,'x-csrf-token':auth.json().data.csrf_token};
  return {store,app,headers,
    read:(path:string)=>app.inject({url:'/api/v1'+path,headers}),
    write:(method:'POST'|'PATCH',path:string,body:object,etag?:string,key=randomUUID())=>app.inject({method,url:'/api/v1'+path,headers:{...headers,'idempotency-key':key,...(etag?{'if-match':etag}:{})},payload:body}),
  };
}
