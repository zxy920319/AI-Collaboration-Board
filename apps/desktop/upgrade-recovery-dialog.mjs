import {spawn} from 'node:child_process';
import {join} from 'node:path';

const powershell=()=>join(process.env.SystemRoot??'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
async function native(script,input){
 if(process.platform!=='win32')throw Error('CAPABILITY_UNAVAILABLE');
 const encoded=JSON.stringify(input);if(Buffer.byteLength(encoded)>65536)throw Error('INVALID_UPGRADE_POINT_OPERATION');
 return new Promise((resolve,reject)=>{
  const child=spawn(powershell(),['-NoProfile','-STA','-Command',script],{windowsHide:true,stdio:['pipe','pipe','pipe']});let output='',bytes=0;
  child.stdout.on('data',data=>{bytes+=data.length;if(bytes>65536){child.kill();return;}output+=data.toString('utf8');});child.stderr.resume();
  child.once('error',()=>reject(Error('CAPABILITY_UNAVAILABLE')));child.once('close',code=>{if(code!==0||bytes>65536){reject(Error('CAPABILITY_UNAVAILABLE'));return;}try{resolve(JSON.parse(output));}catch{reject(Error('INVALID_UPGRADE_POINT_OPERATION'));}});
  child.stdin.on('error',()=>{});child.stdin.end(encoded);
 });
}
const prefix=String.raw`$ErrorActionPreference='Stop'
[Console]::InputEncoding=[Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$dialogInput=[Console]::In.ReadToEnd() | ConvertFrom-Json
`;
export async function chooseUpgradeRecovery(input){
 const script=prefix+String.raw`
$form=New-Object Windows.Forms.Form
$form.Text='Recovery points / 升级恢复点'
$form.ClientSize=New-Object Drawing.Size(920,620)
$form.StartPosition='CenterScreen'
$form.FormBorderStyle='FixedDialog'; $form.MaximizeBox=$false
$form.AutoScaleMode=[Windows.Forms.AutoScaleMode]::Font
$script:choice=@{action='cancel'}
function Label($text,$x,$y,$width,$height){$v=New-Object Windows.Forms.Label;$v.Text=$text;$v.SetBounds($x,$y,$width,$height);$form.Controls.Add($v);return $v}
function Button($text,$x,$y,$width){$v=New-Object Windows.Forms.Button;$v.Text=$text;$v.SetBounds($x,$y,$width,44);$form.Controls.Add($v);return $v}
[void](Label $dialogInput.message 18 12 880 94)
[void](Label 'Upgrade points: archive keeps the data / 升级恢复点：归档保留内容' 18 110 880 22)
$points=New-Object Windows.Forms.ListBox;$points.SetBounds(18,134,880,126);$form.Controls.Add($points)
foreach($row in @($dialogInput.points)){[void]$points.Items.Add(($row.modified_at+'  | '+('{0:N1}' -f ($row.byte_length/1MB))+' MB | '+$row.location))}
$archive=Button 'Archive / 归档保留' 18 270 218
$restore=Button 'Recover copy / 取回独立副本' 248 270 226
$previous=Button 'Previous / 上一页' 492 270 180
$next=Button 'Next / 下一页' 686 270 180
$archive.Enabled=$false;$restore.Enabled=$false;$previous.Enabled=($dialogInput.offset -gt 0);$next.Enabled=$dialogInput.has_more
$points.Add_SelectedIndexChanged({$restore.Enabled=($points.SelectedIndex -ge 0);$archive.Enabled=($points.SelectedIndex -ge 0 -and $dialogInput.points[$points.SelectedIndex].location -eq 'active')})
$archive.Add_Click({if([Windows.Forms.MessageBox]::Show('Keep this recovery point in the archive and free a slot? / 将此恢复点归档保留，为下次升级腾出位置？','Confirm / 确认',[Windows.Forms.MessageBoxButtons]::YesNo,[Windows.Forms.MessageBoxIcon]::Question,[Windows.Forms.MessageBoxDefaultButton]::Button2) -eq [Windows.Forms.DialogResult]::Yes){$script:choice=@{action='archive';index=$points.SelectedIndex};$form.Close()}})
$restore.Add_Click({$script:choice=@{action='restore';index=$points.SelectedIndex};$form.Close()})
$previous.Add_Click({$script:choice=@{action='previous'};$form.Close()});$next.Add_Click({$script:choice=@{action='next'};$form.Close()})
[void](Label 'Ready copies: opening does not overwrite the original / 已取回副本：打开不会覆盖原工作区' 18 332 880 24)
$copies=New-Object Windows.Forms.ListBox;$copies.SetBounds(18,360,880,108);$form.Controls.Add($copies)
foreach($row in @($dialogInput.recoveries)){[void]$copies.Items.Add(($row.restored_at+' | Recovered copy / 恢复副本'))}
$open=Button 'Open selected copy / 打开选中副本' 18 480 300;$open.Enabled=$false
$copies.Add_SelectedIndexChanged({$open.Enabled=($copies.SelectedIndex -ge 0)})
$open.Add_Click({$script:choice=@{action='open_recovered';index=$copies.SelectedIndex};$form.Close()})
$show=Button 'Show data folder / 查看数据文件夹' 338 480 310;$show.Add_Click({$script:choice=@{action='show_folder'};$form.Close()})
$retry=Button 'Retry startup / 重试启动' 18 550 260;$retry.Add_Click({$script:choice=@{action='retry'};$form.Close()})
$cancel=Button 'Cancel / 取消并退出' 650 550 248;$cancel.Add_Click({$script:choice=@{action='cancel'};$form.Close()})
$form.CancelButton=$cancel;$form.AcceptButton=$cancel
try{[void]$form.ShowDialog();$script:choice | ConvertTo-Json -Compress}finally{$form.Dispose()}
`;
 return native(script,input);
}
export async function notifyUpgradeRecovery(message){
 await native(prefix+String.raw`[void][Windows.Forms.MessageBox]::Show($dialogInput.message,'Recovery / 恢复',[Windows.Forms.MessageBoxButtons]::OK,[Windows.Forms.MessageBoxIcon]::Information); @{ok=$true} | ConvertTo-Json -Compress`,{message});
}
export async function withUpgradeProgress(kind,run){
 if(process.platform!=='win32')return run();
 const script=prefix+String.raw`$form=New-Object Windows.Forms.Form;$form.Text='Working / 正在处理';$form.ClientSize=New-Object Drawing.Size(600,150);$form.StartPosition='CenterScreen';$form.ControlBox=$false
$label=New-Object Windows.Forms.Label;$label.Text=$dialogInput.message;$label.SetBounds(20,20,560,70);$form.Controls.Add($label)
$bar=New-Object Windows.Forms.ProgressBar;$bar.Style='Marquee';$bar.SetBounds(20,104,560,24);$form.Controls.Add($bar);try{[void]$form.ShowDialog()}finally{$form.Dispose()}`;
 const child=spawn(powershell(),['-NoProfile','-STA','-Command',script],{windowsHide:true,stdio:['pipe','ignore','ignore']});child.on('error',()=>{});child.stdin.on('error',()=>{});
 child.stdin.end(JSON.stringify({message:kind==='archive'?'Archiving the selected point. Its data is kept. / 正在归档选中恢复点，内容会保留。':'Recovering an inactive independent copy. Original work is kept. / 正在取回停用权限的独立副本，原工作区保留。'}));
 try{return await run();}finally{child.kill();}
}
