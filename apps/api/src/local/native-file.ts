import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
const powershell=join(process.env.SystemRoot??'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');

/** Windows handle-based verification, not a second pathname-only check. */
function nativeFile(root:string,path:string,limit:number,inspect=false):Buffer|NativeFileMetadata {
  if(process.platform!=='win32') throw new Error('CAPABILITY_UNAVAILABLE');
  const script=String.raw`
$ErrorActionPreference='Stop'
Add-Type -TypeDefinition @'
using System;
using System.IO;
using System.Text;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;
public static class AcbNativeRead {
  [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)]
  static extern uint GetFinalPathNameByHandle(SafeFileHandle handle,StringBuilder buffer,uint length,uint flags);
  static void Verify(SafeFileHandle handle,string root) {
    var buffer=new StringBuilder(32768);
    uint length=GetFinalPathNameByHandle(handle,buffer,(uint)buffer.Capacity,0);
    if(length==0 || length>=buffer.Capacity) throw new IOException("DIRECTORY_DENIED");
    string final=buffer.ToString();
    if(final.StartsWith(@"\\?\UNC\",StringComparison.OrdinalIgnoreCase)) final=@"\\"+final.Substring(8);
    else if(final.StartsWith(@"\\?\")) final=final.Substring(4);
    string prefix=Path.GetFullPath(root).TrimEnd('\\','/')+"\\";
    if(!final.StartsWith(prefix,StringComparison.OrdinalIgnoreCase)) throw new IOException("DIRECTORY_DENIED");
  }
  [DllImport("kernel32.dll",SetLastError=true)]
  static extern bool GetFileTime(SafeFileHandle handle,out long creation,out long access,out long write);
  public static string Inspect(string root,string path) {
    using(var file=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.Read)) {
      Verify(file.SafeFileHandle,root);long creation,access,write;
      if(!GetFileTime(file.SafeFileHandle,out creation,out access,out write)) throw new IOException("DIRECTORY_DENIED");
      long length=file.Length;Verify(file.SafeFileHandle,root);
      return length.ToString(System.Globalization.CultureInfo.InvariantCulture)+"|"+DateTime.FromFileTimeUtc(write).ToString("o");
    }
  }
  public static byte[] Read(string root,string path,int maximum) {
    using(var file=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.Read)) {
      Verify(file.SafeFileHandle,root);
      if(file.Length>maximum) throw new IOException("PAYLOAD_TOO_LARGE");
      var buffer=new byte[maximum+1];int used=0;
      while(used<buffer.Length) {int n=file.Read(buffer,used,buffer.Length-used);if(n==0)break;used+=n;}
      if(used>maximum) throw new IOException("PAYLOAD_TOO_LARGE");
      Verify(file.SafeFileHandle,root);
      Array.Resize(ref buffer,used);return buffer;
    }
  }
}
'@
try {
  $request=[Console]::In.ReadToEnd() | ConvertFrom-Json
  if($request.inspect) {
    $metadata=[AcbNativeRead]::Inspect($request.root,$request.path).Split('|')
    @{byte_length=[long]$metadata[0];modified_at=$metadata[1]} | ConvertTo-Json -Compress
  } else {
    $bytes=[AcbNativeRead]::Read($request.root,$request.path,[int]$request.limit)
    @{data=[Convert]::ToBase64String($bytes)} | ConvertTo-Json -Compress
  }
} catch {
  $message=$_.Exception.ToString()
  if($message.Contains('PAYLOAD_TOO_LARGE')) { @{error='PAYLOAD_TOO_LARGE'} | ConvertTo-Json -Compress }
  else { @{error='DIRECTORY_DENIED'} | ConvertTo-Json -Compress }
}`;
  let result:{data?:string;error?:string;byte_length?:number;modified_at?:string};
  try {
    result=JSON.parse(execFileSync(powershell,['-NoProfile','-NonInteractive','-Command',script],{
      input:JSON.stringify({root,path,limit,inspect}),encoding:'utf8',windowsHide:true,timeout:15000,maxBuffer:Math.ceil((limit+1)*1.5)+4096,stdio:['pipe','pipe','pipe'],
    }));
  } catch {throw new Error('DIRECTORY_DENIED');}
  if(result.error) throw new Error(result.error);
  if(inspect){if(!Number.isSafeInteger(result.byte_length)||result.byte_length!<0||typeof result.modified_at!=='string'||!Number.isFinite(Date.parse(result.modified_at)))throw new Error('DIRECTORY_DENIED');return {byte_length:result.byte_length!,modified_at:result.modified_at};}
  if(typeof result.data!=='string') throw new Error('DIRECTORY_DENIED');
  return Buffer.from(result.data,'base64');
}

export type NativeFileMetadata={byte_length:number;modified_at:string};
export const readNativeFile=(root:string,path:string,limit:number):Buffer=>nativeFile(root,path,limit) as Buffer;
export const inspectNativeFile=(root:string,path:string):NativeFileMetadata=>nativeFile(root,path,0,true) as NativeFileMetadata;
