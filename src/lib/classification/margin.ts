import { REGRAS, formatHora } from "@/lib/config/regras";

type TripForMargin = { autoClassification: string; startDateTime: Date; endDateTime: Date };

function minutesOfDay(date: Date): number {
  return date.getUTCHours() * 60 + date.getUTCMinutes();
}

/**
 * Só viagens que o sistema marcou como profissionais e que tocam a margem de segurança, a faixa entre o
 * horário de trabalho e o expediente normal (por padrão 06h-08h e 18h-20h). Devolve o texto do aviso, ou null.
 */
export function marginLabel(trip: TripForMargin): string | null {
  if (trip.autoClassification !== "PROFISSIONAL") return null;
  const { horarioTrabalho, expediente } = REGRAS;
  // Sexta-feira (5): o expediente termina mais cedo, então a margem da tarde começa antes.
  const fimExpediente = trip.startDateTime.getUTCDay() === 5 ? REGRAS.expedienteSextaFimMin : expediente.fimMin;
  const before = minutesOfDay(trip.startDateTime) < expediente.inicioMin;
  const after = minutesOfDay(trip.endDateTime) > fimExpediente;
  if (before && after) return `Antes das ${formatHora(expediente.inicioMin)} e depois das ${formatHora(fimExpediente)}`;
  if (before) return `Antes do expediente (${formatHora(horarioTrabalho.inicioMin)}–${formatHora(expediente.inicioMin)})`;
  if (after) return `Depois do expediente (${formatHora(fimExpediente)}–${formatHora(horarioTrabalho.fimMin)})`;
  return null;
}
