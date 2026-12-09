import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ExcelJS from "exceljs";
import { filtrarPlanilha } from "../src/entrega.mjs";
import { comTentativas, enviarAoSite, resumirResposta } from "../src/enviar.mjs";

const hora = (h, m) => new Date(Date.UTC(1899, 11, 30, h, m, 0));

async function planilha(dir) {
  const arq = join(dir, "origem.xlsx");
  const wb = new ExcelJS.Workbook();
  const a = wb.addWorksheet("R");
  a.addRow(["Veículo", "Apelido", "Data início", "Hora início", "Data Fim", "Hora Fim", "Km"]);
  a.addRow(["AAA1A11", "Fulano Teste", "09/12/2026", hora(9, 0), "09/12/2026", hora(10, 0), 10]);
  a.addRow(["BBB2B22", "Avaré", "09/12/2026", hora(9, 0), "09/12/2026", hora(10, 0), 20]);
  a.addRow(["CCC3C33", "Beltrano Teste", "10/12/2026", hora(9, 0), "10/12/2026", hora(10, 0), 30]); // hoje
  a.addRow(["DDD4D44", "Ciclano Teste", "08/12/2026", hora(9, 0), "08/12/2026", hora(10, 0), 40]);
  await wb.xlsx.writeFile(arq);
  return arq;
}

test("a cópia enviada não leva excluídos nem o dia de hoje", async () => {
  const dir = mkdtempSync(join(tmpdir(), "env-"));
  const origem = await planilha(dir);
  const destino = join(dir, "copia.xlsx");
  const r = await filtrarPlanilha(origem, destino, { ignorar: ["Avaré"], hoje: new Date(2026, 11, 10, 9, 0) });
  assert.deepEqual(r, { mantidas: 2, removidas: 2 });
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(destino);
  const nomes = [];
  wb.worksheets[0].eachRow((row, n) => n > 1 && nomes.push(row.getCell(2).value));
  assert.deepEqual(nomes.sort(), ["Ciclano Teste", "Fulano Teste"]);
});

test("envio usa a chave no cabeçalho e entende a resposta", async () => {
  const dir = mkdtempSync(join(tmpdir(), "env-"));
  const origem = await planilha(dir);
  let visto;
  const buscar = async (url, opts) => {
    visto = { url, auth: opts.headers.Authorization, tamanho: opts.body.length };
    return { ok: true, status: 200, json: async () => ({ ok: true, ciclos: [{ ciclo: "x", situacao: "importado", viagensNovas: 2 }] }) };
  };
  const r = await enviarAoSite({
    arquivoPercursos: origem,
    url: "https://exemplo.test",
    pastaTemporaria: dir,
    buscar,
    lerChave: () => "CHAVE-DE-TESTE",
  });
  assert.equal(r.enviado, true);
  assert.equal(visto.url, "https://exemplo.test/api/robo/importar");
  assert.equal(visto.auth, "Bearer CHAVE-DE-TESTE");
  assert.match(r.resumo, /2 viagem/);
});

test("erros do site viram mensagens claras e não vazam a chave", async () => {
  const dir = mkdtempSync(join(tmpdir(), "env-"));
  const origem = await planilha(dir);
  const falha = (status) => async () => ({ ok: false, status, json: async () => ({ ok: false }) });
  for (const [status, trecho] of [[401, /recusou a chave/], [503, /desligada/], [500, /erro 500/]]) {
    await assert.rejects(
      enviarAoSite({ arquivoPercursos: origem, url: "https://e.test", pastaTemporaria: dir, buscar: falha(status), lerChave: () => "SEGREDO" }),
      (e) => trecho.test(e.message) && !e.message.includes("SEGREDO")
    );
  }
});

test("resumo só tem contagens", () => {
  assert.match(resumirResposta({ ciclos: [{ situacao: "ciclo_fechado" }] }), /1 ciclo\(s\), 0 viagem/);
});

test("repete em erro de rede e desiste com mensagem clara", async () => {
  let n = 0;
  const r = await comTentativas(async () => { n++; if (n < 3) throw new Error("rede"); return "ok"; }, { dormir: async () => {} });
  assert.equal(r, "ok");
  assert.equal(n, 3);
  await assert.rejects(
    comTentativas(async () => { const e = new Error("x"); e.cause = { code: "ENOTFOUND" }; throw e; }, { tentativas: 2, dormir: async () => {} }),
    /sem conexão com o site \(ENOTFOUND\) depois de 2 tentativas/
  );
});

test("resposta de erro do site não é repetida", async () => {
  const dir = mkdtempSync(join(tmpdir(), "env-"));
  const origem = await planilha(dir);
  let chamadas = 0;
  const buscar = async () => { chamadas++; return { ok: false, status: 500, json: async () => ({ ok: false }) }; };
  await assert.rejects(enviarAoSite({ arquivoPercursos: origem, url: "https://e.test", pastaTemporaria: dir, buscar, lerChave: () => "k", dormir: async () => {} }), /erro 500/);
  assert.equal(chamadas, 1);
});

test("curl: chave só em arquivo temporário, que é apagado; lê status e resposta", async () => {
  const { criarBuscarComCurl } = await import("../src/enviar.mjs");
  const { readdirSync, readFileSync, writeFileSync } = await import("node:fs");
  const dir = mkdtempSync(join(tmpdir(), "curl-"));
  let argsVistos;
  let cabecalho;
  const falsoCurl = async (_exe, args) => {
    argsVistos = args;
    cabecalho = readFileSync(args[args.indexOf("-H") + 1].slice(1), "utf8");
    writeFileSync(args[args.indexOf("-o") + 1], JSON.stringify({ ok: true, ciclos: [] }));
    return { stdout: "200" };
  };
  const buscar = criarBuscarComCurl(dir, falsoCurl);
  const r = await buscar("https://e.test/x", { headers: { Authorization: "Bearer SEGREDO" }, body: Buffer.from("abc") });
  assert.equal(r.ok, true);
  assert.deepEqual(await r.json(), { ok: true, ciclos: [] });
  assert.match(cabecalho, /Bearer SEGREDO/);
  assert.ok(!argsVistos.join(" ").includes("SEGREDO"), "a chave não pode ir na linha de comando");
  assert.deepEqual(readdirSync(dir), [], "arquivos temporários apagados");
});

test("data inicial descarta viagens anteriores (planilha enviada)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ini-"));
  const origem = await planilha(dir); // viagens em 08/12 e 09/12 (e 10/12 = hoje)
  const destino = join(dir, "copia.xlsx");
  const r = await filtrarPlanilha(origem, destino, { ignorar: [], hoje: new Date(2026, 11, 10, 9, 0), dataInicial: Date.UTC(2026, 11, 9) });
  assert.equal(r.mantidas, 2); // só 09/12 (2 viagens); 08/12 e 10/12 saem
});
