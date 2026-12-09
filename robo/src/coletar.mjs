// Coleta completa do relatório de Percursos do Mobi7 (SOMENTE LEITURA):
// entra, pede a exportação (grupo de veículos + período), espera o aviso do sininho, baixa o Excel para a pasta
// restrita, confere se é uma planilha e apaga arquivos brutos antigos. Não altera nada no Mobi7.
// Uso:  npm run coletar
import { join } from "node:path";
import { chromium } from "playwright-core";
import { carregarConfig } from "./config.mjs";
import { criarLog } from "./log.mjs";
import { lerCredencial } from "./cofre.mjs";
import { entrar, irParaRelatorio, pedirExportacao, avisosExistentes, esperarAviso, baixarArquivo, limparAntigos, ErroRobo } from "./mobi7.mjs";

const cfg = carregarConfig();
const registrar = criarLog(cfg.pastaLogs);
let navegador;
let pagina;

try {
  registrar("== Coleta do relatório de Percursos ==");
  const credencial = lerCredencial();
  navegador = await chromium.launch({ channel: cfg.canal, headless: !cfg.visivel });
  const contexto = await navegador.newContext({ viewport: { width: 1366, height: 800 }, locale: "pt-BR", acceptDownloads: true });
  pagina = await contexto.newPage();
  pagina.setDefaultTimeout(cfg.tempoLimiteMs);

  await entrar(pagina, credencial, cfg, registrar);
  const frame = (await irParaRelatorio(pagina, cfg, registrar), pagina.frames().find((f) => f.url().includes("plataforma-legacy")));
  if (!frame) throw new ErroRobo("Não achei a moldura do relatório.");

  const antes = await avisosExistentes(pagina, cfg, registrar);
  registrar(`Avisos de relatório já existentes: ${antes.length}.`);

  await pedirExportacao(frame, cfg, registrar);
  const id = await esperarAviso(pagina, antes, cfg, registrar);
  await baixarArquivo(pagina, contexto, id, cfg, registrar);
  limparAntigos(cfg, registrar);

  registrar("RESULTADO: coleta concluída com sucesso.");
} catch (erro) {
  const mensagem = erro instanceof ErroRobo ? erro.message : "Erro inesperado: " + (erro?.message ?? "sem detalhe").split("\n")[0];
  registrar("FALHA: " + mensagem);
  try {
    const foto = join(cfg.pastaLogs, "falha.png");
    await pagina?.screenshot({ path: foto });
    registrar("Foto da tela no momento da falha salva em logs\\falha.png (fica só neste computador; apague depois de usar).");
  } catch {
    // sem foto, só o registro acima
  }
  process.exitCode = 1;
} finally {
  await navegador?.close();
}
