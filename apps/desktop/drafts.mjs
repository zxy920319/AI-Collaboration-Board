import {existsSync,lstatSync,readFileSync,writeFileSync,renameSync,unlinkSync,openSync,fsyncSync,closeSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {assertRecoveryDraft} from './recovery-draft.mjs';

export function createDraftFile(file,owner) {
  let committed=new Map();
  if(existsSync(file)) {
    const stat=lstatSync(file);if(stat.isSymbolicLink()||stat.size>2*1024*1024)throw new Error('INVALID_DRAFT_STORE');
    const saved=JSON.parse(readFileSync(file,'utf8'));if(saved.owner===owner)committed=new Map(Object.entries(saved.drafts));
  }
  function commit(candidate) {
    const serialized=JSON.stringify({owner,drafts:Object.fromEntries(candidate)});
    if(candidate.size>1000||Buffer.byteLength(serialized)>2*1024*1024)throw new Error('DRAFT_LIMIT');
    const temporary=join(dirname(file),'draft-'+randomBytes(16).toString('hex')+'.tmp');
    try {const fd=openSync(temporary,'wx',0o600);try{writeFileSync(fd,serialized);fsyncSync(fd);}finally{closeSync(fd);}renameSync(temporary,file);committed=candidate;}
    catch(error){try{unlinkSync(temporary);}catch{}throw error;}
  }
  return {
    read:()=>Object.fromEntries(committed),
    set(key,value){
      const recovery=typeof key==='string'&&/^acb:draft:v1:recovery-state:[a-f0-9-]{36}:[a-f0-9-]{36}$/.test(key);
      if(recovery&&value!==null)assertRecoveryDraft(value);
      if(typeof key!=='string'||!recovery&&!/^acb:draft:v1:(?:new-project|[0-9a-f-]{36}|conversation:[0-9a-f-]{36}:[0-9a-f-]{36}:(?:none|[0-9a-f-]{36})(?::(?:request:[0-9a-f-]{36}|decision(?::[0-9a-f-]{36})?))?|(?:background|candidate|candidateproposal|retrospective|retrospectiveticket|retrospectiveboard|reference|boardorder|node|card|spec|instruction|agent|session|token|credential|toolentry|toolreport|toolsync|toolgrant|toolrevoke|executionclaim|executionstart|executionsplit|executionack|lifecycleprogress|lifecycleblock|lifecycleresume|lifecyclestop|lifecyclehandoff|assessmentaction|completioncomplete|completionclosure|completionconfirm|deliveryreport|deliveryconfirm|branching)-(?:new|edit|state):[0-9a-f-]{36}:(?:root|[0-9a-f-]{36}))$/.test(key)||!(value===null||typeof value==='string'&&value.length<=((/^acb:draft:v1:conversation:/.test(key)||/^acb:draft:v1:(?:candidate|candidateproposal|retrospective|retrospectiveticket|retrospectiveboard|reference|card|boardorder|spec|instruction|toolentry|toolreport|executionclaim|executionstart|executionsplit|executionack|lifecycleprogress|lifecycleblock|lifecycleresume|lifecyclestop|lifecyclehandoff|assessmentaction|completioncomplete|completionclosure|completionconfirm|deliveryreport|deliveryconfirm|branching)-/.test(key))?1500000:32768)))throw new Error('INVALID_DRAFT');
      const candidate=new Map(committed);
      if(value===null)candidate.delete(key);else{const parsed=JSON.parse(value);if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw new Error('INVALID_DRAFT');candidate.set(key,value);}
      commit(candidate);
    },
    clear(){commit(new Map());},
  };
}
