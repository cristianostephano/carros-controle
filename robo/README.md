# Robô do Mobi7 (coleta somente leitura)

Este robô roda no **Windows do seu computador**, separado do site. Ele abre o navegador Edge e faz o caminho que você faz à mão no Mobi7: pede o relatório de **Percursos** do grupo "Vendas" para **ontem**, espera o aviso do sininho, abre a setinha e baixa o Excel. **Nunca altera nada no Mobi7.**

## Guardar a senha (uma vez)
1. Abra o PowerShell dentro desta pasta (`robo`).
2. Rode `.\guardar_credencial.ps1`. Abre uma janela pedindo e-mail e senha do Mobi7. **Quem digita é você.** A senha fica criptografada e só abre para o seu usuário do Windows, neste computador.

## Comandos
| Comando | O que faz |
|---|---|
| `npm run teste:caminho` | Só entra e chega a Relatórios > Percursos. Não exporta nada. |
| `npm run coletar` | Coleta completa, com a janela do Edge visível. |
| `npm run coletar -- --minimizado` | Coleta completa com a janela do Edge minimizada (é como o agendador roda). |
| `npm run inspecionar` | Anota os tipos de controle da tela, sem selecionar nada (para diagnóstico). |
| `npm test` | Roda os testes automáticos. |

O arquivo baixado vai para `Documents\raiar-restrito\entrada-mobi7` (fora do OneDrive). O registro fica em `logs\execucao.log`.

## Agendar todo dia (você roda uma vez)
```
.\agendar.ps1 -Hora "09:00" -Email "seu.email@empresa.com.br"
```
- A tarefa roda **todos os dias**, inclusive fim de semana, pegando **o dia anterior**.
- Se o computador estiver desligado na hora, ela roda assim que ele ligar.
- O computador precisa estar ligado e com o **seu usuário do Windows conectado**, porque a senha do cofre só abre para ele.
- O e-mail é opcional e fica só neste computador (`config\local.json`, fora do Git). Sem ele, o aviso de falha é só o balão do Windows.
- O aviso de e-mail sai pelo **Outlook instalado neste computador**. Se não houver Outlook, só aparece o balão.
- Para remover: `Unregister-ScheduledTask -TaskName "Raiar - Coleta Mobi7" -Confirm:$false`

## Se o computador ficar desligado
O robô guarda a data da **última coleta que deu certo** (`logs\ultima_execucao.json`). Quando volta a rodar, ele pede ao Mobi7 os dias que faltaram: **"Ontem"** se tudo estava em dia, **"Últimos 7 dias"** ou **"Últimos 30 dias"** se passou mais tempo. Assim nenhum dia é perdido. Viagens repetidas são ignoradas na entrega. Passando de 29 dias, o robô avisa que os dias mais antigos não dá para recuperar.

## Por que o Edge abre uma janela
O Mobi7 **bloqueia o navegador sem janela** (erro 403), então o robô usa uma janela de verdade do Edge, **minimizada** no agendamento. Durante cerca de um minuto aparece um ícone do Edge na barra de tarefas. O robô **não tenta disfarçar** nada para passar por esse bloqueio.

## O que acontece quando falha
O robô anota o motivo no log, grava `logs\ultima_execucao.json` (só a data e o resultado), tira uma foto da tela em `logs\falha.png` e mostra um **balão do Windows** (e envia o e-mail, se configurado). A mensagem **nunca leva dado pessoal**. A foto fica só neste computador: apague depois de usar.

## Cuidados
- O robô faz **uma única tentativa** de login. Se a senha estiver errada, ele para, porque várias tentativas seguidas podem bloquear a conta.
- O ideal é pedir ao administrador do Mobi7 um **usuário próprio para o robô, somente leitura**, em vez de usar a senha pessoal de alguém.
- Para apagar a senha guardada: `Remove-Item "$env:USERPROFILE\Documents\raiar-restrito\mobi7.cred"`.
- Se o Mobi7 mudar a aparência das telas, o robô pode falhar. O log diz em qual passo.

## LGPD
- Senha, relatórios baixados e registros ficam **fora do Git**.
- O relatório baixado traz endereços e trajetos. Ele fica numa pasta restrita **fora do OneDrive** e é apagado sozinho depois de `retencao.dias_arquivo_bruto` dias (7, em `config\mobi7.json`).
- O registro nunca recebe nomes, placas, endereços ou o conteúdo do relatório.

## Próximos passos
1. Testar a coleta escondida e registrar o agendamento das 09h00.
2. Entregar as viagens do dia anterior aos vendedores no SharePoint.
