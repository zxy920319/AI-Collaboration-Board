import {randomBytes,createHash} from 'node:crypto';
import type {FastifyInstance} from 'fastify';
import type {Store} from './store.ts';
import {reject} from './commands.ts';
const hash=(v:string)=>createHash('sha256').update(v).digest('hex');
export function registerBrowserSession(app:FastifyInstance,store:Store,clock:()=>number,cookieName:string,enabled:boolean){
 app.get<{Querystring:{return_to?:string}}>('/local/browser-session',async(request,reply)=>{
  if(!enabled)return reject(reply,403,'CAPABILITY_UNAVAILABLE');const h=request.headers;
  if(!['none','same-origin'].includes(String(h['sec-fetch-site']))||h['sec-fetch-mode']!=='navigate'||h['sec-fetch-dest']!=='document')return reject(reply,403,'INVALID_ORIGIN');
  const target=request.query.return_to??'/';if(!/^\/(?:projects\/[a-f0-9-]{36}(?:\/tickets\/[a-f0-9-]{36})?)?(?:\?[^\r\n]*)?$/.test(target)||target.includes('\\'))return reject(reply,400,'INVALID_RETURN_PATH');
  const value=randomBytes(32).toString('hex'),now=clock();store.db.prepare('INSERT INTO owner_sessions(token_hash,created_at,last_seen_at) VALUES (?,?,?)').run(hash(value),now,now);
  reply.header('Set-Cookie',cookieName+'='+value+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000').header('Referrer-Policy','no-referrer');return reply.redirect(target);
 });
}
