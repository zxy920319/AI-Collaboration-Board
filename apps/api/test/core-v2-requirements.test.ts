import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {localFixture} from './local-fixture.ts';

const f = JSON.parse(readFileSync(new URL('../../../api/compat/versioned-requirements.json', import.meta.url), 'utf8'));

test('legacy instructions and specs publish immutable revisions with retained import source', async t => {
  const local = await localFixture(t);
  const write = async (method: 'POST'|'PATCH', path: string, input: object, status: number, tag?: string) => {
    const response = await local.write(method,path,input,tag);
    assert.equal(response.statusCode,status,response.body);
    return {...response.json().data,etag:response.headers.etag};
  };
  const read = async (path: string) => (await local.read(path)).json().data;
  const project = await write('POST','/projects',{key:'REQ',name:'Requirements fixture',default_ticket_type:'general'},201);
  const root = '/projects/'+project.id;
  const source = await write('POST',root+'/references',{
    title:'Source',kind:'url',attachment_id:null,locator:f.originalSource,provenance:'Owner source',access_condition:'Public',language:'en',ticket_ids:[],spec_ids:[]
  },201);
  const spec = await write('POST',root+'/specs/import',{title:f.originalTitle,body:f.originalBody,source_reference_id:source.id,language:'en'},201);
  const path = '/specs/'+spec.id;
  const first = await write('POST',path+'/publish',{change_note:'Initial requirements'},200,spec.etag);
  assert.equal(first.revision,1);
  assert.equal(first.body,f.normalizedBody);
  assert.equal(first.sha256,createHash('sha256').update(f.normalizedBody).digest('hex'));
  await write('PATCH','/references/'+source.id,{locator:f.updatedSource},200,source.etag);
  const draft = await write('PATCH',path,{title:f.secondTitle,body:f.secondBody},200,first.etag);
  assert.equal((await read(path)).published_revision,1);
  const second = await write('POST',path+'/publish',{change_note:'Update requirements'},200,draft.etag);
  assert.equal(second.revision,2);
  assert.equal(second.body,f.secondBody);
  assert.equal((await read(path+'/revisions/1')).body,f.normalizedBody);
  assert.equal((await read(path+'/source')).source_reference.locator,f.originalSource);
  const instructionPath = root+'/instruction';
  const i0 = await read(instructionPath);
  const i1 = await write('PATCH',instructionPath,{body:f.originalBody},200,i0.etag);
  const i2 = await write('POST',instructionPath+'/publish',{change_note:'Initial instructions'},200,i1.etag);
  const i3 = await write('PATCH',instructionPath,{body:f.secondBody},200,i2.etag);
  const i4 = await write('POST',instructionPath+'/publish',{change_note:'Update instructions'},200,i3.etag);
  assert.equal(i4.revision,2);
  assert.equal((await read(instructionPath+'/revisions/1')).body,f.normalizedBody);
});
