import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { emailValido } from "./notificar.mjs";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Troca %VARIAVEL% pelo valor da variável de ambiente (ex.: %USERPROFILE%). */
export function expandirVariaveis(texto, env = process.env) {
  return texto.replace(/%([A-Za-z0-9_]+)%/g, (trecho, nome) => {
    if (env[nome] === undefined) throw new Error(`Variável de ambiente ${trecho} não existe neste computador.`);
    return env[nome];
  });
}

function exigirTexto(valor, campo) {
  if (typeof valor !== "string" || valor.trim() === "") {
    throw new Error(`config/mobi7.json: "${campo}" precisa ser um texto preenchido.`);
  }
  return valor;
}

/** Valida o arquivo de configuração e devolve os valores prontos para uso. */
export function validarConfig(bruto, env = process.env) {
  const cfg = {
    urlLogin: exigirTexto(bruto?.plataforma?.url_login, "plataforma.url_login"),
    urlRelatorios: exigirTexto(bruto?.plataforma?.url_relatorios, "plataforma.url_relatorios"),
    canal: exigirTexto(bruto?.navegador?.canal, "navegador.canal"),
    visivel: bruto?.navegador?.visivel === true,
    tempoLimiteMs: Number(bruto?.navegador?.tempo_limite_segundos) * 1000,
    relatorio: exigirTexto(bruto?.relatorio?.nome, "relatorio.nome"),
    grupoVeiculos: exigirTexto(bruto?.relatorio?.grupo_veiculos, "relatorio.grupo_veiculos"),
    periodo: exigirTexto(bruto?.coleta?.periodo, "coleta.periodo"),
    esperaAvisoMs: Number(bruto?.coleta?.espera_aviso_segundos) * 1000,
    pastaEntrada: expandirVariaveis(exigirTexto(bruto?.pastas?.entrada, "pastas.entrada"), env),
    pastaLogs: exigirTexto(bruto?.pastas?.logs, "pastas.logs"),
    diasArquivoBruto: Number(bruto?.retencao?.dias_arquivo_bruto),
  };
  for (const url of [cfg.urlLogin, cfg.urlRelatorios]) {
    if (!/^https:\/\//.test(url)) throw new Error(`config/mobi7.json: o endereço "${url}" precisa começar com https://.`);
  }
  if (!(cfg.tempoLimiteMs >= 10000 && cfg.tempoLimiteMs <= 300000)) {
    throw new Error('config/mobi7.json: "navegador.tempo_limite_segundos" deve ficar entre 10 e 300.');
  }
  if (!(cfg.esperaAvisoMs >= 30000 && cfg.esperaAvisoMs <= 1800000)) {
    throw new Error('config/mobi7.json: "coleta.espera_aviso_segundos" deve ficar entre 30 e 1800.');
  }
  if (!Number.isInteger(cfg.diasArquivoBruto) || cfg.diasArquivoBruto < 1 || cfg.diasArquivoBruto > 90) {
    throw new Error('config/mobi7.json: "retencao.dias_arquivo_bruto" deve ser um número inteiro entre 1 e 90.');
  }
  return cfg;
}

/** Ajustes só deste computador (config/local.json, fora do Git): hoje só o e-mail do aviso de falha. */
export function carregarLocal(caminho = join(RAIZ, "config", "local.json")) {
  try {
    const bruto = JSON.parse(readFileSync(caminho, "utf8"));
    const email = typeof bruto.alerta_email === "string" ? bruto.alerta_email.trim() : "";
    return { alertaEmail: emailValido(email) ? email : "" };
  } catch {
    return { alertaEmail: "" };
  }
}

export function carregarConfig() {
  const bruto = JSON.parse(readFileSync(join(RAIZ, "config", "mobi7.json"), "utf8"));
  const cfg = validarConfig(bruto);
  return { ...cfg, raiz: RAIZ, pastaLogs: join(RAIZ, cfg.pastaLogs) };
}
