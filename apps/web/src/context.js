const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels={ticket:'任务定义与指派版本',instruction:'项目 Instructions',specs:'引用 Spec',dependencies:'依赖成果',repository:'仓库配置',ancestors:'祖先约束',tool_manifest:'工具清单',reference_ids:'相关引用'};

export function createContextUI({api,message,onUnauthorized}){
  const cached=new Map();let generation=0,active;
  const acceptance=definition=>`<ul class="context-acceptance">${definition.acceptance.map(item=>`<li><code>${esc(item.id)}</code><span>${esc(item.text)}</span>${item.required?'<small>必需</small>':''}</li>`).join('')}</ul>`;
  const definition=value=>`<p class="context-description">${esc(value.description)}</p><p>范围：${esc(value.scope.join('；')||'未填写')}</p>${value.out_of_scope.length?`<p>不在范围：${esc(value.out_of_scope.join('；'))}</p>`:''}${acceptance(value)}`;
  function draw(snapshot,previous){
    const c=snapshot.content;
    const changed=previous?Object.keys(labels).filter(key=>JSON.stringify(previous.content[key])!==JSON.stringify(c[key])):[];
    const comparison=!previous?'首次读取':snapshot.snapshot_sha256===previous.snapshot_sha256?'与上次读取一致':'较上次读取变更：'+changed.map(key=>labels[key]).join('、');
    return `<article class="context-snapshot" data-context-hash="${esc(snapshot.snapshot_sha256)}" data-snapshot-id="${esc(snapshot.snapshot_id)}"><p class="context-comparison" role="status">${esc(comparison)}</p><h3>任务定义 v${c.ticket.task_version} · Instructions v${c.instruction.revision}</h3><p class="form-note">快照 SHA-256：<code>${esc(snapshot.snapshot_sha256)}</code></p>${definition(c.ticket.definition)}${c.ancestors.length?`<div class="context-ancestors"><h3>祖先约束</h3>${c.ancestors.map((ancestor,index)=>`<section data-context-ancestor="${ancestor.ticket_id}"><h4>第 ${index+1} 级 · 定义 v${ancestor.task_version}</h4>${definition(ancestor.definition)}</section>`).join('')}</div>`:''}<details class="context-source"><summary>已发布 Instructions v${c.instruction.revision}</summary><pre>
${esc(c.instruction.body)}</pre></details>${c.specs.map(spec=>`<details class="context-source"><summary>Spec ${spec.id.slice(0,8)} · v${spec.revision}</summary><pre>
${esc(spec.body)}</pre></details>`).join('')}${c.repository?`<p class="form-note">仓库配置 v${c.repository.configuration_revision}：${esc(c.repository.canonical_url)} · ${esc(c.repository.integration_branch)}</p>`:''}<details class="context-source"><summary>完整 JSON 快照</summary><pre>
${esc(JSON.stringify(c,null,2))}</pre></details></article>`;
  }
  document.addEventListener('click',event=>{
    const button=event.target.closest('button[data-context-read]');if(!button)return;
    const section=button.closest('.context-preview'),output=section.querySelector('.context-output'),error=section.querySelector('.context-error'),id=button.dataset.contextRead,version=++generation;
    button.disabled=true;error.textContent='';output.replaceChildren();output.setAttribute('aria-busy','true');
    void(async()=>{
      try{
        const snapshot=(await api.read('/tickets/'+id+'/context')).data;
        if(version!==generation||!section.isConnected)return;
        if(typeof snapshot?.snapshot_id!=='string'||typeof snapshot.snapshot_sha256!=='string'||!snapshot.content?.ticket||!Array.isArray(snapshot.content.ancestors))throw new Error('INVALID_RESPONSE');
        const previous=cached.get(id);output.innerHTML=draw(snapshot,previous);cached.delete(id);cached.set(id,snapshot);while(cached.size>20)cached.delete(cached.keys().next().value);
        button.textContent='重新读取并比较';
      }catch(failure){if(version===generation&&section.isConnected){
        cached.delete(id);output.replaceChildren();button.textContent='读取当前上下文';
        if(failure.status===401){onUnauthorized();return;}
        const related=failure.details?.related_ids;
        const objects=Array.isArray(related)?related.map(id=>id===active?.project.id?'项目 Instructions':active?.cards.find(card=>card.id===id)?.title??active?.documents.find(doc=>doc.id===id)?.title??String(id)).join('、'):'';
        error.textContent=message(failure)+(objects?' 可拆分对象：'+objects:'');
      }}
      finally{if(version===generation&&section.isConnected)button.disabled=false;output.removeAttribute('aria-busy');}
    })();
  });
  document.addEventListener('workspace-locked',()=>{generation++;cached.clear();});
  function markChanged(){const output=document.querySelector('.context-output');if(output?.children.length&&!output.querySelector('[data-context-update]')){const note=document.createElement('p');note.dataset.contextUpdate='';note.className='notice';note.textContent='有相关记录更新；这里保留上次读取内容，执行前请重新读取并比较。';output.prepend(note);}}
  return {
    markChanged,
    activate:view=>{generation++;active=view;if(location.hash==='#task-context')requestAnimationFrame(()=>{if(active!==view)return;const target=document.querySelector('#task-context');target?.focus({preventScroll:true});target?.scrollIntoView({block:'start'});});},
    notifyChanges(events){const id=active?.parent?.id,snapshot=cached.get(id);if(!snapshot)return;const content=snapshot.content,related=new Set([id,...content.ancestors.map(a=>a.ticket_id),...content.dependencies.map(d=>d.ticket_id)]),specs=new Set(content.specs.map(s=>s.id));if(events.some(e=>e.object_type==='reference'||e.object_type==='ticket'&&related.has(e.object_id)||e.kind==='instruction.published'||e.kind==='tools.manifest_published'||e.kind==='spec.published'&&specs.has(e.object_id))){markChanged();}},
    render:(ticket,readOnly)=>ticket?`<section class="context-preview" id="task-context" tabindex="-1" aria-label="权威上下文"><div class="row spread"><h2>权威上下文</h2>${readOnly?'':'<button type="button" data-context-read="'+ticket.id+'">读取当前上下文</button>'}</div><p class="form-note">包含已发布指令、引用 Spec 与祖先约束。执行前仍需由对应 session 明确核对。</p><p class="context-error form-error" role="alert"></p><div class="context-output"></div></section>`:'',
  };
}
