// Coleta completa do relatório de Percursos do Mobi7 (SOMENTE LEITURA):
// entra, pede a exportação (grupo de veículos + período), espera o aviso do sininho, abre a setinha e baixa o Excel para a
// pasta restrita, confere se é uma planilha e apaga arquivos brutos antigos. Não altera nada no Mobi7.
// Uso:  npm run coletar                (com a janela do Edge visível, bom para conferir)
//       npm run coletar -- --minimizado (janela real do Edge, minimizada; é como o agendador roda)
// O Mobi7 BLOQUEIA o navegador sem janela (erro 403), por isso não existe modo "escondido".
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { carregarConfig, carregarLocal } from "./config.mjs";
import { criarLog } from "./log.mjs";
import { lerCredencial } from "./cofre.mjs";
import { entrar, irParaRelatorio, pedirExportacao, esperarAviso, baixarArquivo, limparAntigos, ErroRobo } from "./mobi7.mjs";
import { avisarFalha } from "./notificar.mjs";
import { escolherPeriodo } from "./periodo.mjs";
import { entregar } from "./entrega.mjs";
import { maisRecente, pastaEntregaConfigurada } from "./entregar.mjs";
import { enviarAoSite, lerSiteConfigurado } from "./enviar.mjs";

const cfg = carregarConfig();
const local = carregarLocal();
const minimizado = process.argv.includes("--minimizado");
const registrar = criarLog(cfg.pastaLogs);
let navegador;
let pagina;
const arquivoStatus = join(cfg.pastaLogs, "ultima_execucao.json");


function lerStatus() {
  try {
    return JSON.parse(readFileSync(arquivoStatus, "utf8"));
  } catch {
    return {};
  }
}

const statusAnterior = lerStatus();

function guardarStatus(resultado, anterior) {
  // Só momentos e resultado, sem dado de pessoa. Serve para o painel mostrar "dados atualizados em..." e para o robô
  // saber de quando foi a última coleta boa (e assim não perder dias se o computador ficou desligado).
  const agora = new Date().toISOString();
  try {
    writeFileSync(
      arquivoStatus,
      JSON.stringify({ quando: agora, resultado, ultimo_sucesso: resultado === "sucesso" ? agora : anterior?.ultimo_sucesso ?? null }) + "\n",
      "utf8"
    );
  } catch {
    // não pode derrubar a coleta
  }
}

try {
  registrar(`== Coleta do relatório de Percursos${minimizado ? " (janela minimizada)" : ""} ==`);
  const credencial = lerCredencial();
  navegador = await chromium.launch({ channel: cfg.canal, headless: false, args: minimizado ? ["--start-minimized"] : [] });
  const contexto = await navegador.newContext({ viewport: { width: 1366, height: 800 }, locale: "pt-BR", acceptDownloads: true });
  pagina = await contexto.newPage();
  pagina.setDefaultTimeout(cfg.tempoLimiteMs);

  await entrar(pagina, credencial, cfg, registrar);
  const frame = (await irParaRelatorio(pagina, cfg, registrar), pagina.frames().find((f) => f.url().includes("plataforma-legacy")));
  if (!frame) throw new ErroRobo("Não achei a moldura do relatório.");

  // --periodo "Últimos 30 dias" força o período (uso manual, por exemplo na primeira carga); sem isso, o robô decide sozinho.
  const posPeriodo = process.argv.indexOf("--periodo");
  const periodoManual = posPeriodo >= 0 ? process.argv[posPeriodo + 1] : "";
  const escolha = periodoManual
    ? { periodo: periodoManual, dias: null, perdeuDias: false }
    : escolherPeriodo(statusAnterior.ultimo_sucesso, new Date(), cfg.periodo);
  if (escolha.dias !== null && escolha.dias > 1) {
    registrar(`A última coleta boa foi há ${escolha.dias} dias; pedindo "${escolha.periodo}" para cobrir os dias que faltaram.`);
  }
  if (escolha.perdeuDias) registrar("ATENÇÃO: faz mais de 29 dias sem coletar; os dias mais antigos que isso não podem ser recuperados.");
  const inicio = await pedirExportacao(frame, cfg, escolha.periodo, registrar);
  const id = await esperarAviso(pagina, inicio, cfg, registrar);
  await baixarArquivo(pagina, contexto, id, cfg, registrar);
  limparAntigos(cfg, registrar);

  // As duas entregas são independentes: se uma falhar, a outra ainda roda; no fim, qualquer falha marca a execução como
  // falha, e a próxima coleta pede os dias que faltaram.
  const arquivoBaixado = maisRecente(cfg.pastaEntrada);
  const falhasEntrega = [];
  const primeiraLinha = (e) => (e?.message ?? "sem detalhe").split("\n")[0];

  const pastaEntrega = pastaEntregaConfigurada();
  if (pastaEntrega) {
    try {
      const r = await entregar({ arquivoPercursos: arquivoBaixado, pastaEntrega });
      registrar(`Planilhas: ${r.vendedores} vendedor(es), ${r.viagensNovas} viagem(ns) nova(s), ${r.ignoradasHoje} de hoje ignorada(s).`);
      if (r.falhas.length) throw new Error(`${r.falhas.length} planilha(s) não puderam ser gravadas (estão abertas?)`);
    } catch (e) {
      falhasEntrega.push("planilhas: " + primeiraLinha(e));
    }
  } else {
    registrar('Planilhas desligadas: defina "pasta_entrega" em config/local.json para gerar as planilhas por vendedor.');
  }

  const siteUrl = lerSiteConfigurado();
  if (siteUrl) {
    try {
      const r = await enviarAoSite({ arquivoPercursos: arquivoBaixado, url: siteUrl, pastaTemporaria: cfg.pastaEntrada });
      registrar(r.enviado ? `Site: enviado (${r.resumo}).` : `Site: nada enviado (${r.motivo}).`);
    } catch (e) {
      falhasEntrega.push("site: " + primeiraLinha(e));
    }
  } else {
    registrar('Envio ao site desligado: defina "site_url" em config/local.json.');
  }

  if (falhasEntrega.length) throw new ErroRobo("A coleta funcionou, mas a entrega falhou (" + falhasEntrega.join("; ") + ").");

  registrar("RESULTADO: coleta concluída com sucesso.");
  guardarStatus("sucesso", statusAnterior);
} catch (erro) {
  const mensagem = erro instanceof ErroRobo ? erro.message : "Erro inesperado: " + (erro?.message ?? "sem detalhe").split("\n")[0];
  registrar("FALHA: " + mensagem);
  guardarStatus("falha", statusAnterior);
  try {
    const foto = join(cfg.pastaLogs, "falha.png");
    await pagina?.screenshot({ path: foto });
    registrar("Foto da tela no momento da falha salva em logs\\falha.png (fica só neste computador; apague depois de usar).");
  } catch {
    // sem foto, só o registro acima
  }
  const aviso = await avisarFalha({
    titulo: "Raiar: a coleta do Mobi7 falhou",
    texto: mensagem + " Veja robo\\logs\\execucao.log.",
    emailPara: local.alertaEmail,
  });
  registrar(`Aviso de falha: balão=${aviso.balao ? "mostrado" : "não mostrado"}, e-mail=${local.alertaEmail ? (aviso.email ? "enviado" : "não enviado") : "não configurado"}.`);
  process.exitCode = 1;
} finally {
  await navegador?.close();
}
