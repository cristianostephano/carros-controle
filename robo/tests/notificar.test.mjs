import test from "node:test";
import assert from "node:assert/strict";
import { emailValido, emailPeloOutlook, balaoWindows } from "../src/notificar.mjs";
import { carregarLocal } from "../src/config.mjs";

test("e-mail válido e inválido", () => {
  assert.equal(emailValido("fulano@empresa.com.br"), true);
  assert.equal(emailValido("fulano@empresa"), false);
  assert.equal(emailValido("fu'lano@empresa.com.br"), false);
  assert.equal(emailValido("a b@empresa.com.br"), false);
});

test("e-mail inválido nunca chega ao PowerShell", async () => {
  let chamou = false;
  const exec = () => { chamou = true; };
  assert.equal(await emailPeloOutlook({ para: "x'; Remove-Item *; '@a.com", assunto: "a", texto: "b" }, exec), false);
  assert.equal(chamou, false);
});

test("a mensagem do aviso é limpa de aspas e símbolos perigosos", async () => {
  let script = "";
  const exec = (_cmd, args, _opt, cb) => { script = args[args.length - 1]; cb(null); };
  await balaoWindows({ titulo: "Erro '\"`$x", texto: "linha1\nlinha2" }, exec);
  assert.ok(!/Erro '"/.test(script));
  assert.ok(!script.includes("`$x"));
});

test("sem config/local.json o e-mail fica vazio", () => {
  assert.equal(carregarLocal("C:\\caminho\\que\\nao\\existe.json").alertaEmail, "");
});
