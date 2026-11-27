$root = $PSScriptRoot
$env:PATH = (Join-Path $root '.tools\node-v16.20.2-win-x64') + ';' + $env:PATH
Set-Location (Join-Path $root 'FRONT-INTERNADO-MEDICO')
& (Join-Path $root '.tools\node-v16.20.2-win-x64\npm.cmd') run start:preparacion
