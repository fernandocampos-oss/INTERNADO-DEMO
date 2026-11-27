$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$pgCtl = 'C:\Program Files\PostgreSQL\18\bin\pg_ctl.exe'
$pgData = Join-Path $root '.local\pgdata'
& $pgCtl -D $pgData status *> $null
if ($LASTEXITCODE -ne 0) {
    & $pgCtl -D $pgData -l (Join-Path $root '.local\postgres.log') -o '-h 127.0.0.1 -p 55432' start -w
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo iniciar PostgreSQL local.' }
}
foreach ($app in @(@{port=3000; name='back'}, @{port=4200; name='front'})) {
    if (-not (Get-NetTCPConnection -State Listen -LocalPort $app.port -ErrorAction SilentlyContinue)) {
        $script = Join-Path $root ('iniciar-' + $app.name + '-local.ps1')
        $arguments = '-NoProfile -ExecutionPolicy Bypass -File "' + $script + '"'
        Start-Process -FilePath 'powershell.exe' -ArgumentList $arguments -WindowStyle Hidden `
            -RedirectStandardOutput (Join-Path $root ('.local\' + $app.name + '.log')) `
            -RedirectStandardError (Join-Path $root ('.local\' + $app.name + '.err.log'))
    }
}
Write-Output 'Inicio solicitado. El frontend puede tardar unos minutos en compilar.'
Write-Output 'http://localhost:4200/examen-internado-medico/#/preparacion/login'
