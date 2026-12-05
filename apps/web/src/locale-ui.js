import {t,getLocale,onLocaleChange} from './locale.js';
/** Adds only dedicated language controls. It never rewrites document/form/provider text nodes. */
export function createLocaleUI({controller,onChanged=()=>{},onError=()=>{}}){
 let error=null;
 const containers=()=>[document.querySelector('.topbar .row'),...document.querySelectorAll('dialog[open]')].filter(Boolean);
 function refresh(){
  for(const root of containers()){
   let toolbar=[...root.children].find(node=>node.classList.contains('locale-toolbar'));
   if(!toolbar){toolbar=document.createElement('div');toolbar.className='locale-toolbar';toolbar.innerHTML='<label><span data-locale-label></span><select data-locale-select><option value="zh-CN">中文</option><option value="en">English</option></select></label><button type="button" data-locale-reconcile hidden></button><span data-locale-status role="status" aria-live="polite"></span>';root.prepend(toolbar);
    toolbar.addEventListener('input',event=>event.stopPropagation());toolbar.addEventListener('change',async event=>{if(!event.target.matches('[data-locale-select]'))return;event.stopPropagation();error=null;try{await controller.choose(event.target.value);}catch(e){error=e;onError(e);}finally{refresh();}});toolbar.addEventListener('click',async event=>{if(!event.target.closest('[data-locale-reconcile]'))return;event.stopPropagation();error=null;try{await controller.reconcile();}catch(e){error=e;onError(e);}finally{refresh();}});
   }
   const label=toolbar.querySelector('[data-locale-label]'),status=toolbar.querySelector('[data-locale-status]'),button=toolbar.querySelector('[data-locale-reconcile]'),select=toolbar.querySelector('[data-locale-select]'),pending=!!controller.pending();if(label.textContent!==t('locale.label'))label.textContent=t('locale.label');select.value=getLocale();select.disabled=controller.busy();button.hidden=!pending;button.disabled=controller.busy();button.textContent=t('locale.check');const text=controller.busy()?t('locale.saving'):pending?t('locale.unknown'):error?t(error.code==='VERSION_MISMATCH'?'locale.conflict':'locale.failed'):'';if(status.textContent!==text)status.textContent=text;
  }
 }
 const observers=[];for(const dialog of document.querySelectorAll('dialog')){const observer=new MutationObserver(refresh);observer.observe(dialog,{attributes:true,attributeFilter:['open'],childList:true});observers.push(observer);}
 const unsubscribe=onLocaleChange(()=>{document.documentElement.lang=getLocale();onChanged();refresh();});document.documentElement.lang=getLocale();refresh();window.addEventListener('pagehide',()=>{unsubscribe();for(const observer of observers)observer.disconnect();},{once:true});return {refresh};
}
