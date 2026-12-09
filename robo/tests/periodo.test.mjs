import test from "node:test";
import assert from "node:assert/strict";
import { escolherPeriodo } from "../src/periodo.mjs";

const hoje = new Date(2026, 11, 14, 9, 0, 0); // 14/12/2026
const dia = (d, h = 9) => new Date(2026, 11, d, h, 0, 0).toISOString();

test("sem coleta anterior, pede o período base", () => {
  assert.equal(escolherPeriodo(null, hoje).periodo, "Ontem");
  assert.equal(escolherPeriodo("lixo", hoje).periodo, "Ontem");
});

test("coleta normal (ontem ou hoje): só ontem", () => {
  assert.equal(escolherPeriodo(dia(13), hoje).periodo, "Ontem");
  assert.equal(escolherPeriodo(dia(14, 7), hoje).periodo, "Ontem");
});

test("computador desligado 1 dia: cobre os dias que faltaram", () => {
  const r = escolherPeriodo(dia(12), hoje); // última boa na sexta; hoje é segunda 14 => faltam 12 e 13
  assert.equal(r.periodo, "Últimos 7 dias");
  assert.equal(r.perdeuDias, false);
});

test("até 6 dias sem coletar usa 7 dias; de 7 a 29 usa 30 dias", () => {
  assert.equal(escolherPeriodo(dia(8), hoje).periodo, "Últimos 7 dias");
  assert.equal(escolherPeriodo(dia(7), hoje).periodo, "Últimos 30 dias");
  assert.equal(escolherPeriodo(new Date(2026, 10, 20).toISOString(), hoje).periodo, "Últimos 30 dias");
});

test("mais de 29 dias sem coletar avisa que dias foram perdidos", () => {
  const r = escolherPeriodo(new Date(2026, 9, 1).toISOString(), hoje);
  assert.equal(r.periodo, "Últimos 30 dias");
  assert.equal(r.perdeuDias, true);
});
