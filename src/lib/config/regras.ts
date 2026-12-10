import raw from "../../../config/regras.json";

/** Converte "HH:MM" em minutos do dia. Lança erro claro se o arquivo de regras estiver com valor inválido. */
export function parseHora(value: unknown, campo: string): number {
  if (typeof value !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    throw new Error(`config/regras.json: "${campo}" deve estar no formato HH:MM (recebido: ${JSON.stringify(value)}).`);
  }
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
}

function parseDia(value: unknown, campo: string): number {
  if (!Number.isInteger(value) || (value as number) < 1 || (value as number) > 28) {
    throw new Error(`config/regras.json: "${campo}" deve ser um dia entre 1 e 28 (recebido: ${JSON.stringify(value)}).`);
  }
  return value as number;
}

const trabalhoInicio = parseHora(raw.horario_trabalho.inicio, "horario_trabalho.inicio");
const trabalhoFim = parseHora(raw.horario_trabalho.fim, "horario_trabalho.fim");
const expedienteInicio = parseHora(raw.expediente.inicio, "expediente.inicio");
const expedienteFim = parseHora(raw.expediente.fim, "expediente.fim");

if (!(trabalhoInicio <= expedienteInicio && expedienteInicio < expedienteFim && expedienteFim <= trabalhoFim)) {
  throw new Error("config/regras.json: o expediente precisa ficar dentro do horário de trabalho (inicio <= expediente < fim).");
}

const expedienteSextaFim = parseHora(raw.expediente_sexta.fim, "expediente_sexta.fim");
if (!(expedienteInicio < expedienteSextaFim && expedienteSextaFim <= expedienteFim)) {
  throw new Error("config/regras.json: o expediente de sexta precisa terminar depois do início do expediente e até o fim do expediente normal.");
}

const diasParaAjustar = raw.ciclo_mensal.dias_para_ajustar;
if (!Number.isInteger(diasParaAjustar) || diasParaAjustar < 1 || diasParaAjustar > 10) {
  throw new Error("config/regras.json: \"ciclo_mensal.dias_para_ajustar\" deve ser um número inteiro entre 1 e 10.");
}

const tipos = raw.feriados.tipos_considerados;
if (!Array.isArray(tipos) || tipos.length === 0 || tipos.some((t) => typeof t !== "string")) {
  throw new Error("config/regras.json: \"feriados.tipos_considerados\" deve ser uma lista de textos, como [\"public\"].");
}

export const REGRAS = {
  horarioTrabalho: { inicioMin: trabalhoInicio, fimMin: trabalhoFim },
  expediente: { inicioMin: expedienteInicio, fimMin: expedienteFim },
  expedienteSextaFimMin: expedienteSextaFim,
  ciclo: {
    diaInicio: parseDia(raw.ciclo_mensal.dia_inicio, "ciclo_mensal.dia_inicio"),
    diaFim: parseDia(raw.ciclo_mensal.dia_fim, "ciclo_mensal.dia_fim"),
    diasParaAjustar,
  },
  feriadosTipos: tipos as string[],
} as const;

/** 360 -> "06h", 390 -> "06h30". */
export function formatHora(minutes: number): string {
  const h = String(Math.floor(minutes / 60)).padStart(2, "0");
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, "0")}`;
}
