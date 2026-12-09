// Modo inspeção: entra, chega em Relatórios > Percursos e anota só o TIPO dos controles de cada janela
// (botão, campo, aba...). Abre o seletor de veículos, clica no grupo para ver o que ele oferece e FECHA TUDO COM
// "Cancelar", ou seja, não escolhe nada. Depois abre o seletor de período. Não exporta, não baixa, não tira foto.
// Nomes, placas e endereços NUNCA vão para o log: texto de itens que não são botões só aparece se for uma palavra
// conhecida da tela; qualquer outra coisa vira "(texto oculto: N caracteres)".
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

function descreverControles(grupo) {
  const visivel = (e) => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
  const placa = /[A-Za-z]{3}\d[A-Za-z0-9]\d{2}/;
  const permitido = /^(vendas|grupos?|ve[ií]culos?|selecionar( todos)?|limpar( todos)?|cancelar|aplicar|confirmar|hoje|ontem|todos|\d+ neste grupo|buscar|exportar|agendar|excel|pdf|csv)$/i;
  const seletor =
    "input,button,a,select,textarea,[role=button],[role=checkbox],[role=option],[role=menuitem],[role=tab],mat-icon,mat-checkbox,mat-expansion-panel,li,label,div,span";
  const raiz = grupo === "dialogo" ? document.querySelector(".cdk-overlay-container") || document.body : document.body;
  const linhas = [];
  for (const e of raiz.querySelectorAll(seletor)) {
    if (!visivel(e)) continue;
    const tag = e.tagName.toLowerCase();
    const papel = e.getAttribute("role") || "";
    const controle = ["button", "a", "input", "select", "textarea"].includes(tag) || ["tab", "button", "menuitem"].includes(papel);
    if (!controle && e.children.length > 2) continue;
    let texto = (e.innerText || "").trim().replace(/\s+/g, " ");
    if (!controle && !texto && !["mat-checkbox", "mat-icon", "mat-expansion-panel"].includes(tag)) continue;
    if (controle) texto = placa.test(texto) ? "(oculto)" : texto.slice(0, 30);
    else texto = permitido.test(texto) ? texto : texto ? `(texto oculto: ${texto.length} caracteres)` : "";
    linhas.push(
      [tag, e.getAttribute("type") || "", papel, e.getAttribute("placeholder") || "", e.getAttribute("aria-label") || "", e.id || "", String(e.className || "").slice(0, 45), texto].join(" | ")
    );
  }
  return linhas;
}

async function dump(frame, titulo, grupo = "pagina") {
  const linhas = await frame.evaluate(descreverControles, grupo);
  registrar(`--- ${titulo} (${linhas.length} itens) ---`);
  tela(`--- ${titulo}: ${linhas.length} itens anotados no log ---`);
  let anterior = null;
  let repeticoes = 0;
  const saida = [];
  for (const l of [...linhas, null]) {
    if (l === anterior) { repeticoes++; continue; }
    if (anterior !== null) saida.push(repeticoes > 1 ? `${anterior}  (x${repeticoes})` : anterior);
    anterior = l;
    repeticoes = 1;
  }
  for (const l of saida.slice(0, 130)) registrar("  " + l);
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

  // 1) Seletor de veículos
  await frame.getByRole("textbox", { name: /selecione da lista/i }).first().click();
  await pagina.waitForTimeout(1500);
  await dump(frame, "Janela de veículos aberta", "dialogo");

  // 2) Clica no grupo para ver o que ele oferece (expandir? marcar todos?). Nada é confirmado.
  await frame.getByText("Vendas", { exact: true }).first().click();
  await pagina.waitForTimeout(1500);
  await dump(frame, "Depois de clicar no grupo Vendas", "dialogo");

  // 3) Fecha SEM escolher nada
  await frame.getByRole("button", { name: /cancelar/i }).first().click();
  await pagina.waitForTimeout(1000);
  registrar("Janela de veículos fechada com Cancelar (nada foi selecionado).");

  // 4) Seletor de período
  await frame.locator("#range1").click();
  await pagina.waitForTimeout(1500);
  await dump(frame, "Seletor de período aberto", "dialogo");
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
