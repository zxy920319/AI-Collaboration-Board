import {randomUUID,createHash} from 'node:crypto';
import type {FastifyInstance,FastifyRequest} from 'fastify';
import type {Store} from './store.ts';
import {command,CommandError,reject} from './commands.ts';
import {validateImage} from './image.ts';
import {ifNoneMatch} from './conditional.ts';
const maximumBytes=10*1024*1024;
const params={type:'object',additionalProperties:false,required:['id'],properties:{id:{type:'string',format:'uuid'}}};
export function registerAttachments(app:FastifyInstance,store:Store,clock:()=>number){
 const {db,identity}=store;
 function project(id:string,write=false){const row=db.prepare('SELECT * FROM projects WHERE id=? AND workspace_id=?').get(id,identity.workspace_id);if(!row)throw new CommandError(404,'NOT_FOUND');if(write&&row.archived)throw new CommandError(409,'ARCHIVED');}
 void app.register(async upload=>{
 upload.addContentTypeParser(['image/jpeg','image/png','image/webp'],{parseAs:'buffer',bodyLimit:maximumBytes},(_request,body,done)=>done(null,body));
 upload.post<{Params:{id:string};Body:Buffer}>('/projects/:id/attachments',{bodyLimit:maximumBytes,schema:{params,response:{201:{$ref:'AttachmentResponse#'}}}},async(request,reply)=>{try{
  project(request.params.id,true);const decoded=await validateImage(request.body,String(request.headers['content-type']??'').split(';')[0]!.trim().toLowerCase());
  // Hash exact binary bytes for replay without JSON-expanding a ten-MiB Buffer.
  (request as FastifyRequest).body={media_type:decoded.media_type,sha256:decoded.sha256,byte_length:decoded.byte_length};
  return command(store,request,reply,201,()=>{project(request.params.id,true);if(Number(db.prepare('SELECT count(*) n FROM attachments WHERE project_id=?').get(request.params.id)!.n)>=1000)throw new CommandError(422,'LIMIT_EXCEEDED');const id=randomUUID(),{bytes,...metadata}=decoded,value={...metadata,id,etag:'"attachment-'+id+'-v1"',project_id:request.params.id,created_at:new Date(clock()).toISOString()};db.prepare('INSERT INTO attachments VALUES (?,?,?,?)').run(id,value.project_id,JSON.stringify(value),bytes);return value;});
 }catch(error){if(error instanceof CommandError){if(error.status===429)reply.header('Retry-After','1');return reject(reply,error.status,error.message,error.details);}throw error;}});
 });
 app.get<{Params:{id:string}}>('/attachments/:id',{schema:{params}},async(request,reply)=>{try{
  const row=db.prepare('SELECT a.* FROM attachments a JOIN projects p ON p.id=a.project_id WHERE a.id=? AND p.workspace_id=?').get(request.params.id,identity.workspace_id);if(!row)throw new CommandError(404,'NOT_FOUND');project(String(row.project_id));const metadata=JSON.parse(String(row.record)),bytes=Buffer.from(row.content as Uint8Array);if(bytes.length!==metadata.byte_length||createHash('sha256').update(bytes).digest('hex')!==metadata.sha256||!['image/jpeg','image/png','image/webp'].includes(metadata.media_type))throw new CommandError(422,'ATTACHMENT_CORRUPT');
  reply.header('ETag',metadata.etag);if(ifNoneMatch(request.headers['if-none-match'],metadata.etag))return reply.code(304).send();return reply.header('Content-Type',metadata.media_type).header('Content-Length',bytes.length).header('Cross-Origin-Resource-Policy','same-origin').send(bytes);
 }catch(error){if(error instanceof CommandError)return reject(reply,error.status,error.message,error.details);throw error;}});
}
