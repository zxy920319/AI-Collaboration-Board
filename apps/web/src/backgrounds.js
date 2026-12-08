import {t,onLocaleChange} from './locale.js';
import {attachmentBytes} from './reference-model.js';
import {backgroundImage,backgroundMatches,stillBackground} from './background-model.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const scope=id=>'acb:draft:v1:background-state:'+id+':';
export function paintBackground(node,background,projectId,{cover=false,credit=false}={}){
 const image=backgroundImage(background,projectId,cover?480:1600),shade=Number.isInteger(background?.shade_percent)?Math.max(0,Math.min(65,background.shade_percent))/100:0;
 node.classList.toggle('photographic-background',!!image);node.style.removeProperty('background-image');node.style.removeProperty('background-color');
 if(image)node.style.backgroundImage=(cover?'':`linear-gradient(rgb(0 0 0 / ${shade}),rgb(0 0 0 / ${shade})),`)+`url("${image}")`;
 else if(/^#[a-f0-9]{6}$/i.test(background?.color))node.style.backgroundColor=background.color;
 node.querySelector(':scope > [data-project-background-credit]')?.remove();if(credit){const attribution=backgroundAttribution(background);if(attribution)node.insertAdjacentHTML('beforeend',attribution);}
}
export function coverImage(background,projectId){const src=backgroundImage(background,projectId,480);return src?`<img class="background-cover-image" src="${src}" alt="" loading="lazy">`:'';}
const builtInNames={tekapo:'background.tekapo',basong:'background.basong',valley:'background.valley',coast:'background.coast',abstract:'background.abstract',porcelain:'background.porcelain',blue:'background.blue',green:'background.green',clay:'background.clay'};
const choiceName=value=>value?(builtInNames[value.id]?t(builtInNames[value.id]):value.name):'';
function describe(background,s){const name=background.kind==='solid'?choiceName(s.options.colors.find(c=>c.color===background.color))||background.color:background.kind==='bundled_photo'?choiceName(s.options.photos.find(p=>p.id===background.asset_id))||background.asset_id:t('background.localName',{id:background.asset_id?.slice(0,8)??t('background.notSelected')});return t('background.description',{name,shade:background.shade_percent});}
export const backgroundCredit=photo=>t('background.credit',{name:photo.photographer});
export function backgroundAttribution(background){if(background?.kind!=='bundled_photo'||typeof background.photographer!=='string'||typeof background.source_url!=='string'||!/^https:\/\/unsplash\.com\/photos\/[A-Za-z0-9_-]+$/.test(background.source_url))return '';return `<p class="project-background-credit" data-project-background-credit><a href="${esc(background.source_url)}" target="_blank" rel="noopener noreferrer">${esc(backgroundCredit(background))}</a> <button type="button" data-background-copy-source="${esc(background.source_url)}">${esc(t('background.copySource'))}</button><span data-background-credit-status role="status" aria-live="polite"></span></p>`;}
export function backgroundForm(s,message=()=>s.error??''){
  const pending=!!s.pending,binary=!!s.pending?.binary;
  const photoChoice=p=>`<label class="background-choice"><input type="radio" name="background-choice" value="photo:${esc(p.id)}" data-background-photo="${esc(p.id)}" aria-label="${esc(choiceName(p))}" ${s.choice.kind==='bundled_photo'&&s.choice.asset_id===p.id?'checked':''}><img src="${esc(p.thumbnail_url)}" alt=""><span>${esc(choiceName(p))}</span></label>`;
  return `<div class="dialog-top"><h2 id="background-title">${t('background.title')}</h2><button type="button" data-background-close aria-label="${t('background.close')}">×</button></div><p>${t('background.help')}</p><div class="background-preview" data-background-preview></div><p class="background-credit" data-background-credit></p><fieldset><legend>${t('background.choose')}</legend><div class="background-options">${s.options.photos.map(photoChoice).join('')}</div><p>${t('background.solid')}</p><div class="background-colors">${s.options.colors.map(c=>`<label class="background-choice solid-choice"><input type="radio" name="background-choice" value="color:${esc(c.id)}" data-background-color="${esc(c.id)}" aria-label="${esc(choiceName(c))}" ${s.choice.kind==='solid'&&s.choice.color===c.color?'checked':''}><span>${esc(choiceName(c))}</span></label>`).join('')}</div></fieldset><div class="live-field"><label for="background-file">${t('background.local')}</label><input id="background-file" type="file" accept="image/jpeg,image/png,image/webp"><small>${t('background.fileHelp')}${binary?t('background.sameFile'):''}</small></div><div class="live-field"><label for="background-shade">${t('background.shade')}</label><input id="background-shade" type="range" min="0" max="65" step="1" value="${s.choice.shade_percent}"><output for="background-shade">${s.choice.shade_percent}%</output></div><p class="form-error" data-background-status role="status" tabindex="-1">${esc(s.errorContext?message(s.errorContext):s.errorKey?t(s.errorKey):s.statusKey?t(s.statusKey):s.error??'')}${s.draftFailed?esc(t('background.draftSuffix')):''}</p>${pending?`<p class="form-note">${t('background.unknown')}</p>`:''}${s.conflict?`<section class="conflict"><h3>${t('background.changed')}</h3><p>${t('background.latestProject')}${esc(s.conflict.name)}</p><p>${t('background.latestBackground')}${esc(describe(s.conflict.background,s))}</p><p>${t('background.draftBackground')}${esc(describe(s.choice,s))}</p><p>${t('background.draftKept')}</p><button type="button" data-background-review>${t('background.review')}</button></section>`:''}${s.alternatives?.some(a=>a.available)?`<label class="live-field">${t('background.restoreDraft')}<select id="background-recovery"><option value="">${t('background.freeDraft')}</option>${s.alternatives.filter(a=>a.available).map(a=>`<option value="${esc(a.key)}">${t('background.draft')}${esc(a.key.slice(-8))}</option>`).join('')}</select></label>`:''}<div class="live-actions background-actions"><button type="button" data-background-close autofocus>${pending?t('project.closeForNow'):t('action.cancel')}</button><button type="button" class="primary" data-background-apply>${pending?t('project.retryOriginal'):t('background.apply')}</button></div>`;
}
export function createBackgroundUI({api,drafts,onSaved,announce,message,onUnauthorized}){
 const dialog=document.querySelector('#background-dialog');let state=null,opening=0;
 const active=s=>state===s&&!s.closing;
 function revoke(s){if(s?.previewURL){URL.revokeObjectURL(s.previewURL);s.previewURL=null;}}
 function save(s){return drafts.set(s.draftKey,JSON.stringify({etag:s.etag,choice:s.choice,pending:s.pending,uncertain:!!s.uncertain}));}
 function status(key,s=state){if(!s||!active(s))return;s.statusKey=key;s.errorContext=null;s.errorKey=null;const node=dialog.querySelector('[data-background-status]');if(node)node.textContent=t(key);}
 function preview(s){
  const node=dialog.querySelector('[data-background-preview]');if(!node)return;node.replaceChildren();node.style.removeProperty('background-color');
  const src=s.previewURL??backgroundImage(s.choice,s.id);if(src){const img=document.createElement('img');img.src=src;img.alt=t('background.preview');node.append(img);const shade=document.createElement('span');shade.dataset.backgroundShade='';shade.style.opacity=String(s.choice.shade_percent/100);node.append(shade);}
  else if(/^#[a-f0-9]{6}$/i.test(s.choice?.color))node.style.backgroundColor=s.choice.color;
  const credit=dialog.querySelector('[data-background-credit]');credit.replaceChildren();
  if(s.choice.kind==='bundled_photo'){const photo=s.options.photos.find(p=>p.id===s.choice.asset_id);if(photo){const a=document.createElement('a');a.textContent=backgroundCredit(photo);a.href=photo.source_url;a.target='_blank';a.rel='noopener noreferrer';credit.append(a);const copy=document.createElement('button');copy.type='button';copy.dataset.backgroundCopySource=photo.source_url;copy.textContent=t('background.copySource');const result=document.createElement('span');result.dataset.backgroundCreditStatus='';result.setAttribute('role','status');result.setAttribute('aria-live','polite');credit.append(copy,result);}}
  else credit.textContent=s.choice.kind==='local_photo'?t('background.localCredit'):t('background.solidCredit');
 }
 function controls(s){
  dialog.querySelectorAll('button,input,select,fieldset').forEach(e=>e.disabled=!!s.busy||!!s.closing);
  if(s.busy||s.closing)return;
  dialog.querySelector('fieldset').disabled=!!s.pending;
  dialog.querySelector('#background-file').disabled=!!s.pending&&!s.pending.binary;
  dialog.querySelector('#background-shade').disabled=!!s.pending;
  dialog.querySelector('[data-background-apply]').disabled=!!s.conflict||!!s.preparing||!!s.invalidFile;
 }
 function render(s,focusChoice){
  const selectedFile=s.file?dialog.querySelector('#background-file'):null;
  dialog.innerHTML=backgroundForm(s,message);
  if(selectedFile)dialog.querySelector('#background-file').replaceWith(selectedFile);
  preview(s);controls(s);if(focusChoice)dialog.querySelector('input[value="'+CSS.escape(focusChoice)+'"]')?.focus();
 }
 async function close(){
  const s=state;if(!s||s.closing)return;if(s.busy){status('background.wait',s);return;}
  s.closing=true;s.fileVersion++;s.preparing=false;controls(s);revoke(s);
  try{if(s.pending)await save(s);else await drafts.set(s.draftKey,null);await drafts.flush(s.draftKey);}
  catch{if(state===s){s.closing=false;s.invalidFile=s.choice.kind==='local_photo'&&!s.choice.asset_id;status('background.closeWait',s);controls(s);}return;}
  if(state!==s)return;state=null;opening++;dialog.close();
 }
 async function open(id,preferred){
  const version=++opening;try{
   if(state){if(state.busy||state.closing)return;const previous=state;previous.closing=true;previous.fileVersion++;await save(previous);revoke(previous);state=null;dialog.close();}
   const [project,options,claim]=await Promise.all([api.read('/projects/'+id),api.read('/projects/'+id+'/background-options'),window.__acbClaimBackgroundDraft(scope(id),preferred)]);if(version!==opening)return;
   let saved;try{saved=JSON.parse(claim.raw??'null');}catch{}
   const s={id,draftKey:claim.key,alternatives:claim.alternatives,options:options.data,etag:saved?.etag??project.data.etag,choice:saved?.choice??project.data.background,pending:saved?.pending??null,uncertain:!!saved?.pending,project:project.data,file:null,fileVersion:0};
   if(saved?.etag&&saved.etag!==project.data.etag&&!s.pending)s.conflict=project.data;
   state=s;render(s);dialog.showModal();
  }catch(error){if(version!==opening)return;if(error.status===401)onUnauthorized();else announce(error.message==='DRAFT_IN_USE'?t('background.inUse'):message(error));}
 }
 async function selectFile(file){
  const s=state;if(!s||s.busy||s.closing||!file)return;const version=++s.fileVersion;let url;
  s.preparing=true;s.invalidFile=true;s.file=null;s.descriptor=null;revoke(s);status('background.checking',s);controls(s);
  try{
   const prepared=await attachmentBytes(file);if(!active(s)||version!==s.fileVersion)return;
   if(!stillBackground(prepared.bytes))throw Error('IMAGE_ANIMATION_UNSUPPORTED');
   if(s.pending?.binary&&(prepared.descriptor.sha256!==s.pending.descriptor.sha256||prepared.descriptor.size!==s.pending.descriptor.size||prepared.descriptor.media_type!==s.pending.descriptor.media_type))throw Error('FILE_CONTENT_CHANGED');
   url=URL.createObjectURL(file);const img=new Image();img.src=url;await img.decode();if(!active(s)||version!==s.fileVersion){URL.revokeObjectURL(url);return;}
   s.previewURL=url;s.file=file;s.descriptor=prepared.descriptor;
   if(!s.pending)s.choice={kind:'local_photo',asset_id:null,color:null,shade_percent:s.choice.kind==='solid'?s.options.default_shade_percent:s.choice.shade_percent,photographer:null,source_url:null};
   s.error='';s.statusKey=null;s.errorContext=null;s.errorKey=null;s.draftFailed=false;s.preparing=false;s.invalidFile=false;await save(s);if(active(s)&&version===s.fileVersion)render(s);
  }catch(error){
   if(url)URL.revokeObjectURL(url);if(!active(s)||version!==s.fileVersion)return;s.preparing=false;s.invalidFile=true;
   status(error.message==='FILE_CONTENT_CHANGED'?'background.fileChanged':error.message==='PAYLOAD_TOO_LARGE'?'background.tooLarge':error.message==='IMAGE_ANIMATION_UNSUPPORTED'?'background.animation':'background.unreadable',s);controls(s);
  }
 }
 async function apply(){
  const s=state;if(!s||s.busy||s.closing||s.conflict||s.preparing||s.invalidFile)return;
  if(s.choice.kind==='local_photo'&&!s.choice.asset_id&&!s.file){status('background.reselect',s);return;}
  if(s.pending?.binary&&!s.file){status('background.retryFile',s);return;}
  const recovering=!!s.pending&&s.uncertain;
  if(!s.pending)s.pending=s.choice.kind==='local_photo'&&!s.choice.asset_id?api.binaryOperation('/projects/'+s.id+'/attachments',s.descriptor):api.operation('PATCH','/projects/'+s.id,{background:s.choice},s.etag);
  // Persist possible dispatch before any await that can reach the service.
  s.uncertain=true;s.busy=true;s.errorKey='background.applying';s.errorContext=null;s.statusKey=null;s.error=t(s.errorKey);render(s);
  try{
   await save(s);await drafts.flush(s.draftKey);if(!active(s))return;
   if(s.pending.binary){const uploaded=await api.upload(s.pending,s.file);s.choice={...s.choice,asset_id:uploaded.data.id};s.pending=api.operation('PATCH','/projects/'+s.id,{background:s.choice},s.etag);await save(s);await drafts.flush(s.draftKey);if(!active(s))return;}
   const result=await api.send(s.pending);
   if(result.data.id!==s.id||!backgroundMatches(result.data.background,JSON.parse(s.pending.body).background)){const error=Error('DELIVERY_UNKNOWN');error.code='DELIVERY_UNKNOWN';throw error;}
   await drafts.set(s.draftKey,null);await drafts.flush(s.draftKey);revoke(s);if(!active(s))return;state=null;opening++;dialog.close();announce(t('background.saved'));await onSaved(result.data);
  }catch(error){
   // Preserve the original even when navigation superseded its modal.
   s.busy=false;s.errorContext=error.code?error:null;s.errorKey=error.code?null:'background.draftWait';s.statusKey=null;s.error=error.code?message(error):t(s.errorKey);
   if(!recovering&&error.mutationResponse&&[400,413,422].includes(error.status)){s.invalidFile=!!s.pending?.binary;s.pending=null;s.uncertain=false;}
   if(error.status===412&&error.code==='VERSION_MISMATCH'){s.uncertain=false;s.pending=null;try{s.conflict=(await api.read('/projects/'+s.id)).data;}catch{}}
   try{await save(s);}catch{s.draftFailed=true;}
   if(!active(s))return;if(error.status===401){onUnauthorized();return;}render(s);dialog.querySelector('[data-background-status]').focus();
  }
 }
 function choose(target){
  const s=state;if(!s||s.pending||s.busy||s.closing)return;const photo=s.options.photos.find(p=>p.id===target.dataset.backgroundPhoto),color=s.options.colors.find(c=>c.id===target.dataset.backgroundColor);if(!photo&&!color)return;
  s.fileVersion++;s.preparing=false;s.invalidFile=false;revoke(s);s.file=null;s.descriptor=null;s.choice=photo?{kind:'bundled_photo',asset_id:photo.id,color:null,shade_percent:s.choice.kind==='solid'?s.options.default_shade_percent:s.choice.shade_percent,photographer:photo.photographer,source_url:photo.source_url}:{kind:'solid',asset_id:null,color:color.color,shade_percent:0,photographer:null,source_url:null};s.error='';s.statusKey=null;s.errorContext=null;s.errorKey=null;s.draftFailed=false;void save(s).catch(()=>status('background.draftFailed',s));render(s,target.value);
 }
 dialog.addEventListener('click',event=>{const target=event.target.closest('button'),s=state;if(!s||!target||s.busy||s.closing)return;
  if(target.hasAttribute('data-background-close'))void close();
  if(target.hasAttribute('data-background-apply'))void apply();
  if(target.hasAttribute('data-background-review')){s.etag=s.conflict.etag;s.conflict=null;s.error='';s.statusKey=null;s.errorContext=null;s.errorKey=null;s.draftFailed=false;void save(s).catch(()=>status('background.draftFailed',s));render(s);}
 });
 dialog.addEventListener('input',event=>{const s=state;if(!s||s.busy||s.closing||s.pending||event.target.id!=='background-shade')return;s.choice={...s.choice,shade_percent:Number(event.target.value)};dialog.querySelector('output').textContent=s.choice.shade_percent+'%';preview(s);void save(s).catch(()=>status('background.draftFailed',s));});
 dialog.addEventListener('change',event=>{const target=event.target;if(target.id==='background-file')void selectFile(target.files[0]);else if(target.name==='background-choice')choose(target);else if(target.id==='background-recovery'&&target.value&&state)void open(state.id,target.value);});
 dialog.addEventListener('cancel',event=>{event.preventDefault();void close();});
 function invalidate(){opening++;const s=state;if(!s)return;s.closing=true;s.fileVersion++;revoke(s);state=null;if(dialog.open)dialog.close();}
 onLocaleChange(()=>{if(state&&dialog.open&&!state.closing)render(state);});
 document.addEventListener('click',async event=>{
  const button=event.target.closest('[data-background-copy-source]');
  if(!button)return;
  const source=button.dataset.backgroundCopySource;
  if(!/^https:\/\/unsplash\.com\/photos\/[A-Za-z0-9_-]+$/.test(source))return;
  const result=button.parentElement.querySelector('[data-background-credit-status]');
  try{await navigator.clipboard.writeText(source);if(result?.isConnected)result.textContent=t('background.sourceCopied');}
  catch{if(result?.isConnected)result.textContent=t('background.copySourceFailed',{url:source});}
 });
 document.addEventListener('workspace-locked',invalidate);
 return {open,interacting:()=>dialog.open,invalidate};
}
