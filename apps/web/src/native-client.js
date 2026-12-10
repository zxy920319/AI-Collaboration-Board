export async function prepareNativeClient(){
 if(typeof window==='undefined'||typeof window.__acbReadDrafts==='function')return;
 let capabilities;try{const response=await fetch('/api/v1/local/native/capabilities',{credentials:'same-origin',cache:'no-store'});if(!response.ok)return;capabilities=(await response.json()).data;}catch{return;}
 if(!capabilities?.enabled||!Array.isArray(capabilities.names))return;const pageId=crypto.randomUUID();
 const events=typeof EventSource==='function'?new EventSource('/api/v1/local/native/events?page_id='+encodeURIComponent(pageId)):null;window.addEventListener('pagehide',()=>events?.close(),{once:true});
 for(const name of capabilities.names){if(typeof window[name]==='function')continue;window[name]=async(...args)=>{
  const nonce=await fetch('/api/v1/auth/csrf',{credentials:'same-origin',cache:'no-store'});const csrf=(await nonce.json()).data?.csrf_token;
  const response=await fetch('/api/v1/local/native',{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{'content-type':'application/json','x-csrf-token':csrf,'idempotency-key':crypto.randomUUID()},body:JSON.stringify({name,args,page_id:pageId,page_url:location.href})});let body;try{body=await response.json();}catch{throw Object.assign(Error('NATIVE_ACTION_PENDING'),{code:'NATIVE_ACTION_PENDING'});}if(!response.ok)throw Object.assign(Error(body.error?.code??'NATIVE_ACTION_UNAVAILABLE'),{code:body.error?.code,status:response.status});return body.data;
 };}
}
