/**
 * Classificação final de uma viagem para os relatórios: decisão da gestão, senão a declaração do vendedor,
 * senão a classificação automática. Viagens sem decisão ("em análise") não entram no desconto.
 */
export function classificacaoFinal(t: {
  adminDecision: string | null;
  salespersonDeclaration: string | null;
  autoClassification: string;
}): "PESSOAL" | "PROFISSIONAL" | "EM_ANALISE" {
  const f = t.adminDecision ?? t.salespersonDeclaration ?? t.autoClassification;
  return f === "PESSOAL" || f === "PROFISSIONAL" ? f : "EM_ANALISE";
}
