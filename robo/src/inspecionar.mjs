// Modo inspeção: entra, chega em Relatórios > Percursos e anota só o TIPO dos controles de cada janela.
// Abre o seletor de veículos, clica no grupo para ver o que ele oferece e FECHA COM "Cancelar" (não escolhe nada).
// Depois abre o seletor de período. Não exporta, não baixa, não tira foto. Veja descrever.mjs sobre o que vai ao log.
// Uso:  npm run inspecionar
import { chromium } from "playwright-core";
import { carregarConfig } from "./config.mjs";
import { criarLog } from "./log.mjs";
import { lerCredencial } from "./cofre.mjs";
import { entrar, irParaRelatorio, ErroRobo } from "./mobi7.mjs";
import { dump } from "./descrever.mjs";

const cfg = carregarConfig();
const registrar = criarLog(cfg.pastaLogs, () => {});
const tela = (m) => process.stdout.write(m + "\n");
let navegador;

try {
  registrar("== Inspeção do relatório (sem selecionar nem exportar nada) ==");
  const credencial = lerCredencial();
  navegador = await chromium.launch({ channel: cfg.canal, headless: !cfg.visivel });
  const pagina = await (await navegador.newContext({ viewport: { width: 1366, height: 800 }, locale: "pt-BR" })).newPage();
  pagina.setDefaultTimeout(cfg.tempoLimiteMs);

  await entrar(pagina, credencial, cfg, registrar);
  await irParaRelatorio(pagina, cfg, registrar);
  const frame = pagina.frames().find((f) => f.url().includes("plataforma-legacy"));
  if (!frame) throw new ErroRobo("Não achei a moldura do relatório para inspecionar.");

  await frame.getByRole("textbox", { name: /selecione da lista/i }).first().click();
  await pagina.waitForTimeout(1500);
  await dump(frame, registrar, tela, "Janela de veículos aberta", "dialogo");
  await frame.getByRole("button", { name: /cancelar/i }).first().click();
  await pagina.waitForTimeout(1000);

  await frame.locator("#range1").click();
  await pagina.waitForTimeout(1500);
  await dump(frame, registrar, tela, "Seletor de período aberto", "dialogo");
  await pagina.keyboard.press("Escape");

  registrar("RESULTADO: inspeção concluída. Nada foi selecionado, exportado ou baixado.");
  tela("RESULTADO: inspeção concluída. Nada foi selecionado, exportado ou baixado.");
  await pagina.waitForTimeout(3000);
} catch (erro) {
  const mensagem = erro instanceof ErroRobo ? erro.message : "Erro inesperado: " + (erro?.message ?? "sem detalhe").split("\n")[0];
  registrar("FALHA: " + mensagem);
  tela("FALHA: " + mensagem);
  process.exitCode = 1;
} finally {
  await navegador?.close();
}
