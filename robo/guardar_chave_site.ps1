# Cria a CHAVE SECRETA que liga o robo ao site. Voce nao precisa ver nem digitar a chave:
# 1) este script gera uma chave aleatoria e guarda no cofre do Windows (so abre para o seu usuario, neste computador);
# 2) copia a chave para a area de transferencia, para voce colar UMA vez no Vercel (variavel ROBO_TOKEN).
# Nao mostre a chave a ninguem, nao cole em conversa nem em arquivo.
# Uso (PowerShell, dentro da pasta robo):   .\guardar_chave_site.ps1
$dir = Join-Path $env:USERPROFILE "Documents\raiar-restrito"
New-Item -ItemType Directory -Force $dir | Out-Null
$bytes = New-Object byte[] 36
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$chave = [Convert]::ToBase64String($bytes).Replace("+", "A").Replace("/", "B").Replace("=", "")
$cred = New-Object System.Management.Automation.PSCredential("robo", (ConvertTo-SecureString $chave -AsPlainText -Force))
$cred | Export-Clixml -Path (Join-Path $dir "site.cred")
Set-Clipboard -Value $chave
Write-Host "Chave criada e guardada no cofre. Ela esta COPIADA: cole agora no Vercel (variavel ROBO_TOKEN)."
Write-Host "Depois de colar, pode copiar qualquer outra coisa para limpar a area de transferencia."
