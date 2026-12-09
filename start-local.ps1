param([switch]$Install, [switch]$Production)
$ErrorActionPreference = 'Stop'
$projectRoot = $PSScriptRoot
$apiRoot = Join-Path $projectRoot 'backend'
$webRoot = Join-Path $projectRoot 'frontend'
$tempRoot = Join-Path $projectRoot '.tmp'
New-Item -ItemType Directory -Force -Path $tempRoot | Out-Null
$env:TEMP = $tempRoot
$env:TMP = $tempRoot
$pythonPath = Join-Path $apiRoot '.venv/Scripts/python.exe'
if ($Install -or -not (Test-Path -LiteralPath $pythonPath)) {
    Push-Location $apiRoot
    try {
        py -3.11 -m venv .venv
        if ($LASTEXITCODE -ne 0) { throw 'Python 3.11 is required, or create backend/.venv with Python 3.12.' }
        & $pythonPath -m pip install -r requirements.txt
        if ($LASTEXITCODE -ne 0) { throw 'Python dependency installation failed.' }
    } finally { Pop-Location }
}
if ($Install -or -not (Test-Path -LiteralPath (Join-Path $webRoot 'node_modules'))) {
    Push-Location $webRoot
    try {
        npm.cmd ci --cache (Join-Path $tempRoot 'npm-cache')
        if ($LASTEXITCODE -ne 0) { throw 'Frontend dependency installation failed.' }
    } finally { Pop-Location }
}
if (-not (Test-Path -LiteralPath (Join-Path $apiRoot '.env'))) { Copy-Item -LiteralPath (Join-Path $apiRoot '.env.example') -Destination (Join-Path $apiRoot '.env') }
if ((Get-Content -LiteralPath (Join-Path $apiRoot '.env') -Raw) -match 'DATABASE_URL=postgresql') {
    Push-Location $projectRoot
    try {
        docker info --format '{{.ServerVersion}}' 2>$null | Out-Null
        if ($LASTEXITCODE -ne 0) { throw 'Start Docker Desktop, wait for the engine to be ready, then run this script again.' }
        docker compose up -d --wait db redis
        if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL/Redis could not start. Check Docker Desktop.' }
    } finally { Pop-Location }
}
$existingApi = Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue
$existingWeb = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
if ($existingApi -or $existingWeb) { throw 'Port 8000 or 3000 is already in use. Stop the existing app before starting another copy.' }
Push-Location $apiRoot
try {
    & $pythonPath -m alembic upgrade head
    if ($LASTEXITCODE -ne 0) { throw 'Database migration failed. See the message above.' }
} finally { Pop-Location }
if ($Production) {
    Push-Location $webRoot
    try {
        npm.cmd run build
        if ($LASTEXITCODE -ne 0) { throw 'Production build failed.' }
        Copy-Item -LiteralPath (Join-Path $webRoot 'public') -Destination (Join-Path $webRoot '.next/standalone') -Recurse -Force
        Copy-Item -LiteralPath (Join-Path $webRoot '.next/static') -Destination (Join-Path $webRoot '.next/standalone/.next') -Recurse -Force
    } finally { Pop-Location }
}
$apiProcess = Start-Process -FilePath $pythonPath -ArgumentList '-m uvicorn app.main:app --host 127.0.0.1 --port 8000' -WorkingDirectory $apiRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $tempRoot 'api.log') -RedirectStandardError (Join-Path $tempRoot 'api-error.log')
$nodePath = (Get-Command node.exe).Source
$env:HOSTNAME = '127.0.0.1'
$env:PORT = '3000'
$webArguments = if ($Production) { '"' + (Join-Path $webRoot '.next/standalone/server.js') + '"' } else { '"' + (Join-Path $webRoot 'node_modules/next/dist/bin/next') + '" dev --hostname 127.0.0.1 --port 3000' }
$webProcess = Start-Process -FilePath $nodePath -ArgumentList $webArguments -WorkingDirectory $webRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $tempRoot 'web.log') -RedirectStandardError (Join-Path $tempRoot 'web-error.log')
@{ api = @{ id=$apiProcess.Id; started=$apiProcess.StartTime.ToUniversalTime().ToString('o') }; web = @{ id=$webProcess.Id; started=$webProcess.StartTime.ToUniversalTime().ToString('o') } } | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath (Join-Path $projectRoot '.local-processes.json')
Write-Host 'TutorConnect PK is starting at http://localhost:3000'
Write-Host 'API docs: http://localhost:8000/docs'
Write-Host 'Use .\stop-local.ps1 to stop these processes.'
