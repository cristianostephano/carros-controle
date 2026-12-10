import { NextRequest, NextResponse } from "next/server";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { montarRelatorioDesconto } from "@/lib/relatorioDesconto";

const km = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const reais = (c: number) => `R$ ${(c / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const rel = await montarRelatorioDesconto(id);
  if (!rel) return NextResponse.json({ error: "Período não encontrado" }, { status: 404 });

  const pdf = await PDFDocument.create();
  const fonte = await pdf.embedFont(StandardFonts.Helvetica);
  const negrito = await pdf.embedFont(StandardFonts.HelveticaBold);
  const W = 841.89;
  const H = 595.28;
  const margem = 40;

  // Colunas: posição x da borda direita (números alinhados à direita); nome e placa alinhados à esquerda.
  const colunas = [
    { titulo: "Nome completo", x: margem, dir: false },
    { titulo: "Placa", x: 345, dir: true },
    { titulo: "Km profissional", x: 450, dir: true },
    { titulo: "Km pessoal", x: 545, dir: true },
    { titulo: "Total km", x: 625, dir: true },
    { titulo: "Valor km pessoal a descontar", x: 735, dir: true },
  ];

  const escrever = (page: PDFPage, texto: string, x: number, y: number, f: PDFFont, tam: number, centro = false) => {
    const t = texto.replace(/[^\x20-\x7E -ÿ]/g, "?");
    const w = f.widthOfTextAtSize(t, tam);
    page.drawText(t, { x: centro ? x - w / 2 : x, y, size: tam, font: f, color: rgb(0.1, 0.1, 0.1) });
  };

  const cabecalho = (page: PDFPage, y: number) => {
    page.drawRectangle({ x: margem, y: y - 6, width: W - 2 * margem, height: 22, color: rgb(0.93, 0.94, 0.96) });
    for (const c of colunas) escrever(page, c.titulo, c.x, y, negrito, 9, c.dir);
    return y - 22;
  };

  let page = pdf.addPage([W, H]);
  escrever(page, "Relatório de uso do veículo - desconto de km pessoal", margem, H - 50, negrito, 16);
  escrever(page, `Período: ${rel.periodo}`, margem, H - 70, fonte, 11);
  const geradoEm = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
  escrever(page, `Gerado em ${geradoEm}`, W - margem - 50, H - 70, fonte, 9, true);

  let y = cabecalho(page, H - 105);
  const alturaLinha = 20;
  for (const l of rel.linhas) {
    if (y < 80) {
      page = pdf.addPage([W, H]);
      y = cabecalho(page, H - 50);
    }
    escrever(page, l.nome, colunas[0].x, y, fonte, 10);
    escrever(page, l.placa, colunas[1].x, y, fonte, 10);
    escrever(page, km(l.kmProfissional), colunas[2].x, y, fonte, 10, true);
    escrever(page, km(l.kmPessoal), colunas[3].x, y, fonte, 10, true);
    escrever(page, km(l.kmTotal), colunas[4].x, y, fonte, 10, true);
    escrever(page, reais(l.valorCentavos), colunas[5].x, y, negrito, 10, true);
    page.drawLine({ start: { x: margem, y: y - 6 }, end: { x: W - margem, y: y - 6 }, thickness: 0.4, color: rgb(0.8, 0.8, 0.8) });
    y -= alturaLinha;
  }

  if (y < 80) {
    page = pdf.addPage([W, H]);
    y = H - 60;
  }
  page.drawLine({ start: { x: margem, y: y + 12 }, end: { x: W - margem, y: y + 12 }, thickness: 1, color: rgb(0.2, 0.2, 0.2) });
  escrever(page, "TOTAL", colunas[0].x, y - 4, negrito, 10);
  escrever(page, km(rel.total.kmProfissional), colunas[2].x, y - 4, negrito, 10, true);
  escrever(page, km(rel.total.kmPessoal), colunas[3].x, y - 4, negrito, 10, true);
  escrever(page, km(rel.total.kmTotal), colunas[4].x, y - 4, negrito, 10, true);
  escrever(page, reais(rel.total.valorCentavos), colunas[5].x, y - 4, negrito, 10, true);

  let notaY = y - 34;
  if (rel.total.kmAnalise > 0) {
    escrever(page, `Obs.: ${km(rel.total.kmAnalise)} km ainda sem classificação (em análise) estão no total e não foram descontados.`, margem, notaY, fonte, 8);
    notaY -= 12;
  }
  escrever(page, "Valor = km pessoal x tarifa por km vigente. Dados pessoais: uso restrito ao RH, conforme a LGPD.", margem, notaY, fonte, 8);

  const bytes = await pdf.save();
  const nome = `relatorio_desconto_${rel.periodo.replace(/[^0-9a-zA-Z]+/g, "_")}.pdf`;
  return new NextResponse(Buffer.from(bytes) as unknown as BodyInit, {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${nome}"`, "Cache-Control": "no-store" },
  });
}
