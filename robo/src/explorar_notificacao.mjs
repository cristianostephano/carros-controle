// Exploração da notificação: escolhe o grupo e "Ontem", CONFIRMA o Exportar (isso pede UM relatório de ontem ao
// Mobi7, uma leitura que não altera dados), espera o contador do sininho subir, abre o sininho e anota como o aviso
// de "arquivo pronto" aparece. PARA aí: não clica em nenhum aviso e não baixa arquivo.
// Uso:  npm run explorar:notificacao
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
  registrar("== Exploração da notificação (confirma o Exportar de ontem, não baixa) ==");
  const credencial = lerCredencial();
  navegador = await chromium.launch({ channel: cfg.canal, headless: !cfg.visivel });
  const pagina = await (await navegador.newContext({ viewport: { width: 1366, height: 800 }, locale: "pt-BR" })).newPage();
  pagina.setDefaultTimeout(cfg.tempoLimiteMs);

  await entrar(pagina, credencial, cfg, registrar);
  await irParaRelatorio(pagina, cfg, registrar);
  const frame = pagina.frames().find((f) => f.url().includes("plataforma-legacy"));
  if (!frame) throw new ErroRobo("Não achei a moldura do relatório.");

  const sino = pagina.locator("button.bell-button").first();
  const contagem = async () => {
    const t = ((await sino.innerText().catch(() => "")) || "").trim();
    return /^\d+$/.test(t) ? Number(t) : 0;
  };
  const antes = await contagem();
  registrar(`Contador do sininho antes: ${antes}`);

  await frame.getByRole("textbox", { name: /selecione da lista/i }).first().click();
  await frame.locator(".mobi-tree-leaf-text", { hasText: cfg.grupoVeiculos }).first().click();
  await frame.getByRole("button", { name: /^selecionar$/i }).first().click();
  await pagina.waitForTimeout(1000);
  await frame.locator("#range1").click();
  await frame.getByRole("menuitem", { name: /^ontem$/i }).first().click();
  await pagina.waitForTimeout(1000);
  await frame.getByRole("button", { name: /exportar/i }).first().click();
  await pagina.waitForTimeout(1500);

  // Confirma na janela de exportação.
  await frame.locator(".cdk-overlay-container").getByRole("button", { name: /^exportar$/i }).first().click();
  registrar("Exportar confirmado. Aguardando o aviso no sininho (até 2 minutos).");
  await pagina.waitForTimeout(3000);
  await dump(frame, registrar, tela, "Logo depois de confirmar (janela do relatório)", "dialogo");

  let depois = await contagem();
  for (let i = 0; i < 24 && depois <= antes; i++) {
    await pagina.waitForTimeout(5000);
    depois = await contagem();
  }
  registrar(`Contador do sininho depois: ${depois} (${depois > antes ? "subiu" : "NÃO subiu"})`);

  await sino.click();
  await pagina.waitForTimeout(2000);
  await dump(pagina.mainFrame(), registrar, tela, "Sininho aberto (tela principal)", "dialogo");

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
