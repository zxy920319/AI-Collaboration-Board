const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const lines=value=>(value??'').split('\n').map(s=>s.trim()).filter(Boolean);
export function editorValues(record,cards=[],defaults={}){const d=record?.definition;return {work_branch:record?.work_branch??'',title:record?.title??'',description:d?.description??'',scope:d?.scope.join('\n')??'',out_of_scope:d?.out_of_scope.join('\n')??'',acceptance:d?.acceptance.map(v=>v.text).join('\n')??'',spec_ids:d?.spec_ids??[],dependencies:d?.depends_on_ids.map(id=>cards.find(c=>c.id===id)?.key??id).join('\n')??'',resource_scopes:d?.resource_scopes.join('\n')??'',priority:record?.priority??'P2',tags:record?.tags?.join('\n')??'',type:record?.type??defaults.type??'general',node_id:record?.node_id??defaults.node_id??''};}
export function rebaseValues(values,base,latest){return Object.fromEntries(Object.keys(latest).map(k=>[k,equal(values[k],base?.[k])?latest[k]:values[k]]));}
export function cardPatch(values,base,record,cards=[]){const edit=!!record,changed=k=>!edit||!equal(values[k],base?.[k]),out={},definition={...(record?.definition??{description:'',scope:[],out_of_scope:[],acceptance:[],spec_ids:[],depends_on_ids:[],resource_scopes:[]})};let dirty=false;
 if(changed('work_branch'))out.work_branch=values.work_branch||null;
 for(const field of ['title','priority'])if(changed(field))out[field]=values[field];
 if(changed('tags'))out.tags=lines(values.tags);
 if(changed('description')){definition.description=values.description;dirty=true;}
 for(const field of ['scope','out_of_scope','resource_scopes'])if(changed(field)){definition[field]=lines(values[field]);dirty=true;}
 if(changed('spec_ids')&&!equal([...(values.spec_ids??[])].sort(),[...(base?.spec_ids??[])].sort())){definition.spec_ids=values.spec_ids;dirty=true;}
 if(!edit)definition.spec_ids=values.spec_ids??[];
 if(changed('dependencies')){definition.depends_on_ids=[...new Set(lines(values.dependencies).map(key=>{const c=cards.find(c=>c.key===key||c.id===key);if(!c)throw Object.assign(Error('VALIDATION_FAILED'),{code:'VALIDATION_FAILED',details:{field:'depends_on_ids'}});return c.id;}))];dirty=true;}
 if(changed('acceptance')){const old=record?.definition.acceptance??[],texts=lines(values.acceptance),reserved=new Set(),matches=texts.map(text=>{const item=old.find(v=>v.text===text&&!reserved.has(v.id));if(item)reserved.add(item.id);return item;}),used=new Set();definition.acceptance=texts.map((text,index)=>{const fallback=old[index],item=matches[index]??(fallback&&!reserved.has(fallback.id)&&!used.has(fallback.id)?fallback:null),id=item?.id??crypto.randomUUID();used.add(id);return {id,text,required:item?.required??true};});dirty=true;}
 if(dirty||!edit)out.definition=definition;
 if(changed('node_id')&&!record?.parent_ticket_id)out.node_id=values.node_id||null;
 return out;
}
