param([switch]$ValidateOnly)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$cli = Join-Path $projectRoot 'src\cli.mjs'
$logFile = Join-Path $projectRoot 'logs\scheduled-task.log'

function Write-RunnerError([string]$message) {
  try {
    New-Item -ItemType Directory -Path (Split-Path -Parent $logFile) -Force | Out-Null
    $line = "{0} [ERROR] scheduled runner: {1}" -f (Get-Date).ToUniversalTime().ToString('o'), $message
    Add-Content -LiteralPath $logFile -Value $line -Encoding UTF8
  } catch {}
}

try {
  $node = (Get-Command node.exe -ErrorAction Stop).Source
  if ($ValidateOnly) {
    & $node --version | Out-Null
    exit $LASTEXITCODE
  }

  # Scheduled tasks may inherit a narrower PATH than an interactive shell.
  # Prepend the resolved Node directory before launching the CLI directly.
  $nodeDirectory = Split-Path -Parent $node
  if ($nodeDirectory) { $env:Path = $nodeDirectory + ';' + $env:Path }
  $startInfo = New-Object System.Diagnostics.ProcessStartInfo
  $startInfo.FileName = $node
  $startInfo.Arguments = '--disable-warning=ExperimentalWarning "' + $cli + '" sync --scheduled'
  $startInfo.WorkingDirectory = $projectRoot
  $startInfo.UseShellExecute = $false
  $startInfo.CreateNoWindow = $true
  $startInfo.RedirectStandardOutput = $true
  $startInfo.RedirectStandardError = $true
  $utf8 = New-Object System.Text.UTF8Encoding($false)
  $startInfo.StandardOutputEncoding = $utf8
  $startInfo.StandardErrorEncoding = $utf8
  $process = New-Object System.Diagnostics.Process
  $process.StartInfo = $startInfo
  $process.Start() | Out-Null
  $stdout = $process.StandardOutput.ReadToEnd()
  $stderr = $process.StandardError.ReadToEnd()
  $process.WaitForExit()
  if ($stdout) { Add-Content -LiteralPath $logFile -Value $stdout.TrimEnd() -Encoding UTF8 }
  if ($stderr) { Add-Content -LiteralPath $logFile -Value $stderr.TrimEnd() -Encoding UTF8 }
  exit $process.ExitCode
} catch {
  Write-RunnerError $_.Exception.Message
  exit 1
}
