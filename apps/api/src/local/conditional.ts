/** RFC 9110 §13.1.2: If-None-Match on GET uses weak entity-tag comparison. */
export function ifNoneMatch(header:string|string[]|undefined,etag:string):boolean{
  const combined=Array.isArray(header)?header.join(','):header;if(typeof combined!=='string')return false;
  const value=combined.replace(/^[ \t]+|[ \t]+$/g,'');if(value==='*')return true;
  const current=etag.startsWith('W/')?etag.slice(2):etag;let index=0,matched=false;
  while(index<value.length){
    while(index<value.length&&/[ \t,]/.test(value[index]!))index++;
    if(index===value.length)break;
    if(value.startsWith('W/',index))index+=2;
    if(value[index]!=='"')return false;
    const start=index,end=value.indexOf('"',index+1);if(end<0)return false;
    if(!/^[\x21\x23-\x7e\x80-\xff]*$/.test(value.slice(start+1,end)))return false;
    if(value.slice(start,end+1)===current)matched=true;index=end+1;
    while(index<value.length&&/[ \t]/.test(value[index]!))index++;
    if(index<value.length&&value[index]!==',')return false;
  }
  return matched;
}
