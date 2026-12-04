const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value);
const photos=new Set(['tekapo','basong','valley','coast','abstract']);
export function backgroundImage(background,projectId,size=1600){
 if(background?.kind==='bundled_photo'&&photos.has(background.asset_id))return '/assets/backgrounds/'+background.asset_id+'-'+([480,1600,2400].includes(size)?size:1600)+'.webp';
 if(background?.kind==='local_photo'&&uuid(projectId)&&uuid(background.asset_id))return '/api/v1/attachments/'+background.asset_id;
 return null;
}
export function backgroundMatches(actual,wanted){return !!actual&&!!wanted&&['kind','asset_id','color','shade_percent','photographer','source_url'].every(k=>actual[k]===wanted[k]);}
/** Refuse animation before assigning a local object URL to an image element. */
export function stillBackground(bytes){
 const data=new Uint8Array(bytes),view=new DataView(data.buffer,data.byteOffset,data.byteLength),text=(offset,length)=>String.fromCharCode(...data.subarray(offset,offset+length));
 if(data.length>=12&&text(0,4)==='RIFF'&&text(8,4)==='WEBP')for(let offset=12;offset+8<=data.length;){const kind=text(offset,4),length=view.getUint32(offset+4,true);if(kind==='ANIM'||kind==='ANMF'||kind==='VP8X'&&length>=1&&(data[offset+8]&2))return false;if(length>data.length-offset-8)break;offset+=8+length+(length%2);}
 if(data.length>=8&&data[0]===137&&text(1,3)==='PNG')for(let offset=8;offset+12<=data.length;){const length=view.getUint32(offset,false);if(text(offset+4,4)==='acTL')return false;if(length>data.length-offset-12)break;offset+=12+length;}
 return true;
}
