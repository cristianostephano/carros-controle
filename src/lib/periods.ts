import { nextBusinessDayOnOrAfter } from "@/lib/holidays";
import { REGRAS } from "@/lib/config/regras";

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/**
 * Ciclo mensal do RH (dias em config/regras.json): do dia de início do mês anterior ao dia final do mês
 * informado. O relatório vai aos vendedores no dia seguinte ao fim do ciclo, eles têm "dias_para_ajustar"
 * dias para ajustar, e o fechamento é no dia seguinte ao prazo.
 */
export function generateMonthlyCyclePeriod(
  year: number,
  month1to12: number
): { startDate: Date; endDate: Date; label: string; responseDeadline: Date } {
  const { diaInicio, diaFim, diasParaAjustar } = REGRAS.ciclo;
  const startDate = new Date(Date.UTC(year, month1to12 - 2, diaInicio, 12, 0, 0));
  const endDate = new Date(Date.UTC(year, month1to12 - 1, diaFim, 12, 0, 0));
  const startMonth = pad(startDate.getUTCMonth() + 1);
  const startPart =
    startDate.getUTCFullYear() === year
      ? `${pad(diaInicio)}/${startMonth}`
      : `${pad(diaInicio)}/${startMonth}/${startDate.getUTCFullYear()}`;
  return {
    startDate,
    endDate,
    label: `${startPart} a ${pad(diaFim)}/${pad(month1to12)}/${year}`,
    responseDeadline: new Date(Date.UTC(year, month1to12 - 1, diaFim + diasParaAjustar, 23, 59, 59)),
  };
}

/** Entrega do relatório ao RH: o dia do fechamento (dia seguinte ao prazo) ou o próximo dia útil. */
export function rhDeliveryDate(responseDeadline: Date): Date {
  const closingDay = new Date(
    Date.UTC(responseDeadline.getUTCFullYear(), responseDeadline.getUTCMonth(), responseDeadline.getUTCDate() + 1, 12, 0, 0)
  );
  return nextBusinessDayOnOrAfter(closingDay);
}
