import {existsSync,readFileSync,writeFileSync,renameSync,unlinkSync,lstatSync} from 'node:fs';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {knownBindings,useProfile,authorizationFingerprint,protect,type ProfileOptions} from './profile.ts';
import {flushReports,readOutbox} from './outbox.ts';
export async function flushAllReports(options:ProfileOptions){
 let delivered=0,needsReview=0,parked=0;const crypt=options.protect??protect;let fingerprint:string;
 try{fingerprint=authorizationFingerprint(options,'codex');}catch{return {delivered,needsReview,parked};}
 for(const binding of knownBindings(options,'codex')){
  if(!existsSync(join(binding.directory,'outbox.dpapi')))continue;
  const file=join(binding.directory,'outbox-authority.dpapi');
  if(existsSync(file)){if(lstatSync(file).isSymbolicLink())throw Error('UNSAFE_PROFILE_DIRECTORY');const saved=JSON.parse(crypt(readFileSync(file),true).toString('utf8'));if(saved.credential_fingerprint===fingerprint){parked++;continue;}unlinkSync(file);}
  try{await useProfile({...options,projectId:binding.projectId,sessionKey:binding.sessionKey,native:binding.native},'codex',undefined,async access=>{if(!readOutbox(access).length)return;const result=await flushReports(access);delivered+=result.delivered;needsReview+=result.needsReview;});}
  catch(error){const status=error instanceof Error&&'status' in error?error.status:0;if(status===401||status===403){const temp=file+'.'+randomUUID()+'.tmp';try{writeFileSync(temp,crypt(Buffer.from(JSON.stringify({credential_fingerprint:fingerprint,reason:error instanceof Error?error.message:'FORBIDDEN',parked_at:new Date().toISOString()})),false),{flag:'wx',mode:0o600});renameSync(temp,file);parked++;}finally{if(existsSync(temp))unlinkSync(temp);}}/* Transient service failure preserves the original encrypted queue for later. */}
 }
 return {delivered,needsReview,parked};
}
