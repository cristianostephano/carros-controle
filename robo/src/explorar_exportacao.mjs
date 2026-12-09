// Exploração da exportação: escolhe o grupo de veículos e o período "Ontem" e clica em Exportar, para anotar o que o
// site mostra depois (janela de formato? aviso?). PARA aí: não confirma nada além disso, não clica no sininho e não
// baixa arquivo. Atenção: se o botão Exportar já enfileirar o relatório, isso gera UM relatório de ontem no Mobi7
// (leitura, sem alterar dados), que depois aparece nas notificações.
// Uso:  npm run explorar:exportar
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

// Só valores conhecidos vão para o log (grupo, contagem, datas). Qualquer outra coisa vira só o tamanho.
function seguro(texto) {
  const t = String(texto ?? "").trim();
  return /^(vendas|\d+ ve[ií]culos?|\d{2}\/\d{2}\/\d{4}( a \d{2}\/\d{2}\/\d{4})?)$/i.test(t) ? t : `(valor oculto: ${t.length} caracteres)`;
}

try {
  registrar("== Exploração da exportação (grupo + Ontem + clicar em Exportar) ==");
  const credencial = lerCredencial();
  navegador = await chromium.launch({ channel: cfg.canal, headless: !cfg.visivel });
  const pagina = await (await navegador.newContext({ viewport: { width: 1366, height: 800 }, locale: "pt-BR" })).newPage();
  pagina.setDefaultTimeout(cfg.tempoLimiteMs);

  await entrar(pagina, credencial, cfg, registrar);
  await irParaRelatorio(pagina, cfg, registrar);
  const frame = pagina.frames().find((f) => f.url().includes("plataforma-legacy"));
  if (!frame) throw new ErroRobo("Não achei a moldura do relatório.");

  // 1) Veículos: abre a janela, marca o grupo e confirma.
  await frame.getByRole("textbox", { name: /selecione da lista/i }).first().click();
  await frame.locator(".mobi-tree-leaf-text", { hasText: cfg.grupoVeiculos }).first().click();
  await pagina.waitForTimeout(800);
  await dump(frame, registrar, tela, "Janela de veículos com o grupo clicado", "dialogo");
  await frame.getByRole("button", { name: /^selecionar$/i }).first().click();
  await pagina.waitForTimeout(1200);
  registrar("Campo de veículos agora mostra: " + seguro(await frame.locator("#selectedVehicles").inputValue()));

  // 2) Período: "Ontem".
  await frame.locator("#range1").click();
  await frame.getByRole("menuitem", { name: /^ontem$/i }).first().click();
  await pagina.waitForTimeout(1200);
  registrar("Campo de período agora mostra: " + seguro(await frame.locator("#range1").inputValue()));

  // 3) Exportar: só anota o que aparece.
  await frame.getByRole("button", { name: /exportar/i }).first().click();
  await pagina.waitForTimeout(2500);
  await dump(frame, registrar, tela, "Depois de clicar em Exportar (janela dentro do relatório)", "dialogo");
  await dump(pagina.mainFrame(), registrar, tela, "Depois de clicar em Exportar (tela principal)", "dialogo");

  registrar("RESULTADO: exploração concluída. Nada foi baixado.");
  tela("RESULTADO: exploração concluída. Nada foi baixado.");
  await pagina.waitForTimeout(3000);
} catch (erro) {
  const mensagem = erro instanceof ErroRobo ? erro.message : "Erro inesperado: " + (erro?.message ?? "sem detalhe").split("\n")[0];
  registrar("FALHA: " + mensagem);
  tela("FALHA: " + mensagem);
  process.exitCode = 1;
} finally {
  await navegador?.close();
}
