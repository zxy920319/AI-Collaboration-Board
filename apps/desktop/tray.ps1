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
# Use the redirected stream directly. Console.In is a synchronized TextReader
# whose ReadLineAsync can block the UI thread on .NET Framework.
$stdin=[System.IO.StreamReader]::new([Console]::OpenStandardInput())
$read=$stdin.ReadLineAsync()
$timer=New-Object System.Windows.Forms.Timer
$timer.Interval=250
$timer.Add_Tick({if ($read.IsCompleted) {[System.Windows.Forms.Application]::Exit()}})
try {
 $timer.Start()
 [Console]::WriteLine('ready')
 [System.Windows.Forms.Application]::Run()
} finally {
 $timer.Dispose()
 $icon.Visible=$false
 $icon.Dispose()
 $menu.Dispose()
 $stdin.Dispose()
}
