// Cofre local da credencial do Mobi7. A senha NUNCA fica no código, no Git, em log ou em arquivo de texto.
// Fica num arquivo criptografado pelo próprio Windows (DPAPI), que só abre para o MESMO usuário do Windows,
// NESTE computador. É criado por guardar_credencial.ps1: quem digita a senha é uma pessoa, nunca o Claude.

import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const CAMINHO_PADRAO = join(homedir(), "Documents", "raiar-restrito", "mobi7.cred");

const SCRIPT_LEITURA =
  "[Console]::OutputEncoding=[Text.Encoding]::UTF8; $c = Import-Clixml -Path $env:RAIAR_CRED; " +
  "[pscustomobject]@{usuario=$c.UserName; senha=$c.GetNetworkCredential().Password} | ConvertTo-Json -Compress";

export function lerCredencial(caminho = CAMINHO_PADRAO, exec = execFileSync) {
  if (!existsSync(caminho)) {
    throw new Error("Credencial do Mobi7 não encontrada. Rode .\\guardar_credencial.ps1 (quem digita a senha é uma pessoa).");
  }
  let saida;
  try {
    saida = exec("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", SCRIPT_LEITURA], {
      env: { ...process.env, RAIAR_CRED: caminho },
      encoding: "utf8",
    });
  } catch {
    throw new Error("Não foi possível abrir a credencial guardada (ela só abre para o mesmo usuário do Windows, neste computador).");
  }
  let dados;
  try {
    dados = JSON.parse(saida);
  } catch {
    throw new Error("A credencial guardada está ilegível. Guarde de novo com .\\guardar_credencial.ps1.");
  }
  if (!dados.usuario || !dados.senha) {
    throw new Error("A credencial guardada está incompleta. Guarde de novo com .\\guardar_credencial.ps1.");
  }
  return { usuario: dados.usuario, senha: dados.senha };
}
