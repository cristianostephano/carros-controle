// Modo inspeção: entra, chega em Relatórios > Percursos, abre o seletor de veículos e o seletor de período e anota
// só o TIPO dos controles (botão, campo, aba...). Não seleciona nada, não exporta, não baixa, não tira foto.
// Nomes, placas e endereços NUNCA vão para o log: itens de lista aparecem só como "(item de lista)" e qualquer texto
// com cara de placa é ocultado.
// Uso:  npm run inspecionar
import { chromium } from "playwright-core";
import { carregarConfig } from "./config.mjs";
import { criarLog } from "./log.mjs";
import { lerCredencial } from "./cofre.mjs";
import { entrar, irParaRelatorio, ErroRobo } from "./mobi7.mjs";

const cfg = carregarConfig();
const registrar = criarLog(cfg.pastaLogs, () => {});
const tela = (m) => process.stdout.write(m + "\n");
let navegador;

function descreverControles() {
  const visivel = (e) => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
  const placa = /[A-Za-z]{3}\d[A-Za-z0-9]\d{2}/;
  const seletor =
    'input,button,a,select,textarea,[role=button],[role=checkbox],[role=option],[role=menuitem],[role=tab],li,label,[class*=picker],[class*=dropdown],[class*=modal],[class*=dialog]';
  const linhas = [];
  for (const e of document.querySelectorAll(seletor)) {
    if (!visivel(e)) continue;
    const tag = e.tagName.toLowerCase();
    const papel = e.getAttribute("role") || "";
    const ehItem = tag === "li" || tag === "label" || papel === "option" || papel === "checkbox";
    let texto = (e.innerText || "").trim().replace(/\s+/g, " ");
    texto = ehItem ? "(item de lista)" : placa.test(texto) ? "(oculto)" : texto.slice(0, 30);
    linhas.push(
      [tag, e.getAttribute("type") || "", papel, e.getAttribute("placeholder") || "", e.getAttribute("aria-label") || "", e.id || "", String(e.className || "").slice(0, 40), texto].join(" | ")
    );
  }
  return linhas;
}

async function dump(frame, titulo) {
  const linhas = await frame.evaluate(descreverControles);
  registrar(`--- ${titulo} (${linhas.length} controles) ---`);
  tela(`--- ${titulo}: ${linhas.length} controles anotados no log ---`);
  let anterior = null;
  let repeticoes = 0;
  const saida = [];
  for (const l of [...linhas, null]) {
    if (l === anterior) { repeticoes++; continue; }
    if (anterior !== null) saida.push(repeticoes > 1 ? `${anterior}  (x${repeticoes})` : anterior);
    anterior = l;
    repeticoes = 1;
  }
  for (const l of saida.slice(0, 120)) registrar("  " + l);
}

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

  await dump(frame, "Tela do relatório (antes de abrir qualquer seletor)");

  await frame.getByRole("textbox", { name: /selecione da lista/i }).first().click();
  await pagina.waitForTimeout(1500);
  await dump(frame, "Seletor de veículos aberto");
  await pagina.keyboard.press("Escape");
  await pagina.waitForTimeout(500);

  await frame.getByRole("textbox", { name: /per[ií]odo/i }).first().click();
  await pagina.waitForTimeout(1500);
  await dump(frame, "Seletor de período aberto");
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
