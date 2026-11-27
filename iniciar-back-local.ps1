$root = $PSScriptRoot
$env:NODE_ENV = 'development'
$env:PREPARACION_PORT = '3000'
$env:PREPARACION_DB_HOST = '127.0.0.1'
$env:PREPARACION_DB_PORT = '55432'
$env:PREPARACION_DB_NAME = 'internado_medico_dev'
$env:PREPARACION_DB_USER = 'im_local_dev'
$env:PREPARACION_DB_PASSWORD = 'local'
$env:PREPARACION_DB_SCHEMA = 'preparacion'
$env:PREPARACION_CRYPTO_KEY = (Get-Content -Raw -LiteralPath (Join-Path $root '.local\crypto-key.txt')).Trim()
$env:PREPARACION_REQUIRE_CRYPTO = 'true'
Set-Location (Join-Path $root 'BACKEND-INTERNADO-MEDICO')
node dist/preparacion/index.js
