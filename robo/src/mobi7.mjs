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
  const resposta = await esperar(page.goto(cfg.urlLogin, { waitUntil: "domcontentloaded", timeout: cfg.tempoLimiteMs }),
    "Não foi possível abrir o site do Mobi7 (sem internet ou site fora do ar).");
  if (resposta && resposta.status() === 403) {
    throw new ErroRobo("O Mobi7 recusou o acesso (erro 403). Isso acontece com navegador sem janela: rode com a janela do Edge (visível ou minimizada).");
  }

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

  const inicio = new Date();
  registrar("Confirmando o Exportar.");
  await esperar(camada.getByRole("button", { name: /^exportar$/i }).first().click(limite), 'Não achei o botão "Exportar" da janela.');
  await esperar(camada.locator(".mat-dialog-title").first().waitFor({ state: "hidden", ...limite }),
    "O Mobi7 não aceitou o pedido (a janela de exportação continuou aberta, talvez por faltar veículo ou período).");
  registrar("Pedido de exportação aceito. Esperando o aviso de arquivo pronto no sininho.");
  return inicio;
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

/** Lê os avisos de relatório da lista aberta: número, horário (em minutos do dia) e se já está pronto. */
const lerAvisos = (pagina) =>
  pagina.locator('[id^="custom-button-"]').evaluateAll((els) =>
    els.map((e) => {
      const id = Number(e.id.replace("custom-button-", ""));
      const cartao = e.closest(".px-16") || e.parentElement?.parentElement;
      const texto = (cartao?.innerText || "").replace(/\s+/g, " ");
      const h = texto.match(/(\d{2}):(\d{2})/);
      return { id, minutos: h ? Number(h[1]) * 60 + Number(h[2]) : null, pronto: /pronto para download/i.test(texto) };
    })
  );

/**
 * Espera o aviso NOVO "pronto para download". Os avisos antigos têm horário anterior ao pedido, então o novo é o que
 * tem horário a partir do pedido. A cada rodada a página é recarregada (assim a lista vem atualizada e não é preciso
 * fechar a gaveta de avisos, que cobre o botão do sininho). Devolve o número do aviso.
 */
export async function esperarAviso(pagina, inicio, cfg, registrar) {
  const base = (inicio.getHours() * 60 + inicio.getMinutes() - 2 + 1440) % 1440;
  const limite = Date.now() + cfg.esperaAvisoMs;
  let rodada = 0;
  while (Date.now() < limite) {
    await pagina.waitForTimeout(rodada === 0 ? 20000 : 15000);
    rodada++;
    await esperar(pagina.reload({ waitUntil: "domcontentloaded", timeout: cfg.tempoLimiteMs }), "Não consegui recarregar a página para olhar os avisos.");
    await abrirSino(pagina, cfg, registrar);
    await pagina.waitForTimeout(2000);
    const novos = (await lerAvisos(pagina)).filter((a) => a.pronto && a.minutos !== null && (a.minutos - base + 1440) % 1440 <= 90);
    registrar(`Rodada ${rodada}: avisos prontos a partir do pedido: ${novos.length}.`);
    if (novos.length > 0) return Math.max(...novos.map((a) => a.id));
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

/** Anota os botões do cartão do aviso (só tipo, número e rótulo curto; o cartão não tem dado de pessoa). */
async function descreverCartao(cartao, registrar, titulo) {
  const linhas = await cartao
    .evaluate((el) =>
      [...el.querySelectorAll("button,a,mat-icon")].map((e) => {
        const visivel = !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
        const texto = (e.innerText || "").trim().replace(/\s+/g, " ").slice(0, 25);
        return [e.tagName.toLowerCase(), e.id ? e.id.replace(/[0-9a-f-]{20,}/g, "<id>") : "", String(e.className || "").slice(0, 35), texto, visivel ? "visível" : "oculto"].join(" | ");
      })
    )
    .catch(() => []);
  registrar(`--- ${titulo} (${linhas.length} itens) ---`);
  for (const l of linhas.slice(0, 20)) registrar("  " + l);
}

/**
 * Abre a setinha para baixo do cartão do aviso e aperta o download, como uma pessoa faria; grava o arquivo na pasta
 * restrita e confere se parece um Excel.
 */
export async function baixarArquivo(pagina, contexto, id, cfg, registrar) {
  mkdirSync(cfg.pastaEntrada, { recursive: true });
  const d = new Date();
  const p2 = (n) => String(n).padStart(2, "0");
  const nome = `percursos_${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}_${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}.xlsx`;
  const destino = join(cfg.pastaEntrada, nome);
  const limite = { timeout: cfg.tempoLimiteMs };

  const cartao = pagina.locator("div.px-16", { has: pagina.locator("#custom-button-" + id) }).last();
  await esperar(cartao.waitFor(limite), "Não achei o cartão do aviso de arquivo pronto.");

  registrar("Abrindo a setinha do aviso.");
  await esperar(cartao.locator('button[id^="toggle-card-"]').first().click(limite), "Não consegui abrir a setinha do aviso.");
  await pagina.waitForTimeout(1500);
  await descreverCartao(cartao, registrar, "Botões do aviso depois de abrir a setinha");

  const baixou = new Promise((resolve) => {
    const ligar = (pg) => pg.once("download", resolve);
    ligar(pagina);
    contexto.on("page", ligar);
  });
  const candidatos = [
    cartao.getByRole("button", { name: /download|baixar/i }),
    cartao.locator("a[href], a[download]"),
    pagina.locator("#custom-button-" + id),
  ];

  let download = null;
  for (const candidato of candidatos) {
    const alvo = candidato.first();
    if (!(await alvo.isVisible().catch(() => false))) continue;
    registrar("Apertando o botão de download.");
    try {
      await alvo.click({ timeout: 10000 });
    } catch {
      continue;
    }
    download = await Promise.race([baixou, new Promise((r) => setTimeout(() => r(null), 20000))]);
    if (download) break;
  }
  if (!download) {
    await descreverCartao(cartao, registrar, "Botões do aviso no momento da falha");
    throw new ErroRobo("Abri o aviso, mas não achei um botão de download que iniciasse o arquivo.");
  }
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
