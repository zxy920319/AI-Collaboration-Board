const keys=(v,names)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===names.length&&names.every(k=>Object.hasOwn(v,k));
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(v),hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v),count=v=>Number.isSafeInteger(v)&&v>=0&&v<=100000;
/** Native boundary accepts metadata only, irrespective of what the page requests. */
export function assertRecoveryDraft(raw){
 try{
  if(typeof raw!=='string'||raw.length>32768)throw Error();const s=JSON.parse(raw),o=s.operation,d=o?.descriptor,p=s.preview,r=s.report;
  if(!keys(s,['version','phase','operation','preview','report'])||s.version!==1||!['prepared','unknown','rejected','applied'].includes(s.phase)||!keys(o,['method','path','key','preview_hash','descriptor'])||o.method!=='POST'||o.path!=='/workspace/import/apply'||!uuid(o.key)||!hash(o.preview_hash)||!keys(d,['name','size','sha256','bundle_hash'])||typeof d.name!=='string'||d.name.length>255||!Number.isSafeInteger(d.size)||d.size<1||d.size>10*1024*1024-1024||!hash(d.sha256)||d.bundle_hash!==o.preview_hash)throw Error();
  if(!keys(p,['schema_version','preview_hash','object_count','warnings','can_apply'])||p.schema_version!==2||p.preview_hash!==o.preview_hash||!count(p.object_count)||typeof p.can_apply!=='boolean'||!Array.isArray(p.warnings)||p.warnings.length>20||p.warnings.some(w=>typeof w!=='string'||w.length>4000))throw Error();
  if(s.phase==='applied'?!keys(r,['schema_version','restored_objects','sessions_unbound','executions_stopped','report_id'])||r.schema_version!==2||!uuid(r.report_id)||!['restored_objects','sessions_unbound','executions_stopped'].every(k=>count(r[k])):r!==null)throw Error();
 }catch{throw Error('INVALID_DRAFT');}
}
