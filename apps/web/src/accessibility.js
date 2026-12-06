import {t,onLocaleChange} from './locale.js';
/** Native constraints remain authoritative; feedback contains labels and fixed UI copy only. */
export function installValidationFeedback(root=document){
 let sequence=0;
 const field=event=>event.target?.matches?.('input,textarea,select')?event.target:null;
 const key=control=>control.validity.valueMissing?'validation.required':control.validity.patternMismatch?'validation.pattern':'validation.invalid';
 function paint(control,node){node.textContent=control.validity.valid?'':t(node.dataset.validationKey,{field:control.labels?.[0]?.textContent.trim()||t('validation.field')});node.hidden=control.validity.valid;control.setAttribute('aria-invalid',String(!control.validity.valid));}
 function invalid(event){const control=field(event);if(!control)return;if(!control.id){let id;do{id='acb-field-'+ ++sequence;}while(root.getElementById(id));control.id=id;}const id=control.id+'-validation';let node=root.getElementById(id);if(!node){node=control.ownerDocument.createElement('p');node.id=id;node.className='field-validation';node.setAttribute('role','alert');node.dataset.validationFor=control.id;control.insertAdjacentElement('afterend',node);}node.dataset.validationKey=key(control);const described=new Set((control.getAttribute('aria-describedby')??'').split(/\s+/).filter(Boolean));described.add(id);control.setAttribute('aria-describedby',[...described].join(' '));paint(control,node);}
 function changed(event){const control=field(event);if(!control?.id)return;const node=root.getElementById(control.id+'-validation');if(!node?.dataset.validationFor)return;node.dataset.validationKey=key(control);paint(control,node);}
 root.addEventListener('invalid',invalid,true);root.addEventListener('input',changed);root.addEventListener('change',changed);
 const unsubscribe=onLocaleChange(()=>{for(const node of root.querySelectorAll('[data-validation-for]')){const control=root.getElementById(node.dataset.validationFor);if(control)paint(control,node);}});
 return ()=>{unsubscribe();root.removeEventListener('invalid',invalid,true);root.removeEventListener('input',changed);root.removeEventListener('change',changed);};
}

/** Preserve native dialog behavior and recover its trigger if a locale repaint replaced it. */
export function installDialogFocus(root=document){
 const disposers=[],identity=new Set(['id','data-action','data-id','data-structure','data-spec','data-instruction','data-identity','data-tools','data-context','data-execution','data-lifecycle','data-completion','data-delivery','data-candidate','data-retro','data-reference','data-background','data-background-close','data-background-apply','data-background-review','data-recovery','data-project-id','data-node-id']);
 for(const dialog of root.querySelectorAll('dialog')){
  let trigger,selector,index=0;
  function opening(event){if(event.newState!=='open')return;trigger=root.activeElement;selector=null;if(!trigger||trigger===root.body||dialog.contains(trigger))return;const attributes=[...trigger.attributes].filter(a=>identity.has(a.name));if(attributes.length){selector=trigger.localName+attributes.map(a=>'['+CSS.escape(a.name)+'="'+CSS.escape(a.value)+'"]').join('');index=[...root.querySelectorAll(selector)].indexOf(trigger);}}
  function closed(){if(root.activeElement!==root.body&&root.activeElement!==trigger&&!dialog.contains(root.activeElement))return;const target=trigger?.isConnected?trigger:selector?root.querySelectorAll(selector)[Math.max(0,index)]:null;if(target?.getClientRects().length&&!target.disabled)target.focus({preventScroll:true});}
  dialog.addEventListener('beforetoggle',opening);dialog.addEventListener('close',closed);disposers.push(()=>{dialog.removeEventListener('beforetoggle',opening);dialog.removeEventListener('close',closed);});
 }
 return ()=>{for(const dispose of disposers)dispose();};
}
