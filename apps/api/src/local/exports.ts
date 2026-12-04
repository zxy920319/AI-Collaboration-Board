import type {FastifyInstance} from 'fastify';
import type {Store} from './store.ts';
import {exportSchemas} from './export-schema.ts';
import {readExportSnapshot,validateExportImages,exportBundle} from './export-read.ts';
import {projectMarkdown} from './export-project.ts';
import {CommandError,reject} from './commands.ts';
import {contentHash} from './canonical.ts';
import {checkAuthority} from './authority-check.ts';
import {agentActor} from './agents.ts';
import {ifNoneMatch} from './conditional.ts';
export function registerExports(app:FastifyInstance,store:Store,clock:()=>number){
 for(const [name,schema]of Object.entries(exportSchemas))if(!app.getSchema(name))app.addSchema({...schema,$id:name});
 const times=new Map<string,string>(),bundleSchema={$ref:'ExportBundle#'};
 const params={type:'object',additionalProperties:false,required:['id'],properties:{id:{type:'string',format:'uuid'}}};
 const query={type:'object',additionalProperties:false,properties:{format:{enum:['json','markdown']}}};
 for(const path of ['/workspace/export','/projects/:id/export'])app.get<{Params:{id?:string};Querystring:{format?:'json'|'markdown'}}>(path,{schema:{...(path.includes(':id')?{params,querystring:query}:{querystring:{type:'object',additionalProperties:false,properties:{}}})}},async(request,reply)=>{
  try{
   checkAuthority(request);if(agentActor(request))throw new CommandError(403,'FORBIDDEN');
   const snapshot=readExportSnapshot(store,request.params.id);await validateExportImages(snapshot.images);checkAuthority(request);
   const hash=contentHash(snapshot.payload);let exportedAt=times.get(hash);if(!exportedAt){exportedAt=new Date(clock()).toISOString();times.set(hash,exportedAt);while(times.size>32)times.delete(times.keys().next().value!);}
   const bundle=exportBundle(snapshot.payload,exportedAt),validate=request.compileValidationSchema(bundleSchema);
   if(!validate(bundle)){const error=(validate as any).errors?.[0],property=error?.params?.additionalProperty;throw new CommandError(422,'VALIDATION_FAILED',{field:('export'+(error?.instancePath??'')+(property?'/'+String(property).replace(/[^a-z0-9_]/gi,'?'):'' )).slice(0,200),reason:String(error?.message??'invalid').slice(0,200)});}
   const markdown=request.query.format==='markdown',etag='"export-'+contentHash(markdown?projectMarkdown(snapshot.payload):bundle)+'"';reply.header('ETag',etag);
   if(ifNoneMatch(request.headers['if-none-match'],etag))return reply.code(304).send();
   if(markdown)return reply.header('Content-Disposition',`attachment; filename="project-${request.params.id}.md"`).type('text/markdown; charset=utf-8').send(projectMarkdown(snapshot.payload));
   return {data:bundle,meta:{request_id:request.id}};
  }catch(error){if(error instanceof CommandError)return reject(reply,error.status,error.message,error.details);throw error;}
 });
}
