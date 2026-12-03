/**
 * ELETRONEUROMIOGRAFIA — formulário do Estado preenchido por completo:
 * identificação (as mesmas posições de formularios-sms.js), parte clínica
 * (A, B1, B2), segmentos marcados, data da solicitação e, no verso, o
 * desenho feito na tela sobre o mapa do corpo.
 *
 * O texto clínico vai em cima das linhas do próprio papel. Se não couber,
 * a letra diminui (até 7,5) e, no último caso, entra uma linha a mais no
 * meio de cada pauta — a tela avisa antes, para o profissional resumir.
 *
 * Posições em pontos, origem no canto SUPERIOR esquerdo (y = linha de base).
 * Tudo no navegador, sem IA. Usado por telas/enmg.js.
 */
import { FORMULARIOS, valoresDoFormulario, escrever, textoSeguro } from './formularios-sms.js';

export const ARQUIVO_MODELO = 'formulario-eletroneuromiografia.pdf';

const X_TEXTO = 46;
const LARGURA_TEXTO = 474;
const TAM_TEXTO = 9.5;
const TAM_MINIMO = 7.5;

/** Linhas de base de cada bloco (medidas no PDF: as pautas ficam ~2 pt abaixo). */
export const BLOCOS = {
  clinicos: { rotulo: 'A – Dados clínicos', linhas: [309.5, 326.5, 342] },
  motor: { rotulo: '1. Déficit motor', linhas: [400.5, 415.5, 430.5, 443] },
  sensitivo: { rotulo: '2. Déficit sensitivo', linhas: [483, 498, 513, 527] }
};

/** Centro de cada quadradinho dos segmentos. */
export const SEGMENTOS = {
  MSD: { x: 52.5, y: 568 },
  MSE: { x: 138, y: 568 },
  MID: { x: 218.5, y: 568 },
  MIE: { x: 285, y: 568 },
  OUTROS: { x: 361.5, y: 568 }
};
const OUTROS_TEXTO = { x: 412, y: 566, max: 116 };
const DATA_SOLIC = { dia: { x: 445, y: 630 }, mes: { x: 472, y: 630 }, ano: { x: 503, y: 630 } };

/** Quebra o texto em linhas que cabem na largura (respeita os "Enter" digitados). */
export function quebrarLinhas(texto, fonte, tam, largura = LARGURA_TEXTO) {
  const saida = [];
  String(texto || '').replace(/\r/g, '').split('\n').forEach((paragrafo) => {
    const palavras = paragrafo.trim().split(/\s+/).filter(Boolean);
    if (!palavras.length) return;
    let linha = '';
    palavras.forEach((p) => {
      const tentativa = linha ? linha + ' ' + p : p;
      if (fonte.widthOfTextAtSize(tentativa, tam) <= largura) { linha = tentativa; return; }
      if (linha) saida.push(linha);
      // palavra maior que a linha inteira: corta
      let resto = p;
      while (fonte.widthOfTextAtSize(resto, tam) > largura) {
        let n = resto.length - 1;
        while (n > 1 && fonte.widthOfTextAtSize(resto.slice(0, n), tam) > largura) n--;
        saida.push(resto.slice(0, n));
        resto = resto.slice(n);
      }
      linha = resto;
    });
    if (linha) saida.push(linha);
  });
  return saida;
}

/**
 * Decide como o texto de um bloco vai para o papel.
 * → { tam, linhas: [{ texto, y }], cabe, sobra }  (sobra = linhas que ficaram de fora)
 */
export function arrumarBloco(texto, fonte, chave) {
  const pautas = BLOCOS[chave].linhas;
  if (!String(texto || '').trim()) return { tam: TAM_TEXTO, linhas: [], cabe: true, sobra: 0, apertado: false };
  // 1) em cima das pautas, diminuindo a letra se precisar
  for (let tam = TAM_TEXTO; tam >= TAM_MINIMO; tam -= 0.5) {
    const l = quebrarLinhas(texto, fonte, tam);
    if (l.length <= pautas.length) {
      return { tam, linhas: l.map((t, i) => ({ texto: t, y: pautas[i] })), cabe: true, sobra: 0, apertado: false };
    }
  }
  // 2) último caso: duas linhas por pauta (letra pequena)
  const tam = 6.8;
  const posicoes = [];
  pautas.forEach((y, i) => {
    const anterior = i === 0 ? y - 15 : pautas[i - 1];
    posicoes.push(y - (y - anterior) / 2, y);
  });
  const l = quebrarLinhas(texto, fonte, tam);
  return {
    tam,
    linhas: l.slice(0, posicoes.length).map((t, i) => ({ texto: t, y: posicoes[i] })),
    cabe: l.length <= posicoes.length,
    sobra: Math.max(0, l.length - posicoes.length),
    apertado: true
  };
}

/**
 * Monta o PDF.
 * d = dados do paciente (os mesmos de valoresDoFormulario) +
 *     { clinicos, motor, sensitivo, segmentos: ['MSD',…], outros, data_solic (dd/mm/aaaa) }
 * mapaPng = Uint8Array/ArrayBuffer de um PNG transparente do tamanho da página 2 (ou null)
 * modelo  = ArrayBuffer do PDF em branco
 */
export async function gerarEnmg(d, mapaPng, modelo) {
  const PDFLib = window.PDFLib;
  const doc = await PDFLib.PDFDocument.load(modelo, { ignoreEncryption: true });
  const fonte = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
  const negrito = await doc.embedFont(PDFLib.StandardFonts.HelveticaBold);
  const [frente, verso] = doc.getPages();
  const alt = frente.getHeight();
  const cor = PDFLib.rgb(0, 0, 0.45);

  // identificação (mesmas posições do "Formulários pré-preenchidos")
  const f = FORMULARIOS.find((x) => x.chave === 'enmg');
  const v = valoresDoFormulario(d);
  Object.entries(f.campos).forEach(([campo, pos]) => escrever(frente, fonte, textoSeguro(v[campo], fonte), pos, f.tam));

  // parte clínica
  Object.keys(BLOCOS).forEach((chave) => {
    const r = arrumarBloco(textoSeguro(d[chave], fonte), fonte, chave);
    r.linhas.forEach((l) => frente.drawText(l.texto, { x: X_TEXTO, y: alt - l.y, size: r.tam, font: fonte, color: cor }));
  });

  // segmentos
  const marcados = new Set(d.segmentos || []);
  if (String(d.outros || '').trim()) marcados.add('OUTROS');
  marcados.forEach((s) => {
    const p = SEGMENTOS[s];
    if (!p) return;
    const w = negrito.widthOfTextAtSize('X', 12);
    frente.drawText('X', { x: p.x - w / 2, y: alt - p.y, size: 12, font: negrito, color: cor });
  });
  if (String(d.outros || '').trim()) {
    escrever(frente, fonte, textoSeguro(String(d.outros).trim().toUpperCase(), fonte), OUTROS_TEXTO, 9);
  }

  // data da solicitação
  const m = String(d.data_solic || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m) {
    const t = 9.5;
    frente.drawText(m[1], { x: DATA_SOLIC.dia.x, y: alt - DATA_SOLIC.dia.y, size: t, font: fonte, color: cor });
    frente.drawText(m[2], { x: DATA_SOLIC.mes.x, y: alt - DATA_SOLIC.mes.y, size: t, font: fonte, color: cor });
    frente.drawText(m[3], { x: DATA_SOLIC.ano.x, y: alt - DATA_SOLIC.ano.y, size: t, font: fonte, color: cor });
  }

  // verso: o desenho do mapa do corpo
  if (mapaPng && verso) {
    const img = await doc.embedPng(mapaPng);
    verso.drawImage(img, { x: 0, y: 0, width: verso.getWidth(), height: verso.getHeight() });
  }

  doc.setTitle('Eletroneuromiografia — ' + (v.nome || 'paciente'));
  doc.setCreator('APAC digital');
  return await doc.save();
}

/** ENMG_NOME_DO_PACIENTE_dd-mm-aaaa.pdf */
export function nomeArquivoEnmg(nome, hoje = new Date()) {
  const n = String(nome || 'PACIENTE').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Z0-9 ]/g, '').trim().replace(/\s+/g, '_') || 'PACIENTE';
  const data = String(hoje.getDate()).padStart(2, '0') + '-' + String(hoje.getMonth() + 1).padStart(2, '0') + '-' + hoje.getFullYear();
  return 'ENMG_' + n + '_' + data + '.pdf';
}
