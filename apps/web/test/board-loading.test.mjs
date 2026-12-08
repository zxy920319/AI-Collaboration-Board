import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadBoardSummaries} from '../src/board-loading.js';
const card=i=>({id:String(i),ticket_etag:'v'+i,title:'Card '+i});
test('only missing visible summaries are read in bounded batches, preserving all structural rows',async()=>{
 const cards=Array.from({length:10000},(_,i)=>card(i)),visible=cards.slice(100,220),calls=[];
 const result=await loadBoardSummaries(cards,visible,async ids=>{calls.push(ids);return ids.map(id=>({...cards[Number(id)],description_excerpt:'Actual '+id}));});
 assert.deepEqual(calls.map(c=>c.length),[100,20]);assert.equal(result.length,10000);assert.equal(result[0],cards[0]);assert.equal(result[100].description_excerpt,'Actual 100');
 await loadBoardSummaries(result,result.slice(100,220),async()=>assert.fail('Cached visible summaries must not refetch'));
});
test('mismatched or missing summary versions fail without partially replacing structural rows',async()=>{
 const cards=[card(0),card(1)];
 for(const read of [async()=>[],async()=>[{...cards[0],ticket_etag:'old',description_excerpt:'old'}],async()=>[{...cards[0],description_excerpt:'ok'},{...cards[0],description_excerpt:'duplicate'}]])await assert.rejects(loadBoardSummaries(cards,cards,read),/CONTEXT_STALE/);
 assert.equal(Object.hasOwn(cards[0],'description_excerpt'),false);
 await assert.rejects(loadBoardSummaries(cards,cards,async()=>{throw Error('offline');}),/offline/);
});


test('visible board windows clamp deep links and hydrate the same ordered scope as rendering',async()=>{
 const {boardWindowCards}=await import('../src/board-view.js');const {boardFilters}=await import('../src/board-scope.js');
 const cards=Array.from({length:250},(_,i)=>({...card(i),parent_ticket_id:null,node_id:null,state:'todo',board_column:'todo',position:i,archived:false,tags:[]}));
 const view={cards,nodes:[],parent:null,nodeId:null,filters:boardFilters('http://localhost/projects/example?page=99')};
 assert.deepEqual(boardWindowCards(view).map(c=>c.id),cards.slice(240).map(c=>c.id));
 assert.deepEqual(boardWindowCards(view,'130').map(c=>c.id),cards.slice(120,240).map(c=>c.id));
});
