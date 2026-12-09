// Entrega manual: pega a planilha mais recente da pasta restrita e grava uma planilha por vendedor na pasta de entrega.
// Uso:  node src/entregar.mjs --destino "C:\...\Frota Teste" [--arquivo caminho.xlsx]
// Sem --destino usa "pasta_entrega" de config/local.json. Só imprime contagens (sem nomes nem endereços).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { carregarConfig } from "./config.mjs";
import { entregar } from "./entrega.mjs";

const arg = (nome) => {
  const i = process.argv.indexOf(nome);
  return i >= 0 ? process.argv[i + 1] : undefined;
};

export function pastaEntregaConfigurada() {
  try {
    const l = JSON.parse(readFileSync(join(import.meta.dirname, "..", "config", "local.json"), "utf8"));
    return typeof l.pasta_entrega === "string" ? l.pasta_entrega.trim() : "";
  } catch {
    return "";
  }
}

export function maisRecente(pasta) {
  const arqs = readdirSync(pasta)
    .filter((f) => f.toLowerCase().endsWith(".xlsx"))
    .map((f) => ({ f: join(pasta, f), t: statSync(join(pasta, f)).mtimeMs }))
    .sort((a, b) => b.t - a.t);
  return arqs[0]?.f;
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop())) {
  const cfg = carregarConfig();
  const destino = arg("--destino") || pastaEntregaConfigurada();
  const arquivo = arg("--arquivo") || maisRecente(cfg.pastaEntrada);
  if (!destino) throw new Error('Informe --destino ou defina "pasta_entrega" em config/local.json.');
  if (!arquivo) throw new Error("Não há planilha baixada na pasta restrita.");
  console.log(JSON.stringify(await entregar({ arquivoPercursos: arquivo, pastaEntrega: destino }), null, 2));
}
