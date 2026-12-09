import test from "node:test";
import assert from "node:assert/strict";
import { escolherPeriodoParaVendedor } from "../src/lib/vendorLink";

const dia = (iso: string) => new Date(`${iso}T12:00:00Z`);
const A = { id: "A", status: "OPEN", endDate: dia("2026-12-20"), responseDeadline: new Date("2026-12-22T23:59:59Z") };
const B = { id: "B", status: "OPEN", endDate: dia("2027-01-20"), responseDeadline: new Date("2027-01-22T23:59:59Z") };

test("durante o ciclo, mostra o ciclo em andamento", () => {
  assert.equal(escolherPeriodoParaVendedor([A], dia("2026-12-10"))?.id, "A");
});

test("entre 21 e 22, o vendedor ainda ajusta o ciclo que terminou", () => {
  assert.equal(escolherPeriodoParaVendedor([A, B], dia("2026-12-21"))?.id, "A");
  assert.equal(escolherPeriodoParaVendedor([B, A], dia("2026-12-22"))?.id, "A");
});

test("a partir do dia 23, passa a ver o ciclo novo", () => {
  assert.equal(escolherPeriodoParaVendedor([A, B], dia("2026-12-23"))?.id, "B");
});

test("ciclo fechado nunca aparece; sem nenhum aberto, não há ciclo", () => {
  assert.equal(escolherPeriodoParaVendedor([{ ...A, status: "CLOSED" }, B], dia("2026-12-21"))?.id, "B");
  assert.equal(escolherPeriodoParaVendedor([{ ...A, status: "CLOSED" }], dia("2026-12-21")), null);
  assert.equal(escolherPeriodoParaVendedor([], dia("2026-12-21")), null);
});

test("se todos passaram do prazo, mostra o mais recente (página avisa prazo encerrado)", () => {
  assert.equal(escolherPeriodoParaVendedor([A, B], dia("2027-03-01"))?.id, "B");
});

test("ciclo sem prazo definido está sempre no prazo", () => {
  assert.equal(escolherPeriodoParaVendedor([{ ...A, responseDeadline: null }, B], dia("2027-03-01"))?.id, "A");
});
