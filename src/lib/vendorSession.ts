import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { versaoDoPin } from "@/lib/pin";

// Sessão do VENDEDOR (depois de digitar o PIN). Cookie separado da sessão da gestão: não dá nenhum acesso ao painel.
const SESSAO = "vendor_session";
const DIAS_NO_APARELHO = 14;

function chave() {
  const segredo = process.env.SESSION_SECRET;
  if (!segredo) throw new Error("SESSION_SECRET não configurado");
  return new TextEncoder().encode(segredo);
}

export async function criarSessaoVendedor(salespersonId: string, pinHash: string) {
  const expira = new Date(Date.now() + DIAS_NO_APARELHO * 24 * 60 * 60 * 1000);
  const jwt = await new SignJWT({ vsid: salespersonId, pv: versaoDoPin(pinHash) })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(expira)
    .sign(chave());
  (await cookies()).set(SESSAO, jwt, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    expires: expira,
    path: "/",
  });
}

/** A sessão vale só se for desta pessoa E do PIN que está valendo agora (gerar outro PIN derruba as sessões antigas). */
export async function sessaoVendedorValida(pessoa: { id: string; pinHash: string | null }): Promise<boolean> {
  if (!pessoa.pinHash) return false;
  const valor = (await cookies()).get(SESSAO)?.value;
  if (!valor) return false;
  try {
    const { payload } = await jwtVerify(valor, chave(), { algorithms: ["HS256"] });
    return payload.vsid === pessoa.id && payload.pv === versaoDoPin(pessoa.pinHash);
  } catch {
    return false;
  }
}
