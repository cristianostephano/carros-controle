// Envio da planilha do dia ao site (entrada /api/robo/importar). A chave secreta fica no cofre do Windows (site.cred),
// nunca em arquivo de texto, log ou Git. Só viajam as linhas permitidas (sem os apelidos excluídos e sem o dia de hoje).
import { readFileSync, unlinkSync } from "node:fs";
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

export async function enviarAoSite({ arquivoPercursos, url, pastaTemporaria, buscar = fetch, lerChave = () => lerCredencial(CAMINHO_CHAVE_SITE).senha }) {
  const copia = join(pastaTemporaria, "para-enviar.xlsx");
  try {
    const { mantidas, removidas } = await filtrarPlanilha(arquivoPercursos, copia);
    if (mantidas === 0) return { enviado: false, motivo: "nenhuma viagem para enviar", mantidas, removidas };
    const resposta = await buscar(`${url}/api/robo/importar`, {
      method: "POST",
      headers: { Authorization: `Bearer ${lerChave()}`, "Content-Type": "application/octet-stream" },
      body: readFileSync(copia),
      signal: AbortSignal.timeout(90_000),
    });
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
