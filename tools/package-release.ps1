param(
    [Parameter(Mandatory)]
    [string]$OutputDirectory
)

$ErrorActionPreference = 'Stop'
$source = Split-Path -Parent $PSScriptRoot
$version = (Get-Content -LiteralPath (Join-Path $source 'mod.json') -Raw | ConvertFrom-Json).version
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw "Invalid release version: $version" }

New-Item -Path $OutputDirectory -ItemType Directory -Force | Out-Null
$archive = Join-Path (Resolve-Path -LiteralPath $OutputDirectory).Path "light-plus-$version.zip"
if (Test-Path -LiteralPath $archive) { throw "Release archive already exists: $archive" }

$paths = 'mod.json','LICENSE','README.md','INSTALL.md','client','data','docs/images','tools' | ForEach-Object { Join-Path $source $_ }
$files = $paths | ForEach-Object {
    $item = Get-Item -LiteralPath $_
    if ($item.PSIsContainer) { Get-ChildItem -LiteralPath $item.FullName -File -Recurse } else { $item }
}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$temporary = $archive + '.' + [guid]::NewGuid().ToString('N') + '.tmp'
try {
    $zip = [System.IO.Compression.ZipFile]::Open($temporary, 'Create')
    try {
        foreach ($file in ($files | Sort-Object FullName)) {
            $name = 'eG-Light-plus/' + $file.FullName.Substring($source.Length + 1).Replace('\','/')
            [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,$file.FullName,$name,'Optimal') | Out-Null
        }
    } finally {
        $zip.Dispose()
    }
    Move-Item -LiteralPath $temporary -Destination $archive
} finally {
    if (Test-Path -LiteralPath $temporary) { Remove-Item -LiteralPath $temporary }
}
Get-FileHash -LiteralPath $archive -Algorithm SHA256
