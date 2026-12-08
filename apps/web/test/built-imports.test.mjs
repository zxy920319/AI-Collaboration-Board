import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
test('built workbench entry contains every reachable local static module',async()=>{
 const pending=[new URL('../dist/app.js',import.meta.url)],seen=new Set();
 while(pending.length){const file=pending.pop();if(seen.has(file.href))continue;seen.add(file.href);let source;try{source=await readFile(file,'utf8');}catch(error){assert.fail('Missing built workbench module '+file.pathname+' ('+error.code+')');}
  for(const match of source.matchAll(/(?:import|export)\s+(?:[^;'"]*?\s+from\s*)?['"](\.[^'"]+)['"]/g))pending.push(new URL(match[1],file));
 }
 assert.ok(seen.size>20,'The actual workbench dependency graph was traversed');
});
