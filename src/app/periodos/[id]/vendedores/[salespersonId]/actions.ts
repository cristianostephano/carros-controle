"use server";

import { prisma } from "@/lib/prisma";
import { generateAccessToken } from "@/lib/token";
import { revalidatePath } from "next/cache";
import { gerarPin, hashPin } from "@/lib/pin";
import { trocarLinkFixo } from "@/lib/vendorLink";

export async function generateOrGetLink(periodId: string, salespersonId: string) {
  const existing = await prisma.salespersonAccessLink.findUnique({
    where: { periodId_salespersonId: { periodId, salespersonId } },
  });
  if (existing) return existing;

  const period = await prisma.period.findUniqueOrThrow({ where: { id: periodId } });

  return prisma.salespersonAccessLink.create({
    data: {
      token: generateAccessToken(),
      periodId,
      salespersonId,
      expiresAt: period.responseDeadline,
    },
  });
}

export async function regenerateLink(periodId: string, salespersonId: string) {
  await prisma.salespersonAccessLink.delete({
    where: { periodId_salespersonId: { periodId, salespersonId } },
  });
  await generateOrGetLink(periodId, salespersonId);
  revalidatePath(`/periodos/${periodId}/vendedores/${salespersonId}`);
}

/** Gera outro link fixo para a pessoa (o anterior para de funcionar). */
export async function regenerarLinkFixo(periodId: string, salespersonId: string) {
  await trocarLinkFixo(salespersonId);
  revalidatePath(`/periodos/${periodId}/vendedores/${salespersonId}`);
}

export type PinGerado = { pin?: string } | undefined;

/** Gera um PIN novo (o anterior deixa de valer). O PIN em texto é devolvido só nesta resposta; no banco fica o hash. */
export async function gerarPinVendedor(periodId: string, salespersonId: string, _anterior: PinGerado): Promise<PinGerado> {
  const pin = gerarPin();
  await prisma.salesperson.update({
    where: { id: salespersonId },
    data: { pinHash: hashPin(pin), pinFailedAttempts: 0, pinLockedUntil: null },
  });
  revalidatePath(`/periodos/${periodId}/vendedores/${salespersonId}`);
  return { pin };
}

export async function setLinkLocked(periodId: string, salespersonId: string, locked: boolean) {
  await prisma.salespersonAccessLink.update({
    where: { periodId_salespersonId: { periodId, salespersonId } },
    data: { locked },
  });
  revalidatePath(`/periodos/${periodId}/vendedores/${salespersonId}`);
}
