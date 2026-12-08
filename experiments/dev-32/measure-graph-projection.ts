import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {configureSqliteReads} from '../../apps/api/src/local/store.ts';
import {validateBackupGraph as after} from '../../apps/api/src/local/backup-graph.ts';
import {validateBackupGraph as before} from '../../tmp/backup-graph-before-streamed-projection.ts';
const evidence=resolve('experiments/dev-32/evidence/independent-closeout'),fixture=JSON.parse(await readFile(join(evidence,'cold-fixture.json'),'utf8'));assert.ok(resolve(fixture.root).startsWith(resolve('tmp/activity-scale-')));assert.equal(resolve(fixture.dataDirectory),join(resolve(fixture.root),'data'));
const db=new DatabaseSync(join(fixture.dataDirectory,'board.sqlite'),{readOnly:true}),samples:any[]=[];
try{configureSqliteReads(db);before(db);after(db);for(let n=0;n<3;n++)for(const [kind,run]of n%2?[['after',after],['before',before]] as const:[['before',before],['after',after]] as const){const started=performance.now();run(db);samples.push({kind,milliseconds:performance.now()-started});}const report={date:'2026-12-07',node:process.version,sqlite:db.prepare('SELECT sqlite_version() version').get()!.version,fixture:fixture.fixture,same_connection:true,scope:'matched validation-only host samples; not whole startup or reference VM acceptance',samples};await writeFile(join(evidence,'streamed-graph-comparison.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));}finally{db.close();}
