import { prisma } from "@/lib/prisma";
import { classificacaoFinal } from "@/lib/relatorio";
import { getCurrentRateCentavosForVehicle } from "@/lib/reimbursement";

export type LinhaDesconto = {
  nome: string;
  placa: string;
  kmProfissional: number;
  kmPessoal: number;
  kmAnalise: number;
  kmTotal: number;
  tarifaCentavos: number | null;
  valorCentavos: number;
};

export type RelatorioDesconto = {
  periodo: string;
  linhas: LinhaDesconto[];
  total: { kmProfissional: number; kmPessoal: number; kmAnalise: number; kmTotal: number; valorCentavos: number };
};

/**
 * Relatório para o RH: por vendedor e placa, km profissional, pessoal, total e valor do km pessoal a descontar.
 * Classificação final: decisão da gestão, senão a do vendedor, senão a automática. Viagens "em análise" não são descontadas.
 * Período fechado usa o valor travado no fechamento. Sem endereços (minimização de dados, LGPD).
 */
export async function montarRelatorioDesconto(periodId: string): Promise<RelatorioDesconto | null> {
  const period = await prisma.period.findUnique({ where: { id: periodId } });
  if (!period) return null;
  const fechado = period.status === "CLOSED";

  const viagens = await prisma.trip.findMany({
    where: { periodId, salesperson: { active: true } },
    include: { salesperson: true, vehicle: true },
  });

  const tarifas = new Map<string, number | null>();
  type Acc = LinhaDesconto & { vehicleId: string; valorBruto: number };
  const mapa = new Map<string, Acc>();

  for (const t of viagens) {
    const chave = `${t.salespersonId}|${t.vehicleId}`;
    if (!tarifas.has(t.vehicleId)) tarifas.set(t.vehicleId, await getCurrentRateCentavosForVehicle(t.vehicleId));
    const tarifa = tarifas.get(t.vehicleId) ?? null;
    if (!mapa.has(chave)) {
      mapa.set(chave, {
        nome: t.salesperson.displayName ?? t.salesperson.nickname,
        placa: t.vehicle.plate,
        kmProfissional: 0,
        kmPessoal: 0,
        kmAnalise: 0,
        kmTotal: 0,
        tarifaCentavos: tarifa,
        valorCentavos: 0,
        vehicleId: t.vehicleId,
        valorBruto: 0,
      });
    }
    const acc = mapa.get(chave)!;
    const km = t.km ?? 0;
    acc.kmTotal += km;
    const final = classificacaoFinal(t);
    if (final === "PROFISSIONAL") acc.kmProfissional += km;
    else if (final === "PESSOAL") {
      const kmDesconto = t.reimbursableKm ?? km;
      acc.kmPessoal += kmDesconto;
      acc.valorBruto += fechado ? (t.tripValueCentavos ?? 0) : tarifa ? kmDesconto * tarifa : 0;
    } else acc.kmAnalise += km;
  }

  const linhas = [...mapa.values()]
    .sort((a, b) => a.nome.localeCompare(b.nome) || a.placa.localeCompare(b.placa))
    .map(({ vehicleId: _v, valorBruto, ...l }) => ({ ...l, valorCentavos: Math.round(valorBruto) }));

  const total = linhas.reduce(
    (s, l) => ({
      kmProfissional: s.kmProfissional + l.kmProfissional,
      kmPessoal: s.kmPessoal + l.kmPessoal,
      kmAnalise: s.kmAnalise + l.kmAnalise,
      kmTotal: s.kmTotal + l.kmTotal,
      valorCentavos: s.valorCentavos + l.valorCentavos,
    }),
    { kmProfissional: 0, kmPessoal: 0, kmAnalise: 0, kmTotal: 0, valorCentavos: 0 }
  );
  return { periodo: period.label, linhas, total };
}
