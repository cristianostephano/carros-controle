// Coleta completa do relatório de Percursos do Mobi7 (SOMENTE LEITURA):
// entra, pede a exportação (grupo de veículos + período), espera o aviso do sininho, abre a setinha e baixa o Excel para a
// pasta restrita, confere se é uma planilha e apaga arquivos brutos antigos. Não altera nada no Mobi7.
// Uso:  npm run coletar                (com a janela do Edge visível, bom para conferir)
//       npm run coletar -- --minimizado (janela real do Edge, minimizada; é como o agendador roda)
// O Mobi7 BLOQUEIA o navegador sem janela (erro 403), por isso não existe modo "escondido".
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { carregarConfig, carregarLocal } from "./config.mjs";
import { criarLog } from "./log.mjs";
import { lerCredencial } from "./cofre.mjs";
import { entrar, irParaRelatorio, pedirExportacao, esperarAviso, baixarArquivo, limparAntigos, ErroRobo } from "./mobi7.mjs";
import { avisarFalha } from "./notificar.mjs";

const cfg = carregarConfig();
const local = carregarLocal();
const minimizado = process.argv.includes("--minimizado");
const registrar = criarLog(cfg.pastaLogs);
let navegador;
let pagina;

function guardarStatus(resultado) {
  // Só o momento e o resultado, sem dado de pessoa. Serve para o painel mostrar "dados atualizados em...".
  try {
    writeFileSync(join(cfg.pastaLogs, "ultima_execucao.json"), JSON.stringify({ quando: new Date().toISOString(), resultado }) + "\n", "utf8");
  } catch {
    // não pode derrubar a coleta
  }
}

try {
  registrar(`== Coleta do relatório de Percursos${minimizado ? " (janela minimizada)" : ""} ==`);
  const credencial = lerCredencial();
  navegador = await chromium.launch({ channel: cfg.canal, headless: false, args: minimizado ? ["--start-minimized"] : [] });
  const contexto = await navegador.newContext({ viewport: { width: 1366, height: 800 }, locale: "pt-BR", acceptDownloads: true });
  pagina = await contexto.newPage();
  pagina.setDefaultTimeout(cfg.tempoLimiteMs);

  await entrar(pagina, credencial, cfg, registrar);
  const frame = (await irParaRelatorio(pagina, cfg, registrar), pagina.frames().find((f) => f.url().includes("plataforma-legacy")));
  if (!frame) throw new ErroRobo("Não achei a moldura do relatório.");

  const inicio = await pedirExportacao(frame, cfg, registrar);
  const id = await esperarAviso(pagina, inicio, cfg, registrar);
  await baixarArquivo(pagina, contexto, id, cfg, registrar);
  limparAntigos(cfg, registrar);

  registrar("RESULTADO: coleta concluída com sucesso.");
  guardarStatus("sucesso");
} catch (erro) {
  const mensagem = erro instanceof ErroRobo ? erro.message : "Erro inesperado: " + (erro?.message ?? "sem detalhe").split("\n")[0];
  registrar("FALHA: " + mensagem);
  guardarStatus("falha");
  try {
    const foto = join(cfg.pastaLogs, "falha.png");
    await pagina?.screenshot({ path: foto });
    registrar("Foto da tela no momento da falha salva em logs\\falha.png (fica só neste computador; apague depois de usar).");
  } catch {
    // sem foto, só o registro acima
  }
  const aviso = await avisarFalha({
    titulo: "Raiar: a coleta do Mobi7 falhou",
    texto: mensagem + " Veja robo\\logs\\execucao.log.",
    emailPara: local.alertaEmail,
  });
  registrar(`Aviso de falha: balão=${aviso.balao ? "mostrado" : "não mostrado"}, e-mail=${local.alertaEmail ? (aviso.email ? "enviado" : "não enviado") : "não configurado"}.`);
  process.exitCode = 1;
} finally {
  await navegador?.close();
}
