/**
 * RELATÓRIO DA QUALIFICAÇÃO DO PROCESSO em PDF (A4 em pé), no mesmo estilo
 * do relatório da Conferência de espelhos. Feito no navegador com pdf-lib.
 *
 * Uso: const bytes = await gerarPdfQualificacao(window.PDFLib, q, {
 *        unidade: { nome, municipio, uf }, emitidoEm: Date, marca: { bytes, tipo } });
 * q = { paciente, cns, procedimento, codigo, cid, laudo:{…}, protocolo:[trechos], itens:[…],
 *       situacao, resumo, extras:{ pendencias_paciente, exames_sem_uso, arquivos_ilegiveis } }
 */
import { textoSeguro } from './pdf-apac.js';
import { quebrarLinhas } from './pdf-conferencia.js';
import { contarItens, normalizarStatusItem, TEXTO_ITEM, ROTULO_TIPO, nomeFonte } from './qualificacao.js';
import { dataHoraBR, hojeBR, formatarCodigoSigtap } from './texto.js';

const LARG = 595.28;
const ALT = 841.89;
const M = 34;
const X1 = LARG - M;
const LARGURA = X1 - M;

export async function gerarPdfQualificacao(PDFLib, q, opts = {}) {
  const { PDFDocument, StandardFonts, rgb } = PDFLib;
  const u = opts.unidade || {};
  const emitido = opts.emitidoEm ? new Date(opts.emitidoEm) : new Date();
  const laudo = q.laudo || {};

  const doc = await PDFDocument.create();
  doc.setTitle('Qualificação - ' + textoSeguro(q.paciente || ''));
  doc.setProducer('APAC digital');
  doc.setCreator('apacdigital.com.br');
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const negrito = await doc.embedFont(StandardFonts.HelveticaBold);
  const italico = await doc.embedFont(StandardFonts.HelveticaOblique);

  const PRETO = rgb(0.1, 0.1, 0.1);
  const CINZA = rgb(0.33, 0.33, 0.33);
  const CINZA_CLARO = rgb(0.87, 0.87, 0.87);
  const COR = { ok: rgb(0.1, 0.45, 0.2), faltando: rgb(0.72, 0.11, 0.11), atencao: rgb(0.6, 0.4, 0) };
  const FUNDO = { faltando: rgb(0.984, 0.89, 0.89), atencao: rgb(0.992, 0.953, 0.855) };

  let marca = null;
  if (opts.marca && opts.marca.bytes) {
    try { marca = await doc.embedPng(opts.marca.bytes); } catch (e) { marca = null; }
  }

  let page;
  let y;
  const novaPagina = () => { page = doc.addPage([LARG, ALT]); y = ALT - M; };
  const escrever = (t, x, yy, { fonte = normal, tam = 9, cor = PRETO } = {}) =>
    page.drawText(textoSeguro(t), { x, y: yy, size: tam, font: fonte, color: cor });
  const centralizar = (t, yy, op = {}) => {
    const fonte = op.fonte || normal;
    const tam = op.tam || 9;
    escrever(t, (LARG - fonte.widthOfTextAtSize(textoSeguro(t), tam)) / 2, yy, op);
  };
  const caberSimples = (altura) => { if (y - altura < M + 20) novaPagina(); };
  const paragrafo = (t, x, largura, { fonte = normal, tam = 8.5, cor = PRETO, entre = 11 } = {}) => {
    quebrarLinhas(t, fonte, tam, largura).forEach((l) => { caberSimples(entre); escrever(l, x, y, { fonte, tam, cor }); y -= entre; });
  };

  // ---------------- CABEÇALHO ----------------
  novaPagina();
  const municipio = String(u.municipio || '').toUpperCase();
  const uf = String(u.uf || '').toUpperCase();
  const titulo = municipio ? 'PREFEITURA MUNICIPAL DE ' + municipio + (uf ? ' - ' + uf : '') : 'PREFEITURA MUNICIPAL';
  if (marca) {
    const esc = Math.min(16 / marca.height, 104 / marca.width);
    const w = marca.width * esc, hh = marca.height * esc;
    page.drawImage(marca, { x: M, y: y - hh, width: w, height: hh });
    y -= hh + 6;
  }
  centralizar(titulo, y - 14, { fonte: negrito, tam: 12.5 });
  centralizar('SECRETARIA MUNICIPAL DE SAÚDE — QUALIFICAÇÃO DO PROCESSO PELO PROTOCOLO', y - 30, { tam: 10, cor: CINZA });
  y -= 44;
  page.drawLine({ start: { x: M, y }, end: { x: X1, y }, thickness: 1.6, color: PRETO });
  y -= 16;

  // ---------------- DADOS ----------------
  const info = (rot, val, x, larg, forte) => {
    escrever(rot, x, y, { tam: 9, cor: CINZA });
    const wr = normal.widthOfTextAtSize(rot, 9) + 5;
    const linhas = quebrarLinhas(val || '—', forte ? negrito : normal, 9, larg - wr);
    escrever(linhas[0], x + wr, y, { tam: 9, fonte: forte ? negrito : normal });
  };
  info('Paciente:', q.paciente, M, 330, true);
  info('CNS:', q.cns, M + 340, LARGURA - 340);
  y -= 14;
  info('Procedimento:', (q.codigo ? formatarCodigoSigtap(q.codigo) + ' - ' : '') + (q.procedimento || ''), M, LARGURA, true);
  y -= 14;
  info('CID:', (q.cid || '') + (laudo.cid_descricao ? ' - ' + laudo.cid_descricao : ''), M, 330);
  info('Risco:', laudo.risco, M + 340, LARGURA - 340);
  y -= 14;
  info('Solicitante:', (laudo.solicitante || '') + (laudo.solicitante_categoria ? ' (' + laudo.solicitante_categoria + ')' : ''), M, 330);
  info('Emitido em:', dataHoraBR(emitido).replace(' ', ' às '), M + 340, LARGURA - 340);
  y -= 14;
  info('Unidade:', String(u.nome || '').toUpperCase(), M, LARGURA);
  y -= 18;

  // ---------------- SITUAÇÃO ----------------
  const n = contarItens(q.itens);
  const pronto = q.situacao === 'pronto';
  const linhasCaixa = [];
  linhasCaixa.push({ t: pronto ? 'SITUAÇÃO: PRONTO PARA ENVIAR' : 'SITUAÇÃO: PENDENTE', fonte: negrito, cor: pronto ? COR.ok : COR.faltando, tam: 10.5 });
  linhasCaixa.push({ t: 'Presentes: ' + n.ok + '  |  Faltando: ' + n.faltando + '  |  Atenção: ' + n.atencao + '  |  Total de itens: ' + n.total, fonte: negrito });
  if (q.resumo) linhasCaixa.push({ t: 'Resumo: ' + q.resumo });
  const ex = q.extras || {};
  if (ex.pendencias_paciente) linhasCaixa.push({ t: 'Para o paciente: ' + ex.pendencias_paciente, fonte: italico });
  const larguraTxt = LARGURA - 20;
  const quebradas = linhasCaixa.map((l) => ({ ...l, linhas: quebrarLinhas(l.t, l.fonte || normal, l.tam || 8.5, larguraTxt) }));
  const altCaixa = quebradas.reduce((s, l) => s + l.linhas.length * ((l.tam || 8.5) + 3), 0) + 10;
  page.drawRectangle({ x: M, y: y - altCaixa + 9, width: LARGURA, height: altCaixa,
    color: rgb(0.957, 0.957, 0.957), borderColor: rgb(0.8, 0.8, 0.8), borderWidth: 0.8 });
  y -= 4;
  quebradas.forEach((l) => {
    l.linhas.forEach((t) => { escrever(t, M + 10, y, { fonte: l.fonte || normal, tam: l.tam || 8.5, cor: l.cor || PRETO }); y -= (l.tam || 8.5) + 3; });
  });
  y -= 14;

  // ---------------- PROTOCOLO USADO ----------------
  escrever('Trechos do protocolo usados', M, y, { fonte: negrito, tam: 9.5 });
  y -= 13;
  (q.protocolo || []).forEach((t) => {
    paragrafo('• [' + t.id + '] ' + nomeFonte(t.fonte) + ' — ' + t.especialidade + ' — ' + t.titulo + (t.pagina ? ' (p. ' + t.pagina + ')' : ''),
      M + 4, LARGURA - 4, { tam: 8.5 });
  });
  if (!(q.protocolo || []).length) paragrafo('Nenhum trecho do protocolo foi encontrado para este pedido.', M + 4, LARGURA - 4, { fonte: italico });
  y -= 8;

  // ---------------- TABELA ----------------
  const COLS = [
    { rot: 'Tipo', w: 66 },
    { rot: 'Item exigido', w: 140 },
    { rot: 'O que foi encontrado', w: 0 },
    { rot: 'Trecho', w: 40 },
    { rot: 'Status', w: 58 }
  ];
  COLS[2].w = LARGURA - COLS.reduce((s, c) => s + c.w, 0);
  const PAD = 4, TAM = 8, ENTRE = 10;
  const cabecalhoTabela = () => {
    const hCab = 18;
    page.drawRectangle({ x: M, y: y - hCab + 6, width: LARGURA, height: hCab, color: rgb(0.2, 0.2, 0.2) });
    let x = M;
    COLS.forEach((c) => { escrever(c.rot, x + PAD, y - 6, { fonte: negrito, tam: 8, cor: rgb(1, 1, 1) }); x += c.w; });
    y -= hCab;
  };
  if (y - 60 < M + 20) novaPagina();
  cabecalhoTabela();
  (q.itens || []).forEach((item) => {
    const st = normalizarStatusItem(item.status);
    const achado = st === 'faltando' ? 'Não encontrado' :
      [item.evidencia, item.encontrado_em ? '(' + item.encontrado_em + ')' : ''].filter(Boolean).join(' ') || '—';
    const celulas = [
      quebrarLinhas(ROTULO_TIPO[item.tipo] || item.tipo, normal, TAM, COLS[0].w - 2 * PAD),
      quebrarLinhas(item.item, negrito, TAM, COLS[1].w - 2 * PAD),
      quebrarLinhas(achado, normal, TAM, COLS[2].w - 2 * PAD),
      [item.trecho_id ? String(item.trecho_id) : '—'],
      [TEXTO_ITEM[st]]
    ];
    const altLinha = Math.max(...celulas.map((l) => l.length)) * ENTRE + 6;
    if (y - altLinha < M + 20) { novaPagina(); cabecalhoTabela(); }
    if (FUNDO[st]) page.drawRectangle({ x: M, y: y - altLinha + 6, width: LARGURA, height: altLinha, color: FUNDO[st] });
    let x = M;
    celulas.forEach((linhas, i) => {
      const ultima = i === COLS.length - 1;
      linhas.forEach((t, k) => escrever(t, x + PAD, y - 4 - k * ENTRE, {
        tam: TAM, fonte: i === 1 || ultima ? negrito : normal, cor: ultima ? COR[st] : PRETO }));
      x += COLS[i].w;
    });
    y -= altLinha;
    page.drawLine({ start: { x: M, y: y + 6 }, end: { x: X1, y: y + 6 }, thickness: 0.6, color: CINZA_CLARO });
  });
  y -= 8;

  const extras = [];
  if ((ex.exames_sem_uso || []).length) extras.push('Exames anexados que o protocolo não pede: ' + ex.exames_sem_uso.join('; ') + '.');
  if ((ex.arquivos_ilegiveis || []).length) extras.push('Não foi possível ler: ' + ex.arquivos_ilegiveis.join('; ') + '.');
  extras.forEach((t) => paragrafo(t, M, LARGURA, { tam: 8, cor: CINZA, fonte: italico }));
  y -= 4;
  paragrafo('Análise feita com apoio de IA a partir do laudo, dos exames anexados e do protocolo de regulação. ' +
    'Confira os itens antes de enviar: a decisão é do profissional responsável.', M, LARGURA, { tam: 7.5, cor: CINZA, entre: 9.5 });

  // ---------------- ASSINATURA E RODAPÉ ----------------
  if (y - 80 < M) novaPagina();
  y -= 45;
  const wAss = LARGURA * 0.42;
  const xAss = X1 - wAss;
  page.drawLine({ start: { x: xAss, y }, end: { x: X1, y }, thickness: 0.8, color: PRETO });
  const rotAss = 'Responsável pela Qualificação';
  escrever(rotAss, xAss + (wAss - normal.widthOfTextAtSize(rotAss, 9)) / 2, y - 12, { tam: 9 });
  y -= 36;
  const rod = (municipio ? municipio + (uf ? '/' + uf : '') + ', ' : '') + hojeBR(emitido);
  escrever(rod, X1 - normal.widthOfTextAtSize(textoSeguro(rod), 9), y, { tam: 9, cor: CINZA });

  const paginas = doc.getPages();
  if (paginas.length > 1) {
    paginas.forEach((p, i) => {
      const t = 'Página ' + (i + 1) + ' de ' + paginas.length;
      p.drawText(t, { x: X1 - normal.widthOfTextAtSize(t, 7.5), y: 16, size: 7.5, font: normal, color: CINZA });
    });
  }
  return await doc.save();
}
