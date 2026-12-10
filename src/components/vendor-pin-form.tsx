"use client";

import { useActionState } from "react";
import { entrarComPin, type PinState } from "@/app/vendedor/[token]/actions";

export function VendorPinForm({ token, nickname }: { token: string; nickname: string }) {
  const [state, action, pending] = useActionState<PinState, FormData>(entrarComPin.bind(null, token), undefined);

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-4">
      <form action={action} className="w-full max-w-sm rounded-lg border bg-white p-6 text-center">
        <div className="mb-3 flex items-center justify-center gap-2">
          <span className="rounded bg-brand-yellow px-1.5 py-0.5 text-xs font-bold text-brand-navy">RAIAR</span>
          <span className="text-xs text-zinc-500">Gestão de Frota</span>
        </div>
        <h1 className="mb-1 text-lg font-semibold">Olá, {nickname}</h1>
        <p className="mb-4 text-sm text-zinc-500">Digite o seu PIN de 6 números para ver seus trajetos.</p>
        <input
          name="pin"
          type="password"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={6}
          autoComplete="off"
          autoFocus
          required
          aria-label="PIN de 6 números"
          className="mb-3 w-full rounded-md border bg-zinc-50 px-3 py-3 text-center text-2xl tracking-[0.5em]"
        />
        {state?.erro ? <p className="mb-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{state.erro}</p> : null}
        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-md bg-brand-navy px-4 py-3 text-sm font-semibold text-white disabled:opacity-60"
        >
          {pending ? "Entrando..." : "Entrar"}
        </button>
        <p className="mt-4 text-xs text-zinc-500">
          Não recebeu ou esqueceu o PIN? Fale com a gestão. Este link e o PIN são pessoais: não os compartilhe.
        </p>
      </form>
    </div>
  );
}
