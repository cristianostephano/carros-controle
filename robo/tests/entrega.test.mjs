import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ExcelJS from "exceljs";
import { classificar, carregarRegras, criarMapaFeriados, entregar, nomeArquivoSeguro, primeiroNome, nomesDeExibicao, deveIgnorar } from "../src/entrega.mjs";

const regras = carregarRegras();
const U = (a, m, d, h, mi) => new Date(Date.UTC(a, m - 1, d, h, mi, 0));
const feriados = criarMapaFeriados([2026], regras);

test("classificação segue as regras do site", () => {
  // quarta 09/12/2026: dentro de 06-20 é profissional; fora, pessoal
  assert.equal(classificar(U(2026, 12, 9, 9, 0), U(2026, 12, 9, 10, 0), feriados, regras).classe, "Profissional");
  assert.equal(classificar(U(2026, 12, 9, 5, 30), U(2026, 12, 9, 6, 30), feriados, regras).classe, "Pessoal");
  assert.equal(classificar(U(2026, 12, 9, 19, 30), U(2026, 12, 9, 20, 30), feriados, regras).classe, "Pessoal");
  // domingo, feriado (25/12/2026 sexta) e meia-noite
  assert.equal(classificar(U(2026, 12, 13, 9, 0), U(2026, 12, 13, 10, 0), feriados, regras).classe, "Pessoal");
  assert.match(classificar(U(2026, 12, 25, 9, 0), U(2026, 12, 25, 10, 0), feriados, regras).motivo, /Feriado/);
  assert.equal(classificar(U(2026, 12, 9, 23, 30), U(2026, 12, 10, 0, 30), feriados, regras).classe, "Pessoal");
});

test("nomes", () => {
  assert.equal(primeiroNome("Maria da Silva"), "Maria");
  assert.equal(nomeArquivoSeguro('Ana/Lima: "X"'), "Ana Lima X");
});

async function criarPercursos(caminho, linhas) {
  const wb = new ExcelJS.Workbook();
  const a = wb.addWorksheet("Relatório de Percursos");
  a.addRow(["Veículo", "Apelido", "Motoristas", "Data início", "Hora início", "Data Fim", "Hora Fim", "Endereço Início", "Endereço Fim", "Km"]);
  for (const l of linhas) a.addRow(l);
  await wb.xlsx.writeFile(caminho);
}
const comDados = (aba) => { let n = 0; aba.eachRow((r, i) => { if (i > 1 && r.getCell(1).value) n++; }); return n + 1; };
const hora = (h, m) => new Date(Date.UTC(1899, 11, 30, h, m, 0));

test("entrega: uma planilha por vendedor, sem repetir, preservando respostas e sem endereço no resumo", async () => {
  const dir = mkdtempSync(join(tmpdir(), "entrega-"));
  const origem = join(dir, "percursos.xlsx");
  const destino = join(dir, "saida");
  const hoje = new Date(2026, 11, 10, 9, 0, 0); // 10/12/2026
  await criarPercursos(origem, [
    ["AAA1A11", "Fulano Teste", "", "09/12/2026", hora(9, 0), "09/12/2026", hora(10, 0), "Rua Ficticia 1", "Rua Ficticia 2", 12.5],
    ["AAA1A11", "Fulano Teste", "", "09/12/2026", hora(21, 0), "09/12/2026", hora(21, 30), "Rua Ficticia 2", "Rua Ficticia 3", 5],
    ["BBB2B22", "Beltrano Teste", "", "09/12/2026", hora(8, 0), "09/12/2026", hora(9, 0), "Av Ficticia 9", "Av Ficticia 8", 20],
    ["BBB2B22", "Beltrano Teste", "", "10/12/2026", hora(8, 0), "10/12/2026", hora(9, 0), "Av Ficticia 9", "Av Ficticia 8", 99], // hoje: ignorada
  ]);

  const r1 = await entregar({ arquivoPercursos: origem, pastaEntrega: destino, regras, hoje });
  assert.equal(r1.vendedores, 2);
  assert.equal(r1.viagensNovas, 3);
  assert.equal(r1.ignoradasHoje, 1);
  assert.deepEqual(r1.falhas, []);
  assert.ok(existsSync(join(destino, "Fulano Teste.xlsx")));

  // vendedor responde a 2ª viagem como Profissional
  const arq = join(destino, "Fulano Teste.xlsx");
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(arq);
  const aba = wb.getWorksheet("Viagens");
  assert.equal(comDados(aba), 3);
  assert.equal(aba.getRow(3).getCell(9).value, "Pessoal"); // 21h-21h30 fora do horário
  aba.getRow(3).getCell(11).value = "Profissional";
  aba.getRow(3).getCell(12).value = "Entrega de cliente";
  await wb.xlsx.writeFile(arq);

  // roda de novo com o mesmo arquivo: nada novo, resposta preservada
  const r2 = await entregar({ arquivoPercursos: origem, pastaEntrega: destino, regras, hoje });
  assert.equal(r2.viagensNovas, 0);
  const wb2 = new ExcelJS.Workbook();
  await wb2.xlsx.readFile(arq);
  const aba2 = wb2.getWorksheet("Viagens");
  assert.equal(comDados(aba2), 3);
  assert.equal(aba2.getRow(3).getCell(11).value, "Profissional");
  assert.equal(aba2.getRow(3).getCell(12).value, "Entrega de cliente");

  // resumo: só primeiro nome, sem endereços; resposta do vendedor vale (Fulano: 5 km passam a ser profissionais)
  const wr = new ExcelJS.Workbook();
  await wr.xlsx.readFile(join(destino, "Resumo geral.xlsx"));
  const linhas = [];
  wr.worksheets[0].eachRow((r, n) => n > 1 && linhas.push(r.values.slice(1)));
  const fulano = linhas.find((l) => l[0] === "Fulano");
  assert.deepEqual(fulano.slice(2), [2, 17.5, 17.5, 0]);
  const texto = JSON.stringify(linhas);
  assert.ok(!texto.includes("Ficticia"), "resumo não pode ter endereço");
  assert.ok(!texto.includes("Teste"), "resumo só tem primeiro nome");
});

test("nomes repetidos no resumo ganham a inicial do sobrenome", () => {
  const m = nomesDeExibicao(["Bruno Souza", "Bruno Lima", "Ana Costa"]);
  assert.equal(m.get("Bruno Souza"), "Bruno S.");
  assert.equal(m.get("Bruno Lima"), "Bruno L.");
  assert.equal(m.get("Ana Costa"), "Ana");
});

test("lista de exclusão ignora por nome, sem acento e sem maiúsculas", () => {
  const lista = ["Avaré", "Trade Marketing SP", "Originação"];
  assert.ok(deveIgnorar("AVARE", lista));
  assert.ok(deveIgnorar("trade marketing sp", lista));
  assert.ok(deveIgnorar("Originacao Sul", lista));
  assert.ok(!deveIgnorar("Bruno Marques", lista));
  assert.ok(!deveIgnorar("Bruno", []));
});
