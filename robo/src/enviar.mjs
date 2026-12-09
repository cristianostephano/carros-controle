// Envio da planilha do dia ao site (entrada /api/robo/importar). A chave secreta fica no cofre do Windows (site.cred),
// nunca em arquivo de texto, log ou Git. Só viajam as linhas permitidas (sem os apelidos excluídos e sem o dia de hoje).
import { execFile } from "node:child_process";
import { readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { promisify } from "node:util";
import { homedir } from "node:os";
import { join } from "node:path";
import { lerCredencial } from "./cofre.mjs";
import { filtrarPlanilha } from "./entrega.mjs";

export const CAMINHO_CHAVE_SITE = join(homedir(), "Documents", "raiar-restrito", "site.cred");

export function lerSiteConfigurado() {
  try {
    const l = JSON.parse(readFileSync(join(import.meta.dirname, "..", "config", "local.json"), "utf8"));
    const url = typeof l.site_url === "string" ? l.site_url.trim().replace(/\/+$/, "") : "";
    return /^https:\/\/[^\s/]+$/.test(url) ? url : "";
  } catch {
    return "";
  }
}

/** Resumo legível (sem dados de pessoas) do que o site respondeu. */
export function resumirResposta(corpo) {
  const ciclos = Array.isArray(corpo?.ciclos) ? corpo.ciclos : [];
  const novas = ciclos.reduce((t, c) => t + (c.viagensNovas ?? 0), 0);
  const fechados = ciclos.filter((c) => c.situacao === "ciclo_fechado").length;
  return `${ciclos.length} ciclo(s), ${novas} viagem(ns) nova(s)${fechados ? `, ${fechados} ciclo(s) fechado(s) não recebem viagens` : ""}`;
}

const executar = promisify(execFile);

/**
 * Envio pelo curl.exe que já vem no Windows. Motivo: o DNS do Wi-Fi deste computador oscila e o fetch do Node falha,
 * enquanto o curl.exe usa o resolvedor do Windows e funciona. A chave vai num arquivo temporário (nunca na linha de
 * comando, onde outros programas poderiam ver) e todos os arquivos temporários são apagados no fim.
 */
export function criarBuscarComCurl(pasta, executarCurl = executar) {
  return async (url, { headers, body }) => {
    const cab = join(pasta, "envio-cabecalho.tmp");
    const corpo = join(pasta, "envio-corpo.tmp");
    const resp = join(pasta, "envio-resposta.tmp");
    try {
      writeFileSync(cab, Object.entries(headers).map(([k, v]) => `${k}: ${v}`).join("\n") + "\n");
      writeFileSync(corpo, body);
      const { stdout } = await executarCurl(
        "curl.exe",
        ["-sS", "--max-time", "90", "--retry", "2", "--retry-delay", "5", "-X", "POST", "-H", "@" + cab, "--data-binary", "@" + corpo, "-o", resp, "-w", "%{http_code}", url],
        { windowsHide: true }
      );
      const status = Number(String(stdout).trim());
      let json = null;
      try {
        json = JSON.parse(readFileSync(resp, "utf8"));
      } catch {
        /* resposta sem JSON */
      }
      return { ok: status >= 200 && status < 300, status, json: async () => json };
    } finally {
      for (const f of [cab, corpo, resp]) {
        try {
          unlinkSync(f);
        } catch {
          /* nada a apagar */
        }
      }
    }
  };
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

// A rede do computador às vezes oscila (falha de DNS ou tempo esgotado). Só repete em erro de REDE; resposta do site
// (mesmo de erro) nunca é repetida, para não importar duas vezes nem esconder um problema real.
export async function comTentativas(fazer, { tentativas = 4, espera = (n) => n * 8000, dormir = esperar } = {}) {
  let ultimo;
  for (let n = 1; n <= tentativas; n++) {
    try {
      return await fazer();
    } catch (e) {
      ultimo = e;
      if (n < tentativas) await dormir(espera(n));
    }
  }
  throw new Error("sem conexão com o site (" + (ultimo?.cause?.code ?? ultimo?.name ?? "erro de rede") + ") depois de " + tentativas + " tentativas");
}

export async function enviarAoSite({ arquivoPercursos, url, pastaTemporaria, buscar = criarBuscarComCurl(pastaTemporaria), lerChave = () => lerCredencial(CAMINHO_CHAVE_SITE).senha, dormir = esperar }) {
  const copia = join(pastaTemporaria, "para-enviar.xlsx");
  try {
    const { mantidas, removidas } = await filtrarPlanilha(arquivoPercursos, copia);
    if (mantidas === 0) return { enviado: false, motivo: "nenhuma viagem para enviar", mantidas, removidas };
    const chave = lerChave();
    const corpoArquivo = readFileSync(copia);
    const resposta = await comTentativas(
      () =>
        buscar(`${url}/api/robo/importar`, {
          method: "POST",
          headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/octet-stream" },
          body: corpoArquivo,
            }),
      { dormir }
    );
    let corpo = null;
    try {
      corpo = await resposta.json();
    } catch {
      /* resposta sem JSON */
    }
    if (!resposta.ok || !corpo?.ok) {
      throw new Error(
        resposta.status === 401
          ? "o site recusou a chave do robô (401)"
          : resposta.status === 503
            ? "a entrada do robô está desligada no site (falta a chave no Vercel)"
            : `o site respondeu com erro ${resposta.status}`
      );
    }
    return { enviado: true, resumo: resumirResposta(corpo), mantidas, removidas };
  } finally {
    try {
      unlinkSync(copia);
    } catch {
      /* nada a apagar */
    }
  }
}
