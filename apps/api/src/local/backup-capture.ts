import {backup} from 'node:sqlite';
import {lstat,open,link,unlink,statfs} from 'node:fs/promises';
import {dirname,basename,join} from 'node:path';
import {randomUUID} from 'node:crypto';
import type {Store} from './store.ts';
type Options={rate?:number;deadline_ms?:number;progress?:(info:{totalPages:number;remainingPages:number})=>void;availableBytes?:()=>Promise<bigint>};
/** Internal private staging only. Raw physical SQLite is not a user-exported backup. */
export async function captureSqlite(store:Store,target:string,options:Options={}){
 const rate=options.rate??128,deadline=options.deadline_ms??30000;if(!Number.isSafeInteger(rate)||rate<1||rate>4096||!Number.isSafeInteger(deadline)||deadline<1||deadline>300000)throw Error('INVALID_BACKUP_OPTIONS');
 try{await lstat(target);throw Error('BACKUP_TARGET_EXISTS');}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
 const parent=dirname(target),directory=await lstat(parent);if(!directory.isDirectory()||directory.isSymbolicLink())throw Error('INVALID_BACKUP_LOCATION');
 const pages=Number(store.db.prepare('PRAGMA page_count').get()!.page_count),pageSize=Number(store.db.prepare('PRAGMA page_size').get()!.page_size),estimate=pages*pageSize;if(!Number.isSafeInteger(estimate)||estimate<1||estimate>64*1024*1024*1024)throw Error('BACKUP_TOO_LARGE');
 const free=options.availableBytes?await options.availableBytes():await statfs(parent,{bigint:true}).then(info=>info.bavail*info.bsize);if(free<BigInt(estimate)+16n*1024n*1024n)throw Error('BACKUP_SPACE_REQUIRED');
 const temporary=join(parent,'.'+basename(target)+'.partial-'+randomUUID());let created=false;
 try{const owned=await open(temporary,'wx',0o600);created=true;await owned.close();const started=Date.now();const copied=await backup(store.db,temporary,{rate,progress:info=>{if(Date.now()-started>deadline)throw Error('BACKUP_TIMEOUT');options.progress?.(info);}});const durable=await open(temporary,'r+');try{await durable.sync();}finally{await durable.close();}await link(temporary,target);return {pages:copied,estimated_bytes:estimate};}
 finally{if(created)for(const suffix of ['','-wal','-shm','-journal'])await unlink(temporary+suffix).catch(()=>{});}
}
