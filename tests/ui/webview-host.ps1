# Windows only, and only for the browser tests.
#
# Hosts the WebView2 runtime (the Edge engine that ships with Windows) in a
# window that is never seen, with a DevTools port for the tests to connect to.
# tests/ui/browser.mjs starts it on a computer where Edge and Chrome cannot be
# started directly. Nothing is installed and nothing is downloaded: it uses the
# runtime Windows already has, and the three WebView2 SDK files from a folder
# that already holds them (-Sdk).
#
# It stops when the stop file appears, or when the process that started it has gone.
param(
  [Parameter(Mandatory = $true)][int]$Port,
  [Parameter(Mandatory = $true)][string]$UserData,
  [Parameter(Mandatory = $true)][string]$StopFile,
  [Parameter(Mandatory = $true)][string]$Sdk,
  [int]$ParentId = 0
)
$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type -Path (Join-Path $Sdk 'Microsoft.Web.WebView2.Core.dll')
Add-Type -Path (Join-Path $Sdk 'Microsoft.Web.WebView2.WinForms.dll')
[Microsoft.Web.WebView2.Core.CoreWebView2Environment]::SetLoaderDllFolderPath($Sdk)

# The page must keep running at full speed although nobody can see the window.
$env:WEBVIEW2_USER_DATA_FOLDER = $UserData
$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = "--remote-debugging-port=$Port --mute-audio --disable-features=CalculateNativeWinOcclusion --disable-backgrounding-occluded-windows --disable-renderer-backgrounding --disable-background-timer-throttling"

Add-Type -ReferencedAssemblies System.Windows.Forms -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Windows.Forms;
public class QuietForm : Form {
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr window, int command);
  protected override bool ShowWithoutActivation { get { return true; } }
  protected override CreateParams CreateParams {
    get {
      CreateParams p = base.CreateParams;
      p.ExStyle |= 0x08000000; // WS_EX_NOACTIVATE: never takes the keyboard
      p.ExStyle |= 0x00000080; // WS_EX_TOOLWINDOW: no taskbar button, not in Alt+Tab
      return p;
    }
  }
  // A program started with its window hidden has its first "show" ignored. Ask again.
  public void ShowQuietly() { ShowWindow(Handle, 4); } // SW_SHOWNOACTIVATE
}
'@

$form = New-Object QuietForm
$form.FormBorderStyle = 'None'
$form.ShowInTaskbar = $false
$form.StartPosition = 'Manual'
$form.Location = New-Object System.Drawing.Point(-20000, -20000) # far off every screen
$form.Size = New-Object System.Drawing.Size(402, 874)

$view = New-Object Microsoft.Web.WebView2.WinForms.WebView2
$view.Dock = 'Fill'
$form.Controls.Add($view)
$view.Source = [Uri]'about:blank'

$script:shown = $false
$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 300
$timer.Add_Tick({
  if (-not $script:shown) { $script:shown = $true; $form.ShowQuietly() }
  $over = Test-Path -LiteralPath $StopFile
  if (-not $over -and $ParentId -gt 0) {
    try { [void][System.Diagnostics.Process]::GetProcessById($ParentId) } catch { $over = $true }
  }
  if ($over) { $timer.Stop(); $form.Close() }
})
$timer.Start()

[System.Windows.Forms.Application]::Run($form)
