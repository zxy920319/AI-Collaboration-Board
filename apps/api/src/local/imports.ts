import type {FastifyInstance} from 'fastify';
import type {Store} from './store.ts';
import {command,CommandError,reject} from './commands.ts';
import {applyImport} from './import-apply.ts';
import {logicalRequestMaximumBytes} from './recovery-limits.ts';
import {checkAuthority} from './authority-check.ts';
import {agentActor} from './agents.ts';
import {validateImportBundle,importTargetEmpty,type ImportBundle} from './import-validate.ts';
const keyPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
export function registerImports(app:FastifyInstance,store:Store){
 app.post<{Body:{preview_hash:string;import_bundle:ImportBundle}}>('/workspace/import/apply',{bodyLimit:logicalRequestMaximumBytes,schema:{body:{$ref:'ImportApplyRequest#'},response:{200:{$ref:'ImportAppliedResponse#'}}}},async(request,reply)=>{
  try{
   checkAuthority(request);if(agentActor(request))throw new CommandError(403,'FORBIDDEN');
   const prepared=await validateImportBundle(request.body.import_bundle);checkAuthority(request);
   return command(store,request,reply,200,()=>applyImport(store,prepared,request.body.preview_hash));
  }catch(error){if(error instanceof CommandError)return reject(reply,error.status,error.message,error.details);return reject(reply,503,'RECOVERY_WRITE_FAILED');}
 });
 app.post<{Body:ImportBundle}>('/workspace/import/preview',{bodyLimit:logicalRequestMaximumBytes,schema:{body:{$ref:'ImportPreviewRequest#'},response:{200:{$ref:'ImportPreviewResponse#'}}}},async(request,reply)=>{
  try{
   checkAuthority(request);if(agentActor(request))throw new CommandError(403,'FORBIDDEN');const key=request.headers['idempotency-key'];if(!key)throw new CommandError(428,'PRECONDITION_REQUIRED');if(typeof key!=='string'||!keyPattern.test(key))throw new CommandError(400,'VALIDATION_FAILED');
   const prepared=await validateImportBundle(request.body);checkAuthority(request);
   return {data:{preview_hash:prepared.hash,schema_version:2,object_count:prepared.objectCount,warnings:['恢复会停用会话与活跃执行，保留历史作者；不会自动发送或重放任何 AI 请求。','仅恢复到空工作空间；完整图片已在本机解码核对。'],can_apply:importTargetEmpty(store)},meta:{request_id:request.id}};
  }catch(error){if(error instanceof CommandError)return reject(reply,error.status,error.message,error.details);throw error;}
 });
}
