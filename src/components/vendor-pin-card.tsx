"use client";

import { useActionState, useState } from "react";
import { gerarPinVendedor, type PinGerado } from "@/app/periodos/[id]/vendedores/[salespersonId]/actions";

export function VendorPinCard({
  periodId,
  salespersonId,
  salespersonName,
  temPin,
}: {
  periodId: string;
  salespersonId: string;
  salespersonName: string;
  temPin: boolean;
}) {
  const [state, action, pending] = useActionState<PinGerado, FormData>(gerarPinVendedor.bind(null, periodId, salespersonId), undefined);
  const [copiado, setCopiado] = useState(false);

  const copiar = async (texto: string) => {
    await navigator.clipboard.writeText(texto);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
  };

  return (
    <div className="mb-6 rounded-md border bg-white p-4">
      <h2 className="mb-1 text-sm font-semibold text-zinc-600">PIN do vendedor</h2>
      <p className="mb-3 text-xs text-zinc-500">
        Sem PIN, o link não abre. Envie o PIN por <strong>outro canal</strong> (por exemplo, o link por e-mail e o PIN por WhatsApp). O
        sistema guarda só uma versão embaralhada: se o vendedor esquecer, gere um novo (o antigo deixa de valer).
      </p>

      {state?.pin ? (
        <div className="mb-3 rounded-md border border-amber-300 bg-amber-50 p-3">
          <div className="text-xs text-amber-800">PIN de {salespersonName}. Ele aparece só agora; anote ou copie:</div>
          <div className="my-1 flex items-center gap-3">
            <span className="font-mono text-2xl font-semibold tracking-[0.3em]">{state.pin}</span>
            <button type="button" onClick={() => copiar(state.pin!)} className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm">
              {copiado ? "Copiado!" : "Copiar PIN"}
            </button>
          </div>
        </div>
      ) : (
        <p className="mb-3 text-sm text-zinc-600">{temPin ? "Este vendedor já tem um PIN." : "Este vendedor ainda não tem PIN."}</p>
      )}

      <form action={action}>
        <button type="submit" disabled={pending} className="rounded-md border border-zinc-300 px-3 py-2 text-sm hover:bg-zinc-50 disabled:opacity-60">
          {pending ? "Gerando..." : temPin || state?.pin ? "Gerar novo PIN (invalida o atual)" : "Gerar PIN"}
        </button>
      </form>
    </div>
  );
}
