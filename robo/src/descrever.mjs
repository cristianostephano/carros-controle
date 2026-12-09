// Anota só o TIPO dos controles visíveis de uma tela (botão, campo, aba...). Nomes, placas e endereços NUNCA vão
// para o log: texto de itens que não são botões só aparece se for uma palavra conhecida da tela; qualquer outra
// coisa vira "(texto oculto: N caracteres)".

function descreverControles(grupo) {
  const visivel = (e) => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
  const placa = /[A-Za-z]{3}\d[A-Za-z0-9]\d{2}/;
  const permitido = /^(vendas|grupos?|ve[ií]culos?|selecionar( todos)?|limpar( todos)?|cancelar|aplicar|confirmar|hoje|ontem|todos|\d+ neste grupo|buscar|exportar|agendar|excel|pdf|csv|ok|fechar|baixar|download)$/i;
  // Avisos do sistema sobre relatórios (ex.: "relatório pronto") não têm dado pessoal e ajudam a achar o botão certo.
  const palavras = /(relat[óo]rio|pronto|baixar|download|conclu|process|percurso|exporta|aguarde|sucesso|notifica)/i;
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
    else texto = permitido.test(texto) || (palavras.test(texto) && texto.length <= 90 && !placa.test(texto)) ? texto : texto ? `(texto oculto: ${texto.length} caracteres)` : "";
    linhas.push(
      [tag, e.getAttribute("type") || "", papel, e.getAttribute("placeholder") || "", e.getAttribute("aria-label") || "", e.id || "", String(e.className || "").slice(0, 45), texto].join(" | ")
    );
  }
  return linhas;
}

export async function dump(frame, registrar, tela, titulo, grupo = "pagina") {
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
