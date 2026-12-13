param([switch]$ResetKey)
$ErrorActionPreference = 'Stop'
$secretDir = Join-Path $PSScriptRoot '.local'
$secretFile = Join-Path $secretDir 'deepseek-key.dpapi'
$buildJar = Join-Path $PSScriptRoot 'spring-backend\target\guhai-server.jar'
$server = $null
try {
    if (!(Get-Command java -ErrorAction SilentlyContinue)) { throw 'Java 17 or newer is required.' }
    if (!(Test-Path -LiteralPath $buildJar)) { throw 'Build first: mvn -f spring-backend/pom.xml package' }
    $buildHash = (Get-FileHash -LiteralPath $buildJar -Algorithm SHA256).Hash
    $runtimeDir = Join-Path $secretDir 'runtime'
    New-Item -ItemType Directory -Force -Path $runtimeDir | Out-Null
    $runtimeJar = Join-Path $runtimeDir ('guhai-' + $buildHash + '.jar')
    # Never replace a JAR that a live JVM may still be reading.
    if (!(Test-Path -LiteralPath $runtimeJar)) { Copy-Item -LiteralPath $buildJar -Destination $runtimeJar }
    if ((Get-FileHash -LiteralPath $runtimeJar -Algorithm SHA256).Hash -ne $buildHash) { throw 'Runtime copy failed verification.' }
    $listener = Get-NetTCPConnection -LocalPort 8766 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($listener) {
        $oldServer = Get-CimInstance Win32_Process -Filter "ProcessId=$($listener.OwningProcess)" -ErrorAction Stop
        $command = [string]$oldServer.CommandLine
        $knownJava = $oldServer.Name -eq 'java.exe' -and ($command.Contains($buildJar) -or $command.Contains($runtimeDir + '\guhai-'))
        $knownNode = $oldServer.Name -eq 'node.exe' -and $command -match ([regex]::Escape((Join-Path $PSScriptRoot 'scripts')) + '[\\/](check-and-start|local-server)\.mjs')
        if (!$knownJava -and !$knownNode) { throw 'Port 8766 belongs to another application. It was not stopped.' }
        $healthy = $false
        try {
            $status = Invoke-RestMethod 'http://127.0.0.1:8766/api/ai/status' -TimeoutSec 2
            $page = Invoke-WebRequest 'http://127.0.0.1:8766/' -UseBasicParsing -TimeoutSec 2
            $healthy = $status.backend -eq 'spring-boot' -and $page.Content -match 'app.js'
        } catch {}
        if ($healthy -and !$ResetKey -and $command.Contains($runtimeJar)) {
            Start-Process 'http://127.0.0.1:8766/'
            exit
        }
        Write-Host 'Restarting the previous project server with the current build...'
        Stop-Process -Id $oldServer.ProcessId -ErrorAction Stop
        for ($i=0; $i -lt 30; $i++) {
            if (!(Get-NetTCPConnection -LocalPort 8766 -State Listen -ErrorAction SilentlyContinue)) { break }
            Start-Sleep -Milliseconds 200
        }
        if (Get-NetTCPConnection -LocalPort 8766 -State Listen -ErrorAction SilentlyContinue) { throw 'Port 8766 did not become free. Start again after closing the old server.' }
    }
    if ((Test-Path -LiteralPath $secretFile) -and -not $ResetKey) {
        $secret = ConvertTo-SecureString ((Get-Content -LiteralPath $secretFile -Raw).Trim())
    } else {
        $secret = Read-Host 'Paste DeepSeek API Key (saved encrypted for this Windows account)' -AsSecureString
        $secret | ConvertFrom-SecureString | Set-Content -LiteralPath $secretFile -NoNewline -Encoding ASCII
    }
    $env:DEEPSEEK_API_KEY = [System.Net.NetworkCredential]::new('', $secret).Password
    $logStem = 'spring-' + (Get-Date -Format 'yyyyMMdd-HHmmss-fff')
    $outLog = Join-Path $secretDir ($logStem + '.log')
    $errLog = Join-Path $secretDir ($logStem + '-error.log')
    $server = Start-Process java -ArgumentList @('-jar', ('"' + $runtimeJar + '"')) -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput $outLog -RedirectStandardError $errLog
    $ready = $false
    for ($i=0; $i -lt 60; $i++) {
        $server.Refresh()
        if ($server.HasExited) { throw ('Java server stopped. Details: ' + $outLog + ' / ' + $errLog) }
        try {
            $status = Invoke-RestMethod 'http://127.0.0.1:8766/api/ai/status' -TimeoutSec 1
            $page = Invoke-WebRequest 'http://127.0.0.1:8766/' -UseBasicParsing -TimeoutSec 1
            if ($status.backend -eq 'spring-boot' -and $page.Content -match 'app.js') { $ready = $true; break }
        } catch {}
        Start-Sleep -Milliseconds 500
    }
    if (!$ready) { throw ('Server startup timed out. Details: ' + $outLog) }
    Start-Process 'http://127.0.0.1:8766/'
    Write-Host 'Spring Boot is running. Press Enter to stop the server.'
    Read-Host | Out-Null
} catch { Write-Host $_.Exception.Message; Read-Host 'Press Enter to close' }
finally {
    if ($null -ne $server) { $server.Refresh(); if (!$server.HasExited) { Stop-Process -Id $server.Id -ErrorAction SilentlyContinue } }
    Remove-Item Env:DEEPSEEK_API_KEY -ErrorAction SilentlyContinue
    Remove-Item Env:STOCK_OPEN_BROWSER -ErrorAction SilentlyContinue
}
