import {createStartupNative} from '@witchup/native-runtime/startup';
import {nativeChannel} from './local/native-channel.ts';
import {createCodexConnectionNative} from '@witchup/native-runtime/codex';
import {agentDirectory} from '@witchup/native-runtime/paths';
import {homedir} from 'node:os';
import {publishBridge} from './local/bridge-file.ts';
import {codexExecutable} from './local/codex/broker.ts';
import {pickNativeDirectory} from './local/codex/picker.ts';
import {randomBytes} from 'node:crypto';
import {existsSync} from 'node:fs';
import { createInterface } from 'node:readline';
import { join,resolve } from 'node:path';
import { readConfig } from './config.ts';
import { buildLocalApp } from './local/app.ts';
import { openStore } from './local/store.ts';
import { SecretVault,secureDataDirectory } from './local/secrets.ts';
import { registerWeb } from './local/web.ts';
import {prepareStartupUpgrade} from './local/upgrade.ts';
import {createBackupControl} from './local/backup-control.ts';
import {loadStartupTokenPepper} from './local/startup-secrets.ts';
import {cleanupInterruptedBackups} from './local/backup-staging.ts';

/** Native launcher supplies exactly one pairing message on a private pipe. */
async function pairingFromLauncher():Promise<string> {
  if(process.stdin.isTTY) throw new Error('NATIVE_LAUNCHER_REQUIRED');
  const lines=createInterface({input:process.stdin,crlfDelay:Infinity});
  try {
    for await(const line of lines) {
      if(line.length>1024) throw new Error('INVALID_BOOTSTRAP');
      const input=JSON.parse(line) as {pairing_code?:unknown};
      if(typeof input.pairing_code!=='string'||!/^[a-f0-9]{64}$/.test(input.pairing_code)) throw new Error('INVALID_BOOTSTRAP');
      return input.pairing_code;
    }
    throw new Error('NATIVE_LAUNCHER_REQUIRED');
  } finally {lines.close();}
}

try {
  const config=readConfig(process.env);
  const pairingCode=await pairingFromLauncher();
  if(process.connected)process.send?.({channel:'acb-startup',phase:'preflight'});
  secureDataDirectory(config.dataDirectory);
  await cleanupInterruptedBackups(config.dataDirectory);
  const vault=new SecretVault(config.dataDirectory);const pepperPath=join(config.dataDirectory,'secrets','token-pepper.dpapi');
  let tokenPepper:string|undefined;
  const startupUpgrade=await prepareStartupUpgrade(config.dataDirectory,{assertOriginalSecrets:needs=>{tokenPepper=loadStartupTokenPepper(vault,existsSync(pepperPath),needs);},backupKey:()=>vault.getOrCreate('upgrade-backup-key',()=>randomBytes(32).toString('hex'))});
  if(process.connected)process.send?.({channel:'acb-startup',phase:'ready'});
  const store=openStore(join(config.dataDirectory,'board.sqlite'));
  if(startupUpgrade.status==='created')store.db.prepare("UPDATE local_identity SET locale='zh-CN' WHERE singleton=1").run();
  if(!tokenPepper)throw Error('INVALID_TOKEN_PEPPER');
  const repositoryRoot=resolve(import.meta.dirname,'../../..');
  const codexConnection=createCodexConnectionNative({profileDirectory:join(agentDirectory(process.env),'codex'),skillDirectory:process.env.WITCHUP_SKILL_DIRECTORY??join(homedir(),'.agents','skills','witchup-codex'),sourcePath:join(repositoryRoot,'integrations','codex','witchup','SKILL.md'),nodeBinary:process.execPath,cliEntry:join(repositoryRoot,'apps','cli','dist','main.js'),...(process.env.WITCHUP_INSTALL_ROOT?{cliLauncher:join(process.env.WITCHUP_INSTALL_ROOT,'CLI.ps1')}:{})});
  const native=nativeChannel(store);
  const app=buildLocalApp({startup:createStartupNative({root:process.env.WITCHUP_INSTALL_ROOT}),browserAccess:process.env.WITCHUP_BACKGROUND==='1',...(process.env.WITCHUP_BACKGROUND==='1'?{nativeBridge:native.bridge}:{}),codexConnection,store,pairingCode,tokenPepper,nativeBackup:process.connected===true,installation:(process.env.WITCHUP_INSTALLATION??process.env.ACB_INSTALLATION)==='installer'?'installer':'development',native:{dataDirectory:config.dataDirectory,binary:codexExecutable(config.dataDirectory,process.env.WITCHUP_CODEX_BINARY??process.env.ACB_CODEX_BINARY),pickDirectory:pickNativeDirectory}});
  app.addHook('onClose',async()=>native.close());
  const backupControl=createBackupControl(store,config.dataDirectory);
  const onNativeMessage=(message:any)=>{if(!message||message.channel!=='acb-backup'||typeof message.id!=='string'||!/^[a-f0-9-]{36}$/.test(message.id))return;void backupControl(message.input,()=>{const hash=message.owner_session_hash;if(typeof hash!=='string'||!/^[a-f0-9]{64}$/.test(hash))throw Error('DRAFT_SESSION_EXPIRED');const live=store.db.prepare('SELECT * FROM owner_sessions WHERE token_hash=?').get(hash),day=86400000;if(!live||live.revoked||Number(live.created_at)+30*day<=Date.now()||Number(live.last_seen_at)+7*day<=Date.now())throw Error('DRAFT_SESSION_EXPIRED');}).then(data=>{if(process.connected)process.send?.({channel:'acb-backup',id:message.id,data});},error=>{const code=error instanceof Error&&/^[A-Z_]{1,80}$/.test(error.message)?error.message:'BACKUP_UNAVAILABLE';if(process.connected)process.send?.({channel:'acb-backup',id:message.id,error:code});});};
  process.on('message',onNativeMessage);app.addHook('onClose',async()=>{process.removeListener('message',onNativeMessage);if(process.connected)process.disconnect?.();});
  registerWeb(app,join(import.meta.dirname,'../../web/dist'));
  app.addHook('onClose',async()=>store.close());
  const close=()=>void app.close().catch(()=>{process.exitCode=1;});
  for(const signal of ['SIGINT','SIGTERM'] as const) process.once(signal,close);
  process.stdin.once('end',close);
  let removeBridge:(()=>void)|undefined;
  app.addHook('onClose',async()=>removeBridge?.());
  try {
    await app.listen({host:config.host,port:config.port});
    const address=app.server.address();
    if(!address||typeof address==='string') throw new Error('INVALID_LISTENER');
    removeBridge=publishBridge(config.dataDirectory,`http://127.0.0.1:${address.port}`);
    process.stdout.write(JSON.stringify({event:'listening',host:config.host,port:address.port,owner_id:store.identity.owner_id,locale:String(store.db.prepare('SELECT locale FROM local_identity WHERE singleton=1').get()!.locale)})+'\n');
    process.stdin.resume();
  } catch(error) {await app.close();throw error;}
} catch(error) {
  const code=error instanceof Error&&/^(?:TOKEN_PEPPER_MISSING|INVALID_TOKEN_PEPPER|OS_SECRET_STORE_UNAVAILABLE|UNSUPPORTED_SCHEMA|BACKUP_[A-Z_]+|UPGRADE_[A-Z_]+|MIGRATION_[A-Z_]+)$/.test(error.message)?error.message:'STARTUP_FAILED';
  process.stderr.write('Local application startup failed: '+code+'. Check native launch, private data directory and schema compatibility.\n');
  process.exitCode=1;
}
