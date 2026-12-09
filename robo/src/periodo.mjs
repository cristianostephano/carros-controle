// Escolhe o período a pedir ao Mobi7 conforme a última coleta que deu certo, para NÃO perder dias quando o computador
// ficou desligado. Usa só os atalhos que o Mobi7 já oferece: "Ontem", "Últimos 7 dias" e "Últimos 30 dias".
// Pedir mais dias do que o necessário não faz mal: a entrega às vendedores ignora viagens repetidas.

const DIA = 86400000;

function diasEntre(hoje, antes) {
  const a = Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  const b = Date.UTC(antes.getFullYear(), antes.getMonth(), antes.getDate());
  return Math.round((a - b) / DIA);
}

/**
 * Uma rodada no dia X traz o dia X-1. Se a última rodada boa foi no dia L, já temos até L-1, e hoje faltam L..X-1.
 * dias = X - L. "Últimos 7/30 dias" podem contar o dia de hoje, por isso as folgas (6 e 29).
 */
export function escolherPeriodo(ultimoSucesso, hoje = new Date(), base = "Ontem") {
  if (!ultimoSucesso) return { periodo: base, dias: null, perdeuDias: false };
  const ultimo = new Date(ultimoSucesso);
  if (Number.isNaN(ultimo.getTime())) return { periodo: base, dias: null, perdeuDias: false };
  const dias = diasEntre(hoje, ultimo);
  if (dias <= 1) return { periodo: base, dias, perdeuDias: false };
  if (dias <= 6) return { periodo: "Últimos 7 dias", dias, perdeuDias: false };
  if (dias <= 29) return { periodo: "Últimos 30 dias", dias, perdeuDias: false };
  return { periodo: "Últimos 30 dias", dias, perdeuDias: true };
}
