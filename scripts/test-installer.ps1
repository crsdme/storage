$ErrorActionPreference = 'Stop'
$version = (Get-Content -Raw package.json | ConvertFrom-Json).version
$nextVersion = "$version-upgrade.1"
$setup = (Resolve-Path "release\Storage-$version-win-x64-Setup.exe").Path
$setupSource = (Resolve-Path "scripts\Setup.cs").Path
$sandbox = Join-Path ([IO.Path]::GetTempPath()) ("Storage setup " + [guid]::NewGuid())
$app = Join-Path $sandbox 'Storage'
$exe = Join-Path $app 'Storage.exe'
$link = Join-Path $sandbox 'Storage.lnk'
$pathFile = Join-Path $sandbox 'user-path.txt'
$prefix = '%SystemRoot%\System32;'
$realUserPathBefore = (Get-ItemProperty -Path 'HKCU:\Environment' -Name Path -ErrorAction SilentlyContinue).Path

function Invoke-StorageSetup([int]$expected, [string]$mode = '--test', [string]$installer = $setup) {
    $process = Start-Process -FilePath $installer -ArgumentList $mode -WorkingDirectory $sandbox -WindowStyle Hidden -Wait -PassThru
    if ($process.ExitCode -ne $expected) {
        Get-Content -LiteralPath (Join-Path $sandbox 'setup-error.txt') -ErrorAction SilentlyContinue
        throw "Unexpected installer exit code $($process.ExitCode) for $installer $mode"
    }
}

function Get-InstalledVersion([string]$root) {
    (Get-Content -Raw -LiteralPath (Join-Path $root 'resources\app\package.json') | ConvertFrom-Json).version
}

function Invoke-IsolatedCli([string]$expectedPath, [string]$libraryDir, [scriptblock]$action) {
    $originalPath = $env:Path
    $originalHome = $env:STORAGE_HOME
    Push-Location $sandbox
    try {
        $env:Path = [Environment]::ExpandEnvironmentVariables($expectedPath)
        $env:STORAGE_HOME = $libraryDir
        & $action
    } finally {
        & $env:ComSpec /d /c 'storage stop' | Out-Null
        for ($i = 0; $i -lt 40; $i++) {
            try {
                $probe = [IO.File]::Open($exe, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::None)
                $probe.Dispose()
                break
            } catch {
                Start-Sleep -Milliseconds 150
            }
        }
        $env:Path = $originalPath
        $env:STORAGE_HOME = $originalHome
        Pop-Location
    }
}

function Build-UpgradeInstaller([string]$sourceApp, [string]$targetVersion) {
    $stage = Join-Path $sandbox 'v2-stage'
    $stagedApp = Join-Path $stage 'Storage'
    $zip = Join-Path $stage 'app.zip'
    $v2Setup = Join-Path $sandbox "Storage-$targetVersion-Setup.exe"
    New-Item -ItemType Directory -Path $stage | Out-Null
    try {
        Copy-Item -LiteralPath $sourceApp -Destination $stagedApp -Recurse
        Remove-Item -LiteralPath (Join-Path $stagedApp '.storage-installed') -ErrorAction SilentlyContinue
        $pkgPath = Join-Path $stagedApp 'resources\app\package.json'
        $pkg = Get-Content -Raw -LiteralPath $pkgPath | ConvertFrom-Json
        $pkg.version = $targetVersion
        [IO.File]::WriteAllText($pkgPath, ($pkg | ConvertTo-Json -Depth 10))
        [IO.File]::WriteAllText((Join-Path $stagedApp 'upgrade-marker.txt'), $targetVersion)
        & tar.exe -a -cf $zip -C $stage Storage
        if ($LASTEXITCODE -ne 0) { throw 'Failed to archive v2 test build' }
        $csc = Join-Path $env:SystemRoot 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
        & $csc /nologo /target:winexe /platform:x64 /codepage:65001 `
            /reference:System.IO.Compression.dll `
            /reference:System.IO.Compression.FileSystem.dll `
            "/resource:$zip,app.zip" `
            "/out:$v2Setup" `
            $setupSource
        if ($LASTEXITCODE -ne 0) { throw 'Failed to compile v2 test installer' }
        return $v2Setup
    } finally {
        if (Test-Path -LiteralPath $stage) { Remove-Item -LiteralPath $stage -Recurse -Force }
    }
}

try {
    New-Item -ItemType Directory -Path $app | Out-Null
    [IO.File]::WriteAllText($pathFile, $prefix)
    Invoke-StorageSetup 1
    if ([IO.File]::ReadAllText($pathFile) -cne $prefix) { throw 'PATH changed after failed install' }
    if (!(Test-Path -LiteralPath $app) -or (Test-Path -LiteralPath $exe)) { throw 'Unmanaged folder changed' }
    Remove-Item -LiteralPath $app

    # 1. Fresh install of v1.
    Invoke-StorageSetup 0
    $expectedPath = $prefix + (Join-Path $app 'bin')
    if ([IO.File]::ReadAllText($pathFile) -cne $expectedPath) { throw 'Invalid user PATH' }
    if ((Get-InstalledVersion $app) -ne $version) { throw 'Unexpected initial version' }
    $cli = Join-Path $app 'bin\storage.cmd'
    $previous = "$app.previous"
    $fixture = Join-Path $app 'first-build.txt'
    [IO.File]::WriteAllText($fixture, 'original')
    Invoke-StorageSetup 1 '--test-rollback'
    New-Item -ItemType Directory -Path $previous | Out-Null
    Invoke-StorageSetup 1
    Remove-Item -LiteralPath $previous

    # 2. Reinstall same version and verify rollback + lock guard.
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

    # 3. Create isolated library data on v1 (card + imported file).
    $libraryDir = Join-Path $sandbox 'Library'
    $sampleFile = Join-Path $sandbox 'upgrade-note.txt'
    [IO.File]::WriteAllText($sampleFile, 'Storage upgrade attachment content')
    $v1CardId = $null
    Invoke-IsolatedCli $expectedPath $libraryDir {
        $status = & $env:ComSpec /d /c 'storage status' | ConvertFrom-Json
        if ($LASTEXITCODE -ne 0 -or $status.home -ne $env:STORAGE_HOME) { throw 'CLI failed via PATH on v1' }
        $added = & $env:ComSpec /d /c 'storage add "Upgrade persistence check" --body "Created on v1"' | ConvertFrom-Json
        if ($LASTEXITCODE -ne 0 -or !$added.id) { throw 'CLI add failed on v1' }
        $script:v1CardId = $added.id
        $imported = & $env:ComSpec /d /c "storage import `"$sampleFile`"" | ConvertFrom-Json
        if ($LASTEXITCODE -ne 0 -or $imported.files -ne 1) { throw 'CLI import failed on v1' }
    }

    # 4. Upgrade v1 -> v2 (different version) over an existing .previous build via --test-update (waits for exe unlock).
    $v2Setup = Build-UpgradeInstaller $app $nextVersion
    $lockJob = Start-Job -ScriptBlock {
        param($targetExe)
        $stream = [IO.File]::Open($targetExe, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::Read)
        try { Start-Sleep -Milliseconds 700 } finally { $stream.Dispose() }
    } -ArgumentList $exe
    try {
        Start-Sleep -Milliseconds 150
        Invoke-StorageSetup 0 '--test-update' $v2Setup
    } finally {
        Wait-Job $lockJob | Out-Null
        Remove-Job $lockJob
    }
    if ((Get-InstalledVersion $app) -ne $nextVersion) { throw 'Upgrade to v2 failed' }
    if ((Get-InstalledVersion $previous) -ne $version) { throw 'Previous build does not match v1 after upgrade' }
    if ([IO.File]::ReadAllText((Join-Path $app 'upgrade-marker.txt')) -ne $nextVersion) { throw 'v2 marker missing' }
    if (Test-Path -LiteralPath (Join-Path $previous 'upgrade-marker.txt')) { throw 'v2 marker leaked to previous' }
    if ([IO.File]::ReadAllText($pathFile) -cne $expectedPath) { throw 'Duplicate PATH entry after upgrade' }
    $leftover = Get-ChildItem -LiteralPath $sandbox -Directory -Filter 'Storage-*'
    if ($leftover.Count -ne 0) { throw "Leftover staging folders after upgrade: $($leftover.Name -join ', ')" }

    # Verify library data persists on v2.
    Invoke-IsolatedCli $expectedPath $libraryDir {
        $hits = & $env:ComSpec /d /c 'storage search "Upgrade persistence check"' | ConvertFrom-Json
        if ($LASTEXITCODE -ne 0 -or @($hits).Count -lt 1) { throw 'Library card missing after upgrade to v2' }
        $check = & $env:ComSpec /d /c 'storage check' | ConvertFrom-Json
        if ($LASTEXITCODE -ne 0 -or @($check.missing).Count -ne 0 -or @($check.corrupt).Count -ne 0) {
            throw 'Attachment integrity check failed after upgrade to v2'
        }
    }

    # 5. Rollback v2 -> v1 and verify library data still works.
    Invoke-StorageSetup 0 '--test-rollback' $v2Setup
    if ((Get-InstalledVersion $app) -ne $version) { throw 'Rollback from v2 to v1 failed' }
    if ((Get-InstalledVersion $previous) -ne $nextVersion) { throw 'v2 missing in .previous after rollback' }
    Invoke-IsolatedCli $expectedPath $libraryDir {
        $hits = & $env:ComSpec /d /c 'storage search "Upgrade persistence check"' | ConvertFrom-Json
        if ($LASTEXITCODE -ne 0 -or @($hits).Count -lt 1) { throw 'Library card missing after rollback to v1' }
    }

    # 6. Return to v2 and verify shortcut + desktop app launch.
    Invoke-StorageSetup 0 '--test-rollback' $v2Setup
    if ((Get-InstalledVersion $app) -ne $nextVersion) { throw 'Return to v2 failed' }
    $shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($link)
    if ($shortcut.TargetPath -ne $exe -or $shortcut.WorkingDirectory -ne $app) { throw 'Invalid shortcut' }
    node tests/test-desktop.mjs "$exe"
    if ($LASTEXITCODE -ne 0) { throw 'Desktop test failed' }

    # 7. Guarantee real machine user PATH was untouched.
    $realUserPathAfter = (Get-ItemProperty -Path 'HKCU:\Environment' -Name Path -ErrorAction SilentlyContinue).Path
    if ($realUserPathAfter -cne $realUserPathBefore) { throw 'Real user PATH was modified during isolated test' }
} finally {
    if ((Test-Path -LiteralPath $sandbox) -and (Resolve-Path -LiteralPath $sandbox).Path -eq $sandbox) {
        Remove-Item -LiteralPath $sandbox -Recurse -Force
    }
}
