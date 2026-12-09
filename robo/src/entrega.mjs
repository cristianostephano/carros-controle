// Entrega das viagens: lê a planilha baixada do Mobi7, classifica pelas MESMAS regras do site (config/regras.json na raiz
// do projeto) e grava UMA planilha por vendedor na pasta de entrega (ex.: pasta sincronizada do SharePoint).
// - Viagens repetidas são ignoradas (chave = placa + início + fim).
// - O que o vendedor já respondeu (colunas "Sua resposta" e "Observação") NUNCA é apagado.
// - O dia de hoje não entra (o dia ainda não terminou).
// - Gera também um resumo geral SEM endereços, só primeiro nome e totais, para diretoria/RH.
import { existsSync, readFileSync, readdirSync, renameSync, mkdirSync, unlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import ExcelJS from "exceljs";
import Holidays from "date-holidays";

const RAIZ_PROJETO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

export function carregarRegras(caminho = join(RAIZ_PROJETO, "config", "regras.json")) {
  const r = JSON.parse(readFileSync(caminho, "utf8"));
  const min = (hhmm) => {
    const [h, m] = hhmm.split(":").map(Number);
    return h * 60 + m;
  };
  return {
    inicioMin: min(r.horario_trabalho.inicio),
    fimMin: min(r.horario_trabalho.fim),
    tiposFeriado: r.feriados.tipos_considerados,
  };
}

// ---------- classificação (mesma regra do site: src/lib/classification/classifyTrip.ts) ----------
const chaveDia = (d) => d.toISOString().slice(0, 10);
const minutosDoDia = (d) => d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60;
const hhmm = (min) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

export function criarMapaFeriados(anos, regras) {
  const hd = new Holidays("BR");
  const mapa = new Map();
  for (const ano of anos) {
    for (const h of hd.getHolidays(ano)) {
      if (regras.tiposFeriado.includes(h.type)) mapa.set(h.date.slice(0, 10), h.name);
    }
  }
  return mapa;
}

export function classificar(inicio, fim, feriados, regras) {
  if (chaveDia(inicio) !== chaveDia(fim)) return { classe: "Pessoal", motivo: "Trajeto atravessa a meia-noite" };
  const feriado = feriados.get(chaveDia(inicio));
  const dia = inicio.getUTCDay();
  if (feriado) return { classe: "Pessoal", motivo: `Feriado: ${feriado}` };
  if (dia === 0 || dia === 6) return { classe: "Pessoal", motivo: `Fim de semana (${dia === 0 ? "domingo" : "sábado"})` };
  const a = minutosDoDia(inicio);
  const b = minutosDoDia(fim);
  const dentro = a >= regras.inicioMin && a <= regras.fimMin && b >= regras.inicioMin && b <= regras.fimMin;
  const faixa = `${hhmm(regras.inicioMin)} às ${hhmm(regras.fimMin)}`;
  return dentro
    ? { classe: "Profissional", motivo: `Dentro do horário de trabalho (${faixa})` }
    : { classe: "Pessoal", motivo: `Fora do horário de trabalho (${faixa})` };
}

// Nomes (Apelido no Mobi7) que ficam de FORA da entrega: lista "ignorar_apelidos" em config/local.json.
// Compara sem acento e sem diferenciar maiúsculas; vale o nome inteiro ou o começo dele.
export function ignorarConfigurados(caminho = join(RAIZ_PROJETO, "robo", "config", "local.json")) {
  try {
    const l = JSON.parse(readFileSync(caminho, "utf8"));
    return Array.isArray(l.ignorar_apelidos) ? l.ignorar_apelidos.filter((x) => typeof x === "string" && x.trim()) : [];
  } catch {
    return [];
  }
}

// Primeiro dia que entra no sistema ("data_inicial": "2026-12-01" em config/local.json). Viagens anteriores são descartadas.
// Retorna milissegundos (UTC, meia-noite) ou 0 quando não há data configurada.
export function dataInicialConfigurada(caminho = join(RAIZ_PROJETO, "robo", "config", "local.json")) {
  try {
    const l = JSON.parse(readFileSync(caminho, "utf8"));
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(l.data_inicial ?? ""));
    return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : 0;
  } catch {
    return 0;
  }
}

export function deveIgnorar(apelido, lista) {
  const n = norm(apelido);
  return lista.some((x) => {
    const m = norm(x);
    return m && n.startsWith(m);
  });
}

// ---------- leitura da planilha do Mobi7 ----------
const norm = (h) =>
  String(h ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");

const texto = (v) => {
  if (v == null) return "";
  if (typeof v === "object" && !(v instanceof Date) && "text" in v) return String(v.text).trim();
  return String(v).trim();
};

function numero(v) {
  if (typeof v === "number") return v;
  if (typeof v === "string") {
    const n = Number(v.trim().replace(/\./g, "").replace(",", "."));
    return Number.isNaN(n) ? null : n;
  }
  return null;
}

function hora(v) {
  if (v instanceof Date) return { h: v.getUTCHours(), m: v.getUTCMinutes(), s: v.getUTCSeconds() };
  if (typeof v === "string") {
    const [h, m, s] = v.trim().split(":").map(Number);
    return { h: h || 0, m: m || 0, s: s || 0 };
  }
  return { h: 0, m: 0, s: 0 };
}

function juntar(dataBR, t) {
  const [d, m, a] = dataBR.trim().split("/").map(Number);
  if (!d || !m || !a) throw new Error("data inválida");
  return new Date(Date.UTC(a, m - 1, d, t.h, t.m, t.s));
}

export async function lerPercursos(caminho) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(caminho);
  const aba = wb.worksheets[0];
  if (!aba) throw new Error("A planilha não tem nenhuma aba.");
  const col = new Map();
  aba.getRow(1).eachCell((c, n) => col.set(norm(c.value), n));
  const falta = ["veiculo", "apelido", "datainicio", "horainicio", "datafim", "horafim"].filter((k) => !col.has(k));
  if (falta.length) throw new Error(`A planilha não tem o formato esperado do Mobi7. Faltam colunas: ${falta.join(", ")}.`);

  const viagens = [];
  for (let r = 2; r <= aba.rowCount; r++) {
    const linha = aba.getRow(r);
    const v = (k) => (col.has(k) ? linha.getCell(col.get(k)).value : null);
    const placa = texto(v("veiculo"));
    if (!placa) continue;
    let inicio;
    let fim;
    try {
      inicio = juntar(texto(v("datainicio")), hora(v("horainicio")));
      fim = juntar(texto(v("datafim")), hora(v("horafim")));
    } catch {
      continue;
    }
    viagens.push({
      placa,
      vendedor: texto(v("apelido")) || "Sem vendedor",
      inicio,
      fim,
      km: numero(v("km")) ?? 0,
      origem: texto(v("enderecoinicio")),
      destino: texto(v("enderecofim")),
    });
  }
  return viagens;
}

/**
 * Copia a planilha do Mobi7 SEM as linhas que não devem seguir adiante (apelidos excluídos e viagens de hoje).
 * É essa cópia que vai para o site; a original continua só na pasta restrita deste computador.
 */
export async function filtrarPlanilha(origem, destino, { ignorar = ignorarConfigurados(), hoje = new Date(), dataInicial = dataInicialConfigurada() } = {}) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(origem);
  const aba = wb.worksheets[0];
  if (!aba) throw new Error("A planilha não tem nenhuma aba.");
  const col = new Map();
  aba.getRow(1).eachCell((c, n) => col.set(norm(c.value), n));
  if (!col.has("apelido") || !col.has("datainicio")) throw new Error("A planilha não tem o formato esperado do Mobi7.");
  const diaHoje = Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  let mantidas = 0;
  let removidas = 0;
  for (let r = aba.rowCount; r >= 2; r--) {
    const linha = aba.getRow(r);
    const apelido = texto(linha.getCell(col.get("apelido")).value);
    const dataTxt = texto(linha.getCell(col.get("datainicio")).value);
    let hojeOuDepois = false;
    let antesDoInicio = false;
    const [d, m, ano] = dataTxt.split("/").map(Number);
    if (d && m && ano) {
      const dia = Date.UTC(ano, m - 1, d);
      hojeOuDepois = dia >= diaHoje;
      antesDoInicio = dia < dataInicial;
    }
    if (deveIgnorar(apelido, ignorar) || hojeOuDepois || antesDoInicio) {
      aba.spliceRows(r, 1);
      removidas++;
    } else if (apelido || dataTxt) {
      mantidas++;
    }
  }
  await wb.xlsx.writeFile(destino);
  return { mantidas, removidas };
}

// ---------- planilha por vendedor ----------
const COLUNAS = [
  { chave: "chave", titulo: "Chave", largura: 4, oculta: true },
  { chave: "data", titulo: "Data", largura: 12 },
  { chave: "dia", titulo: "Dia", largura: 6 },
  { chave: "inicio", titulo: "Início", largura: 8 },
  { chave: "fim", titulo: "Fim", largura: 8 },
  { chave: "km", titulo: "Km", largura: 8 },
  { chave: "origem", titulo: "Origem", largura: 38 },
  { chave: "destino", titulo: "Destino", largura: 38 },
  { chave: "auto", titulo: "Classificação automática", largura: 16 },
  { chave: "motivo", titulo: "Motivo", largura: 36 },
  { chave: "resposta", titulo: "Sua resposta", largura: 16 },
  { chave: "obs", titulo: "Observação", largura: 30 },
];
const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const p2 = (n) => String(n).padStart(2, "0");
const dataBR = (d) => `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
const horaBR = (d) => `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`;
export const chaveViagem = (v) => `${v.placa}|${v.inicio.toISOString()}|${v.fim.toISOString()}`;

export function nomeArquivoSeguro(nome) {
  const limpo = nome.normalize("NFC").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
  return (limpo || "Sem vendedor").slice(0, 60);
}

async function lerExistente(caminho) {
  const linhas = new Map();
  if (!existsSync(caminho)) return linhas;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(caminho);
  const aba = wb.getWorksheet("Viagens") ?? wb.worksheets[0];
  if (!aba) return linhas;
  for (let r = 2; r <= aba.rowCount; r++) {
    const reg = {};
    COLUNAS.forEach((c, i) => (reg[c.chave] = aba.getRow(r).getCell(i + 1).value));
    const chave = texto(reg.chave);
    if (!chave) continue;
    for (const k of Object.keys(reg)) reg[k] = k === "km" ? numero(reg[k]) ?? 0 : texto(reg[k]);
    linhas.set(chave, reg);
  }
  return linhas;
}

async function gravarVendedor(caminho, linhas) {
  const wb = new ExcelJS.Workbook();
  const aba = wb.addWorksheet("Viagens", { views: [{ state: "frozen", ySplit: 1 }] });
  aba.columns = COLUNAS.map((c) => ({ header: c.titulo, key: c.chave, width: c.largura, hidden: !!c.oculta }));
  aba.getRow(1).font = { bold: true };
  const ordenadas = [...linhas.values()].sort((a, b) => a.chave.split("|")[1].localeCompare(b.chave.split("|")[1]));
  for (const l of ordenadas) aba.addRow(l);
  aba.autoFilter = { from: { row: 1, column: 2 }, to: { row: 1, column: COLUNAS.length } };
  // Lista suspensa na coluna "Sua resposta" (K), com folga para novas linhas.
  for (let r = 2; r <= Math.max(ordenadas.length + 1, 2) + 400; r++) {
    aba.getCell(`K${r}`).dataValidation = { type: "list", allowBlank: true, formulae: ['"Pessoal,Profissional"'] };
  }
  const temporario = `${caminho}.tmp`;
  await wb.xlsx.writeFile(temporario);
  try {
    renameSync(temporario, caminho);
  } catch {
    removerSeExiste(temporario);
    throw new Error("a planilha está aberta ou sendo sincronizada; será atualizada na próxima coleta");
  }
}

export function primeiroNome(nome) {
  return nome.trim().split(/\s+/)[0] || "Sem vendedor";
}

// Resposta do vendedor vale; sem resposta, vale a classificação automática.
const finalDe = (l) => (l.resposta === "Pessoal" || l.resposta === "Profissional" ? l.resposta : l.auto);

// Nome de exibição do resumo: primeiro nome; se dois vendedores tiverem o mesmo, acrescenta a inicial do sobrenome.
export function nomesDeExibicao(nomes) {
  const cont = new Map();
  for (const n of nomes) cont.set(primeiroNome(n), (cont.get(primeiroNome(n)) ?? 0) + 1);
  const saida = new Map();
  for (const n of nomes) {
    const partes = n.trim().split(/\s+/);
    const base = primeiroNome(n);
    saida.set(n, cont.get(base) > 1 && partes.length > 1 ? `${base} ${partes[partes.length - 1][0].toUpperCase()}.` : base);
  }
  return saida;
}

export function montarResumo(porVendedor) {
  const saida = [];
  const exibir = nomesDeExibicao([...porVendedor.keys()]);
  for (const [nome, linhas] of porVendedor) {
    const meses = new Map();
    for (const l of linhas.values()) {
      const mes = l.data.slice(6, 10) + "-" + l.data.slice(3, 5);
      const m = meses.get(mes) ?? { viagens: 0, km: 0, pessoal: 0 };
      m.viagens++;
      m.km += l.km;
      if (finalDe(l) === "Pessoal") m.pessoal += l.km;
      meses.set(mes, m);
    }
    for (const [mes, m] of [...meses].sort()) {
      saida.push({ vendedor: exibir.get(nome), mes, viagens: m.viagens, km: m.km, pessoal: m.pessoal, profissional: m.km - m.pessoal });
    }
  }
  return saida;
}

async function gravarResumo(caminho, resumo) {
  const wb = new ExcelJS.Workbook();
  const aba = wb.addWorksheet("Resumo");
  aba.columns = [
    { header: "Vendedor", key: "vendedor", width: 18 },
    { header: "Mês", key: "mes", width: 10 },
    { header: "Viagens", key: "viagens", width: 10 },
    { header: "Km total", key: "km", width: 12 },
    { header: "Km profissional", key: "profissional", width: 16 },
    { header: "Km a reembolsar", key: "pessoal", width: 16 },
  ];
  aba.getRow(1).font = { bold: true };
  for (const l of resumo) aba.addRow({ ...l, km: Math.round(l.km * 10) / 10, profissional: Math.round(l.profissional * 10) / 10, pessoal: Math.round(l.pessoal * 10) / 10 });
  const temporario = `${caminho}.tmp`;
  await wb.xlsx.writeFile(temporario);
  renameSync(temporario, caminho);
}

/**
 * Entrega principal. `hoje` é injetável para teste.
 * Retorna só contagens (sem dados de pessoas) para o log.
 */
export async function entregar({ arquivoPercursos, pastaEntrega, regras = carregarRegras(), hoje = new Date(), ignorar = ignorarConfigurados(), dataInicial = dataInicialConfigurada() }) {
  const todas = (await lerPercursos(arquivoPercursos)).filter((v) => !deveIgnorar(v.vendedor, ignorar) && v.inicio.getTime() >= dataInicial);
  const diaHoje = new Date(Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()));
  const viagens = todas.filter((v) => v.inicio < diaHoje);
  const anos = new Set(viagens.map((v) => v.inicio.getUTCFullYear()));
  const feriados = criarMapaFeriados(anos.size ? anos : [hoje.getFullYear()], regras);

  mkdirSync(pastaEntrega, { recursive: true });
  const grupos = new Map();
  for (const v of viagens) {
    if (!grupos.has(v.vendedor)) grupos.set(v.vendedor, []);
    grupos.get(v.vendedor).push(v);
  }

  const porVendedor = new Map();
  let novas = 0;
  const falhas = [];
  for (const [vendedor, lista] of grupos) {
    const caminho = join(pastaEntrega, `${nomeArquivoSeguro(vendedor)}.xlsx`);
    try {
      const linhas = await lerExistente(caminho);
      for (const v of lista) {
        const chave = chaveViagem(v);
        if (linhas.has(chave)) continue;
        const { classe, motivo } = classificar(v.inicio, v.fim, feriados, regras);
        linhas.set(chave, {
          chave,
          data: dataBR(v.inicio),
          dia: DIAS[v.inicio.getUTCDay()],
          inicio: horaBR(v.inicio),
          fim: horaBR(v.fim),
          km: v.km,
          origem: v.origem,
          destino: v.destino,
          auto: classe,
          motivo,
          resposta: "",
          obs: "",
        });
        novas++;
      }
      await gravarVendedor(caminho, linhas);
      porVendedor.set(vendedor, linhas);
    } catch (e) {
      falhas.push(`${primeiroNome(vendedor)}: ${e.message}`);
    }
  }
  // O resumo considera TODAS as planilhas da pasta (inclusive de quem não teve viagem nesta coleta).
  const todos = new Map();
  for (const arq of readdirSync(pastaEntrega)) {
    if (!arq.toLowerCase().endsWith(".xlsx") || arq.startsWith("Resumo") || arq.startsWith("~$")) continue;
    try {
      todos.set(arq.slice(0, -5), await lerExistente(join(pastaEntrega, arq)));
    } catch (e) {
      falhas.push(`${primeiroNome(arq)}: não consegui ler para o resumo`);
    }
  }
  await gravarResumo(join(pastaEntrega, "Resumo geral.xlsx"), montarResumo(todos));
  return { vendedores: grupos.size, viagensLidas: todas.length, viagensNovas: novas, ignoradasHoje: todas.length - viagens.length, falhas };
}

export function removerSeExiste(caminho) {
  try {
    unlinkSync(caminho);
  } catch {
    /* nada */
  }
}
