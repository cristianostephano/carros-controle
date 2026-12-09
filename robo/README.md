# Robô do Mobi7 (coleta somente leitura)

Este robô roda no **Windows do seu computador**, separado do site. Ele abre o navegador Edge e faz o caminho que você faz à mão no Mobi7. Nunca altera nada lá.

**Versão 0.1: só testa o caminho.** Ela entra, vai até Relatórios > Percursos e para. Não escolhe veículos, não exporta e não baixa nada.

## Como usar (uma vez)

1. Abra o PowerShell dentro desta pasta (`robo`).
2. Guarde a senha do Mobi7 no cofre do Windows. **Quem digita é você.**
   ```
   .\guardar_credencial.ps1
   ```
   Aparece uma janela pedindo o e-mail e a senha. A senha fica criptografada e só abre para o seu usuário do Windows, neste computador.
3. Rode o teste:
   ```
   npm run teste:caminho
   ```
   Uma janela do Edge abre sozinha, entra no Mobi7 e chega ao relatório. Não mexa nela durante o teste.
4. No fim, o robô escreve se funcionou. O registro fica em `logs\execucao.log`.

## O que mandar de volta
Copie as linhas do final do arquivo `logs\execucao.log`. Elas **não têm senha, nome de pessoa nem endereço**.

## Cuidados
- O robô faz **uma única tentativa** de login. Se a senha estiver errada, ele para, porque várias tentativas seguidas podem bloquear a conta.
- O ideal é pedir ao administrador do Mobi7 um **usuário próprio para o robô, somente leitura**, em vez de usar a senha pessoal de alguém.
- Para apagar a senha guardada: `Remove-Item "$env:USERPROFILE\Documents\raiar-restrito\mobi7.cred"`.

## LGPD
- Senha, relatórios baixados e registros ficam **fora do Git** e fora do OneDrive.
- O registro nunca recebe nomes, placas, endereços ou o conteúdo do relatório.
- O relatório de Percursos traz endereços e trajetos. Quando o robô passar a baixá-lo, ele ficará numa pasta restrita e será apagado depois de poucos dias (`retencao` em `config\mobi7.json`).

## Próximos passos
1. Escolher o grupo de veículos e o dia anterior.
2. Exportar em Excel, esperar o aviso do sininho e baixar para a pasta restrita.
3. Agendar todos os dias, com aviso por e-mail quando falhar.
4. Entregar os dados ao sistema dos vendedores.
