import { timingSafeEqual } from "node:crypto";
import { importarPlanilhaDiaria } from "@/lib/import/importacaoDiaria";

// Entrada do robô de coleta (roda no computador da empresa). Não usa a senha da gestão: exige a chave secreta ROBO_TOKEN
// no cabeçalho Authorization. Sem a variável configurada, a entrada fica desligada.
export const maxDuration = 60;

function chaveValida(recebida: string | null): boolean {
  const esperada = process.env.ROBO_TOKEN;
  if (!esperada || esperada.length < 32 || !recebida) return false;
  const a = Buffer.from(recebida);
  const b = Buffer.from(esperada);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  if (!process.env.ROBO_TOKEN) return Response.json({ ok: false, erro: "Entrada do robô desligada." }, { status: 503 });

  const cabecalho = request.headers.get("authorization") ?? "";
  const recebida = cabecalho.startsWith("Bearer ") ? cabecalho.slice(7) : null;
  if (!chaveValida(recebida)) return Response.json({ ok: false, erro: "Não autorizado." }, { status: 401 });

  const buffer = Buffer.from(await request.arrayBuffer());
  if (buffer.length === 0 || buffer.length > 4_000_000) {
    return Response.json({ ok: false, erro: "Arquivo vazio ou grande demais." }, { status: 400 });
  }

  try {
    const ciclos = await importarPlanilhaDiaria(buffer, "coleta-automatica.xlsx");
    return Response.json({ ok: true, ciclos });
  } catch (e) {
    // Mensagem genérica: nunca devolver conteúdo da planilha.
    console.error("Falha na importação do robô:", e instanceof Error ? e.message : "erro desconhecido");
    return Response.json({ ok: false, erro: "Não foi possível importar a planilha." }, { status: 500 });
  }
}
