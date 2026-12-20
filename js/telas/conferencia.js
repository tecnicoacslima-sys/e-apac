/**
 * 🧾 CONFERÊNCIA DE ESPELHOS (antes: menu 📋 APAC ▸ 🧾 Conferir espelhos)
 *
 * Compara, campo a campo, SUS/CADSUS · CELK · Documento de Identidade ·
 * Comprovante de Endereço do MESMO paciente, com IA. Gera o relatório em
 * PDF (guardado no Storage, pasta "relatorios") e grava na tabela conferencias.
 *
 * Diferença para a planilha: os arquivos vêm do computador (não de uma pasta
 * do Drive) e aceitam PDF ou foto (JPG/PNG), até 3 arquivos por documento
 * (ex.: RG frente e verso).
 *
 * 📄 Caixa LAUDO APAC e 🗜️ caixa EXAMES (separadas da conferência de espelhos):
 *   • os exames continuam podendo ser juntados e comprimidos num PDF próprio
 *     (exames_NOME_DATA.pdf), abaixo do limite de 20 MB do CELK;
 *   • 🩺 "Qualificar pelo protocolo": a IA lê o laudo, acha o trecho do protocolo
 *     de regulação (Nova Mutum primeiro) e confere se os exames e os dados
 *     clínicos exigidos estão nos arquivos. Gera relatório em PDF e grava na
 *     tabela qualificacoes.
 *   • Laudo e exames NUNCA entram no PDF de espelhos+docs+res: cada arquivo
 *     segue o seu caminho, com o seu nome.
 *
 * 📝 Quando o "Nome Completo" ou o "Nome da Mãe" não conferem, aparece o botão
 * "Declaração de ciência", que abre a declaração já preenchida com os nomes.
 */
import * as dados from '../dados.js';
import { h, toast, modal, alerta, comCarregando, lerArquivoBase64, atrasar, abrirPdfGuardado, baixarPdf } from '../ui.js';
import { esc, dataHoraBR, formatarCodigoSigtap } from '../lib/texto.js';
import {
  CONF, CONF_FONTES, TIPOS_ACEITOS, tipoDoArquivo, validarSelecao, montarPromptConferencia,
  montarConteudoIA, normalizarResultado, contarStatus, normalizarStatus, ROTULO_STATUS,
  fontesDaConferencia, caminhoRelatorio
} from '../lib/conferencia.js';
import { gerarPdfConferencia } from '../lib/pdf-conferencia.js';
import { juntarPdfs, nomePdfUnico, nomeSobrenome, tipoParaJuntar } from '../lib/juntar-pdf.js';
import { comprimirExames, LIMITE_EXAMES_MB, textoMB, nomePdfExames } from '../lib/comprimir-pdf.js';
import { arquivosParaItens } from './juntar-pdf.js';
import { sugestaoDaConferencia, guardarPreenchimento } from '../lib/declaracao.js';
import {
  QUALIF, carregarProtocolos, montarPromptLaudo, normalizarLaudo, blocoArquivo, textosDosTrechos,
  montarPromptAnalise, normalizarAnalise, contarItens, normalizarStatusItem, ROTULO_ITEM, ROTULO_TIPO,
  nomeFonte, resumoTrecho, buscarTrechos, caminhoQualificacao
} from '../lib/qualificacao.js';
import { gerarPdfQualificacao } from '../lib/pdf-qualificacao.js';

let selecao = {};
let zonas = {};
let selecaoExames = [];     // exames: separados da conferência de espelhos
let selecaoLaudo = [];      // laudo APAC: separado da conferência de espelhos
let desenharExames = null;
let desenharLaudo = null;
let areaResultado = null;
let areaQualificacao = null;
let areaHistorico = null;
let areaHistQualif = null;
let campoBusca = null;
let campoBuscaQualif = null;
let ultimoPaciente = '';     // nome do paciente da última comparação (para o nome dos PDFs)
let ultimaConferencia = null; // { id, paciente } — liga a qualificação à conferência feita agora
let ultimaLeitura = null;     // { laudo, arquivos } — para refazer só a 2ª etapa ao trocar o trecho

const ESTILO = `
.conf-fontes { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 12px; }
.conf-fonte { border: 2px dashed #C9D3DE; border-radius: 8px; padding: 12px; background: #FAFBFC; display: flex; flex-direction: column; gap: 6px; min-height: 130px; }
.conf-fonte.tem { border-style: solid; border-color: var(--verde); background: #F0F7F2; }
.conf-fonte.arrastando { border-color: var(--secundaria); background: var(--busca-fundo); }
.conf-fonte .tit { font-weight: 700; color: var(--primaria); }
.conf-fonte .opc { font-weight: 400; color: var(--suave); font-size: 12px; }
.conf-fonte ul { list-style: none; margin: 0; padding: 0; font-size: 12.5px; }
.conf-fonte li { display: flex; justify-content: space-between; gap: 6px; padding: 3px 0; border-bottom: 1px solid #E3EBE9; }
.conf-fonte li span { overflow-wrap: anywhere; font-weight: 600; color: var(--verde); }
.conf-fonte li button { border: 0; background: none; cursor: pointer; color: var(--vermelho); font-size: 15px; line-height: 1; }
.conf-fonte label.escolher { margin-top: auto; text-align: center; cursor: pointer; border: 1px solid #BFD6EE; border-radius: 6px; padding: 7px; background: #fff; color: var(--primaria); font-weight: 600; font-size: 13px; }
.conf-fonte label.escolher input { display: none; }
.conf-fonte.exames, .conf-fonte.laudo { border-color: #B9C7E6; background: #F7F9FD; }
.conf-fonte.exames.tem, .conf-fonte.laudo.tem { border-color: var(--secundaria); background: #EEF3FB; }
.conf-fonte.exames li span, .conf-fonte.laudo li span { color: var(--primaria); }
.conf-fonte .tam { color: var(--suave); font-weight: 400; font-size: 11.5px; white-space: nowrap; }
.conf-fonte .total { font-size: 12px; color: var(--suave); }
.conf-fonte .acoes-exames { display: flex; flex-direction: column; gap: 6px; margin-top: auto; }
.conf-fonte .acoes-exames label.escolher { margin-top: 0; }
.conf-fonte .acoes-exames button { font-size: 13px; padding: 7px; }
.conf-tabela td { vertical-align: top !important; font-size: 12.5px; }
.conf-tabela tr.div td { background: #FBE3E3; }
.conf-tabela tr.atencao td { background: #FDF3DA; }
.conf-tabela tr.obs td { font-style: italic; color: #444; padding-top: 0; font-size: 12px; }
.conf-tabela td.vazio-celula { color: #999; }
.conf-busca { width: 100%; max-width: 340px; padding: 8px 10px; border: 1px solid #C9D3DE; border-radius: 6px; font: inherit; }
.conf-contadores { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 4px 0 10px; }
.conf-separador { grid-column: 1 / -1; font-size: 12.5px; color: var(--suave); border-top: 1px dashed #C9D3DE; padding-top: 8px; margin-top: 2px; }
.qualif-dados { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 4px 16px; font-size: 13px; margin: 6px 0 10px; }
.qualif-dados b { color: var(--primaria); }
.qualif-trechos { margin: 6px 0 12px; padding: 0; list-style: none; font-size: 13px; }
.qualif-trechos li { padding: 6px 8px; border: 1px solid #DCE5EE; border-radius: 6px; margin-bottom: 6px; background: #FAFCFE; }
.qualif-trechos details summary { cursor: pointer; }
.qualif-trechos pre { white-space: pre-wrap; font: inherit; font-size: 12.5px; margin: 6px 0 0; color: #333; }
.qualif-tabela tr.faltando td { background: #FBE3E3; }
.qualif-tabela tr.atencao td { background: #FDF3DA; }
.qualif-tabela td { vertical-align: top !important; font-size: 12.5px; }
.qualif-busca-res { max-height: 340px; overflow: auto; margin-top: 8px; border: 1px solid #E3EBE9; border-radius: 6px; }
.qualif-busca-res div { padding: 6px 8px; border-bottom: 1px solid #EEF2F5; display: flex; gap: 8px; align-items: center; font-size: 13px; }
.qualif-busca-res div span { flex: 1; }
`;

export async function montar(area) {
  if (!document.getElementById('estilo-conferencia')) {
    document.head.appendChild(h('style', { id: 'estilo-conferencia' }, ESTILO));
  }
  selecao = {};
  zonas = {};
  selecaoExames = [];
  selecaoLaudo = [];
  ultimaConferencia = null;
  ultimaLeitura = null;
  CONF_FONTES.forEach((f) => { selecao[f.chave] = []; });

  const botaoComparar = h('button', { type: 'button', class: 'btn principal', onclick: (e) => comparar(e.currentTarget) },
    '🧾 Comparar e gerar relatório');
  const botaoQualificar = h('button', { type: 'button', class: 'btn principal',
    title: 'Lê o laudo APAC, acha o trecho do protocolo de regulação e confere se os exames e os dados exigidos estão nos arquivos',
    onclick: (e) => qualificar(e.currentTarget) }, '🩺 Qualificar pelo protocolo');
  areaResultado = h('div');
  areaQualificacao = h('div');
  areaHistorico = h('div');
  areaHistQualif = h('div');
  campoBusca = h('input', { type: 'search', class: 'conf-busca', placeholder: 'Buscar por nome ou CNS…' });
  campoBusca.addEventListener('input', atrasar(() => carregarHistorico(), 400));
  campoBuscaQualif = h('input', { type: 'search', class: 'conf-busca', placeholder: 'Buscar por nome, CNS ou procedimento…' });
  campoBuscaQualif.addEventListener('input', atrasar(() => carregarHistoricoQualif(), 400));

  area.append(
    h('div', { class: 'titulo-tela' }, h('div', null,
      h('h1', null, '🧾 Conferência de espelhos'),
      h('p', { class: 'mudo' }, 'Compara SUS/CADSUS, CELK, documento de identidade e comprovante de residência do mesmo paciente — e qualifica o laudo APAC e os exames pelo protocolo de regulação.'))),
    h('section', { class: 'card' },
      h('h2', null, 'Nova conferência'),
      h('div', { class: 'card-conteudo' },
        h('p', { class: 'pequeno mudo', style: { marginTop: '0' } },
          'Escolha os arquivos de pelo menos 2 documentos. Aceita PDF ou foto (JPG/PNG); até ' + CONF.MAX_ARQUIVOS_FONTE +
          ' arquivos por documento (ex.: RG frente e verso). Limite total: ' + CONF.LIMITE_MB + ' MB.'),
        h('div', { class: 'conf-fontes' },
          ...CONF_FONTES.map(caixaFonte),
          h('div', { class: 'conf-separador' }, '🩺 Processo (cada um no seu arquivo, fora do PDF de espelhos + documentos + residência):'),
          caixaLaudo(), caixaExames()),
        h('div', { class: 'botoes', style: { marginTop: '14px', display: 'flex', gap: '8px', flexWrap: 'wrap' } },
          botaoComparar,
          botaoQualificar,
          h('button', { type: 'button', class: 'btn', title: 'SUS → CELK → documento → comprovante, num PDF só (não usa IA)',
            onclick: (e) => juntarDocumentos(e.currentTarget, ultimoPaciente) }, '📎 Juntar em PDF único'),
          h('button', { type: 'button', class: 'btn', onclick: limparSelecao }, 'Limpar escolha')),
        areaResultado,
        areaQualificacao)),
    h('section', { class: 'card' },
      h('h2', null, 'Conferências anteriores'),
      h('div', { class: 'card-conteudo' },
        h('div', { class: 'filtros', style: { marginBottom: '10px' } }, campoBusca),
        areaHistorico)),
    h('section', { class: 'card' },
      h('h2', null, '🩺 Qualificações anteriores'),
      h('div', { class: 'card-conteudo' },
        h('div', { class: 'filtros', style: { marginBottom: '10px' } }, campoBuscaQualif),
        areaHistQualif)));

  await Promise.all([carregarHistorico(), carregarHistoricoQualif()]);
}

/** Os espelhos/documentos mudaram: a conferência feita antes não vale mais para eles. */
function esquecerConferencia() {
  ultimoPaciente = '';
  ultimaConferencia = null;
}

// ============================================================
// ESCOLHA DOS ARQUIVOS
// ============================================================
function caixaFonte(f) {
  const lista = h('ul');
  const input = h('input', { type: 'file', multiple: true, accept: TIPOS_ACEITOS.join(',') + ',.pdf,.jpg,.jpeg,.png' });
  const caixa = h('div', { class: 'conf-fonte', 'data-fonte': f.chave },
    h('div', { class: 'tit' }, f.label, ' ',
      h('span', { class: 'opc' }, f.chave === 'sus' || f.chave === 'celk' ? '(espelho)' : '(opcional)')),
    lista,
    h('label', { class: 'escolher' }, '📄 Escolher arquivo', input));

  const adicionar = (arquivos) => {
    const novos = Array.from(arquivos || []);
    if (!novos.length) return;
    selecao[f.chave] = selecao[f.chave].concat(novos).slice(0, CONF.MAX_ARQUIVOS_FONTE);
    esquecerConferencia();
    if (selecao[f.chave].length < novos.length) toast('Cabem até ' + CONF.MAX_ARQUIVOS_FONTE + ' arquivos por documento.', f.label, 'aviso');
    desenhar();
  };
  const desenhar = () => {
    lista.innerHTML = '';
    selecao[f.chave].forEach((a, i) => lista.appendChild(h('li', null,
      h('span', null, a.name),
      h('button', { type: 'button', title: 'Tirar este arquivo', onclick: () => { selecao[f.chave].splice(i, 1); esquecerConferencia(); desenhar(); } }, '×'))));
    caixa.classList.toggle('tem', selecao[f.chave].length > 0);
  };
  input.addEventListener('change', () => { adicionar(input.files); input.value = ''; });
  caixa.addEventListener('dragover', (e) => { e.preventDefault(); caixa.classList.add('arrastando'); });
  caixa.addEventListener('dragleave', () => caixa.classList.remove('arrastando'));
  caixa.addEventListener('drop', (e) => { e.preventDefault(); caixa.classList.remove('arrastando'); adicionar(e.dataTransfer.files); });
  zonas[f.chave] = { desenhar };
  return caixa;
}

function limparSelecao() {
  esquecerConferencia();
  ultimaLeitura = null;
  CONF_FONTES.forEach((f) => { selecao[f.chave] = []; zonas[f.chave].desenhar(); });
  selecaoExames = [];
  selecaoLaudo = [];
  if (desenharExames) desenharExames();
  if (desenharLaudo) desenharLaudo();
  areaResultado.innerHTML = '';
  areaQualificacao.innerHTML = '';
}

// ============================================================
// 📄 CAIXA LAUDO APAC — usada só na qualificação pelo protocolo
// ============================================================
function caixaLaudo() {
  const lista = h('ul');
  const dica = h('div', { class: 'total' }, 'O laudo de solicitação (APAC/encaminhamento). Até 3 arquivos (ex.: fotos das páginas).');
  const input = h('input', { type: 'file', multiple: true, accept: TIPOS_ACEITOS.join(',') + ',.pdf,.jpg,.jpeg,.png' });
  const caixa = h('div', { class: 'conf-fonte laudo' },
    h('div', { class: 'tit' }, 'Laudo APAC ', h('span', { class: 'opc' }, '(arquivo próprio)')),
    lista, dica,
    h('label', { class: 'escolher' }, '📄 Escolher laudo', input));

  const adicionar = (arquivos) => {
    const novos = Array.from(arquivos || []);
    const ruins = novos.filter((a) => TIPOS_ACEITOS.indexOf(tipoDoArquivo(a)) === -1);
    if (ruins.length) toast('"' + ruins[0].name + '" não é PDF nem foto (JPG/PNG).', 'Laudo APAC', 'aviso');
    const bons = novos.filter((a) => TIPOS_ACEITOS.indexOf(tipoDoArquivo(a)) !== -1);
    if (!bons.length) return;
    selecaoLaudo = selecaoLaudo.concat(bons).slice(0, CONF.MAX_ARQUIVOS_FONTE);
    ultimaLeitura = null;
    if (selecaoLaudo.length < bons.length) toast('Cabem até ' + CONF.MAX_ARQUIVOS_FONTE + ' arquivos no laudo.', 'Laudo APAC', 'aviso');
    desenhar();
  };
  const desenhar = () => {
    lista.innerHTML = '';
    selecaoLaudo.forEach((a, i) => lista.appendChild(h('li', null,
      h('span', null, a.name, ' ', h('span', { class: 'tam' }, textoMB(a.size || 0))),
      h('button', { type: 'button', title: 'Tirar este arquivo', onclick: () => { selecaoLaudo.splice(i, 1); ultimaLeitura = null; desenhar(); } }, '×'))));
    caixa.classList.toggle('tem', selecaoLaudo.length > 0);
  };
  input.addEventListener('change', () => { adicionar(input.files); input.value = ''; });
  caixa.addEventListener('dragover', (e) => { e.preventDefault(); caixa.classList.add('arrastando'); });
  caixa.addEventListener('dragleave', () => caixa.classList.remove('arrastando'));
  caixa.addEventListener('drop', (e) => { e.preventDefault(); caixa.classList.remove('arrastando'); adicionar(e.dataTransfer.files); });
  desenharLaudo = desenhar;
  desenhar();
  return caixa;
}

// ============================================================
// 🗜️ CAIXA EXAMES — junta + comprime num PDF separado; também entra na qualificação
// ============================================================
function caixaExames() {
  const lista = h('ul');
  const total = h('div', { class: 'total' });
  const input = h('input', { type: 'file', multiple: true, accept: 'application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png' });
  const botao = h('button', { type: 'button', class: 'btn', title: 'Junta os exames num PDF separado, abaixo de 20 MB (limite do CELK)',
    onclick: (e) => comprimirESalvar(e.currentTarget, ultimoPaciente) }, '🗜️ Comprimir');
  const caixa = h('div', { class: 'conf-fonte exames' },
    h('div', { class: 'tit' }, 'Exames e anexos ', h('span', { class: 'opc' }, '(PDF separado)')),
    lista, total,
    h('div', { class: 'acoes-exames' }, h('label', { class: 'escolher' }, '📄 Escolher', input), botao));

  const adicionar = (arquivos) => {
    const novos = Array.from(arquivos || []);
    const ruins = novos.filter((a) => !tipoParaJuntar(a));
    if (ruins.length) toast('"' + ruins[0].name + '" não é PDF, JPG ou PNG.', 'Exames', 'aviso');
    selecaoExames = selecaoExames.concat(novos.filter((a) => tipoParaJuntar(a)));
    desenhar();
  };
  const desenhar = () => {
    lista.innerHTML = '';
    selecaoExames.forEach((a, i) => lista.appendChild(h('li', null,
      h('span', null, a.name, ' ', h('span', { class: 'tam' }, textoMB(a.size || 0))),
      h('button', { type: 'button', title: 'Tirar este arquivo', onclick: () => { selecaoExames.splice(i, 1); desenhar(); } }, '×'))));
    const soma = selecaoExames.reduce((s, a) => s + (a.size || 0), 0);
    total.textContent = selecaoExames.length
      ? selecaoExames.length + ' arquivo(s) · ' + textoMB(soma) + (soma > LIMITE_EXAMES_MB * 1048576 ? ' — vai precisar comprimir' : '')
      : 'Exames e formulários (ex.: Anexos I, II e III da bariátrica). A ordem de escolha é a ordem no PDF.';
    caixa.classList.toggle('tem', selecaoExames.length > 0);
  };
  input.addEventListener('change', () => { adicionar(input.files); input.value = ''; });
  caixa.addEventListener('dragover', (e) => { e.preventDefault(); caixa.classList.add('arrastando'); });
  caixa.addEventListener('dragleave', () => caixa.classList.remove('arrastando'));
  caixa.addEventListener('drop', (e) => { e.preventDefault(); caixa.classList.remove('arrastando'); adicionar(e.dataTransfer.files); });
  desenharExames = desenhar;
  desenhar();
  return caixa;
}

async function comprimirESalvar(botao, paciente) {
  if (!selecaoExames.length) {
    alerta('Falta algo', 'Escolha os arquivos dos exames na caixa "Exames".');
    return;
  }
  if (!paciente) {
    perguntarNome((nome) => comprimirESalvar(botao, nome), {
      textoBotao: '🗜️ Comprimir e baixar',
      previa: (nome) => nomePdfExames(nomeSobrenome(nome))
    });
    return;
  }
  try {
    const r = await comCarregando(botao, 'Preparando…', async () => {
      const progresso = (texto) => { botao.innerHTML = '<span class="spinner"></span>' + esc(texto); };
      const itens = await arquivosParaItens(selecaoExames);
      const mbAntes = selecaoExames.reduce((s, a) => s + (a.size || 0), 0) / 1048576;
      return comprimirExames(window.PDFLib, itens, {
        limiteMB: LIMITE_EXAMES_MB, mbAntes, aoProgredir: progresso,
        titulo: String(paciente).trim() ? String(paciente).trim() + ' — exames' : 'Exames'
      });
    });
    baixarPdf(r.bytes, nomePdfExames(nomeSobrenome(paciente)));
    const resumo = 'Antes: ' + textoMB(r.mbAntes, true) + ' → depois: ' + textoMB(r.mbDepois, true) + ' (' + r.paginas + ' página(s)).';
    if (r.coube) {
      toast(resumo + (r.nivel === 'original' ? ' Já cabia, não precisou comprimir.' : ' Qualidade: ' + r.nivel + '.'), '🗜️ Exames salvos');
    } else {
      alerta('Ficou acima de 20 MB',
        esc(resumo) + '<br><br>Mesmo na compressão mais forte o arquivo passou do limite do CELK. ' +
        'Salvei a versão mais leve, mas divida os exames em duas partes (ex.: metade em cada) e comprima de novo.');
    }
  } catch (e) {
    console.error(e);
    alerta('Não consegui comprimir', esc(e.message) + '<br><br>Se for PDF com senha, abra e salve sem senha antes.');
  }
}

/** Foto grande → JPEG menor (a IA lê bem até ~1600 px). Devolve base64. */
async function fotoParaBase64(arquivo) {
  try {
    const img = await createImageBitmap(arquivo);
    const maior = Math.max(img.width, img.height);
    const escala = Math.min(1, 1800 / maior);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * escala);
    canvas.height = Math.round(img.height * escala);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL('image/jpeg', 0.85);
    return { tipo: 'image/jpeg', base64: url.split(',')[1] };
  } catch (e) {
    return { tipo: tipoDoArquivo(arquivo), base64: await lerArquivoBase64(arquivo) };
  }
}

/** Arquivo (PDF ou foto) → { tipo, base64 } pronto para a IA. */
async function arquivoParaIA(a) {
  const tipo = tipoDoArquivo(a);
  return tipo === 'application/pdf' ? { tipo, base64: await lerArquivoBase64(a) } : fotoParaBase64(a);
}

function bytesParaBase64(bytes) {
  let bin = '';
  const passo = 0x8000;
  for (let i = 0; i < bytes.length; i += passo) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + passo));
  return btoa(bin);
}

// ============================================================
// COMPARAR
// ============================================================
async function comparar(botao) {
  const motivo = validarSelecao(selecao);
  if (motivo) { alerta('Falta algo', esc(motivo)); return; }
  areaResultado.innerHTML = '';

  try {
    await comCarregando(botao, 'Comparando com IA… (pode levar até 1 minuto)', async () => {
      const presentes = CONF_FONTES.filter((f) => selecao[f.chave].length);
      const partes = [];
      for (const f of presentes) {
        const lista = selecao[f.chave];
        for (let i = 0; i < lista.length; i++) {
          partes.push({ chave: f.chave, label: f.label, ordem: i + 1, total: lista.length, ...(await arquivoParaIA(lista[i])) });
        }
      }

      const r = await dados.chamarIA({
        funcao: 'CONFERENCIA',
        system: montarPromptConferencia(presentes, dados.sessao.unidade),
        maxTokens: CONF.MAX_TOKENS,
        content: montarConteudoIA(partes)
      });
      if (r.parou === 'max_tokens') throw new Error('A resposta da IA foi cortada por ficar longa demais. Tente de novo.');
      const resultado = normalizarResultado(dados.interpretarJsonIA(r.texto), presentes);
      const conf = { ...resultado, fontes: presentes.map((f) => f.chave) };

      // relatório em PDF → Storage
      const agora = new Date();
      const bytes = await gerarPdfConferencia(window.PDFLib, conf, await opcoesPdf(agora));
      const u = dados.sessao.unidade;
      let caminho = caminhoRelatorio(u.id, conf.paciente, agora);
      try {
        await dados.enviarArquivo('relatorios', caminho, bytes);
      } catch (e) {
        if (!e.jaExiste) throw e;
        caminho = caminhoRelatorio(u.id, conf.paciente, agora, true);
        await dados.enviarArquivo('relatorios', caminho, bytes);
      }

      // registro
      const linha = { paciente: conf.paciente, cns: conf.cns, fontes: conf.fontes, campos: conf.campos,
                      resumo: conf.resumo, relatorio_path: caminho };
      const salvo = await dados.registrarConferencia(linha);

      mostrarResultado({ ...linha, ...salvo }, bytes);
      ultimaConferencia = { id: salvo.id, paciente: conf.paciente };
      toast('Conferência concluída para ' + (conf.paciente || 'o paciente') + '.', '✅ Pronto');
    });
  } catch (e) {
    console.error(e);
    areaResultado.innerHTML = '';
    areaResultado.appendChild(h('div', { class: 'msg erro', style: { marginTop: '12px' } }, '❌ ' + e.message));
    return;
  }
  carregarHistorico();
}

/** Dados da unidade + logo do APAC digital para o PDF (sem brasão da prefeitura) */
async function opcoesPdf(emitidoEm) {
  const u = dados.sessao.unidade;
  const op = { unidade: { nome: u.nome, municipio: u.municipio, uf: u.uf }, emitidoEm };
  try {
    const r = await fetch('img/logo-relatorio.png');
    if (r.ok) op.marca = { bytes: new Uint8Array(await r.arrayBuffer()), tipo: 'image/png' };
  } catch (e) { /* sem logo */ }
  return op;
}

// ============================================================
// 🩺 QUALIFICAR PELO PROTOCOLO (laudo + exames × protocolo de regulação)
// ============================================================
async function qualificar(botao) {
  if (!selecaoLaudo.length) {
    alerta('Falta o laudo', 'Escolha o arquivo do <b>Laudo APAC</b> na caixa "Laudo APAC". Os exames são opcionais, mas sem eles só os dados do laudo são conferidos.');
    return;
  }
  areaQualificacao.innerHTML = '';
  try {
    await comCarregando(botao, 'Lendo o laudo…', async () => {
      const progresso = (texto) => { botao.innerHTML = '<span class="spinner"></span>' + esc(texto); };
      const b = await carregarProtocolos();
      const arquivos = await prepararArquivosQualif(progresso);

      // 1ª etapa: laudo → dados + trechos do protocolo
      progresso('Lendo o laudo e procurando no protocolo…');
      const conteudoLaudo = [];
      arquivos.laudo.forEach((p) => conteudoLaudo.push(...blocoArquivo(p)));
      conteudoLaudo.push({ type: 'text', text: 'Extraia os dados do laudo e escolha os trechos do protocolo conforme instruído.' });
      const r1 = await dados.chamarIA({
        funcao: 'QUALIF_LAUDO', system: montarPromptLaudo(b, dados.sessao.unidade),
        maxTokens: QUALIF.MAX_TOKENS_LAUDO, content: conteudoLaudo
      });
      const laudo = normalizarLaudo(dados.interpretarJsonIA(r1.texto), b);
      ultimaLeitura = { laudo, arquivos };

      if (!laudo.trechos.length) {
        progresso('Esperando você escolher o trecho…');
        const escolhidos = await escolherTrechos(b, laudo, []);
        if (!escolhidos) throw new Error('Qualificação cancelada: nenhum trecho do protocolo foi escolhido.');
        laudo.trechos = escolhidos;
      }
      await analisarESalvar(laudo, arquivos, progresso);
    });
  } catch (e) {
    console.error(e);
    areaQualificacao.innerHTML = '';
    areaQualificacao.appendChild(h('div', { class: 'msg erro', style: { marginTop: '12px' } }, '❌ ' + e.message));
    return;
  }
  carregarHistoricoQualif();
}

/** Laudo + exames em base64. Exames grandes são comprimidos só para a análise (o arquivo do usuário não muda). */
async function prepararArquivosQualif(progresso) {
  const somaLaudo = selecaoLaudo.reduce((s, a) => s + (a.size || 0), 0);
  const somaExames = selecaoExames.reduce((s, a) => s + (a.size || 0), 0);
  const laudo = [];
  for (let i = 0; i < selecaoLaudo.length; i++) {
    const a = selecaoLaudo[i];
    laudo.push({ ...(await arquivoParaIA(a)), titulo: 'LAUDO APAC' + (selecaoLaudo.length > 1 ? ' (arquivo ' + (i + 1) + ' de ' + selecaoLaudo.length + ')' : ''), nome: a.name });
  }
  const exames = [];
  if (selecaoExames.length) {
    if (somaExames > QUALIF.LIMITE_EXAMES_IA_MB * 1048576) {
      progresso('Comprimindo os exames para a análise…');
      const itens = await arquivosParaItens(selecaoExames);
      const r = await comprimirExames(window.PDFLib, itens, {
        limiteMB: QUALIF.LIMITE_EXAMES_IA_MB, mbAntes: somaExames / 1048576, aoProgredir: progresso, titulo: 'Exames'
      });
      if (!r.coube) throw new Error('Os exames somam ' + textoMB(somaExames) + ' e não couberam no limite da análise mesmo comprimidos. Qualifique com menos exames por vez.');
      exames.push({ tipo: 'application/pdf', base64: bytesParaBase64(r.bytes), titulo: 'EXAMES (todos juntos, ' + selecaoExames.length + ' arquivo(s))', nome: 'exames' });
    } else {
      for (let i = 0; i < selecaoExames.length; i++) {
        const a = selecaoExames[i];
        exames.push({ ...(await arquivoParaIA(a)), titulo: 'EXAME (arquivo ' + (i + 1) + ' de ' + selecaoExames.length + ': ' + a.name + ')', nome: a.name });
      }
    }
  }
  if (somaLaudo > QUALIF.LIMITE_MB * 1048576) throw new Error('O laudo passa de ' + QUALIF.LIMITE_MB + ' MB. Use um PDF menor.');
  return { laudo, exames, nomes: { laudo: selecaoLaudo.map((a) => a.name), exames: selecaoExames.map((a) => a.name) } };
}

/** 2ª etapa + PDF + registro + tela. */
async function analisarESalvar(laudo, arquivos, progresso) {
  const b = await carregarProtocolos();
  baseEmMemoria = b;
  const itensProtocolo = textosDosTrechos(b, laudo.trechos);
  progresso(arquivos.exames.length ? 'Conferindo laudo e exames com o protocolo… (pode levar até 1 minuto)' : 'Conferindo o laudo com o protocolo…');
  const conteudo = [];
  arquivos.laudo.forEach((p) => conteudo.push(...blocoArquivo(p)));
  arquivos.exames.forEach((p) => conteudo.push(...blocoArquivo(p)));
  if (!arquivos.exames.length) conteudo.push({ type: 'text', text: 'ATENÇÃO: nenhum exame foi anexado. Procure os resultados só no texto do laudo; o que não estiver lá fica "faltando".' });
  conteudo.push({ type: 'text', text: 'Monte o check-list conforme instruído.' });
  const r2 = await dados.chamarIA({
    funcao: 'QUALIFICACAO', system: montarPromptAnalise(laudo, itensProtocolo),
    maxTokens: QUALIF.MAX_TOKENS_ANALISE, content: conteudo
  });
  if (r2.parou === 'max_tokens') throw new Error('A resposta da IA foi cortada por ficar longa demais. Tente de novo.');
  const analise = normalizarAnalise(dados.interpretarJsonIA(r2.texto), laudo.trechos);

  progresso('Gerando o relatório…');
  const paciente = laudo.paciente || (ultimaConferencia && ultimaConferencia.paciente) || '';
  const { trechos, ...laudoSemTrechos } = laudo;
  const q = {
    conferencia_id: ultimaConferencia ? ultimaConferencia.id : null,
    paciente, cns: laudo.cns, procedimento: laudo.procedimento, codigo: laudo.codigo, cid: laudo.cid,
    laudo: laudoSemTrechos,
    protocolo: trechos.map((t) => ({ ...resumoTrecho(t), motivo: t.motivo || '' })),
    itens: analise.itens, situacao: analise.situacao, resumo: analise.resumo,
    extras: { pendencias_paciente: analise.pendencias_paciente, exames_sem_uso: analise.exames_sem_uso, arquivos_ilegiveis: analise.arquivos_ilegiveis },
    arquivos: arquivos.nomes
  };
  const agora = new Date();
  const bytes = await gerarPdfQualificacao(window.PDFLib, q, await opcoesPdf(agora));
  const u = dados.sessao.unidade;
  let caminho = caminhoQualificacao(u.id, paciente, agora);
  try {
    await dados.enviarArquivo('relatorios', caminho, bytes);
  } catch (e) {
    if (!e.jaExiste) throw e;
    caminho = caminhoQualificacao(u.id, paciente, agora, true);
    await dados.enviarArquivo('relatorios', caminho, bytes);
  }
  q.relatorio_path = caminho;
  const salvo = await dados.registrarQualificacao(q);
  if (!ultimoPaciente && paciente) ultimoPaciente = paciente;   // dá nome ao PDF dos exames
  mostrarQualificacao({ ...q, ...salvo }, bytes, true);
  toast((analise.situacao === 'pronto' ? 'Pronto para enviar' : 'Processo com pendências') + ' — ' + (paciente || 'paciente') + '.', '🩺 Qualificação concluída');
}

/** Refaz só a 2ª etapa com outros trechos (o laudo já foi lido). */
async function trocarTrechoERefazer(botao) {
  if (!ultimaLeitura) {
    alerta('Escolha os arquivos de novo', 'Os arquivos desta qualificação não estão mais na tela. Escolha o laudo e os exames e clique em "Qualificar pelo protocolo".');
    return;
  }
  const b = await carregarProtocolos();
  const escolhidos = await escolherTrechos(b, ultimaLeitura.laudo, ultimaLeitura.laudo.trechos);
  if (!escolhidos) return;
  ultimaLeitura.laudo.trechos = escolhidos;
  try {
    await comCarregando(botao, 'Refazendo…', async () => {
      const progresso = (texto) => { botao.innerHTML = '<span class="spinner"></span>' + esc(texto); };
      await analisarESalvar(ultimaLeitura.laudo, ultimaLeitura.arquivos, progresso);
    });
    carregarHistoricoQualif();
  } catch (e) {
    console.error(e);
    alerta('Não consegui refazer', esc(e.message));
  }
}

/**
 * Janela para conferir/trocar os trechos do protocolo. Devolve a lista escolhida
 * (no formato resumoTrecho + motivo) ou null se cancelar.
 */
function escolherTrechos(b, laudo, atuais) {
  return new Promise((resolver) => {
    let escolhidos = (atuais || []).map((t) => ({ ...t }));
    const listaEsc = h('ul', { class: 'qualif-trechos' });
    const resultados = h('div', { class: 'qualif-busca-res' });
    const sugestao = [laudo.especialidade, laudo.cid_descricao].filter(Boolean).join(' ');
    const campo = h('input', { type: 'search', class: 'conf-busca', style: { maxWidth: '100%' },
      placeholder: 'Buscar no protocolo (ex.: tireoide, ortopedia, ultrassom)…', value: sugestao });
    let resolvido = false;
    const fim = (v) => { if (!resolvido) { resolvido = true; resolver(v); } };

    const desenharEsc = () => {
      listaEsc.innerHTML = '';
      if (!escolhidos.length) listaEsc.appendChild(h('li', { class: 'mudo' }, 'Nenhum trecho escolhido ainda.'));
      escolhidos.forEach((t, i) => listaEsc.appendChild(h('li', { style: { display: 'flex', gap: '8px', alignItems: 'center' } },
        h('span', { style: { flex: '1' } }, h('b', null, t.titulo), ' — ', t.especialidade, h('span', { class: 'mudo' }, ' · ' + nomeFonte(t.fonte) + (t.pagina ? ', p. ' + t.pagina : ''))),
        h('button', { type: 'button', class: 'btn pequeno', onclick: () => { escolhidos.splice(i, 1); desenharEsc(); desenharRes(); } }, 'Tirar'))));
    };
    const desenharRes = () => {
      resultados.innerHTML = '';
      const achados = buscarTrechos(b, campo.value);
      if (!achados.length) { resultados.appendChild(h('div', { class: 'mudo' }, campo.value.trim() ? 'Nada encontrado.' : 'Digite para buscar.')); return; }
      achados.forEach((i) => {
        const ja = escolhidos.some((t) => Number(t.id) === Number(i.id));
        resultados.appendChild(h('div', null,
          h('span', null, h('b', null, i.titulo), ' — ', i.especialidade, h('span', { class: 'mudo' }, ' · ' + nomeFonte(i.fonte) + (i.pagina ? ', p. ' + i.pagina : ''))),
          h('button', { type: 'button', class: 'btn pequeno', disabled: ja || escolhidos.length >= QUALIF.MAX_TRECHOS,
            onclick: () => { escolhidos.push({ ...resumoTrecho(i), motivo: 'escolhido à mão' }); desenharEsc(); desenharRes(); } }, ja ? 'Escolhido' : '+ Usar')));
      });
    };
    campo.addEventListener('input', atrasar(desenharRes, 250));
    desenharEsc();
    desenharRes();

    modal({
      titulo: '📚 Trechos do protocolo para este pedido',
      largura: 820,
      aoFechar: () => fim(null),
      conteudo: h('div', null,
        h('p', { style: { marginTop: '0' } }, 'Pedido: ', h('b', null, laudo.procedimento || '—'),
          laudo.cid ? ' · CID ' + laudo.cid + (laudo.cid_descricao ? ' (' + laudo.cid_descricao + ')' : '') : ''),
        h('p', { class: 'pequeno mudo' }, 'Até ' + QUALIF.MAX_TRECHOS + ' trechos. Prefira o protocolo de Nova Mutum; use o do Estado quando o municipal não trouxer o assunto.'),
        listaEsc, campo, resultados),
      botoes: [
        { texto: '✅ Usar estes trechos', classe: 'principal', acao: (fechar) => {
          if (!escolhidos.length) { toast('Escolha pelo menos um trecho.', 'Protocolo', 'aviso'); return; }
          const lista = escolhidos;
          fim(lista);
          fechar();
        } },
        { texto: 'Cancelar', acao: (fechar) => { fim(null); fechar(); } }
      ]
    });
  });
}

// ============================================================
// RESULTADO DA QUALIFICAÇÃO
// ============================================================
function contadoresQualif(itens) {
  const n = contarItens(itens);
  return h('div', { class: 'conf-contadores' },
    h('span', { class: 'badge ok' }, '✅ Presentes: ' + n.ok),
    h('span', { class: 'badge div' }, '❌ Faltando: ' + n.faltando),
    h('span', { class: 'badge atencao' }, '⚠️ Atenção: ' + n.atencao),
    h('span', { class: 'badge nc' }, 'Total: ' + n.total));
}

function blocoDadosLaudo(q) {
  const l = q.laudo || {};
  const linha = (rot, val) => (val ? h('div', null, rot + ': ', h('b', null, val)) : null);
  return h('div', { class: 'qualif-dados' },
    linha('Procedimento', (q.codigo ? formatarCodigoSigtap(q.codigo) + ' — ' : '') + (q.procedimento || '')),
    linha('CID', (q.cid || '') + (l.cid_descricao ? ' — ' + l.cid_descricao : '')),
    linha('Especialidade', l.especialidade),
    linha('Solicitante', (l.solicitante || '') + (l.solicitante_categoria ? ' (' + l.solicitante_categoria + ')' : '')),
    linha('Risco', l.risco),
    linha('Justificativa', l.justificativa));
}

function blocoTrechos(q) {
  const b = baseCarregadaSemEsperar();
  const porId = new Map(((b && b.itens) || []).map((i) => [Number(i.id), i]));
  return h('ul', { class: 'qualif-trechos' }, ...(q.protocolo || []).map((t) => {
    const item = porId.get(Number(t.id));
    return h('li', null, h('details', null,
      h('summary', null, h('b', null, '[' + t.id + '] ' + t.titulo), ' — ', t.especialidade,
        h('span', { class: 'mudo' }, ' · ' + nomeFonte(t.fonte) + (t.pagina ? ', página ' + t.pagina : '') + (t.motivo ? ' · ' + t.motivo : ''))),
      item ? h('pre', null, item.texto) : h('div', { class: 'pequeno mudo' }, 'Abra a tela Regulação para ver o texto completo.')));
  }));
}

let baseEmMemoria = null;
function baseCarregadaSemEsperar() {
  if (!baseEmMemoria) carregarProtocolos().then((b) => { baseEmMemoria = b; }).catch(() => {});
  return baseEmMemoria;
}

function tabelaItens(q) {
  const corpo = h('tbody');
  (q.itens || []).forEach((c) => {
    const st = normalizarStatusItem(c.status);
    corpo.appendChild(h('tr', { class: st === 'ok' ? '' : st },
      h('td', { style: { whiteSpace: 'nowrap' } }, ROTULO_TIPO[c.tipo] || c.tipo),
      h('td', null, h('b', null, c.item)),
      h('td', null, st === 'faltando' ? h('span', { class: 'mudo' }, 'Não encontrado') :
        [c.evidencia || '', c.encontrado_em ? h('span', { class: 'mudo' }, ' (' + c.encontrado_em + ')') : ''].filter(Boolean)),
      h('td', { style: { whiteSpace: 'nowrap' } }, c.trecho_id ? '[' + c.trecho_id + ']' : '—'),
      h('td', { style: { whiteSpace: 'nowrap' } }, ROTULO_ITEM[st])));
  });
  return h('div', { class: 'tabela-rolagem' }, h('table', { class: 'tabela qualif-tabela' },
    h('thead', null, h('tr', null, h('th', null, 'Tipo'), h('th', null, 'Item exigido'), h('th', null, 'O que foi encontrado'),
      h('th', null, 'Trecho'), h('th', null, 'Status'))),
    corpo));
}

function nomeRelatorioQualif(q) {
  return q.relatorio_path ? q.relatorio_path.split('/').pop()
    : caminhoQualificacao('x', q.paciente, q.criado_em ? new Date(q.criado_em) : new Date()).split('/').pop();
}

function conteudoQualificacao(q, bytes, naTela) {
  const ex = q.extras || {};
  const pronto = q.situacao === 'pronto';
  const copiar = async () => {
    try { await navigator.clipboard.writeText(ex.pendencias_paciente); toast('Cole no WhatsApp ou no recado do paciente.', '📋 Texto copiado', 'ok', 3); }
    catch (e) { alerta('Não copiou', 'O navegador não deixou copiar. Selecione o texto e copie à mão.'); }
  };
  return h('div', null,
    h('div', { class: 'msg ' + (pronto ? 'ok' : 'erro') },
      h('b', null, pronto ? '✅ Pronto para enviar' : '❌ Pendente'), ' — ', h('b', null, q.paciente || 'Paciente'), q.cns ? ' · CNS ' + q.cns : '',
      q.resumo ? h('div', { style: { marginTop: '4px' } }, q.resumo) : null),
    ex.pendencias_paciente ? h('div', { class: 'msg aviso', style: { display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' } },
      h('span', { style: { flex: '1', minWidth: '220px' } }, '🗒️ ', h('b', null, 'Para o paciente: '), ex.pendencias_paciente),
      h('button', { type: 'button', class: 'btn', onclick: copiar }, '📋 Copiar')) : null,
    blocoDadosLaudo(q),
    h('div', { style: { fontWeight: '700', color: 'var(--primaria)', marginTop: '6px' } }, '📚 Trechos do protocolo usados'),
    blocoTrechos(q),
    contadoresQualif(q.itens),
    naTela ? h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' } },
      h('button', { type: 'button', class: 'btn principal',
        onclick: () => abrirPdfGuardado(() => dados.linkTemporario('relatorios', q.relatorio_path, 600), bytes) }, '🖨️ Abrir relatório em PDF'),
      bytes ? h('button', { type: 'button', class: 'btn', onclick: () => baixarPdf(bytes, nomeRelatorioQualif(q)) }, '⬇️ Baixar PDF') : null,
      h('button', { type: 'button', class: 'btn', title: 'Escolher outro trecho do protocolo e conferir de novo (o laudo não é lido de novo)',
        onclick: (e) => trocarTrechoERefazer(e.currentTarget) }, '🔁 Trocar trecho e refazer')) : null,
    tabelaItens(q),
    (ex.exames_sem_uso || []).length ? h('p', { class: 'pequeno mudo' }, 'Exames anexados que o protocolo não pede: ' + ex.exames_sem_uso.join('; ') + '.') : null,
    (ex.arquivos_ilegiveis || []).length ? h('p', { class: 'pequeno', style: { color: 'var(--vermelho)' } }, '⚠️ Não deu para ler: ' + ex.arquivos_ilegiveis.join('; ') + '.') : null,
    h('p', { class: 'pequeno mudo' }, 'A IA aponta, mas quem decide é você: abra o trecho do protocolo (clique no título) para conferir cada item.'));
}

function mostrarQualificacao(q, bytes) {
  baseCarregadaSemEsperar();
  areaQualificacao.innerHTML = '';
  areaQualificacao.append(
    h('hr', { class: 'divisor' }),
    h('h3', { style: { margin: '0 0 8px', color: 'var(--primaria)' } }, '🩺 Qualificação pelo protocolo'),
    conteudoQualificacao(q, bytes, true));
}

// ============================================================
// 📎 JUNTAR EM PDF ÚNICO (sem IA, feito no navegador)
// Só os documentos (o relatório, o laudo e os exames NÃO entram), nesta ordem:
// 1º espelho SUS · 2º espelho CELK · 3º documento · 4º comprovante de endereço
// ============================================================
async function juntarDocumentos(botao, paciente) {
  const arquivos = CONF_FONTES.flatMap((f) => selecao[f.chave]);
  if (!arquivos.length) {
    alerta('Falta algo', 'Escolha os arquivos nas caixas acima (SUS, CELK, documento, comprovante de endereço).');
    return;
  }
  if (!paciente) { perguntarNome((nome) => juntarDocumentos(botao, nome)); return; }
  try {
    await comCarregando(botao, 'Juntando…', async () => {
      const itens = await arquivosParaItens(arquivos);
      const bytes = await juntarPdfs(window.PDFLib, itens, { titulo: paciente + ' — espelhos + documentos + residência' });
      baixarPdf(bytes, nomePdfUnico(paciente));
      toast(itens.length + ' arquivo(s) juntados: SUS → CELK → documento → comprovante.', '📎 Pronto');
    });
  } catch (e) {
    alerta('Não consegui juntar', esc(e.message));
  }
}

/**
 * Sem comparação ainda: pergunta o nome do paciente para dar nome ao arquivo.
 * aoConfirmar(nome) segue com o trabalho; op = { textoBotao, previa(nome) }.
 */
function perguntarNome(aoConfirmar, op = {}) {
  const campo = h('input', { placeholder: 'ex.: Bianca Almeida', style: { width: '100%' } });
  const previa = h('div', { class: 'pequeno mudo', style: { marginTop: '6px' } });
  const nomeArquivo = op.previa || ((nome) => nomePdfUnico(nome));
  const atualizar = () => { previa.textContent = 'Arquivo: ' + nomeArquivo(campo.value || ''); };
  campo.addEventListener('input', atualizar);
  atualizar();
  const seguir = (fechar) => {
    const nome = String(campo.value || '').trim();
    fechar();
    aoConfirmar(nome || ' ');
  };
  const m = modal({
    titulo: '📎 Nome do paciente',
    conteudo: h('div', null,
      h('p', { style: { marginTop: '0' } }, 'Digite o nome e o sobrenome do paciente para dar nome ao arquivo (pode deixar em branco).'),
      campo, previa),
    botoes: [
      { texto: op.textoBotao || '📎 Juntar e baixar', classe: 'principal', acao: seguir },
      { texto: 'Cancelar' }
    ]
  });
  campo.addEventListener('keydown', (e) => { if (e.key === 'Enter') seguir(m.fechar); });
}

// ============================================================
// RESULTADO NA TELA (conferência de espelhos)
// ============================================================
function contadores(campos) {
  const n = contarStatus(campos);
  return h('div', { class: 'conf-contadores' },
    h('span', { class: 'badge ok' }, '✅ Conformes: ' + n.ok),
    h('span', { class: 'badge div' }, '❌ Divergentes: ' + n.divergente),
    h('span', { class: 'badge atencao' }, '⚠️ Atenção: ' + n.atencao),
    h('span', { class: 'badge nc' }, 'Total: ' + n.total));
}

function tabelaCampos(conf) {
  const fontes = fontesDaConferencia(conf);
  const corpo = h('tbody');
  (conf.campos || []).forEach((c) => {
    const st = normalizarStatus(c.status);
    const classe = st === 'divergente' ? 'div' : (st === 'atencao' ? 'atencao' : '');
    corpo.appendChild(h('tr', { class: classe },
      h('td', null, h('b', null, c.campo)),
      ...fontes.map((f) => c[f.chave] ? h('td', null, c[f.chave]) : h('td', { class: 'vazio-celula' }, '—')),
      h('td', { style: { whiteSpace: 'nowrap' } }, ROTULO_STATUS[st])));
    if (c.observacao) {
      corpo.appendChild(h('tr', { class: classe + ' obs' },
        h('td', { colspan: String(fontes.length + 2) }, 'Obs.: ' + c.observacao)));
    }
  });
  return h('div', { class: 'tabela-rolagem' }, h('table', { class: 'tabela conf-tabela' },
    h('thead', null, h('tr', null, h('th', null, 'Campo'), ...fontes.map((f) => h('th', null, f.curto)), h('th', null, 'Status'))),
    corpo));
}

function mostrarResultado(conf, bytes) {
  ultimoPaciente = conf.paciente || '';
  areaResultado.innerHTML = '';
  const n = contarStatus(conf.campos);
  const tipoMsg = n.divergente ? 'erro' : (n.atencao ? 'aviso' : 'ok');
  areaResultado.append(
    h('hr', { class: 'divisor' }),
    h('div', { class: 'msg ' + tipoMsg },
      h('b', null, conf.paciente || 'Paciente'), conf.cns ? ' · CNS ' + conf.cns : '',
      conf.resumo ? h('div', { style: { marginTop: '4px' } }, conf.resumo) : null),
    contadores(conf.campos),
    h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' } },
      h('button', { type: 'button', class: 'btn principal',
        onclick: () => abrirPdfGuardado(() => dados.linkTemporario('relatorios', conf.relatorio_path, 600), bytes) }, '🖨️ Abrir relatório em PDF'),
      h('button', { type: 'button', class: 'btn', onclick: () => baixarPdf(bytes, nomeRelatorio(conf)) }, '⬇️ Baixar PDF'),
      h('button', { type: 'button', class: 'btn', title: 'SUS → CELK → documento → comprovante, num PDF só (sem o relatório)',
        onclick: (e) => juntarDocumentos(e.currentTarget, conf.paciente) }, '📎 Juntar documentos em PDF único'),
      h('button', { type: 'button', class: 'btn', onclick: limparSelecao }, '➕ Nova conferência')),
    avisoDeclaracao(conf),
    tabelaCampos(conf));
}

/**
 * 📝 Nome ou nome da mãe divergente → atalho para a Declaração de ciência
 * já preenchida. aoAbrir: fecha a janela, quando vem do histórico.
 */
function avisoDeclaracao(conf, aoAbrir) {
  const s = sugestaoDaConferencia(conf);
  if (!s) return null;
  const dois = (s.divs || []).length > 1;
  const qual = dois ? 'O nome do paciente e o nome da mãe não conferem' : (s.tipo === 'mae' ? 'O nome da mãe não confere' : 'O nome do paciente não confere');
  return h('div', { class: 'msg aviso', style: { display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' } },
    h('span', { style: { flex: '1', minWidth: '220px' } }, '📝 ', h('b', null, qual + ' entre os documentos.'),
      ' Se o paciente precisar regularizar, gere a declaração de ciência já preenchida.'),
    h('button', { type: 'button', class: 'btn principal', onclick: () => {
      guardarPreenchimento(s);
      if (aoAbrir) aoAbrir();
      location.hash = '#/declaracao';
    } }, '📝 Declaração de ciência'));
}

/** Nome do arquivo do relatório: 2026-10-07_NOME_DO_PACIENTE.pdf */
function nomeRelatorio(c) {
  return c.relatorio_path ? c.relatorio_path.split('/').pop() : caminhoRelatorio('x', c.paciente, c.criado_em ? new Date(c.criado_em) : new Date()).split('/').pop();
}

// ============================================================
// HISTÓRICO — CONFERÊNCIAS
// ============================================================
async function carregarHistorico() {
  if (!areaHistorico) return;
  areaHistorico.innerHTML = '<div class="carregando"><span class="spinner"></span>Carregando…</div>';
  try {
    desenharHistorico(await dados.listarConferencias(campoBusca && campoBusca.value));
  } catch (e) {
    areaHistorico.innerHTML = '';
    areaHistorico.appendChild(h('div', { class: 'msg erro' }, '❌ ' + e.message));
  }
}

function desenharHistorico(lista) {
  areaHistorico.innerHTML = '';
  if (!lista.length) {
    areaHistorico.appendChild(h('p', { class: 'mudo' }, 'Nenhuma conferência encontrada.'));
    return;
  }
  const corpo = h('tbody');
  lista.forEach((c) => {
    const n = contarStatus(c.campos);
    corpo.appendChild(h('tr', null,
      h('td', { style: { whiteSpace: 'nowrap' } }, dataHoraBR(c.criado_em)),
      h('td', null, h('b', null, c.paciente || '—'), c.cns ? h('div', { class: 'pequeno mudo' }, 'CNS ' + c.cns) : null),
      h('td', null, fontesDaConferencia(c).map((f) => f.curto).join(' · ')),
      h('td', { style: { whiteSpace: 'nowrap' } },
        n.divergente ? h('span', { class: 'badge div', style: { marginRight: '4px' } }, '❌ ' + n.divergente) : null,
        n.atencao ? h('span', { class: 'badge atencao', style: { marginRight: '4px' } }, '⚠️ ' + n.atencao) : null,
        h('span', { class: 'badge ok' }, '✅ ' + n.ok)),
      h('td', { style: { whiteSpace: 'nowrap' } },
        h('button', { type: 'button', class: 'btn pequeno', title: 'Ver os campos', onclick: () => verConferencia(c) }, '👁️ Ver'), ' ',
        h('button', { type: 'button', class: 'btn pequeno', title: 'Abrir o relatório em PDF',
          onclick: (e) => abrirRelatorio(c, e.currentTarget) }, '🖨️ PDF'))));
  });
  areaHistorico.appendChild(h('div', { class: 'tabela-rolagem' }, h('table', { class: 'tabela' },
    h('thead', null, h('tr', null, h('th', null, 'Data'), h('th', null, 'Paciente'), h('th', null, 'Documentos'),
      h('th', null, 'Resultado'), h('th', null, ''))),
    corpo)));
  if (lista.length >= 100) areaHistorico.appendChild(h('p', { class: 'pequeno mudo' }, 'Mostrando as 100 mais recentes. Use a busca para achar as antigas.'));
}

function verConferencia(c) {
  const janela = modal({
    titulo: '🧾 ' + (c.paciente || 'Conferência') + ' · ' + dataHoraBR(c.criado_em),
    largura: 1000,
    conteudo: h('div', null,
      c.cns ? h('p', { style: { marginTop: '0' } }, 'CNS: ', h('b', null, c.cns)) : null,
      c.resumo ? h('div', { class: 'msg info' }, c.resumo) : null,
      contadores(c.campos),
      avisoDeclaracao(c, () => janela.fechar()),
      tabelaCampos(c)),
    botoes: [
      { texto: '🖨️ Abrir relatório em PDF', classe: 'principal', acao: () => abrirRelatorio(c) },
      { texto: 'Fechar' }
    ]
  });
}

/** Abre o PDF guardado; as antigas (importadas da planilha) têm o PDF refeito na hora. */
async function abrirRelatorio(c, botao) {
  const tarefa = async () => {
    if (c.relatorio_path) {
      await abrirPdfGuardado(() => dados.linkTemporario('relatorios', c.relatorio_path, 600), null);
      return;
    }
    // antiga (importada da planilha): refaz o PDF na hora (a aba abre já no clique)
    const importada = /^Importada da planilha/.test(c.resumo || '');
    const conf = { ...c, resumo: importada ? '' : c.resumo };
    await abrirPdfGuardado(async () => {
      const bytes = await gerarPdfConferencia(window.PDFLib, conf, await opcoesPdf(c.criado_em));
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      setTimeout(() => URL.revokeObjectURL(url), 10 * 60 * 1000);
      return url;
    }, null);
  };
  try {
    if (botao) await comCarregando(botao, 'Abrindo…', tarefa);
    else await tarefa();
  } catch (e) {
    alerta('Não abriu', esc(e.message));
  }
}

// ============================================================
// HISTÓRICO — QUALIFICAÇÕES
// ============================================================
async function carregarHistoricoQualif() {
  if (!areaHistQualif) return;
  areaHistQualif.innerHTML = '<div class="carregando"><span class="spinner"></span>Carregando…</div>';
  try {
    desenharHistoricoQualif(await dados.listarQualificacoes(campoBuscaQualif && campoBuscaQualif.value));
  } catch (e) {
    areaHistQualif.innerHTML = '';
    areaHistQualif.appendChild(h('div', { class: 'msg erro' }, '❌ ' + e.message));
  }
}

function desenharHistoricoQualif(lista) {
  areaHistQualif.innerHTML = '';
  if (!lista.length) {
    areaHistQualif.appendChild(h('p', { class: 'mudo' }, 'Nenhuma qualificação ainda.'));
    return;
  }
  const corpo = h('tbody');
  lista.forEach((q) => {
    const n = contarItens(q.itens);
    corpo.appendChild(h('tr', null,
      h('td', { style: { whiteSpace: 'nowrap' } }, dataHoraBR(q.criado_em)),
      h('td', null, h('b', null, q.paciente || '—'), q.cns ? h('div', { class: 'pequeno mudo' }, 'CNS ' + q.cns) : null),
      h('td', null, q.procedimento || '—', q.cid ? h('div', { class: 'pequeno mudo' }, 'CID ' + q.cid) : null),
      h('td', { style: { whiteSpace: 'nowrap' } },
        q.situacao === 'pronto' ? h('span', { class: 'badge ok' }, '✅ Pronto')
          : h('span', null,
            n.faltando ? h('span', { class: 'badge div', style: { marginRight: '4px' } }, '❌ ' + n.faltando) : null,
            n.atencao ? h('span', { class: 'badge atencao' }, '⚠️ ' + n.atencao) : null)),
      h('td', { style: { whiteSpace: 'nowrap' } },
        h('button', { type: 'button', class: 'btn pequeno', title: 'Ver o check-list', onclick: () => verQualificacao(q) }, '👁️ Ver'), ' ',
        h('button', { type: 'button', class: 'btn pequeno', title: 'Abrir o relatório em PDF',
          onclick: (e) => abrirRelatorioQualif(q, e.currentTarget) }, '🖨️ PDF'))));
  });
  areaHistQualif.appendChild(h('div', { class: 'tabela-rolagem' }, h('table', { class: 'tabela' },
    h('thead', null, h('tr', null, h('th', null, 'Data'), h('th', null, 'Paciente'), h('th', null, 'Procedimento'),
      h('th', null, 'Situação'), h('th', null, ''))),
    corpo)));
  if (lista.length >= 100) areaHistQualif.appendChild(h('p', { class: 'pequeno mudo' }, 'Mostrando as 100 mais recentes. Use a busca para achar as antigas.'));
}

async function verQualificacao(q) {
  try { baseEmMemoria = await carregarProtocolos(); } catch (e) { /* abre sem o texto do protocolo */ }
  modal({
    titulo: '🩺 ' + (q.paciente || 'Qualificação') + ' · ' + dataHoraBR(q.criado_em),
    largura: 1000,
    conteudo: conteudoQualificacao(q, null, false),
    botoes: [
      { texto: '🖨️ Abrir relatório em PDF', classe: 'principal', acao: () => abrirRelatorioQualif(q) },
      { texto: 'Fechar' }
    ]
  });
}

async function abrirRelatorioQualif(q, botao) {
  const tarefa = async () => {
    await abrirPdfGuardado(async () => {
      if (q.relatorio_path) return dados.linkTemporario('relatorios', q.relatorio_path, 600);
      const bytes = await gerarPdfQualificacao(window.PDFLib, q, await opcoesPdf(q.criado_em));
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      setTimeout(() => URL.revokeObjectURL(url), 10 * 60 * 1000);
      return url;
    }, null);
  };
  try {
    if (botao) await comCarregando(botao, 'Abrindo…', tarefa);
    else await tarefa();
  } catch (e) {
    alerta('Não abriu', esc(e.message));
  }
}

export function desmontar() {
  desenharExames = null;
  desenharLaudo = null;
  areaResultado = null;
  areaQualificacao = null;
  areaHistorico = null;
  areaHistQualif = null;
}
