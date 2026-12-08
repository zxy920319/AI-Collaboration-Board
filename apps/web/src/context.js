import {t,localeLabels} from './locale.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels=localeLabels({default_instruction:'branch.defaultGuide',ticket:'context.ticket',instruction:'context.instruction',specs:'context.specs',dependencies:'context.dependencies',repository:'context.repository',ancestors:'context.ancestors',tool_manifest:'context.tools',reference_ids:'context.references'});

  const acceptance=definition=>`<ul class="context-acceptance">${definition.acceptance.map(item=>`<li><code>${esc(item.id)}</code><span>${esc(item.text)}</span>${item.required?`<small>${t('hierarchy.required')}</small>`:''}</li>`).join('')}</ul>`;
  const definition=value=>`<p class="context-description">${esc(value.description)}</p><p>${t('context.scope')}${esc(value.scope.join(t('context.separator'))||t('context.empty'))}</p>${value.out_of_scope.length?`<p>${t('context.exclusion')}${esc(value.out_of_scope.join(t('context.separator')))}</p>`:''}${acceptance(value)}`;
  export function contextSnapshot(snapshot,previous){
    const c=snapshot.content;
    const changed=previous?Object.keys(labels).filter(key=>JSON.stringify(previous.content[key])!==JSON.stringify(c[key])):[];
    const comparison=!previous?t('context.first'):snapshot.snapshot_sha256===previous.snapshot_sha256?t('context.same'):t('context.changed',{sections:changed.map(key=>labels[key]).join(t('context.listSeparator'))});
    return `${c.default_instruction?`<details><summary>${t('branch.defaultGuide')}</summary><pre>${esc(c.default_instruction.body)}</pre></details>`:''}<article class="context-snapshot" data-context-hash="${esc(snapshot.snapshot_sha256)}" data-snapshot-id="${esc(snapshot.snapshot_id)}"><p class="context-comparison" role="status">${esc(comparison)}</p><h3>${t('context.heading',{version:c.ticket.task_version,instruction:c.instruction.revision})}</h3><p class="form-note">${t('context.hash')}<code>${esc(snapshot.snapshot_sha256)}</code></p>${definition(c.ticket.definition)}${c.ancestors.length?`<div class="context-ancestors"><h3>${t('context.ancestors')}</h3>${c.ancestors.map((ancestor,index)=>`<section data-context-ancestor="${esc(ancestor.ticket_id)}"><h4>${t('context.level',{level:index+1,version:ancestor.task_version})}</h4>${definition(ancestor.definition)}</section>`).join('')}</div>`:''}<details class="context-source"><summary>${t('context.publishedInstructions',{version:c.instruction.revision})}</summary><pre>
${esc(c.instruction.body)}</pre></details>${c.specs.map(spec=>`<details class="context-source"><summary>Spec ${esc(spec.id.slice(0,8))} · v${spec.revision}</summary><pre>
${esc(spec.body)}</pre></details>`).join('')}${c.repository?`<p class="form-note">${t('context.repositoryVersion',{version:c.repository.configuration_revision})}${esc(c.repository.canonical_url)} · ${esc(c.repository.integration_branch)}</p>`:''}<details class="context-source"><summary>${t('context.fullJSON')}</summary><pre>
${esc(JSON.stringify(c,null,2))}</pre></details></article>`;
  }

export const contextPanel=(ticket,readOnly)=>ticket?`<section class="context-preview" id="task-context" tabindex="-1" aria-label="${t('context.title')}"><div class="row spread"><h2>${t('context.title')}</h2>${readOnly?'':'<button type="button" data-context-read="'+esc(ticket.id)+'">'+t('context.read')+'</button>'}</div><p class="form-note">${t('context.guidance')}</p><p class="context-error form-error" role="alert"></p><div class="context-output"></div></section>`:'';

export function createContextUI({api,message,onUnauthorized}){
  const cached=new Map();let generation=0,active;
  document.addEventListener('click',event=>{
    const button=event.target.closest('button[data-context-read]');if(!button)return;
    const section=button.closest('.context-preview'),output=section.querySelector('.context-output'),error=section.querySelector('.context-error'),id=button.dataset.contextRead,version=++generation;
    button.disabled=true;error.textContent='';output.replaceChildren();output.setAttribute('aria-busy','true');
    void(async()=>{
      try{
        const snapshot=(await api.read('/tickets/'+id+'/context')).data;
        if(version!==generation||!section.isConnected)return;
        if(typeof snapshot?.snapshot_id!=='string'||typeof snapshot.snapshot_sha256!=='string'||!snapshot.content?.ticket||!Array.isArray(snapshot.content.ancestors))throw new Error('INVALID_RESPONSE');
        const previous=cached.get(id);output.innerHTML=contextSnapshot(snapshot,previous);cached.delete(id);cached.set(id,snapshot);while(cached.size>20)cached.delete(cached.keys().next().value);
        button.textContent=t('context.compare');
      }catch(failure){if(version===generation&&section.isConnected){
        cached.delete(id);output.replaceChildren();button.textContent=t('context.read');
        if(failure.status===401){onUnauthorized();return;}
        const related=failure.details?.related_ids;
        const objects=Array.isArray(related)?related.map(id=>id===active?.project.id?t('context.instruction'):active?.cards.find(card=>card.id===id)?.title??active?.documents.find(doc=>doc.id===id)?.title??String(id)).join(t('context.listSeparator')):'';
        error.textContent=message(failure)+(objects?t('context.related',{objects}):'');
      }}
      finally{if(version===generation&&section.isConnected)button.disabled=false;output.removeAttribute('aria-busy');}
    })();
  });
  document.addEventListener('workspace-locked',()=>{generation++;cached.clear();});
  function markChanged(){const output=document.querySelector('.context-output');if(output?.children.length&&!output.querySelector('[data-context-update]')){const note=document.createElement('p');note.dataset.contextUpdate='';note.className='notice';note.textContent=t('context.updated');output.prepend(note);}}
  return {
    markChanged,
    activate:view=>{generation++;active=view;if(location.hash==='#task-context')requestAnimationFrame(()=>{if(active!==view)return;const target=document.querySelector('#task-context');target?.focus({preventScroll:true});target?.scrollIntoView({block:'start'});});},
    notifyChanges(events){const id=active?.parent?.id,snapshot=cached.get(id);if(!snapshot)return;const content=snapshot.content,related=new Set([id,...content.ancestors.map(a=>a.ticket_id),...content.dependencies.map(d=>d.ticket_id)]),specs=new Set(content.specs.map(s=>s.id));if(events.some(e=>e.object_type==='reference'||e.object_type==='ticket'&&related.has(e.object_id)||e.kind==='instruction.published'||e.kind==='tools.manifest_published'||e.kind==='spec.published'&&specs.has(e.object_id))){markChanged();}},
    render:contextPanel,
  };
}
