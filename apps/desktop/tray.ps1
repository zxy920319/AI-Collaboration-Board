$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()
$icon=New-Object System.Windows.Forms.NotifyIcon
$icon.Icon=[System.Drawing.SystemIcons]::Application
$icon.Text='Witchup - Running'
$menu=New-Object System.Windows.Forms.ContextMenuStrip
$open=$menu.Items.Add('Open Witchup')
$settings=$menu.Items.Add('Settings')
$quit=$menu.Items.Add('Quit background service')
$open.Add_Click({[Console]::WriteLine('open')})
$settings.Add_Click({[Console]::WriteLine('settings')})
$quit.Add_Click({[Console]::WriteLine('quit')})
$icon.Add_DoubleClick({[Console]::WriteLine('open')})
$icon.ContextMenuStrip=$menu
$icon.Visible=$true
Add-Type -TypeDefinition @"
using System;
using System.Threading.Tasks;
public static class WitchupTrayInput {
 public static Task<string> Read() { return Task.Run(() => Console.ReadLine()); }
}
"@
$read=[WitchupTrayInput]::Read()
$timer=New-Object System.Windows.Forms.Timer
$timer.Interval=250
$timer.Add_Tick({if ($read.IsCompleted) {$timer.Stop();$icon.Visible=$false;$icon.Dispose();[System.Windows.Forms.Application]::Exit()}})
$timer.Start()
[Console]::WriteLine('ready')
try {[System.Windows.Forms.Application]::Run()} finally {$icon.Visible=$false;$icon.Dispose()}
