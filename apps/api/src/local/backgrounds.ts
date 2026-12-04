import type {FastifyInstance} from 'fastify';
import type {Store} from './store.ts';
import {CommandError,digest,reject} from './commands.ts';
import {checkAuthority} from './authority-check.ts';
import {ifNoneMatch} from './conditional.ts';

const sources=[
 {id:'tekapo',name:'特卡波湖',photographer:'Tobias Keller',source_url:'https://unsplash.com/photos/73F4pKoUkM0'},
 {id:'basong',name:'巴松措',photographer:'sayid he',source_url:'https://unsplash.com/photos/rsvaefdQ7G4'},
 {id:'valley',name:'山间湖泊',photographer:'Adriel Kloppenburg',source_url:'https://unsplash.com/photos/EKIyHUrUHWU'},
 {id:'coast',name:'海岸',photographer:'Corey Serravite',source_url:'https://unsplash.com/photos/4QNGng2BEk8'},
 {id:'abstract',name:'雨窗',photographer:'KC Shum',source_url:'https://unsplash.com/photos/Y3aeZqff-Hk'},
];
export const backgroundPhotos=sources.map(p=>({...p,thumbnail_url:'/assets/backgrounds/'+p.id+'-480.webp',image_url:'/assets/backgrounds/'+p.id+'-1600.webp',large_url:'/assets/backgrounds/'+p.id+'-2400.webp'}));
const photosById=new Map(backgroundPhotos.map(photo=>[photo.id,photo]));
export const backgroundColors=[{id:'porcelain',name:'瓷白',color:'#f5f2eb'},{id:'blue',name:'海蓝',color:'#17658b'},{id:'green',name:'松绿',color:'#356659'},{id:'clay',name:'陶土',color:'#9b5948'}];
export type Background={kind:'solid'|'bundled_photo'|'local_photo';asset_id:string|null;color:string|null;shade_percent:number;photographer:string|null;source_url:string|null};
const invalid=(field:string):never=>{throw new CommandError(422,'VALIDATION_FAILED',{field:'background.'+field});};

/** Resolve only fixed bundle IDs or already validated same-project attachments. Never read arbitrary paths or URLs. */
export function normalizeBackground(store:Store,projectId:string|undefined,input:Record<string,unknown>):Background {
 const shade=input.shade_percent;if(!Number.isInteger(shade)||Number(shade)<0||Number(shade)>65)invalid('shade_percent');
 if(input.kind==='solid'){
  if(input.asset_id!==null||input.photographer!==null||input.source_url!==null)invalid('kind');
  if(typeof input.color!=='string'||!/^#[0-9a-f]{6}$/i.test(input.color))invalid('color');
  return {kind:'solid',asset_id:null,color:input.color as string,shade_percent:Number(shade),photographer:null,source_url:null};
 }
 if(input.color!==null)invalid('color');
 if(input.kind==='bundled_photo'){
  const photo=typeof input.asset_id==='string'?photosById.get(input.asset_id):undefined;
  if(!photo)invalid('asset_id');
  if(input.photographer!==photo!.photographer||input.source_url!==photo!.source_url)invalid('photographer');
  return {kind:'bundled_photo',asset_id:photo!.id,color:null,shade_percent:Number(shade),photographer:photo!.photographer,source_url:photo!.source_url};
 }
 if(input.kind==='local_photo'){
  if(input.photographer!==null||input.source_url!==null)invalid('photographer');
  if(typeof input.asset_id!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(input.asset_id))invalid('asset_id');
  const attachment=projectId?store.db.prepare('SELECT record FROM attachments WHERE id=? AND project_id=?').get(input.asset_id as string,projectId):undefined;
  if(!attachment)throw new CommandError(404,'NOT_FOUND');
  const metadata=JSON.parse(String(attachment.record));if(!['image/jpeg','image/png','image/webp'].includes(metadata.media_type))throw new CommandError(422,'INVALID_IMAGE');
  if(metadata.frames!==1)throw new CommandError(422,'IMAGE_ANIMATION_UNSUPPORTED');
  return {kind:'local_photo',asset_id:input.asset_id as string,color:null,shade_percent:Number(shade),photographer:null,source_url:null};
 }
 return invalid('kind');
}

const object=(properties:Record<string,unknown>)=>({type:'object',additionalProperties:false,properties,required:Object.keys(properties)});
const text={type:'string',minLength:1,maxLength:200};
export const backgroundSchemas:Record<string,object>={
 BackgroundPhoto:object({id:{type:'string',enum:sources.map(p=>p.id)},name:text,photographer:text,source_url:{type:'string',format:'uri',maxLength:200},thumbnail_url:text,image_url:text,large_url:text}),
 BackgroundColor:object({id:text,name:text,color:{type:'string',pattern:'^#[0-9a-fA-F]{6}$'}}),
 BackgroundOptions:object({etag:text,default_shade_percent:{type:'integer',const:22},photos:{type:'array',minItems:5,maxItems:5,items:{$ref:'BackgroundPhoto#'}},colors:{type:'array',minItems:4,maxItems:4,items:{$ref:'BackgroundColor#'}}}),
 BackgroundOptionsResponse:object({data:{$ref:'BackgroundOptions#'},meta:{$ref:'Meta#'}}),
};
export function registerBackgrounds(app:FastifyInstance,store:Store){
 const data={photos:backgroundPhotos,colors:backgroundColors,default_shade_percent:22,etag:'"background-options-'+digest(JSON.stringify([backgroundPhotos,backgroundColors,22]))+'"'};
 app.get<{Params:{id:string}}>('/projects/:id/background-options',{schema:{params:{type:'object',additionalProperties:false,required:['id'],properties:{id:{type:'string',format:'uuid'}}},response:{200:{$ref:'BackgroundOptionsResponse#'}}}},async(request,reply)=>{
  try{checkAuthority(request);if(!store.db.prepare('SELECT id FROM projects WHERE id=? AND workspace_id=?').get(request.params.id,store.identity.workspace_id))throw new CommandError(404,'NOT_FOUND');
   reply.header('ETag',data.etag);if(ifNoneMatch(request.headers['if-none-match'],data.etag))return reply.code(304).send();return {data,meta:{request_id:request.id}};
  }catch(error){if(error instanceof CommandError)return reject(reply,error.status,error.message,error.details);throw error;}
 });
}
