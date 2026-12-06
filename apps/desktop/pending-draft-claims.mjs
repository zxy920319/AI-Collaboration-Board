const pending=raw=>raw===null||raw===undefined?null:JSON.parse(raw).pending??null;
/** In-process page ownership protects an already durable original request from stale writers. */
export function createPendingDraftClaims(){
 const owners=new Map();
 return {
  check(page,key,value,records){const before=pending(records[key]),after=pending(value);if(before){const writer=owners.get(key);if(writer&&writer!==page||!writer&&JSON.stringify(before)!==JSON.stringify(after))throw Error('PENDING_DRAFT_IN_USE');}if(after)owners.set(key,page);else owners.delete(key);},
  release(page){for(const [key,owner]of owners)if(owner===page)owners.delete(key);}
 };
}
