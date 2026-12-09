import Holidays from "date-holidays";
import { REGRAS } from "@/lib/config/regras";

const hd = new Holidays("BR");

/**
 * Só considera como sem expediente os tipos de feriado listados em config/regras.json (por padrão só
 * "public": Ano Novo, Tiradentes etc.). Carnaval e Corpus Christi são "bank"/"optional" e entram se
 * a gestão incluir esses tipos no arquivo de regras.
 */
export function isNationalHoliday(date: Date): boolean {
  const result = hd.isHoliday(date);
  if (!result) return false;
  const list = Array.isArray(result) ? result : [result];
  return list.some((h) => REGRAS.feriadosTipos.includes(h.type));
}

export function isBusinessDay(date: Date): boolean {
  const weekday = date.getUTCDay();
  if (weekday === 0 || weekday === 6) return false;
  return !isNationalHoliday(date);
}

/** O próprio dia, se for útil; senão o próximo dia útil (pula fim de semana e feriado nacional). */
export function nextBusinessDayOnOrAfter(date: Date): Date {
  let d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 12, 0, 0));
  while (!isBusinessDay(d)) {
    d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 12, 0, 0));
  }
  return d;
}
