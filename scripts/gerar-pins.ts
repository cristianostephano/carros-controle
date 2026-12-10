// Gera o PIN de 6 números dos vendedores que ainda não têm e grava a lista (Vendedor;PIN) na pasta restrita do computador.
// Uso:  npx tsx scripts/gerar-pins.ts            (só quem ainda não tem PIN)
//       npx tsx scripts/gerar-pins.ts --todos    (gera de novo para todos; os PINs antigos deixam de valer)
// No banco fica só o hash. A lista com os PINs em texto é o único lugar onde eles aparecem: envie e depois apague.
import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "../src/lib/prisma";
import { gerarPin, hashPin } from "../src/lib/pin";

async function main() {
  const todos = process.argv.includes("--todos");
  const abertos = await prisma.period.findMany({ where: { status: { not: "CLOSED" } }, select: { id: true } });
  const vendedores = await prisma.salesperson.findMany({
    where: { active: true, trips: { some: { periodId: { in: abertos.map((p) => p.id) } } }, ...(todos ? {} : { pinHash: null }) },
    orderBy: { nickname: "asc" },
    select: { id: true, nickname: true },
  });
  const linhas: string[] = [];
  for (const v of vendedores) {
    const pin = gerarPin();
    await prisma.salesperson.update({ where: { id: v.id }, data: { pinHash: hashPin(pin), pinFailedAttempts: 0, pinLockedUntil: null } });
    linhas.push(`${v.nickname};${pin}`);
  }
  if (linhas.length > 0) {
    const pasta = join(process.env.USERPROFILE ?? ".", "Documents", "raiar-restrito");
    mkdirSync(pasta, { recursive: true });
    const arquivo = join(pasta, "pins-vendedores.csv");
    writeFileSync(arquivo, "﻿" + ["Vendedor;PIN"].concat(linhas).join("\r\n") + "\r\n", "utf8");
    console.log(`PINs gerados: ${linhas.length}. Lista gravada em ${arquivo}`);
  } else {
    console.log("Nenhum vendedor precisava de PIN.");
  }
  await prisma.$disconnect();
}
main();
