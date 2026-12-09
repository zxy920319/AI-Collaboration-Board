import {existsSync,readFileSync} from 'node:fs';
import {join,isAbsolute} from 'node:path';
import {spawn} from 'node:child_process';
export async function ensureService({dataDirectory,resolveBridge,launch,force=false}){
 try{return resolveBridge(dataDirectory);}catch{}
 if(!force&&existsSync(join(dataDirectory,'.witchup-explicit-exit')))throw Error('SERVICE_EXPLICITLY_STOPPED');
 const start=launch??(()=>{let saved;try{saved=JSON.parse(readFileSync(join(dataDirectory,'service.json'),'utf8'));}catch{throw Error('BRIDGE_NOT_RUNNING');}if(!isAbsolute(saved.executable)||!Array.isArray(saved.args)||saved.args.some(a=>typeof a!=='string')||!existsSync(saved.executable))throw Error('BRIDGE_NOT_RUNNING');const child=spawn(saved.executable,saved.args,{detached:true,windowsHide:true,stdio:'ignore',env:{...process.env,WITCHUP_DATA_DIR:dataDirectory}});child.on('error',()=>{});child.unref();});
 start();for(let attempt=0;attempt<30;attempt++){try{return resolveBridge(dataDirectory);}catch{}await new Promise(r=>setTimeout(r,500));}throw Error('BRIDGE_NOT_RUNNING');
}
