# Agenda o backup diário às 10:00 (depois da coleta das 09:00). Rode uma vez, no PowerShell, na pasta do projeto.
$projeto = Split-Path -Parent $PSScriptRoot
$acao = New-ScheduledTaskAction -Execute "cmd.exe" -Argument "/c cd /d `"$projeto`" && npx tsx scripts/backup.ts" -WorkingDirectory $projeto
$gatilho = New-ScheduledTaskTrigger -Daily -At 10:00
$config = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 20)
$principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive
Register-ScheduledTask -TaskName "Raiar - Backup diario" -Action $acao -Trigger $gatilho -Settings $config -Principal $principal -Force | Out-Null
Write-Host "Tarefa registrada: todos os dias as 10:00 (backup em Documents\raiar-restrito\backup, guarda os ultimos 14)."
