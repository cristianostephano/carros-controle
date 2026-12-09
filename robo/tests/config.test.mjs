import test from "node:test";
import assert from "node:assert/strict";
import { expandirVariaveis, validarConfig } from "../src/config.mjs";
import { mascarar } from "../src/log.mjs";

const base = {
  plataforma: { url_login: "https://exemplo.test/login", url_relatorios: "https://exemplo.test/relatorios" },
  navegador: { canal: "msedge", visivel: true, tempo_limite_segundos: 60 },
  relatorio: { nome: "Percursos", grupo_veiculos: "Vendas" },
  coleta: { periodo: "Ontem", espera_aviso_segundos: 300 },
  pastas: { entrada: "%USERPROFILE%\\Documents\\entrada", logs: "logs" },
  retencao: { dias_arquivo_bruto: 7 },
};
const env = { USERPROFILE: "C:\\Users\\Teste" };

test("a configuração válida é aceita e expande %USERPROFILE%", () => {
  const cfg = validarConfig(base, env);
  assert.equal(cfg.pastaEntrada, "C:\\Users\\Teste\\Documents\\entrada");
  assert.equal(cfg.tempoLimiteMs, 60000);
  assert.equal(cfg.periodo, "Ontem");
  assert.equal(cfg.esperaAvisoMs, 300000);
});

test("variável de ambiente inexistente dá erro claro", () => {
  assert.throws(() => expandirVariaveis("%NAO_EXISTE%\\x", env), /NAO_EXISTE/);
});

test("endereço sem https é recusado", () => {
  const ruim = { ...base, plataforma: { ...base.plataforma, url_login: "http://exemplo.test" } };
  assert.throws(() => validarConfig(ruim, env), /https/);
});

test("tempo limite e retenção fora da faixa são recusados", () => {
  assert.throws(() => validarConfig({ ...base, navegador: { ...base.navegador, tempo_limite_segundos: 2 } }, env), /tempo_limite/);
  assert.throws(() => validarConfig({ ...base, retencao: { dias_arquivo_bruto: 0 } }, env), /dias_arquivo_bruto/);
});

test("espera do aviso fora da faixa é recusada", () => {
  assert.throws(() => validarConfig({ ...base, coleta: { periodo: "Ontem", espera_aviso_segundos: 5 } }, env), /espera_aviso/);
});

test("o log mascara e-mails e parâmetros de endereço", () => {
  assert.equal(mascarar("entrou fulano@empresa.com.br"), "entrou ***@***");
  assert.equal(mascarar("abri https://site.test/pagina?token=segredo&x=1 ok"), "abri https://site.test/pagina?*** ok");
});
