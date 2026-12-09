# Registra a coleta diaria no Agendador de Tarefas do Windows.
# NAO e executado automaticamente: quem roda e voce, quando decidir.
# Uso (PowerShell, dentro da pasta robo):
#   .\agendar.ps1 -Hora "09:00" -Email "seu.email@empresa.com.br"
# O e-mail e opcional: e para onde vai o aviso de falha (pelo Outlook deste computador). Ele fica so neste computador,
# em config\local.json, que NAO vai para o Git. Sem e-mail, o aviso e apenas o balao do Windows.
# Para remover a tarefa depois:  Unregister-ScheduledTask -TaskName "Raiar - Coleta Mobi7" -Confirm:$false
param([string]$Hora = "09:00", [string]$Email = "")

$robo = Split-Path -Parent $MyInvocation.MyCommand.Path

if ($Email -ne "") {
  if ($Email -notmatch '^[^\s@''"`$]+@[^\s@''"`$]+\.[^\s@''"`$]+$') { Write-Host "E-mail invalido: $Email"; exit 1 }
  $json = @{ alerta_email = $Email } | ConvertTo-Json
  Set-Content -Path (Join-Path $robo "config\local.json") -Value $json -Encoding UTF8
  Write-Host "Aviso de falha por e-mail configurado (so neste computador)."
}

$acao = New-ScheduledTaskAction -Execute "powershell.exe" `
  -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$robo\executar_coleta.ps1`"" -WorkingDirectory $robo
# Todo dia, inclusive fim de semana (o relatorio e do dia anterior). Se o computador estiver desligado na hora, roda assim
# que ligar (StartWhenAvailable). Roda como o SEU usuario do Windows, porque a senha do cofre so abre para ele.
$gatilho = New-ScheduledTaskTrigger -Daily -At $Hora
$config = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit (New-TimeSpan -Minutes 20) -RestartCount 2 -RestartInterval (New-TimeSpan -Minutes 10)
Register-ScheduledTask -TaskName "Raiar - Coleta Mobi7" -Action $acao -Trigger $gatilho -Settings $config `
  -Description "Baixa o relatorio de Percursos do dia anterior no Mobi7 (somente leitura) para a pasta restrita." -Force | Out-Null
Write-Host "Tarefa registrada: todos os dias as $Hora. O computador precisa estar ligado e com o seu usuario conectado."
