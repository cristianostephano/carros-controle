# Guarda a credencial do Mobi7 de forma criptografada, so para o seu usuario do Windows neste computador.
# QUEM DIGITA A SENHA E UMA PESSOA (nunca o Claude). A senha nao vai para o Git, para log nem para arquivo de texto.
# Recomendado: pedir ao administrador do Mobi7 um USUARIO PROPRIO PARA O ROBO, somente leitura, em vez de usar a senha
# pessoal de alguem.
# Uso (PowerShell, dentro da pasta robo):   .\guardar_credencial.ps1
# Para apagar depois:  Remove-Item "$env:USERPROFILE\Documents\raiar-restrito\mobi7.cred"
$dir = Join-Path $env:USERPROFILE "Documents\raiar-restrito"
New-Item -ItemType Directory -Force $dir | Out-Null
$cred = Get-Credential -Message "E-mail e senha do Mobi7 para a coleta automatica (ficam criptografados e so abrem para o seu usuario do Windows)"
if ($null -eq $cred) { Write-Host "Cancelado. Nada foi guardado."; exit 1 }
$cred | Export-Clixml -Path (Join-Path $dir "mobi7.cred")
Write-Host "Credencial guardada em $dir\mobi7.cred (criptografada). Agora rode:  npm run teste:caminho"
