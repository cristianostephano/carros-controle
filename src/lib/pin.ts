import { randomBytes, randomInt, scryptSync, timingSafeEqual } from "node:crypto";

// PIN de 6 números do vendedor. Só o hash (com sal) fica no banco; o PIN em si aparece uma única vez, ao ser gerado.
export const MAX_ERROS = 5;
export const BLOQUEIO_MINUTOS = 15;

export function gerarPin(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function hashPin(pin: string): string {
  const sal = randomBytes(16);
  return `${sal.toString("hex")}:${scryptSync(pin, sal, 32).toString("hex")}`;
}

export function conferePin(pin: string, guardado: string | null | undefined): boolean {
  if (!guardado || !/^\d{6}$/.test(pin)) return false;
  const [salHex, hashHex] = guardado.split(":");
  if (!salHex || !hashHex) return false;
  const esperado = Buffer.from(hashHex, "hex");
  const calculado = scryptSync(pin, Buffer.from(salHex, "hex"), esperado.length);
  return calculado.length === esperado.length && timingSafeEqual(calculado, esperado);
}

/** Identifica "qual PIN" está valendo; ao gerar outro PIN, as sessões antigas deixam de valer. */
export function versaoDoPin(guardado: string | null | undefined): string {
  return guardado ? guardado.slice(-12) : "";
}

/** Depois de um PIN errado: soma o erro e, ao chegar no limite, bloqueia por alguns minutos. */
export function estadoAposErro(errosAtuais: number, agora: Date): { erros: number; bloqueadoAte: Date | null } {
  const erros = errosAtuais + 1;
  if (erros >= MAX_ERROS) return { erros: 0, bloqueadoAte: new Date(agora.getTime() + BLOQUEIO_MINUTOS * 60_000) };
  return { erros, bloqueadoAte: null };
}

export function minutosDeBloqueio(bloqueadoAte: Date | null | undefined, agora: Date): number {
  if (!bloqueadoAte || bloqueadoAte <= agora) return 0;
  return Math.ceil((bloqueadoAte.getTime() - agora.getTime()) / 60_000);
}
