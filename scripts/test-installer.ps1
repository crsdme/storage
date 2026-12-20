$ErrorActionPreference = 'Stop'
$version = (Get-Content -Raw package.json | ConvertFrom-Json).version
$setup = (Resolve-Path "release\Storage-$version-win-x64-Setup.exe").Path
$sandbox = Join-Path ([IO.Path]::GetTempPath()) ("Storage setup " + [guid]::NewGuid())
$app = Join-Path $sandbox 'Storage'
$exe = Join-Path $app 'Storage.exe'
$link = Join-Path $sandbox 'Storage.lnk'
$pathFile = Join-Path $sandbox 'user-path.txt'
$prefix = '%SystemRoot%\System32;'

function Invoke-StorageSetup([int]$expected, [string]$mode = '--test') {
    $process = Start-Process -FilePath $setup -ArgumentList $mode -WorkingDirectory $sandbox -WindowStyle Hidden -Wait -PassThru
    if ($process.ExitCode -ne $expected) {
        Get-Content -LiteralPath (Join-Path $sandbox 'setup-error.txt') -ErrorAction SilentlyContinue
        throw "Unexpected installer exit code $($process.ExitCode)"
    }
}

try {
    New-Item -ItemType Directory -Path $app | Out-Null
    [IO.File]::WriteAllText($pathFile, $prefix)
    Invoke-StorageSetup 1
    if ([IO.File]::ReadAllText($pathFile) -cne $prefix) { throw 'PATH changed after failed install' }
    if (!(Test-Path -LiteralPath $app) -or (Test-Path -LiteralPath $exe)) { throw 'Unmanaged folder changed' }
    Remove-Item -LiteralPath $app
    Invoke-StorageSetup 0
    $expectedPath = $prefix + (Join-Path $app 'bin')
    if ([IO.File]::ReadAllText($pathFile) -cne $expectedPath) { throw 'Invalid user PATH' }
    $cli = Join-Path $app 'bin\storage.cmd'
    $previous = "$app.previous"
    $fixture = Join-Path $app 'first-build.txt'
    [IO.File]::WriteAllText($fixture, 'original')
    Invoke-StorageSetup 1 '--test-rollback'
    New-Item -ItemType Directory -Path $previous | Out-Null
    Invoke-StorageSetup 1
    Remove-Item -LiteralPath $previous
    Remove-Item -LiteralPath $cli
    Invoke-StorageSetup 0
    if (!(Test-Path -LiteralPath $cli)) { throw 'CLI missing after reinstall' }
    if (Test-Path -LiteralPath $fixture) { throw 'Previous files leaked into current build' }
    $handle = [IO.File]::OpenRead($exe)
    try { Invoke-StorageSetup 1 '--test-rollback' } finally { $handle.Dispose() }
    if (!(Test-Path -LiteralPath $cli)) { throw 'Locked build changed' }
    Invoke-StorageSetup 0 '--test-rollback'
    if ([IO.File]::ReadAllText($fixture) -ne 'original') { throw 'Rollback failed' }
    Invoke-StorageSetup 0 '--test-rollback'
    if (!(Test-Path -LiteralPath $cli) -or (Test-Path -LiteralPath $fixture)) { throw 'Return to updated build failed' }
    if ([IO.File]::ReadAllText($pathFile) -cne $expectedPath) { throw 'Duplicate PATH entry' }
    $originalPath = $env:Path
    $originalHome = $env:STORAGE_HOME
    Push-Location $sandbox
    try {
        $env:Path = [Environment]::ExpandEnvironmentVariables($expectedPath)
        $env:STORAGE_HOME = Join-Path $sandbox 'Library'
        $status = & $env:ComSpec /d /c 'storage status' | ConvertFrom-Json
        if ($LASTEXITCODE -ne 0 -or $status.home -ne $env:STORAGE_HOME) { throw 'CLI failed via PATH' }
    } finally {
        & $env:ComSpec /d /c 'storage stop'
        $env:Path = $originalPath
        $env:STORAGE_HOME = $originalHome
        Pop-Location
    }
    $shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($link)
    if ($shortcut.TargetPath -ne $exe -or $shortcut.WorkingDirectory -ne $app) { throw 'Invalid shortcut' }
    node test-desktop.mjs "$exe"
    if ($LASTEXITCODE -ne 0) { throw 'Desktop test failed' }
} finally {
    if ((Test-Path -LiteralPath $sandbox) -and (Resolve-Path -LiteralPath $sandbox).Path -eq $sandbox) {
        Remove-Item -LiteralPath $sandbox -Recurse -Force
    }
}
