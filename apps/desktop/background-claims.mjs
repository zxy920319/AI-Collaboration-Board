import {randomUUID} from 'node:crypto';
/** Native page leases protect both replacement and deletion of staged originals. */
export function createBackgroundClaims(kind='background'){
 if(!['background','recovery'].includes(kind))throw Error('INVALID_DRAFT');
 const prefix='acb:draft:v1:'+kind+'-state:';
 const owners=new Map(),pages=new WeakMap();
 const scopePattern=new RegExp('^'+prefix+'[a-f0-9-]{36}:$');
 const suffix=/^(?:root|[a-f0-9-]{36})$/;
 return {
  claim(page,scope,saved,preferred){
   if(typeof scope!=='string'||!scopePattern.test(scope))throw Error('INVALID_DRAFT');
   let scopes=pages.get(page);if(!scopes){scopes=new Map();pages.set(page,scopes);page.once('close',()=>{for(const key of scopes.values())if(owners.get(key)===page)owners.delete(key);pages.delete(page);});}
   const describe=k=>{try{const s=JSON.parse(saved[k]);return {phase:['unknown','prepared','rejected','applied'].includes(s.phase)?s.phase:'invalid',filename:typeof s.operation?.descriptor?.name==='string'?s.operation.descriptor.name.slice(0,255):''};}catch{return {phase:'invalid',filename:''};}};
   const priority=k=>({unknown:0,invalid:1,prepared:2,rejected:3,applied:4}[describe(k).phase]);
   const matches=Object.keys(saved).filter(k=>k.startsWith(scope)&&suffix.test(k.slice(scope.length)));if(kind==='recovery')matches.sort((a,b)=>priority(a)-priority(b));let key=scopes.get(scope);
   if(preferred!==undefined){if(typeof preferred!=='string'||!matches.includes(preferred))throw Error('INVALID_DRAFT');if(owners.has(preferred)&&owners.get(preferred)!==page)throw Error('DRAFT_IN_USE');if(key&&key!==preferred)owners.delete(key);key=preferred;}
   if(kind==='recovery'&&preferred===undefined&&(!key||describe(key).phase!=='unknown')){const unresolved=matches.find(k=>describe(k).phase==='unknown'&&(!owners.has(k)||owners.get(k)===page));if(unresolved&&unresolved!==key){if(key)owners.delete(key);key=unresolved;}}
   key??=matches.find(k=>!owners.has(k))??scope+randomUUID();owners.set(key,page);scopes.set(scope,key);
   return {key,raw:saved[key]??null,alternatives:matches.filter(k=>k!==key).map(k=>({key:k,available:!owners.has(k),...(kind==='recovery'?describe(k):{})}))};
  },
  assertWrite(page,key){if(key.startsWith(prefix)&&owners.get(key)!==page)throw Error('DRAFT_IN_USE');},
 };
}
