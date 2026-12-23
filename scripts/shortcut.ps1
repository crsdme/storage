param([Parameter(Mandatory)][string]$Executable)
$ErrorActionPreference = 'Stop'
$exe = (Resolve-Path -LiteralPath $Executable).Path
$root = Split-Path -Parent $exe
$project = Split-Path -Parent $PSScriptRoot
$link = Join-Path $project 'Storage.lnk'
$temp = Join-Path $project ("Storage-" + [guid]::NewGuid() + ".lnk")
$shell = New-Object -ComObject WScript.Shell
try {
    $shortcut = $shell.CreateShortcut($temp)
    $shortcut.TargetPath = $exe
    $shortcut.WorkingDirectory = $root
    $shortcut.IconLocation = "$exe,0"
    $shortcut.Save()
    $check = $shell.CreateShortcut($temp)
    if ($check.TargetPath -ne $exe -or $check.WorkingDirectory -ne $root -or $check.IconLocation -ne "$exe,0") {
        throw 'Invalid Storage shortcut'
    }
    if (Test-Path -LiteralPath $link) {
        [IO.File]::Replace($temp, $link, "$temp.old")
        Remove-Item -LiteralPath "$temp.old"
    } else {
        [IO.File]::Move($temp, $link)
    }
} finally {
    if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp }
}
