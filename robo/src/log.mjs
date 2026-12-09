import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

// Registro de execução. Só entram mensagens escritas pelo próprio código, sem dados de pessoas.
// Por segurança, e-mails e endereços de internet com parâmetros são mascarados antes de gravar.
export function mascarar(texto) {
  return String(texto)
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "***@***")
    .replace(/(https?:\/\/[^\s?]+)\?[^\s]*/g, "$1?***");
}

function agora() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export function criarLog(pastaLogs, escrever = (linha) => process.stdout.write(linha + "\n")) {
  mkdirSync(pastaLogs, { recursive: true });
  const arquivo = join(pastaLogs, "execucao.log");
  return function registrar(mensagem) {
    const linha = `[${agora()}] ${mascarar(mensagem)}`;
    appendFileSync(arquivo, linha + "\n", "utf8");
    escrever(linha);
  };
}
