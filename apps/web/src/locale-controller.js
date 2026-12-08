import {setLocale} from './locale.js';
import {validLocalApp} from './locale-model.js';
/** Owns preference commands only; it never receives or sends any business draft operation. */
export function createLocaleController({api,flushDrafts=async()=>{},onChanged=()=>{},onState=()=>{}}){
 let current=null,operation=null,busy=false,observation=0,latestRead=null;
 function accept(data){if(!validLocalApp(data))throw Error('INVALID_LOCAL_APP');current=structuredClone(data);setLocale(data.locale);onChanged(structuredClone(data));return structuredClone(data);}
 function load(){const version=++observation;const task=(async()=>{const result=await api.read('/local/app');if(version!==observation)return current?structuredClone(current):latestRead;return accept(result.data);})();latestRead=task;return task;}
 async function send(){const original=operation;observation++;try{const result=await api.send(original);observation++;if(!validLocalApp(result.data))throw Error('INVALID_LOCAL_APP');operation=null;if(!result.meta?.replayed)accept(result.data);return await load();}catch(error){if(operation&&error.mutationResponse&&error.status>=400&&error.status<500&&error.status!==401){operation=null;await load().catch(()=>{});}throw error;}}
 return {
  load,pending:()=>operation?structuredClone(operation):null,busy:()=>busy,current:()=>current?structuredClone(current):null,
  async choose(locale){if(!['en','zh-CN'].includes(locale))throw Error('UNSUPPORTED_LOCALE');if(busy)throw Error('LOCALE_BUSY');if(operation)throw Error('LOCALE_RECONCILIATION_REQUIRED');busy=true;onState();try{await flushDrafts();if(!current)await load();if(current.locale===locale)return structuredClone(current);operation={method:'PATCH',path:'/local/preferences',key:crypto.randomUUID(),etag:current.etag,body:JSON.stringify({locale})};return await send();}finally{busy=false;onState();}},
  async reconcile(){if(busy)throw Error('LOCALE_BUSY');busy=true;onState();try{await flushDrafts();return operation?await send():await load();}finally{busy=false;onState();}},
 };
}
