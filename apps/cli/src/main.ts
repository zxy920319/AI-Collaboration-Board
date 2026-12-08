#!/usr/bin/env node
import {homedir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {useProfile} from './profile.ts';
import {runCommand} from './commands.ts';
import {ProtocolError} from './protocol.ts';
import {IdentityError} from './bridge.ts';

export async function readCredential(input=process.stdin,output=process.stderr):Promise<string> {
  if(!input.isTTY||!output.isTTY)throw Error('INTERACTIVE_LOGIN_REQUIRED');
  output.write('Session credential (hidden): ');
  return new Promise((resolve,reject) => {
    let value='';
    const finish=(error?:Error) => {
      input.setRawMode(false);input.pause();input.off('data',onData);output.write('\n');
      if(error)reject(error);else resolve(value);
    };
    const onData=(buffer:Buffer) => {
      for(const char of buffer.toString('utf8')) {
        if(char==='\u0003'){finish(Error('LOGIN_CANCELLED'));return;}
        if(char==='\r'||char==='\n'){finish();return;}
        if(char==='\u007f'||char==='\b')value=value.slice(0,-1);
        else value+=char;
        if(value.length>256){finish(Error('INVALID_CREDENTIAL'));return;}
      }
    };
    input.setRawMode(true);input.on('data',onData);input.resume();
  });
}

export async function main(argv:string[]):Promise<number> {
  try {
    if(argv.length<3||argv[0]!=='--profile'||!['login','status','context','claim','start','progress','complete','block','ack','resume','instruction-ack','retry'].includes(argv[2]!))throw Error('USAGE_ACB_PROFILE_NAME_LOGIN_OR_STATUS');
    const root=process.env.LOCALAPPDATA??join(homedir(),'.local','share');
    const options={directory:resolve(process.env.ACB_AGENT_DIR??join(root,'AI-Collaboration-Board','agent')),dataDirectory:resolve(process.env.ACB_DATA_DIR??join(root,'AI-Collaboration-Board','data'))};
    const basic=argv[2]==='login'||argv[2]==='status';
    if(basic&&argv.length!==3)throw Error('INVALID_ARGUMENTS');
    const identity=basic?await useProfile(options,argv[1]!,argv[2]==='login'?await readCredential():undefined):await useProfile(options,argv[1]!,undefined,access=>runCommand(access,argv.slice(2)));
    process.stdout.write(JSON.stringify(identity)+'\n');return 0;
  } catch(error) {
    const code=error instanceof Error&&/^[A-Z_]{1,80}$/.test(error.message)?error.message:'CLI_UNAVAILABLE';
    process.stdout.write(JSON.stringify({code,status:error instanceof IdentityError||error instanceof ProtocolError?error.status:0,request_id:error instanceof ProtocolError?error.requestId:null})+'\n');
    process.stderr.write(code+'\n');return 1;
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)process.exitCode=await main(process.argv.slice(2));
