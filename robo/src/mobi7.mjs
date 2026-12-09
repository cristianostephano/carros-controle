// Passos do robô no site do Mobi7, na ordem em que uma pessoa faria. SOMENTE LEITURA: aqui só se entra e se
// navega até o relatório. Nenhuma senha é impressa, gravada em log ou colocada em mensagem de erro.
// Uma única tentativa de login, sem repetir: várias senhas erradas seguidas podem bloquear a conta.

import { mkdirSync, statSync, readdirSync, unlinkSync, openSync, readSync, closeSync } from "node:fs";
import { join } from "node:path";

export class ErroRobo extends Error {}

async function esperar(promessa, mensagem) {
  try {
    return await promessa;
  } catch {
    throw new ErroRobo(mensagem);
  }
}

/** Login em duas etapas: e-mail e "Continuar", depois a senha. */
export async function entrar(page, { usuario, senha }, cfg, registrar) {
  registrar("Abrindo a tela de login do Mobi7.");
  await esperar(page.goto(cfg.urlLogin, { waitUntil: "domcontentloaded", timeout: cfg.tempoLimiteMs }),
    "Não foi possível abrir o site do Mobi7 (sem internet ou site fora do ar).");

  const campoEmail = page.locator('input[type="text"], input[type="email"]').first();
  await esperar(campoEmail.waitFor({ timeout: cfg.tempoLimiteMs }),
    "A tela de login mudou: não achei o campo de e-mail.");
  await campoEmail.fill(usuario);
  await esperar(page.getByRole("button", { name: /continuar/i }).click({ timeout: cfg.tempoLimiteMs }),
    'A tela de login mudou: não achei o botão "Continuar".');

  const campoSenha = page.locator('input[type="password"]').first();
  await esperar(campoSenha.waitFor({ timeout: cfg.tempoLimiteMs }),
    "O Mobi7 não pediu a senha depois do e-mail (e-mail não reconhecido ou o login mudou).");
  await campoSenha.fill(senha);
  await campoSenha.press("Enter");

  await esperar(page.waitForURL((url) => !/\/login/.test(url.pathname), { timeout: cfg.tempoLimiteMs }),
    "O login não foi concluído (senha recusada ou o Mobi7 pediu uma verificação extra). Não tentei de novo, para não bloquear a conta.");
  registrar("Login concluído.");
}

/** Abre Relatórios e a aba do relatório (Percursos). Não escolhe veículos nem exporta nada. */
export async function irParaRelatorio(page, cfg, registrar) {
  registrar("Abrindo a tela de Relatórios.");
  await esperar(page.goto(cfg.urlRelatorios, { waitUntil: "domcontentloaded", timeout: cfg.tempoLimiteMs }),
    "Não foi possível abrir a tela de Relatórios.");

  // A tela de relatórios roda dentro de uma moldura de outro endereço (plataforma-legacy).
  const alvo = page.frameLocator('iframe[src*="plataforma-legacy"]').first();
  const aba = alvo.getByText(cfg.relatorio, { exact: true }).first();
  await esperar(aba.waitFor({ timeout: cfg.tempoLimiteMs }),
    `Não achei a aba "${cfg.relatorio}" em Relatórios (o menu do Mobi7 mudou?).`);
  await aba.click();

  await esperar(alvo.getByText("Exportar", { exact: true }).first().waitFor({ timeout: cfg.tempoLimiteMs }),
    `A aba "${cfg.relatorio}" abriu, mas o botão Exportar não apareceu.`);
  registrar(`Chegou na aba "${cfg.relatorio}", com o botão Exportar visível. Nada foi exportado.`);
  return alvo;
}

// ---------------------------------------------------------------------------------------------------------------
// Exportação: tudo é escolhido DENTRO da janela "Exportar relatório" (ela tem os próprios campos de veículos e período).

const escapar = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Abre a janela Exportar, escolhe o grupo de veículos e o período, e confirma. O interruptor de e-mail fica desligado. */
export async function pedirExportacao(frame, cfg, registrar) {
  const camada = frame.locator(".cdk-overlay-container");
  const limite = { timeout: cfg.tempoLimiteMs };

  registrar("Abrindo a janela Exportar relatório.");
  await esperar(frame.getByRole("button", { name: /exportar/i }).first().click(limite), "Não consegui clicar no botão Exportar.");
  await esperar(camada.locator(".mat-dialog-title").first().waitFor(limite), "A janela Exportar relatório não abriu.");

  registrar(`Escolhendo o grupo "${cfg.grupoVeiculos}".`);
  await esperar(camada.locator("#selectedVehicles").first().click(limite), "Não achei o campo de veículos na janela de exportação.");
  await esperar(camada.locator(".mobi-tree-leaf-text", { hasText: cfg.grupoVeiculos }).first().click(limite),
    `Não achei o grupo "${cfg.grupoVeiculos}" na lista de veículos.`);
  await esperar(camada.getByRole("button", { name: /^selecionar$/i }).first().click(limite), 'Não achei o botão "Selecionar" da lista de veículos.');
  await esperar(camada.locator(".mobi-tree-leaf-text").first().waitFor({ state: "hidden", ...limite }), "A lista de veículos não fechou depois de selecionar.");

  registrar(`Escolhendo o período "${cfg.periodo}".`);
  await esperar(camada.locator("#range1").first().click(limite), "Não achei o campo de período na janela de exportação.");
  await esperar(camada.getByRole("menuitem", { name: new RegExp("^" + escapar(cfg.periodo) + "$", "i") }).first().click(limite),
    `Não achei o período "${cfg.periodo}" nas opções.`);

  registrar("Confirmando o Exportar.");
  await esperar(camada.getByRole("button", { name: /^exportar$/i }).first().click(limite), 'Não achei o botão "Exportar" da janela.');
  await esperar(camada.locator(".mat-dialog-title").first().waitFor({ state: "hidden", ...limite }),
    "O Mobi7 não aceitou o pedido (a janela de exportação continuou aberta, talvez por faltar veículo ou período).");
  registrar("Pedido de exportação aceito. Esperando o aviso de arquivo pronto no sininho.");
}

const idsDoSino = (pagina) =>
  pagina.locator('[id^="custom-button-"]').evaluateAll((els) => els.map((e) => Number(e.id.replace("custom-button-", ""))).filter(Number.isFinite));

/** Anota o estado do sininho (visível? ativo? o que está por cima?) sem registrar nenhum texto de pessoa. */
export async function diagnosticarSino(pagina, registrar) {
  try {
    const info = await pagina.locator("button.bell-button").first().evaluate((el) => {
      const r = el.getBoundingClientRect();
      const topo = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return {
        visivel: !!(el.offsetWidth || el.offsetHeight),
        desativado: el.disabled === true,
        caixa: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)].join(","),
        porCima: topo ? topo.tagName.toLowerCase() + "." + String(topo.className || "").slice(0, 50) : "nada",
      };
    });
    registrar(`Diagnóstico do sininho: visível=${info.visivel}, desativado=${info.desativado}, caixa=${info.caixa}, elemento por cima=${info.porCima}`);
  } catch {
    registrar("Diagnóstico do sininho: não encontrei o botão do sininho nesta tela.");
  }
}

async function abrirSino(pagina, cfg, registrar = () => {}) {
  const painel = pagina.getByText("Marcar como lidas").first();
  if (await painel.isVisible().catch(() => false)) return;
  const sino = pagina.locator("button.bell-button").first();
  await esperar(sino.waitFor({ state: "visible", timeout: cfg.tempoLimiteMs }), "O sininho de notificações não apareceu na tela.");
  try {
    await sino.click({ timeout: 15000 });
  } catch {
    await diagnosticarSino(pagina, registrar);
    registrar("O clique normal no sininho falhou; tentando o clique direto no botão.");
    await esperar(sino.evaluate((el) => el.click()), "Não consegui abrir o sininho de notificações.");
  }
  await esperar(painel.waitFor({ timeout: cfg.tempoLimiteMs }), "O painel de notificações não abriu depois de clicar no sininho.");
}

// A lista de avisos é uma gaveta que COBRE o botão do sininho: para fechar, usa-se o X da gaveta (ou a tecla Esc),
// nunca o próprio sininho.
async function fecharSino(pagina) {
  const painel = pagina.getByText("Marcar como lidas").first();
  const aberto = () => painel.isVisible().catch(() => false);
  if (!(await aberto())) return;

  try {
    await pagina.getByRole("button", { name: /^close$/i }).first().click({ timeout: 5000 });
  } catch {
    await pagina.keyboard.press("Escape");
  }
  for (let i = 0; i < 10 && (await aberto()); i++) await pagina.waitForTimeout(300);
  if (await aberto()) {
    await pagina.keyboard.press("Escape");
    await pagina.waitForTimeout(800);
  }
  if (await aberto()) throw new ErroRobo("Não consegui fechar a lista de notificações.");
}

/** Números dos avisos de relatório que já existem (para depois reconhecer o aviso NOVO). */
export async function avisosExistentes(pagina, cfg, registrar) {
  await abrirSino(pagina, cfg, registrar);
  await pagina.waitForTimeout(1500);
  const ids = await idsDoSino(pagina);
  await fecharSino(pagina);
  return ids;
}

/** Espera aparecer um aviso novo "pronto para download". Devolve o número do aviso. */
export async function esperarAviso(pagina, idsAntes, cfg, registrar) {
  const maiorAntes = Math.max(0, ...idsAntes);
  const limite = Date.now() + cfg.esperaAvisoMs;
  while (Date.now() < limite) {
    await pagina.waitForTimeout(5000);
    await abrirSino(pagina, cfg, registrar);
    await pagina.waitForTimeout(1500);
    for (const id of (await idsDoSino(pagina)).filter((n) => n > maiorAntes)) {
      const texto = await pagina.locator("#contracted-" + id).innerText().catch(() => "");
      if (/pronto para download/i.test(texto)) {
        registrar("Aviso de arquivo pronto encontrado.");
        return id;
      }
    }
    await fecharSino(pagina);
  }
  throw new ErroRobo(`O aviso de arquivo pronto não chegou em ${Math.round(cfg.esperaAvisoMs / 1000)} segundos.`);
}

function pareceExcel(caminho) {
  const fd = openSync(caminho, "r");
  const b = Buffer.alloc(2);
  readSync(fd, b, 0, 2, 0);
  closeSync(fd);
  return b.toString("latin1") === "PK";
}

/** Clica em baixar no aviso, grava o arquivo na pasta restrita e confere se parece um Excel. */
export async function baixarArquivo(pagina, contexto, id, cfg, registrar) {
  mkdirSync(cfg.pastaEntrada, { recursive: true });
  const d = new Date();
  const p2 = (n) => String(n).padStart(2, "0");
  const nome = `percursos_${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}_${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}.xlsx`;
  const destino = join(cfg.pastaEntrada, nome);

  const baixou = new Promise((resolve) => {
    const ligar = (pg) => pg.once("download", resolve);
    ligar(pagina);
    contexto.on("page", ligar);
  });
  registrar("Clicando em baixar no aviso.");
  await esperar(pagina.locator("#custom-button-" + id).click({ timeout: cfg.tempoLimiteMs }), "Não consegui clicar no botão de baixar do aviso.");
  const download = await esperar(
    Promise.race([baixou, new Promise((_, rej) => setTimeout(() => rej(new Error("tempo")), cfg.tempoLimiteMs))]),
    "O download não começou depois do clique."
  );
  await download.saveAs(destino);

  const kb = Math.round(statSync(destino).size / 1024);
  if (!pareceExcel(destino)) throw new ErroRobo(`O arquivo baixado (${kb} KB) não parece uma planilha Excel.`);
  registrar(`Arquivo salvo na pasta restrita: ${nome} (${kb} KB). Parece uma planilha Excel válida.`);
  return destino;
}

/** Apaga da pasta restrita os arquivos brutos mais velhos que o prazo (LGPD: não guardar além do necessário). */
export function limparAntigos(cfg, registrar) {
  let apagados = 0;
  try {
    const limite = Date.now() - cfg.diasArquivoBruto * 86400000;
    for (const f of readdirSync(cfg.pastaEntrada)) {
      if (!/^percursos_.*\.xlsx$/.test(f)) continue;
      const caminho = join(cfg.pastaEntrada, f);
      if (statSync(caminho).mtimeMs < limite) {
        unlinkSync(caminho);
        apagados++;
      }
    }
  } catch {
    return;
  }
  if (apagados > 0) registrar(`Apaguei ${apagados} arquivo(s) bruto(s) com mais de ${cfg.diasArquivoBruto} dias.`);
}
