// Teste do caminho: entra no Mobi7, vai até Relatórios > Percursos e PARA. Não escolhe veículos, não exporta,
// não baixa nada e não tira foto da tela (a tela pode ter dados de pessoas).
// Uso:  npm run teste:caminho
import { chromium } from "playwright-core";
import { carregarConfig } from "./config.mjs";
import { criarLog } from "./log.mjs";
import { lerCredencial } from "./cofre.mjs";
import { entrar, irParaRelatorio, ErroRobo } from "./mobi7.mjs";

const cfg = carregarConfig();
const registrar = criarLog(cfg.pastaLogs);
let navegador;

try {
  registrar("== Teste do caminho (sem exportar) ==");
  const credencial = lerCredencial();
  registrar("Credencial aberta do cofre do Windows.");

  navegador = await chromium.launch({ channel: cfg.canal, headless: !cfg.visivel });
  const pagina = await (await navegador.newContext({ viewport: { width: 1366, height: 800 }, locale: "pt-BR" })).newPage();
  pagina.setDefaultTimeout(cfg.tempoLimiteMs);

  await entrar(pagina, credencial, cfg, registrar);
  await irParaRelatorio(pagina, cfg, registrar);
  registrar("RESULTADO: o caminho funciona até a tela do relatório.");
  if (cfg.visivel) await pagina.waitForTimeout(8000);
} catch (erro) {
  const mensagem = erro instanceof ErroRobo ? erro.message : "Erro inesperado: " + (erro?.message ?? "sem detalhe").split("\n")[0];
  registrar("FALHA: " + mensagem);
  process.exitCode = 1;
} finally {
  await navegador?.close();
}
