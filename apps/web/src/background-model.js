const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value);
const photos=new Set(['tekapo','basong','valley','coast','abstract']);
export function backgroundImage(background,projectId,size=1600){
 if(background?.kind==='bundled_photo'&&photos.has(background.asset_id))return '/assets/backgrounds/'+background.asset_id+'-'+([480,1600,2400].includes(size)?size:1600)+'.webp';
 if(background?.kind==='local_photo'&&uuid(projectId)&&uuid(background.asset_id))return '/api/v1/projects/'+projectId+'/attachments/'+background.asset_id;
 return null;
}
export function backgroundMatches(actual,wanted){return !!actual&&!!wanted&&['kind','asset_id','color','shade_percent','photographer','source_url'].every(k=>actual[k]===wanted[k]);}
