// Passos do robô no site do Mobi7, na ordem em que uma pessoa faria. SOMENTE LEITURA: aqui só se entra e se
// navega até o relatório. Nenhuma senha é impressa, gravada em log ou colocada em mensagem de erro.
// Uma única tentativa de login, sem repetir: várias senhas erradas seguidas podem bloquear a conta.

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
