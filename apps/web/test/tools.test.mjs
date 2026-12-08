import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createToolsUI} from '../src/tools.js';
test('tool view rejects a manifest/readiness revision race rather than labelling old requirements ready',async()=>{
 const previous=globalThis.document;globalThis.document={addEventListener(){}};
 try{const api={async read(path){if(path.endsWith('/tools'))return {data:{revision:1,entries:[]}};if(path.includes('sync-grants')||path.includes('tool-sync-intents'))return {data:[],page:{next_cursor:null}};return {data:{manifest_revision:2,required_ready:true,items:[]}};}};const surface={addEventListener(){}};const ui=createToolsUI({api,dialog:surface,formContent:surface});await assert.rejects(ui.read({id:'project'},[{id:'session'}]),e=>e.code==='CONTEXT_STALE');}finally{globalThis.document=previous;}
});
