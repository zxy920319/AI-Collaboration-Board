import type {FastifyInstance} from 'fastify';
import {lstatSync,readFileSync,readdirSync} from 'node:fs';
import {join,extname} from 'node:path';

/** Fixed application manifest, loaded before listening; no request-controlled disk paths. */
export function registerWeb(app:FastifyInstance,directory:string,testPort?:number) {
  const files=new Map<string,{body:Buffer;type:string}>();
  const types:Record<string,string>={'.txt':'text/plain; charset=utf-8','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.ttf':'font/ttf','.woff2':'font/woff2','.woff':'font/woff','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png'};
  function collect(path:string,prefix='') {
    for(const entry of readdirSync(path,{withFileTypes:true})) {
      const disk=join(path,entry.name);if(lstatSync(disk).isSymbolicLink()) throw new Error('UNSAFE_WEB_ASSET');
      const key=prefix+'/'+entry.name;
      if(entry.isDirectory()) {if(key==='/assets'||key.startsWith('/assets/')) collect(disk,key);}
      else if(types[extname(entry.name)]&&(prefix.startsWith('/assets')||['/settings.js','/assessment-actions.js','/assessment.js','/ticket-sessions.js','/native-client.js','/index.html','/accessibility.js','/app.js','/backgrounds.js','/background-model.js','/recovery.js','/recovery-model.js','/backup.js','/locale.js','/locales.js','/locale-model.js','/locale-controller.js','/locale-ui.js','/api.js','/drafts.js','/hierarchy.js','/card-editor.js','/references.js','/candidates.js','/retrospectives.js','/reference-model.js','/document-model.js','/document-pages.js','/agent-protocol.txt','/attention.js','/attention-model.js','/board-scope.js','/board-loading.js','/board-view.js','/specs.js','/identities.js','/context.js','/tools.js','/tool-sync-recovery.js','/executions.js','/lifecycle.js','/polling.js','/activity.js','/conversation-model.js','/conversations.js','/decisions.js','/completions.js','/delivery.js','/branching.js','/styles.css','/live.css'].includes(key)))
        files.set(key,{body:readFileSync(disk),type:types[extname(entry.name)]!});
    }
  }
  collect(directory);
  if(!files.has('/index.html')) throw new Error('WEB_BUILD_MISSING');
  const csp="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";
  const serve=(url:string)=>{
    if(url==='/docs/agent-protocol')return files.get('/agent-protocol.txt');
    const key=url==='/'||/^\/projects\/[0-9a-f-]{36}(?:\/tickets\/[0-9a-f-]{36})?$/.test(url)?'/index.html':url;
    return files.get(key);
  };
  app.get('/*',async(request,reply)=>{
    const port=request.raw.socket.localPort??testPort;const host=`127.0.0.1:${port}`;
    reply.header('Cache-Control','no-store').header('X-Content-Type-Options','nosniff').header('Content-Security-Policy',csp).header('Referrer-Policy','no-referrer');
    if(!['127.0.0.1','::ffff:127.0.0.1'].includes(request.ip)||request.headers.host!==host||(request.headers.origin&&request.headers.origin!==`http://${host}`))
      return reply.code(403).send('Forbidden');
    const file=serve(request.url.split('?')[0]!);
    if(!file) return reply.code(404).send('Not found');
    return reply.type(file.type).send(file.body);
  });
}
