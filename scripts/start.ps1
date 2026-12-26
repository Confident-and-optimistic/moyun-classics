# MOYUN launcher (ASCII only for Windows PowerShell 5.1 compatibility).
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File scripts\start.ps1 [-Port 8000] [-NoBrowser]
param(
  [int]$Port = 8000,
  [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'
$env:PYTHONUTF8 = '1'
$env:PYTHONIOENCODING = 'utf-8'
$root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root

if ($env:MOYUN_NO_BROWSER -eq '1') { $NoBrowser = $true }

# Pick up a DeepSeek key saved in the user environment if this shell did not inherit it.
# The key is read at launch time only; it is never written to project files or logs.
$savedDeepSeekKey = $null
if (-not $env:DEEPSEEK_API_KEY) {
  try { $savedDeepSeekKey = [Environment]::GetEnvironmentVariable('DEEPSEEK_API_KEY', 'User') } catch { }
  if ($savedDeepSeekKey) { $env:DEEPSEEK_API_KEY = $savedDeepSeekKey }
}

function Test-Moyun([int]$p) {
  try {
    $r = Invoke-WebRequest -UseBasicParsing -Uri ("http://127.0.0.1:{0}/api/health" -f $p) -TimeoutSec 1
    return ($r.StatusCode -eq 200 -and $r.Content -match '"service"\s*:')
  } catch {
    return $false
  }
}

function Test-PortBusy([int]$p) {
  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $iar = $client.BeginConnect('127.0.0.1', $p, $null, $null)
    if ($iar.AsyncWaitHandle.WaitOne(180)) {
      $client.EndConnect($iar)
      return $true
    }
    return $false
  } catch {
    return $false
  } finally {
    $client.Close()
  }
}

# 1) Find a free port, or reuse an already-running MOYUN service.
$chosen = 0
for ($p = $Port; $p -lt ($Port + 10); $p++) {
  if (Test-Moyun $p) {
    Write-Host ("MOYUN is already running: http://127.0.0.1:{0}" -f $p)
    if (-not $NoBrowser) { Start-Process ("http://127.0.0.1:{0}" -f $p) }
    exit 0
  }
  if (-not (Test-PortBusy $p)) {
    $chosen = $p
    break
  }
}
if ($chosen -eq 0) {
  Write-Host ("No free port in {0}-{1}. Close the application using that port and try again." -f $Port, ($Port + 9))
  exit 1
}

# 2) Locate a Python 3.8+ interpreter. The bundled runtime is preferred on this machine.
$candidates = @(
  (Join-Path $env:USERPROFILE '.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe'),
  (Join-Path $env:LOCALAPPDATA 'Programs\Python\Python312\python.exe'),
  (Join-Path $env:LOCALAPPDATA 'Programs\Python\Python311\python.exe'),
  (Join-Path $env:LOCALAPPDATA 'Programs\Python\Python310\python.exe'),
  (Join-Path $env:LOCALAPPDATA 'Programs\Python\Python39\python.exe'),
  (Join-Path $env:LOCALAPPDATA 'Programs\Python\Python38\python.exe'),
  'C:\Python312\python.exe', 'C:\Python311\python.exe', 'C:\Python310\python.exe'
)
$pyExe = $null
$pyArgs = @()
foreach ($c in $candidates) {
  if ($c -and (Test-Path -LiteralPath $c)) {
    try {
      $v = & $c -c "import sys; print(sys.version_info[0]*100+sys.version_info[1])" 2>$null
      if ($LASTEXITCODE -eq 0 -and ([int]($v | Select-Object -Last 1) -ge 308)) {
        $pyExe = $c
        break
      }
    } catch { }
  }
}
if (-not $pyExe) {
  $pyCmd = Get-Command 'py.exe' -ErrorAction SilentlyContinue
  if ($pyCmd) {
    try {
      $v = & $pyCmd.Source -3 -c "import sys; print(sys.version_info[0]*100+sys.version_info[1])" 2>$null
      if ($LASTEXITCODE -eq 0 -and ([int]($v | Select-Object -Last 1) -ge 308)) {
        $pyExe = $pyCmd.Source
        $pyArgs = @('-3')
      }
    } catch { }
  }
}
if (-not $pyExe) {
  $pyCmd = Get-Command 'python.exe' -ErrorAction SilentlyContinue
  if ($pyCmd) {
    try {
      $v = & $pyCmd.Source -c "import sys; print(sys.version_info[0]*100+sys.version_info[1])" 2>$null
      if ($LASTEXITCODE -eq 0 -and ([int]($v | Select-Object -Last 1) -ge 308)) { $pyExe = $pyCmd.Source }
    } catch { }
  }
}
if (-not $pyExe) {
  Write-Host "Python 3.8+ was not found. Please install Python 3.10+ from https://www.python.org/ and run this launcher again."
  exit 1
}

# 3) Start the platform (it seeds the SQLite database automatically on first run).
$runArgs = @('run.py', '--port', "$chosen")
if (-not $NoBrowser) { $runArgs += '--open' }
Write-Host ("[MOYUN] Python : {0}" -f $pyExe)
Write-Host ("[MOYUN] Address: http://127.0.0.1:{0}" -f $chosen)
Write-Host "[MOYUN] Press Ctrl+C in this window to stop the server."
& $pyExe @pyArgs @runArgs
exit $LASTEXITCODE
