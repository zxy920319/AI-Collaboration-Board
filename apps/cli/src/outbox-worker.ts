import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {knownBindings,useProfile,type ProfileOptions} from './profile.ts';
import {flushReports,readOutbox} from './outbox.ts';
export async function flushAllReports(options:ProfileOptions){let delivered=0,needsReview=0;for(const binding of knownBindings(options,'codex')){if(!existsSync(join(binding.directory,'outbox.dpapi')))continue;try{await useProfile({...options,projectId:binding.projectId,sessionKey:binding.sessionKey,native:binding.native},'codex',undefined,async access=>{if(!readOutbox(access).length)return;const result=await flushReports(access);delivered+=result.delivered;needsReview+=result.needsReview;});}catch{/* Preserve private queued facts; foreground commands report actionable authority failures. */}}return {delivered,needsReview};}
