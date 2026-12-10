import { prisma } from "@/lib/prisma";
import { generateAccessToken } from "@/lib/token";

type PeriodoBasico = { id: string; status: string; endDate: Date; responseDeadline: Date | null };

/**
 * Qual ciclo o link fixo do vendedor mostra:
 * - só ciclos não fechados;
 * - o mais antigo cujo prazo de resposta ainda não passou (assim, entre 21 e 22 do mês, ele ainda ajusta o ciclo que
 *   terminou, e a partir do dia 23 passa a ver o ciclo novo);
 * - se todos já passaram do prazo, o mais recente (a página mostra "prazo encerrado").
 */
export function escolherPeriodoParaVendedor<T extends PeriodoBasico>(periodos: T[], agora: Date = new Date()): T | null {
  const abertos = periodos.filter((p) => p.status !== "CLOSED").sort((a, b) => a.endDate.getTime() - b.endDate.getTime());
  if (abertos.length === 0) return null;
  const noPrazo = abertos.find((p) => p.responseDeadline == null || p.responseDeadline >= agora);
  return noPrazo ?? abertos[abertos.length - 1];
}

/** Quem é o dono de um link (antigo por ciclo ou fixo). */
export async function vendedorDoToken(token: string) {
  const antigo = await prisma.salespersonAccessLink.findUnique({ where: { token }, select: { salesperson: true } });
  if (antigo) return antigo.salesperson;
  return prisma.salesperson.findUnique({ where: { accessToken: token } });
}

/** Garante o link fixo do vendedor (cria na primeira vez). */
export async function garantirLinkFixo(salespersonId: string): Promise<string> {
  const atual = await prisma.salesperson.findUniqueOrThrow({ where: { id: salespersonId }, select: { accessToken: true } });
  if (atual.accessToken) return atual.accessToken;
  const token = generateAccessToken();
  await prisma.salesperson.update({ where: { id: salespersonId }, data: { accessToken: token } });
  return token;
}

/** Gera outro link fixo (o anterior deixa de funcionar). */
export async function trocarLinkFixo(salespersonId: string): Promise<string> {
  const token = generateAccessToken();
  await prisma.salesperson.update({ where: { id: salespersonId }, data: { accessToken: token } });
  return token;
}

/**
 * Resolve o que está na URL /vendedor/<token>: primeiro os links antigos (por ciclo, que continuam valendo); se não
 * for um deles, é o link fixo de um vendedor, e a pessoa cai no ciclo certo (criando o acesso daquele ciclo se faltar).
 */
export async function resolverLinkVendedor(token: string) {
  const antigo = await prisma.salespersonAccessLink.findUnique({
    where: { token },
    include: { period: true, salesperson: true },
  });
  if (antigo) return { link: antigo, fixo: false as const };

  const vendedor = await prisma.salesperson.findUnique({ where: { accessToken: token } });
  if (!vendedor) return null;

  const periodos = await prisma.period.findMany({
    where: { status: { not: "CLOSED" }, trips: { some: { salespersonId: vendedor.id } } },
  });
  const periodo = escolherPeriodoParaVendedor(periodos);
  if (!periodo) return { link: null, fixo: true as const, vendedor };

  const link = await prisma.salespersonAccessLink.upsert({
    where: { periodId_salespersonId: { periodId: periodo.id, salespersonId: vendedor.id } },
    create: { token: generateAccessToken(), periodId: periodo.id, salespersonId: vendedor.id, expiresAt: periodo.responseDeadline },
    update: {},
    include: { period: true, salesperson: true },
  });
  return { link, fixo: true as const, vendedor };
}
