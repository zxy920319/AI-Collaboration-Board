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
   const matches=Object.keys(saved).filter(k=>k.startsWith(scope)&&suffix.test(k.slice(scope.length)));let key=scopes.get(scope);
   if(preferred!==undefined){if(typeof preferred!=='string'||!matches.includes(preferred))throw Error('INVALID_DRAFT');if(owners.has(preferred)&&owners.get(preferred)!==page)throw Error('DRAFT_IN_USE');if(key&&key!==preferred)owners.delete(key);key=preferred;}
   key??=matches.find(k=>!owners.has(k))??scope+randomUUID();owners.set(key,page);scopes.set(scope,key);
   return {key,raw:saved[key]??null,alternatives:matches.filter(k=>k!==key).map(k=>({key:k,available:!owners.has(k)}))};
  },
  assertWrite(page,key){if(key.startsWith(prefix)&&owners.get(key)!==page)throw Error('DRAFT_IN_USE');},
 };
}
