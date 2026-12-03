import { execFileSync } from 'node:child_process';
import { closeSync,fsyncSync,linkSync,openSync,unlinkSync,chmodSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, parse, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
const powershell=join(process.env.SystemRoot??'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');

/** Restrict only an application-owned data root, never arbitrary existing content. */
export function secureDataDirectory(path:string):void {
  const root=resolve(path);
  if(root===parse(root).root) throw new Error('UNSAFE_DATA_DIRECTORY');
  mkdirSync(root,{recursive:true,mode:0o700});
  if(lstatSync(root).isSymbolicLink()||realpathSync(root).toLowerCase()!==root.toLowerCase()) throw new Error('UNSAFE_DATA_DIRECTORY');
  const marker=join(root,'.acb-data');
  if(!existsSync(marker)) {
    if(readdirSync(root).length) throw new Error('UNMANAGED_DATA_DIRECTORY');
    writeFileSync(marker,'AI-Collaboration-Board local data\n',{flag:'wx',mode:0o600});
  }
  if(process.platform==='win32') {
    const script=String.raw`
$ErrorActionPreference='Stop'
$root=[Console]::In.ReadToEnd()
$owner=[Security.Principal.WindowsIdentity]::GetCurrent().User
$system=New-Object Security.Principal.SecurityIdentifier('S-1-5-18')
function Set-Private([string]$path) {
  $attributes=[IO.File]::GetAttributes($path)
  if(($attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'UNSAFE_DATA_DIRECTORY' }
  $directory=($attributes -band [IO.FileAttributes]::Directory) -ne 0
  if($directory) { $acl=New-Object Security.AccessControl.DirectorySecurity; $inherit=[Security.AccessControl.InheritanceFlags]'ContainerInherit,ObjectInherit' }
  else { $acl=New-Object Security.AccessControl.FileSecurity; $inherit=[Security.AccessControl.InheritanceFlags]::None }
  $acl.SetAccessRuleProtection($true,$false)
  foreach($sid in @($owner,$system)) {
    $rule=New-Object Security.AccessControl.FileSystemAccessRule($sid,[Security.AccessControl.FileSystemRights]::FullControl,$inherit,[Security.AccessControl.PropagationFlags]::None,[Security.AccessControl.AccessControlType]::Allow)
    $acl.AddAccessRule($rule)
  }
  if($directory) { [IO.Directory]::SetAccessControl($path,$acl) }
  else { [IO.File]::SetAccessControl($path,$acl) }
  if($directory) { foreach($child in [IO.Directory]::EnumerateFileSystemEntries($path)) { Set-Private $child } }
}
Set-Private $root`;
    try {execFileSync(powershell,['-NoProfile','-NonInteractive','-Command',script],{input:root,windowsHide:true,stdio:['pipe','pipe','pipe'],timeout:30000});}
    catch(cause) {throw new Error('PRIVATE_DIRECTORY_UNAVAILABLE',{cause});}
  } else chmodSync(root,0o700);
}

function dpapi(value:Buffer,decode:boolean):Buffer {
  if(process.platform!=='win32') throw new Error('OS_SECRET_STORE_UNAVAILABLE');
  const operation=decode?'Unprotect':'Protect';
  const script=`Add-Type -AssemblyName System.Security; $data=[Convert]::FromBase64String([Console]::In.ReadToEnd()); [Convert]::ToBase64String([Security.Cryptography.ProtectedData]::${operation}($data,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser))`;
  try {
    return Buffer.from(execFileSync(powershell,['-NoProfile','-NonInteractive','-Command',script],{input:value.toString('base64'),encoding:'utf8',windowsHide:true,timeout:15000,maxBuffer:1024*1024,stdio:['pipe','pipe','pipe']}).trim(),'base64');
  } catch {throw new Error('OS_SECRET_STORE_UNAVAILABLE');}
}
export class SecretVault {
  private directory:string;
  constructor(dataRoot:string) {
    this.directory=join(dataRoot,'secrets');mkdirSync(this.directory,{recursive:true,mode:0o700});
    if(lstatSync(this.directory).isSymbolicLink()||realpathSync(this.directory).toLowerCase()!==resolve(this.directory).toLowerCase()) throw new Error('UNSAFE_DATA_DIRECTORY');
  }
  private file(key:string):string {
    if(!/^[a-z][a-z0-9_-]{0,63}$/.test(key)) throw new Error('INVALID_SECRET_KEY');
    return join(this.directory,key+'.dpapi');
  }
  set(key:string,value:string):void {
    const file=this.file(key);const encrypted=dpapi(Buffer.from(value,'utf8'),false);
    const temporary=join(dirname(file),randomBytes(16).toString('hex')+'.tmp');
    writeFileSync(temporary,encrypted,{flag:'wx',mode:0o600});renameSync(temporary,file);
  }
  /** Publish a complete encrypted value once; concurrent starters read the winner. */
  getOrCreate(key:string,create:()=>string):string {
    const target=this.file(key);if(existsSync(target))return this.get(key);
    const temporary=join(this.directory,randomBytes(16).toString('hex')+'.tmp');
    const encrypted=dpapi(Buffer.from(create(),'utf8'),false);
    const fd=openSync(temporary,'wx',0o600);
    try{writeFileSync(fd,encrypted);fsyncSync(fd);}finally{closeSync(fd);}
    try{
      try{linkSync(temporary,target);}catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;}
      return this.get(key);
    }finally{unlinkSync(temporary);}
  }
  get(key:string):string {return dpapi(readFileSync(this.file(key)),true).toString('utf8');}
}
