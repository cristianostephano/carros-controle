import test from "node:test";
import assert from "node:assert/strict";
import { BLOQUEIO_MINUTOS, MAX_ERROS, conferePin, estadoAposErro, gerarPin, hashPin, minutosDeBloqueio, versaoDoPin } from "../src/lib/pin";

test("o PIN tem sempre 6 números", () => {
  for (let i = 0; i < 200; i++) assert.match(gerarPin(), /^\d{6}$/);
});

test("o hash não revela o PIN, muda a cada vez e confere só o PIN certo", () => {
  const h1 = hashPin("123456");
  const h2 = hashPin("123456");
  assert.notEqual(h1, h2);
  assert.ok(!h1.includes("123456"));
  assert.ok(conferePin("123456", h1));
  assert.ok(!conferePin("123457", h1));
  assert.ok(!conferePin("12345", h1));
  assert.ok(!conferePin("abcdef", h1));
  assert.ok(!conferePin("123456", null));
  assert.ok(!conferePin("123456", "lixo"));
});

test("a versão do PIN muda quando se gera outro PIN", () => {
  assert.notEqual(versaoDoPin(hashPin("111111")), versaoDoPin(hashPin("111111")));
  assert.equal(versaoDoPin(null), "");
});

test("5 erros bloqueiam por 15 minutos e zeram o contador", () => {
  const agora = new Date("2026-12-10T12:00:00Z");
  let erros = 0;
  for (let i = 1; i < MAX_ERROS; i++) {
    const r = estadoAposErro(erros, agora);
    assert.equal(r.bloqueadoAte, null);
    erros = r.erros;
  }
  const ultimo = estadoAposErro(erros, agora);
  assert.equal(ultimo.erros, 0);
  assert.equal(ultimo.bloqueadoAte?.getTime(), agora.getTime() + BLOQUEIO_MINUTOS * 60_000);
});

test("minutos de bloqueio restantes", () => {
  const agora = new Date("2026-12-10T12:00:00Z");
  assert.equal(minutosDeBloqueio(null, agora), 0);
  assert.equal(minutosDeBloqueio(new Date("2026-12-10T11:59:00Z"), agora), 0);
  assert.equal(minutosDeBloqueio(new Date("2026-12-10T12:10:30Z"), agora), 11);
});
