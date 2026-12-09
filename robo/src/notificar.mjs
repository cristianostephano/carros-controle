// Avisos de falha da coleta: balão do Windows (perto do relógio) e, se configurado, e-mail pelo Outlook deste computador.
// Não precisa de senha nem de programa novo. A mensagem NUNCA leva dado pessoal (só o tipo do erro). Se o aviso não puder
// ser mostrado ou enviado, a rotina segue normalmente: avisar é um extra, não pode quebrar a coleta.

import { execFile } from "node:child_process";

const limpar = (s) => String(s).replace(/['"`$\r\n]/g, " ").replace(/\s+/g, " ").trim().slice(0, 240);
export const emailValido = (e) => /^[^\s@'"`$]+@[^\s@'"`$]+\.[^\s@'"`$]+$/.test(String(e));

function rodarPowerShell(script, exec) {
  return new Promise((resolve) => {
    try {
      exec("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { windowsHide: true, timeout: 40000 }, (erro) => resolve(!erro));
    } catch {
      resolve(false);
    }
  });
}

export function balaoWindows({ titulo, texto }, exec = execFile) {
  if (process.platform !== "win32") return Promise.resolve(false);
  const script =
    "Add-Type -AssemblyName System.Windows.Forms; Add-Type -AssemblyName System.Drawing; " +
    "$n = New-Object System.Windows.Forms.NotifyIcon; $n.Icon = [System.Drawing.SystemIcons]::Warning; $n.Visible = $true; " +
    `$n.ShowBalloonTip(15000, '${limpar(titulo)}', '${limpar(texto)}', [System.Windows.Forms.ToolTipIcon]::Warning); Start-Sleep -Seconds 16; $n.Dispose()`;
  return rodarPowerShell(script, exec);
}

/** Envia pelo Outlook instalado no computador (a conta já logada nele). Falha em silêncio se não houver Outlook. */
export function emailPeloOutlook({ para, assunto, texto }, exec = execFile) {
  if (process.platform !== "win32" || !emailValido(para)) return Promise.resolve(false);
  const script =
    "$o = New-Object -ComObject Outlook.Application; $m = $o.CreateItem(0); " +
    `$m.To = '${para}'; $m.Subject = '${limpar(assunto)}'; $m.Body = '${limpar(texto)}'; $m.Send()`;
  return rodarPowerShell(script, exec);
}

export async function avisarFalha({ titulo, texto, emailPara }, exec = execFile) {
  const balao = await balaoWindows({ titulo, texto }, exec);
  const email = emailPara ? await emailPeloOutlook({ para: emailPara, assunto: titulo, texto }, exec) : false;
  return { balao, email };
}
