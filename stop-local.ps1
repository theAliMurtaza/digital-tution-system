$ErrorActionPreference = 'Stop'
$stateFile = Join-Path $PSScriptRoot '.local-processes.json'
if (-not (Test-Path -LiteralPath $stateFile)) { Write-Host 'No local process record found.'; exit }
$state = Get-Content -LiteralPath $stateFile -Raw | ConvertFrom-Json
foreach ($entry in @($state.api, $state.web)) {
    $process = Get-Process -Id $entry.id -ErrorAction SilentlyContinue
    if (-not $process) { continue }
    $recordedStart = if ($entry.started -is [datetime]) { $entry.started } else { [datetime]::Parse($entry.started, [Globalization.CultureInfo]::InvariantCulture, [Globalization.DateTimeStyles]::RoundtripKind) }
    if ($process.StartTime.ToUniversalTime().Ticks -ne $recordedStart.ToUniversalTime().Ticks) {
        throw "Process ID $($entry.id) was reused. Refusing to stop an unrelated process."
    }
    # Include Python's venv child and Next.js development worker.
    & taskkill.exe /PID $process.Id /T /F | Out-Null
    if ($LASTEXITCODE -ne 0 -and (Get-Process -Id $process.Id -ErrorAction SilentlyContinue)) { throw "Could not stop process $($process.Id)." }
}
Remove-Item -LiteralPath $stateFile
Write-Host 'Stopped the recorded TutorConnect local processes.'
