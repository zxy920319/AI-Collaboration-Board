import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm,readdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {migrate,migrations} from '../src/local/store.ts';
import {registerMutationFunctions} from '../src/local/mutation-audit.ts';
import {secureDataDirectory} from '../src/local/secrets.ts';
import {prepareStartupUpgrade} from '../src/local/upgrade.ts';

export const pointKey='owned original private upgrade point key';
export async function upgradePointFixture(t:any,version=26){
 const root=await mkdtemp(join(tmpdir(),'acb-owned-upgrade-points-'));secureDataDirectory(root);
 t.after(async()=>{assert.equal(dirname(resolve(root)),resolve(tmpdir()));assert.match(root,/acb-owned-upgrade-points-/);await rm(root,{recursive:true,force:true});});
 const file=join(root,'board.sqlite'),owner=randomUUID(),workspace=randomUUID(),project=randomUUID(),db=new DatabaseSync(file);registerMutationFunctions(db);migrate(db,migrations.slice(0,version));
 db.prepare('INSERT INTO local_identity(singleton,owner_id,workspace_id) VALUES(1,?,?)').run(owner,workspace);
 db.prepare('INSERT INTO owner_sessions(token_hash,created_at,last_seen_at) VALUES(?,?,?)').run('owned-old-cookie',1,1);
 db.prepare('INSERT INTO projects(id,workspace_id,key,name,description,default_ticket_type,background,created_at) VALUES(?,?,?,?,?,?,?,?)').run(project,workspace,'POINTS','Original point work','Original\r\nsource','general',JSON.stringify({kind:'solid',asset_id:null,color:'#f5f2eb',shade_percent:0,photographer:null,source_url:null}),'2026-12-06T00:00:00.000Z');db.close();
 const drafts=JSON.stringify({owner,drafts:{'acb:draft:v1:conversation':JSON.stringify({values:{text:'Current native draft'},pending:null,uncertain:false})}});await writeFile(join(root,'drafts.json'),drafts);
 const options={assertOriginalSecrets:()=>{},backupKey:()=>pointKey};
 async function point(){
  const folder=join(root,'upgrade-points');const before:string[]=await readdir(folder).catch(()=>[]);
  await assert.rejects(prepareStartupUpgrade(root,{...options,beforeMigrate:()=>{throw Error('OWNED_POINT_FAILURE');}}),/OWNED_POINT_FAILURE/);
  const name=(await readdir(folder)).find(n=>n.endsWith('.json')&&!before.includes(n))!;assert.ok(name);
  const id=name.slice('upgrade-'.length,-'.json'.length),metadata=JSON.parse(await readFile(join(folder,name),'utf8'));
  return {id,metadata,file:join(root,metadata.file),report:join(folder,name)};
 }
 return {root,file,owner,workspace,project,drafts,options,point};
}
