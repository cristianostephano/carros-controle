// Backup diário dos dados do site em Excel, na pasta restrita do computador (nada vai para o Git nem para a nuvem).
// Uso:  npx tsx scripts/backup.ts
// Guarda os últimos 14 backups e apaga os mais antigos (retenção limitada, por causa da LGPD).
// NÃO inclui tokens de link nem PINs (esses se regeneram pelo painel). Contém endereços: a pasta deve ficar restrita.
import "dotenv/config";
import ExcelJS from "exceljs";
import { mkdirSync, readdirSync, unlinkSync, renameSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "../src/lib/prisma";

const MANTER = 14;

function aba(wb: ExcelJS.Workbook, nome: string, linhas: Record<string, unknown>[]) {
  const ws = wb.addWorksheet(nome);
  if (linhas.length === 0) return;
  const cols = Object.keys(linhas[0]);
  ws.addRow(cols);
  for (const l of linhas) ws.addRow(cols.map((c) => (l[c] instanceof Date ? (l[c] as Date).toISOString() : (l[c] ?? ""))));
}

async function main() {
  const wb = new ExcelJS.Workbook();
  const [periodos, vendedores, veiculos, viagens, auditoria, feriados] = await Promise.all([
    prisma.period.findMany(),
    prisma.salesperson.findMany({ select: { id: true, nickname: true, displayName: true, active: true, createdAt: true } }),
    prisma.vehicle.findMany(),
    prisma.trip.findMany({ orderBy: { startDateTime: "asc" } }),
    prisma.tripAuditLog.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.holiday.findMany(),
  ]);
  aba(wb, "Periodos", periodos);
  aba(wb, "Vendedores", vendedores);
  aba(wb, "Veiculos", veiculos);
  aba(wb, "Viagens", viagens);
  aba(wb, "Auditoria", auditoria);
  aba(wb, "Feriados", feriados);

  const pasta = join(process.env.USERPROFILE ?? ".", "Documents", "raiar-restrito", "backup");
  mkdirSync(pasta, { recursive: true });
  const dia = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
  const arquivo = join(pasta, `backup-${dia}.xlsx`);
  const tmp = `${arquivo}.tmp`;
  await wb.xlsx.writeFile(tmp);
  renameSync(tmp, arquivo);

  const antigos = readdirSync(pasta).filter((f) => /^backup-\d{4}-\d{2}-\d{2}\.xlsx$/.test(f)).sort().reverse().slice(MANTER);
  for (const f of antigos) unlinkSync(join(pasta, f));
  console.log(`Backup gravado: ${arquivo} (${viagens.length} viagens). Apagados por retenção: ${antigos.length}`);
  await prisma.$disconnect();
}
main().catch((e) => {
  console.error("Falha no backup:", e instanceof Error ? e.message : "erro");
  process.exit(1);
});
