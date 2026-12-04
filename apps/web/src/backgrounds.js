import {attachmentBytes} from './reference-model.js';
import {backgroundImage,backgroundMatches} from './background-model.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key=id=>'acb:draft:v1:background-state:'+id+':root';
export function paintBackground(node,background,projectId,{cover=false}={}){
 const image=backgroundImage(background,projectId,cover?480:1600),shade=Number.isInteger(background?.shade_percent)?Math.max(0,Math.min(65,background.shade_percent))/100:0;
 node.classList.toggle('photographic-background',!!image);node.style.removeProperty('background-image');node.style.removeProperty('background-color');
 if(image)node.style.backgroundImage=(cover?'':`linear-gradient(rgb(0 0 0 / ${shade}),rgb(0 0 0 / ${shade})),`)+`url("${image}")`;
 else if(/^#[a-f0-9]{6}$/i.test(background?.color))node.style.backgroundColor=background.color;
}
export function coverImage(background,projectId){const src=backgroundImage(background,projectId,480);return src?`<img class="background-cover-image" src="${src}" alt="" loading="lazy">`:'';}
export function createBackgroundUI({api,drafts,onSaved,announce,message,onUnauthorized}){
 const dialog=document.querySelector('#background-dialog');let state=null,opening=0;
 function revoke(s){if(s?.previewURL){URL.revokeObjectURL(s.previewURL);s.previewURL=null;}}
 function save(s){return drafts.set(key(s.id),JSON.stringify({etag:s.etag,choice:s.choice,pending:s.pending,uncertain:!!s.uncertain}));}
 function status(text){const node=dialog.querySelector('[data-background-status]');if(node)node.textContent=text;}
 function preview(s){
  const node=dialog.querySelector('[data-background-preview]');if(!node)return;node.replaceChildren();node.style.removeProperty('background-color');
  const src=s.previewURL??backgroundImage(s.choice,s.id);if(src){const img=document.createElement('img');img.src=src;img.alt='所选背景预览';node.append(img);const shade=document.createElement('span');shade.dataset.backgroundShade='';shade.style.opacity=String(s.choice.shade_percent/100);node.append(shade);}
  else if(/^#[a-f0-9]{6}$/i.test(s.choice?.color))node.style.backgroundColor=s.choice.color;
  const credit=dialog.querySelector('[data-background-credit]');credit.replaceChildren();
  if(s.choice.kind==='bundled_photo'){const photo=s.options.photos.find(p=>p.id===s.choice.asset_id);if(photo){const a=document.createElement('a');a.textContent='摄影：'+photo.photographer+' · Unsplash';a.href=photo.source_url;a.target='_blank';a.rel='noopener noreferrer';credit.append(a);}}
  else credit.textContent=s.choice.kind==='local_photo'?'本机图片 · 保存在此项目中':'纯色背景';
 }
 function render(s){
  const pending=!!s.pending,binary=!!s.pending?.binary;
  dialog.innerHTML=`<div class="dialog-top"><h2 id="background-title">项目背景</h2><button type="button" data-background-close aria-label="关闭背景选择">×</button></div><p>先预览，应用后保存在这个项目。封面使用原图。</p><div class="background-preview" data-background-preview></div><p class="background-credit" data-background-credit></p><fieldset ${pending?'disabled':''}><legend>选择照片</legend><div class="background-options">${s.options.photos.map(p=>`<button type="button" data-background-photo="${esc(p.id)}" aria-label="${esc(p.name)}" aria-pressed="${s.choice.kind==='bundled_photo'&&s.choice.asset_id===p.id}"><img src="${esc(p.thumbnail_url)}" alt=""><span>${esc(p.name)}</span></button>`).join('')}</div><legend>纯色</legend><div class="background-colors">${s.options.colors.map(c=>`<button type="button" data-background-color="${esc(c.id)}" aria-pressed="${s.choice.kind==='solid'&&s.choice.color===c.color}">${esc(c.name)}</button>`).join('')}</div></fieldset><div class="live-field"><label for="background-file">选择本机图片</label><input id="background-file" type="file" accept="image/jpeg,image/png,image/webp" ${pending&&!binary?'disabled':''}><small>JPG、PNG 或 WebP，最大10 MiB。应用时才上传。${binary?'请重新选择同一份图片，原请求保持不变。':''}</small></div><div class="live-field"><label for="background-shade">遮罩深度</label><input id="background-shade" type="range" min="0" max="65" step="1" value="${s.choice.shade_percent}" ${pending?'disabled':''}><output for="background-shade">${s.choice.shade_percent}%</output></div><p class="form-error" data-background-status role="status" tabindex="-1">${esc(s.error??'')}</p>${pending?'<p class="form-note">这次应用尚未确认。重试保留原图片、内容和请求；暂时关闭不会撤回已发送的应用。</p>':''}${s.conflict?`<section class="conflict"><h3>项目已更新</h3><p>最新项目：${esc(s.conflict.name)} · 背景 ${esc(s.conflict.background.kind==='solid'?s.conflict.background.color:s.conflict.background.asset_id)}</p><p>你的背景草稿已保留，请核对后继续。</p><button type="button" data-background-review>已核对最新项目，保留背景草稿</button></section>`:''}<div class="live-actions background-actions"><button type="button" data-background-close autofocus>${pending?'暂时关闭':'取消'}</button><button type="button" class="primary" data-background-apply ${s.conflict?'disabled':''}>${pending?'使用原请求重试':'应用背景'}</button></div>`;
  preview(s);if(s.busy)dialog.querySelectorAll('button,input,fieldset').forEach(e=>e.disabled=true);
 }
 async function close(){const s=state;if(!s)return;if(s.busy){status('正在应用背景，请等待结果。');return;}try{if(s.pending)await save(s);else await drafts.set(key(s.id),null);await drafts.flush(key(s.id));}catch{status('草稿尚未存到本机，请重试后再关闭。');return;}revoke(s);state=null;opening++;dialog.close();}
 async function open(id){
  const version=++opening;try{const [project,options]=await Promise.all([api.read('/projects/'+id),api.read('/projects/'+id+'/background-options')]);if(version!==opening)return;
   let saved;try{saved=JSON.parse(drafts.get(key(id))??'null');}catch{}
   const s={id,options:options.data,etag:saved?.etag??project.data.etag,choice:saved?.choice??project.data.background,pending:saved?.pending??null,uncertain:saved?.uncertain??false,project:project.data,file:null,fileVersion:0};
   if(saved?.etag&&saved.etag!==project.data.etag&&!s.pending)s.conflict=project.data;
   state=s;render(s);dialog.showModal();
  }catch(error){if(error.status===401)onUnauthorized();else announce(message(error));}
 }
 async function selectFile(file){
  const s=state;if(!s||s.busy||!file)return;const version=++s.fileVersion;let url;
  try{const prepared=await attachmentBytes(file);if(state!==s||version!==s.fileVersion)return;
   if(s.pending?.binary&&(prepared.descriptor.sha256!==s.pending.descriptor.sha256||prepared.descriptor.size!==s.pending.descriptor.size||prepared.descriptor.media_type!==s.pending.descriptor.media_type))throw Error('FILE_CONTENT_CHANGED');
   url=URL.createObjectURL(file);const img=new Image();img.src=url;await img.decode();if(state!==s||version!==s.fileVersion){URL.revokeObjectURL(url);return;}
   revoke(s);s.previewURL=url;s.file=file;s.descriptor=prepared.descriptor;
   if(!s.pending)s.choice={kind:'local_photo',asset_id:null,color:null,shade_percent:s.choice.kind==='solid'?s.options.default_shade_percent:s.choice.shade_percent,photographer:null,source_url:null};
   s.error='';await save(s);if(state===s)render(s);
  }catch(error){if(url)URL.revokeObjectURL(url);if(state===s&&version===s.fileVersion)status(error.message==='FILE_CONTENT_CHANGED'?'图片与原请求不一致，请选择原来那份图片。':error.message==='PAYLOAD_TOO_LARGE'?'图片超过10 MiB，请选择较小图片。':'无法读取这张图片，请选择完整的 JPG、PNG 或 WebP。');}
 }
 async function apply(){
  const s=state;if(!s||s.busy||s.conflict)return;s.fileVersion++;
  if(s.choice.kind==='local_photo'&&!s.choice.asset_id&&!s.file){status('请重新选择本机图片，再应用背景。');return;}
  if(s.pending?.binary&&!s.file){status('请重新选择原来那份图片，才能安全重试。');return;}
  if(!s.pending)s.pending=s.choice.kind==='local_photo'&&!s.choice.asset_id?api.binaryOperation('/projects/'+s.id+'/attachments',s.descriptor):api.operation('PATCH','/projects/'+s.id,{background:s.choice},s.etag);
  s.busy=true;s.error='正在应用背景…';render(s);
  try{
   await save(s);await drafts.flush(key(s.id));
   if(s.pending.binary){const uploaded=await api.upload(s.pending,s.file);s.choice={...s.choice,asset_id:uploaded.data.id};s.pending=api.operation('PATCH','/projects/'+s.id,{background:s.choice},s.etag);s.uncertain=false;await save(s);await drafts.flush(key(s.id));}
   const result=await api.send(s.pending);
   if(result.data.id!==s.id||!backgroundMatches(result.data.background,JSON.parse(s.pending.body).background)){const error=Error('DELIVERY_UNKNOWN');error.code='DELIVERY_UNKNOWN';throw error;}
   await drafts.set(key(s.id),null);await drafts.flush(key(s.id));revoke(s);state=null;opening++;dialog.close();announce('项目背景已保存。');await onSaved(result.data);
  }catch(error){
   if(state!==s)return;s.busy=false;s.error=error.code?message(error):'草稿尚未存到本机，请保留当前窗口并重试。';
   if(error.code==='DELIVERY_UNKNOWN')s.uncertain=true;
   // The server checks its durable replay receipt before If-Match. A definitive
   // stale-version response to the original key therefore confirms no saved Apply.
   if(error.status===412&&error.code==='VERSION_MISMATCH'){s.uncertain=false;s.pending=null;}
   if(error.code&&error.code!=='DELIVERY_UNKNOWN'&&!s.uncertain&&error.status!==401)s.pending=null;
   if(error.status===412&&!s.uncertain){try{s.conflict=(await api.read('/projects/'+s.id)).data;}catch{}}
   try{await save(s);}catch{s.error+=' 草稿仍未存好，请保留当前窗口。';}
   if(error.status===401){onUnauthorized();return;}render(s);dialog.querySelector('[data-background-status]').focus();
  }
 }
 dialog.addEventListener('click',event=>{const target=event.target.closest('button');const s=state;if(!s||!target||s.busy)return;
  if(target.hasAttribute('data-background-close')){void close();return;}
  if(target.hasAttribute('data-background-apply')){void apply();return;}
  if(target.hasAttribute('data-background-review')){s.etag=s.conflict.etag;s.conflict=null;s.error='';void save(s).catch(()=>status('草稿尚未存好。'));render(s);return;}
  if(s.pending)return;const photo=s.options.photos.find(p=>p.id===target.dataset.backgroundPhoto),color=s.options.colors.find(c=>c.id===target.dataset.backgroundColor);if(!photo&&!color)return;
  s.fileVersion++;revoke(s);s.file=null;s.descriptor=null;s.choice=photo?{kind:'bundled_photo',asset_id:photo.id,color:null,shade_percent:s.choice.kind==='solid'?s.options.default_shade_percent:s.choice.shade_percent,photographer:photo.photographer,source_url:photo.source_url}:{kind:'solid',asset_id:null,color:color.color,shade_percent:0,photographer:null,source_url:null};s.error='';void save(s).catch(()=>status('草稿尚未存好。'));render(s);
 });
 dialog.addEventListener('input',event=>{const s=state;if(!s||s.busy||s.pending||event.target.id!=='background-shade')return;s.choice={...s.choice,shade_percent:Number(event.target.value)};dialog.querySelector('output').textContent=s.choice.shade_percent+'%';preview(s);void save(s).catch(()=>status('草稿尚未存好。'));});
 dialog.addEventListener('change',event=>{if(event.target.id==='background-file')void selectFile(event.target.files[0]);});
 dialog.addEventListener('cancel',event=>{event.preventDefault();void close();});
 document.addEventListener('workspace-locked',()=>{opening++;revoke(state);state=null;if(dialog.open)dialog.close();});
 return {open,interacting:()=>dialog.open,invalidate:()=>{opening++;}};
}
