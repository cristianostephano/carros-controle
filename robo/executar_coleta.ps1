# Roda a coleta do Mobi7 com a janela do Edge MINIMIZADA (o Mobi7 bloqueia navegador sem janela) e sem janela de console.
# E o que o Agendador do Windows executa.
# Nao contem senha nem dado pessoal. O resultado fica em logs\execucao.log.
$robo = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $robo
New-Item -ItemType Directory -Force (Join-Path $robo "logs") | Out-Null
$log = Join-Path $robo "logs\execucao.log"
function Registrar($m) { Add-Content -Path $log -Value ("[{0}] AGENDADOR: {1}" -f (Get-Date -Format "dd/MM/yyyy HH:mm:ss"), $m) -Encoding UTF8 }

Registrar "iniciando a coleta agendada"
$saida = Join-Path $env:TEMP "raiar-robo-saida.txt"
$erro = Join-Path $env:TEMP "raiar-robo-erro.txt"
Remove-Item $saida, $erro -ErrorAction SilentlyContinue
$proc = Start-Process -FilePath "node" -ArgumentList @("src\coletar.mjs", "--minimizado") -WorkingDirectory $robo `
  -WindowStyle Hidden -Wait -PassThru -RedirectStandardOutput $saida -RedirectStandardError $erro
foreach ($f in @($erro)) { if ((Test-Path $f) -and (Get-Item $f).Length -gt 0) { Get-Content $f -Raw -Encoding UTF8 | Add-Content -Path $log -Encoding UTF8 } }
Registrar ("terminou com codigo {0}" -f $proc.ExitCode)
exit $proc.ExitCode
