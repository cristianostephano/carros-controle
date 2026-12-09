import { prisma } from "@/lib/prisma";
import { REGRAS } from "@/lib/config/regras";
import { generateMonthlyCyclePeriod } from "@/lib/periods";
import { ensureNationalHolidaysSeededForRange } from "@/lib/holidaySeed";
import { parseTrackerExcelRows } from "@/lib/excel/parseTrackerExcel";
import { runImport } from "@/lib/import/runImport";
import { generateAccessToken } from "@/lib/token";

export type ResultadoCiclo = {
  ciclo: string;
  situacao: "importado" | "ciclo_fechado";
  viagensNovas?: number;
};

/** Ciclo (mês de fechamento) ao qual uma data pertence: a partir do dia de início, a viagem já é do ciclo do mês seguinte. */
export function cicloDaData(data: Date): { ano: number; mes: number } {
  let ano = data.getUTCFullYear();
  let mes = data.getUTCMonth() + 1;
  if (data.getUTCDate() >= REGRAS.ciclo.diaInicio) mes += 1;
  if (mes > 12) {
    mes = 1;
    ano += 1;
  }
  return { ano, mes };
}

/**
 * Recebe a planilha do dia enviada pelo robô: separa as viagens por ciclo mensal, cria o ciclo se ainda não existir,
 * importa (a importação já ignora viagens repetidas e aplica as regras), confirma sozinha e garante o link de cada
 * vendedor. Ciclos já FECHADOS não recebem viagens novas. Só devolve contagens (sem dados de pessoas).
 */
export async function importarPlanilhaDiaria(buffer: Buffer, fileName: string): Promise<ResultadoCiclo[]> {
  const { rows } = await parseTrackerExcelRows(buffer);
  const ciclos = new Map<string, { ano: number; mes: number }>();
  for (const r of rows) {
    const c = cicloDaData(r.startDateTime);
    ciclos.set(`${c.ano}-${c.mes}`, c);
  }

  const resultado: ResultadoCiclo[] = [];
  for (const { ano, mes } of [...ciclos.values()].sort((a, b) => a.ano - b.ano || a.mes - b.mes)) {
    const dados = generateMonthlyCyclePeriod(ano, mes);
    await ensureNationalHolidaysSeededForRange(dados.startDate, dados.endDate);
    const period =
      (await prisma.period.findFirst({ where: { startDate: dados.startDate, endDate: dados.endDate } })) ??
      (await prisma.period.create({
        data: {
          label: dados.label,
          startDate: dados.startDate,
          endDate: dados.endDate,
          responseDeadline: dados.responseDeadline,
          status: "OPEN",
        },
      }));

    if (period.status === "CLOSED") {
      resultado.push({ ciclo: period.label, situacao: "ciclo_fechado" });
      continue;
    }

    const { importId } = await runImport({ periodId: period.id, buffer, fileName });
    const importacao = await prisma.import.update({ where: { id: importId }, data: { status: "CONFIRMED" } });

    // Todo vendedor com viagem no ciclo precisa ter o seu link.
    const vendedores = await prisma.trip.findMany({
      where: { periodId: period.id },
      select: { salespersonId: true },
      distinct: ["salespersonId"],
    });
    for (const v of vendedores) {
      await prisma.salespersonAccessLink.upsert({
        where: { periodId_salespersonId: { periodId: period.id, salespersonId: v.salespersonId } },
        create: {
          token: generateAccessToken(),
          periodId: period.id,
          salespersonId: v.salespersonId,
          expiresAt: period.responseDeadline,
        },
        update: {},
      });
    }

    resultado.push({ ciclo: period.label, situacao: "importado", viagensNovas: importacao.rowCount });
  }
  return resultado;
}
