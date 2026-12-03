/**
 * ⚡ ELETRONEUROMIOGRAFIA (Ferramentas ▸ Eletroneuromiografia)
 *
 * O formulário do Estado refeito em HTML, de verdade (não é um PDF com
 * caixas de texto por cima): os campos ficam direto na folha A4.
 *
 *  • Frente: identificação, dados clínicos, sinais de lesão nervosa,
 *    segmentos e data da solicitação.
 *  • Verso: o mapa do corpo com marcações que se movem — círculos
 *    (cheios ou transparentes, tamanho ajustável), linhas sem ponta,
 *    caixas de texto e traço livre.
 *  • Dados do paciente: do cadastro do site ou lidos do espelho do CELK
 *    (PDF), para quem ainda não está no banco.
 *
 * Imprimir / salvar em PDF pelo navegador (o nome do arquivo já vem
 * ENMG_NOME_DO_PACIENTE_dd-mm-aaaa). Nada é gravado e não gasta IA.
 */
import * as dados from '../dados.js';
import { h, toast, alerta, atrasar } from '../ui.js';
import { esc, isoParaBR, mascararData, hojeBR } from '../lib/texto.js';
import { soDigitos, motivoCNSInvalido, validarCPF } from '../lib/validacao.js';
import { buscarCep } from '../lib/endereco.js';
import { extrairTextoPdf } from '../lib/pdf-texto.js';
import { interpretarTextoEspelho, camposFaltantes } from '../lib/espelho-celk.js';
import { fmtCpf, fmtCns, fmtCep, fmtTelefone, idadeEmAnos } from '../lib/formularios-sms.js';

const IMG = (n) => new URL('../../img/enmg/' + n, import.meta.url).href;
const MAPA = { w: 1482, h: 1656 };          // tamanho da figura do corpo (px)

const ESTILO = `
.enmg-barra { padding: 0 0 10px; }
.enmg-barra .card { margin: 0; }
.enmg-barra .card-conteudo { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: flex-end; }
.enmg-barra .campo { margin: 0; }
.enmg-busca { position: relative; flex: 1 1 280px; }
.enmg-busca-res { position: absolute; left: 0; right: 0; top: 100%; z-index: 30; display: flex; flex-direction: column; gap: 2px; background: #fff; box-shadow: 0 6px 18px rgba(0,0,0,.18); border-radius: 6px; }
.enmg-busca-res:empty { display: none; }
.enmg-busca-res button { text-align: left; border: 0; border-bottom: 1px solid var(--borda-card); background: #fff; padding: 7px 10px; cursor: pointer; }
.enmg-busca-res button:hover { background: var(--busca-fundo); }
.enmg-busca-res button span { display: block; font-size: 12px; color: var(--rotulo); }
.enmg-avisos { flex-basis: 100%; font-size: 12px; color: var(--erro); }
.enmg-avisos:empty { display: none; }

.enmg-mesa { background: #8A96A5; border-radius: var(--raio); padding: 18px; display: flex; flex-direction: column; align-items: center; gap: 18px; overflow-x: auto; }
.enmg-folha { width: 210mm; height: 297mm; flex: none; background: #fff; box-shadow: 0 2px 12px rgba(0,0,0,.35); padding: 9mm 15mm 8mm; box-sizing: border-box; position: relative; overflow: hidden;
  font-family: "Times New Roman", Times, serif; font-size: 12.5pt; color: #111; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.enmg-topo { display: flex; justify-content: space-between; align-items: center; height: 17mm; margin-bottom: 2mm; }
.enmg-topo img.sus { height: 13mm; }
.enmg-topo img.mt { height: 16mm; }
.enmg-folha h2.titulo { font: bold 14pt "Times New Roman", Times, serif; text-align: center; margin: 1mm 0 3.5mm; letter-spacing: .2px; color: #111; background: none; padding: 0; }
.enmg-folha h3 { font: bold 12.5pt "Times New Roman", Times, serif; margin: 2.8mm 0 1mm; color: #111; }
.enmg-folha h3 span { font-weight: normal; }
.enmg-l { display: flex; align-items: flex-end; gap: 1.5mm; height: 7.4mm; white-space: nowrap; }
.enmg-l > label { flex: none; }
.enmg-l b { font-weight: bold; }
.enmg-f { flex: 1 1 0; min-width: 0; border: 0; border-radius: 3px; background: #EAF1FB; padding: 0 1.2mm 0.2mm; height: 6mm;
  font: 600 10.5pt Arial, Helvetica, sans-serif; color: #0B2A6B; text-transform: uppercase; outline: none; border-radius: 0; }
.enmg-f:focus { background: #DCE9FA; box-shadow: 0 0 0 1px #6C9BD8; }
.enmg-f.fixo { flex: none; }
.enmg-pauta { display: block; width: 100%; border: 1px dashed #9DB6D6; border-radius: 4px; resize: none; outline: none; padding: 0 1.5mm; box-sizing: border-box; overflow: hidden;
  font: 10.5pt Arial, Helvetica, sans-serif; color: #0B2A6B; --lh: 6.2mm; line-height: var(--lh); background: #EAF1FB; }
.enmg-pauta::placeholder { color: #7D93B0; font-style: italic; }
.enmg-pauta:focus { background: #DCE9FA; border-color: #6C9BD8; }
.enmg-pauta.cheio { box-shadow: inset 3px 0 0 var(--erro); }
.enmg-item { margin: 1.6mm 0 0.3mm; }
.enmg-segs { display: flex; justify-content: space-between; align-items: center; margin: 1mm 2mm 2mm 0; }
.enmg-segs label { display: flex; align-items: center; gap: 1mm; cursor: pointer; }
.enmg-caixa { appearance: none; -webkit-appearance: none; width: 6mm; height: 5.5mm; margin: 0; border: 1px solid #111; background: #fff; display: grid; place-content: center; cursor: pointer; }
.enmg-caixa:checked::after { content: "X"; font: bold 11pt Arial, sans-serif; color: #0B2A6B; }
.enmg-segs .outros { display: flex; align-items: center; gap: 1mm; flex: 0 0 52mm; }
.enmg-tab { width: 100%; border-collapse: collapse; margin-top: 1mm; font-size: 12pt; }
.enmg-tab td { border: 1px solid #111; vertical-align: bottom; padding: 1mm 2mm 1.2mm; }
.enmg-tab td.ass { text-align: center; font-weight: bold; height: 19mm; }
.enmg-tab td.dt { width: 64mm; font-style: italic; font-weight: bold; white-space: nowrap; }
.enmg-tab td.dt .enmg-f { width: 26mm; flex: none; display: inline-block; font-style: normal; }
.enmg-tab td.vert { width: 8mm; padding: 0; vertical-align: middle; }
.enmg-tab td.vert div { writing-mode: vertical-rl; transform: rotate(180deg); font-weight: bold; font-size: 11pt; margin: auto; white-space: nowrap; }
.enmg-tab .pontos { letter-spacing: 1px; font-style: normal; font-weight: normal; }

.enmg-folha .verso-tit { font: 19pt Arial, Helvetica, sans-serif; text-align: center; margin: 0 0 6mm; }
.enmg-fig { position: relative; width: 170mm; margin: 0 auto; aspect-ratio: ${MAPA.w} / ${MAPA.h}; user-select: none; touch-action: none; }
.enmg-fig img { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.enmg-fig svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.enmg-fig.f-circulo svg, .enmg-fig.f-linha svg, .enmg-fig.f-livre svg { cursor: crosshair; }
.enmg-fig.f-texto svg { cursor: text; }
.enmg-fig [data-id] { cursor: move; }
.enmg-fig [data-alca] { cursor: pointer; }
.enmg-txt { position: absolute; transform: translate(0, -50%); min-width: 8mm; max-width: 90mm; padding: 0.5mm 1.2mm; font: 600 10pt Arial, Helvetica, sans-serif;
  line-height: 1.2; white-space: pre-wrap; border: 1px dashed transparent; background: rgba(255,255,255,.85); outline: none; border-radius: 2px; }
.enmg-txt:hover, .enmg-txt.sel { border-color: #3B82F6; }
.enmg-txt:empty::before { content: "escreva aqui"; color: #9AA5B1; font-weight: normal; }
.enmg-txt .pega { position: absolute; left: -5mm; top: 50%; transform: translateY(-50%); width: 4mm; height: 5mm; display: none; place-content: center; cursor: move;
  background: #3B82F6; color: #fff; border-radius: 2px; font-size: 9px; line-height: 1; }
.enmg-txt:hover .pega, .enmg-txt.sel .pega { display: grid; }

.enmg-ferr { position: sticky; top: 6px; z-index: 15; width: 210mm; max-width: 100%; box-sizing: border-box; display: flex; flex-wrap: wrap; gap: 6px; align-items: center;
  background: #fff; border-radius: 8px; padding: 8px 10px; box-shadow: 0 2px 8px rgba(0,0,0,.25); font-size: 13px; }
.enmg-ferr .sep { width: 1px; align-self: stretch; background: var(--borda-card); margin: 0 2px; }
.enmg-ferr button.ativo { border-color: var(--primaria); background: var(--busca-fundo); font-weight: 700; }
.enmg-cor { width: 22px; height: 22px; border-radius: 50%; border: 2px solid #fff; box-shadow: 0 0 0 1px #9AA5B1; cursor: pointer; padding: 0; }
.enmg-cor.ativo { box-shadow: 0 0 0 2px var(--primaria); }
.enmg-ferr input[type=range] { width: 110px; }
.enmg-ferr .dica { flex-basis: 100%; color: var(--rotulo); font-size: 11.5px; }

body.enmg-imprimindo > :not(#enmg-impressao) { display: none !important; }
@media print {
  #enmg-impressao { display: block; }
  #enmg-impressao .enmg-folha { box-shadow: none; margin: 0; break-after: page; page-break-after: always; }
  #enmg-impressao .enmg-folha:last-child { break-after: auto; page-break-after: auto; }
  #enmg-impressao .so-tela, #enmg-impressao .sel-ui { display: none !important; }
  #enmg-impressao .enmg-txt { border-color: transparent !important; background: transparent; }
  #enmg-impressao .enmg-txt:empty { display: none; }
  #enmg-impressao .enmg-f, #enmg-impressao .enmg-pauta { background: transparent !important; border-color: transparent !important; box-shadow: none !important; }
  #enmg-impressao .enmg-pauta::placeholder, #enmg-impressao .enmg-f::placeholder { color: transparent; }
  #enmg-impressao .enmg-pauta.cheio { box-shadow: none; }
}
`;

export async function montar(area) {
  if (!document.getElementById('estilo-enmg')) document.head.appendChild(h('style', { id: 'estilo-enmg' }, ESTILO));
  const u = dados.sessao.unidade || {};

  // ============================================================
  // FRENTE — campos direto na folha
  // ============================================================
  const campo = (props = {}) => h('input', Object.assign({ type: 'text', class: 'enmg-f', autocomplete: 'off', spellcheck: false }, props));
  const f = {
    estab: campo(),
    nome: campo(),
    sexo: campo({ maxlength: 5, style: { flex: '0 0 15mm' } }),
    nasc: campo({ inputmode: 'numeric', maxlength: 10, placeholder: 'dd/mm/aaaa', style: { flex: '0 0 27mm', textAlign: 'center' } }),
    idade: campo({ maxlength: 3, style: { flex: '0 0 12mm', textAlign: 'center' } }),
    tel: campo(),
    cns: campo({ inputmode: 'numeric', style: { flex: '0 0 50mm' } }),
    cpf: campo({ inputmode: 'numeric' }),
    rg: campo({ style: { flex: '0 0 26mm' } }),
    mae: campo(),
    end: campo(),
    mun: campo({ value: (u.municipio || '').toUpperCase(), style: { flex: '0 0 50mm' } }),
    uf: campo({ maxlength: 2, value: (u.uf || '').toUpperCase(), style: { flex: '0 0 13mm', textAlign: 'center' } }),
    cep: campo({ inputmode: 'numeric', maxlength: 9 }),
    outros: campo(),
    dataSolic: campo({ inputmode: 'numeric', maxlength: 10, value: hojeBR(), style: { textAlign: 'center' } })
  };
  // número e complemento ficam guardados para remontar o endereço quando o CEP muda
  const extra = { numero: '', complemento: '', rua: '', bairro: '' };

  // letra diminui sozinha quando o texto não cabe no traço
  function caber(el) {
    el.style.fontSize = '';
    let tam = 10.5;
    while (el.scrollWidth > el.clientWidth + 1 && tam > 7) { tam -= 0.5; el.style.fontSize = tam + 'pt'; }
  }
  Object.values(f).forEach((el) => el.addEventListener('input', () => caber(el)));
  const por = (el, v) => { el.value = v || ''; caber(el); };

  f.nasc.addEventListener('input', () => {
    f.nasc.value = mascararData(f.nasc.value);
    const i = idadeEmAnos(f.nasc.value);
    if (i) f.idade.value = i;
  });
  f.dataSolic.addEventListener('input', () => { f.dataSolic.value = mascararData(f.dataSolic.value); });
  f.cpf.addEventListener('change', () => { por(f.cpf, fmtCpf(f.cpf.value)); conferirDocs(); });
  f.cns.addEventListener('change', () => { por(f.cns, fmtCns(f.cns.value)); conferirDocs(); });
  f.tel.addEventListener('change', () => por(f.tel, fmtTelefone(f.tel.value)));
  f.cep.addEventListener('change', () => { por(f.cep, fmtCep(f.cep.value)); preencherCep(); });
  f.sexo.addEventListener('change', () => {
    const s = f.sexo.value.trim().toUpperCase();
    if (/^F/.test(s)) f.sexo.value = 'FEM.'; else if (/^M/.test(s)) f.sexo.value = 'MASC.';
  });

  const avisos = h('div', { class: 'enmg-avisos' });
  function conferirDocs(extras = []) {
    const a = extras.slice();
    const ja = extras.join(' ');
    const cns = soDigitos(f.cns.value);
    if (cns && motivoCNSInvalido(cns) && !/Cartão SUS/.test(ja)) a.push('Cartão SUS ' + motivoCNSInvalido(cns) + '.');
    const cpf = soDigitos(f.cpf.value);
    if (cpf && (cpf.length !== 11 || !validarCPF(cpf)) && !/CPF/.test(ja)) a.push('CPF com dígito errado.');
    avisos.textContent = a.join(' · ');
  }

  const montarEndereco = (rua, bairro) => {
    const linha = [rua, extra.numero ? 'Nº ' + extra.numero : '', extra.complemento].filter(Boolean).join(', ').toUpperCase();
    return [linha, String(bairro || '').toUpperCase()].filter(Boolean).join(' – ');
  };
  async function preencherCep() {
    const cep = soDigitos(f.cep.value);
    if (cep.length !== 8) return;
    try {
      const r = await buscarCep(cep);
      if (!r) return;
      // rua e bairro vindos do espelho valem mais que os do CEP (CEP geral da cidade não tem rua)
      if (!extra.rua && !extra.bairro && (r.logradouro || r.bairro)) por(f.end, montarEndereco(r.logradouro, r.bairro));
      if (r.municipio && !f.mun.value.trim()) por(f.mun, r.municipio.toUpperCase());
      if (r.uf && !f.uf.value.trim()) por(f.uf, r.uf.toUpperCase());
    } catch (e) { /* endereço fica para digitar */ }
  }

  // pautas (linhas do papel); se o texto passar, as linhas ficam mais juntas
  const pauta = (linhas, dica) => {
    const t = h('textarea', { class: 'enmg-pauta', spellcheck: true, placeholder: dica, style: { height: 'calc(' + linhas + ' * 6.2mm)' } });
    const niveis = [[6.2, 10.5], [5.2, 9.5], [4.4, 8.5], [3.8, 7.5]];
    const ajustar = () => {
      for (const [lh, fs] of niveis) {
        t.style.setProperty('--lh', lh + 'mm'); t.style.fontSize = fs + 'pt';
        if (t.scrollHeight <= t.clientHeight + 1) break;
      }
      t.classList.toggle('cheio', t.scrollHeight > t.clientHeight + 1);
    };
    t.addEventListener('input', ajustar);
    t.ajustar = ajustar;
    return t;
  };
  const clinicos = pauta(3, 'Clique aqui e digite: natureza da lesão, tempo de evolução, sintomas');
  const motor = pauta(4, 'Clique aqui e digite: distribuição e intensidade');
  const sensitivo = pauta(4, 'Clique aqui e digite: tipo, intensidade, distribuição — marque também no verso');
  const segs = {};
  const caixa = (s) => { segs[s] = h('input', { type: 'checkbox', class: 'enmg-caixa' }); return h('label', null, segs[s], s); };
  const segOutros = h('input', { type: 'checkbox', class: 'enmg-caixa' });
  f.outros.addEventListener('input', () => { if (f.outros.value.trim()) segOutros.checked = true; });

  const L = (...filhos) => h('div', { class: 'enmg-l' }, ...filhos);
  const lab = (t) => h('label', null, t);
  const topo = () => h('div', { class: 'enmg-topo' },
    h('img', { class: 'sus', src: IMG('logo-sus.svg'), alt: 'SUS' }),
    h('img', { class: 'mt', src: IMG('logo-mt.svg'), alt: 'Governo de Mato Grosso' }));

  const frente = h('div', { class: 'enmg-folha' },
    topo(),
    h('h2', { class: 'titulo' }, 'FORMULÁRIO DE SOLICITAÇÃO DE ELETRONEUROMIOGRAFIA'),
    L(h('label', null, h('b', null, 'ESTABELECIMENTO SOLICITANTE:')), f.estab),
    h('h3', null, 'A-IDENTIFICAÇÃO DO PACIENTE:'),
    L(lab('Nome Paciente:'), f.nome),
    L(lab('Sexo:'), f.sexo, lab('Data Nasc:'), f.nasc, lab('Idade:'), f.idade, lab('Telefones:'), f.tel),
    L(lab('Cartão Sus:'), f.cns, lab('CPF:'), f.cpf, lab('RG:'), f.rg),
    L(lab('Nome Mãe:'), f.mae),
    L(lab('Endereço:'), f.end),
    L(lab('Município:'), f.mun, lab('UF:'), f.uf, lab('CEP:'), f.cep),
    h('h3', null, 'A – DADOS CLÍNICOS ', h('span', null, '(natureza da lesão, tempo de evolução, sintomas):')),
    clinicos,
    h('h3', null, 'B- SINAIS SUGESTIVOS DE LESÃO NERVOSA:'),
    h('div', { class: 'enmg-item' }, '1. Deficit motor (descrever a distribuição e intensidade):'),
    motor,
    h('div', { class: 'enmg-item' }, '2. Deficit sensitivo (descrever tipo, intensidade, distribuição). Preencher mapa no verso:'),
    sensitivo,
    h('div', { class: 'enmg-item' }, '3. Segmentos a serem examinados:'),
    h('div', { class: 'enmg-segs' }, caixa('MSD'), caixa('MSE'), caixa('MID'), caixa('MIE'),
      h('label', { class: 'outros' }, segOutros, 'Outros:', f.outros)),
    h('table', { class: 'enmg-tab' },
      h('tr', null,
        h('td', { class: 'ass', colspan: 2 }, 'Assinatura e Carimbo do Médico Solicitante'),
        h('td', { class: 'dt' }, 'Data da Solicitação: ', f.dataSolic)),
      h('tr', null,
        h('td', { class: 'vert', rowspan: 2 }, h('div', null, 'Destinado a Central de Vagas')),
        h('td', { class: 'ass' }, 'Assinatura e Carimbo do Médico Regulador'),
        h('td', { class: 'dt' }, 'Data da Regulação: ', h('span', { class: 'pontos' }, '……/……/………'))),
      h('tr', null,
        h('td', { class: 'ass' }, 'Nome/Carimbo da Unidade Prestadora'),
        h('td', { class: 'dt' }, 'Data da Autorização: ', h('span', { class: 'pontos' }, '……/……/………')))));

  // ============================================================
  // VERSO — mapa do corpo com marcações móveis
  // ============================================================
  const SVGNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('viewBox', '0 0 ' + MAPA.w + ' ' + MAPA.h);
  const fig = h('div', { class: 'enmg-fig f-circulo' }, h('img', { src: IMG('mapa-corpo.svg'), alt: 'Mapa do corpo' }), svg);
  const verso = h('div', { class: 'enmg-folha' }, topo(), h('div', { class: 'verso-tit' }, 'Assinale as alterações sensitivas:'), fig);

  let objs = [];                 // { id, tipo: circulo|linha|texto|livre, ... }
  let selId = null;
  let seq = 1;
  const historico = [];
  const est = { ferr: 'circulo', cor: '#D32F2F', tam: 4, cheio: false };

  const guardar = () => { historico.push(JSON.stringify(objs)); if (historico.length > 60) historico.shift(); };
  const pegar = (id) => objs.find((o) => o.id === id);
  // tamanho 1–10 → medidas na figura (px de 1482 de largura)
  const raioDe = (t) => 10 + t * 7;
  const espDe = (t) => 2 + t * 1.6;
  const fonteDe = (t) => 7 + t * 0.8;          // pt

  const el = (tag, at) => { const e = document.createElementNS(SVGNS, tag); Object.entries(at).forEach(([k, v]) => e.setAttribute(k, v)); return e; };
  const textos = new Map();      // id → div da caixa de texto

  function desenhar() {
    svg.innerHTML = '';
    objs.forEach((o) => {
      const sel = o.id === selId;
      if (o.tipo === 'circulo') {
        svg.appendChild(el('circle', { cx: o.x, cy: o.y, r: o.r, fill: o.cor, 'fill-opacity': o.cheio ? 1 : 0.38, stroke: o.cor, 'stroke-width': 3, 'data-id': o.id }));
        if (sel) {
          svg.appendChild(el('circle', { class: 'sel-ui', cx: o.x, cy: o.y, r: o.r + 7, fill: 'none', stroke: '#3B82F6', 'stroke-width': 3, 'stroke-dasharray': '10 7', 'pointer-events': 'none' }));
          svg.appendChild(el('circle', { class: 'sel-ui', cx: o.x + o.r, cy: o.y, r: 11, fill: '#fff', stroke: '#3B82F6', 'stroke-width': 4, 'data-alca': 'raio', 'data-dono': o.id }));
        }
      } else if (o.tipo === 'linha') {
        svg.appendChild(el('line', { x1: o.x1, y1: o.y1, x2: o.x2, y2: o.y2, stroke: o.cor, 'stroke-width': o.esp, 'stroke-linecap': 'round', 'pointer-events': 'none' }));
        svg.appendChild(el('line', { x1: o.x1, y1: o.y1, x2: o.x2, y2: o.y2, stroke: 'transparent', 'stroke-width': Math.max(24, o.esp + 16), 'data-id': o.id }));
        if (sel) {
          [1, 2].forEach((p) => svg.appendChild(el('circle', { class: 'sel-ui', cx: o['x' + p], cy: o['y' + p], r: 11, fill: '#fff', stroke: '#3B82F6', 'stroke-width': 4, 'data-alca': 'p' + p, 'data-dono': o.id })));
        }
      } else if (o.tipo === 'livre') {
        const d = o.pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ') + (o.pts.length === 1 ? ' l0.1 0' : '');
        svg.appendChild(el('path', { d, fill: 'none', stroke: o.cor, 'stroke-opacity': o.cheio ? 1 : 0.45, 'stroke-width': o.esp, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'pointer-events': 'none' }));
        svg.appendChild(el('path', { d, fill: 'none', stroke: 'transparent', 'stroke-width': Math.max(20, o.esp + 10), 'data-id': o.id }));
        if (sel) {
          const xs = o.pts.map((p) => p[0]); const ys = o.pts.map((p) => p[1]);
          const m = o.esp / 2 + 8;
          svg.appendChild(el('rect', { class: 'sel-ui', x: Math.min(...xs) - m, y: Math.min(...ys) - m, width: Math.max(...xs) - Math.min(...xs) + 2 * m, height: Math.max(...ys) - Math.min(...ys) + 2 * m,
            fill: 'none', stroke: '#3B82F6', 'stroke-width': 3, 'stroke-dasharray': '10 7', 'pointer-events': 'none' }));
        }
      }
    });
    // caixas de texto (HTML por cima, para poder escrever)
    const vivos = new Set();
    objs.filter((o) => o.tipo === 'texto').forEach((o) => {
      vivos.add(o.id);
      let d = textos.get(o.id);
      if (!d) { d = criarCaixaTexto(o); textos.set(o.id, d); fig.appendChild(d); }
      if (d.corpo.textContent !== o.texto && document.activeElement !== d.corpo) d.corpo.textContent = o.texto;
      Object.assign(d.style, { left: (o.x / MAPA.w * 100) + '%', top: (o.y / MAPA.h * 100) + '%', color: o.cor, fontSize: fonteDe(o.tam) + 'pt' });
      d.classList.toggle('sel', o.id === selId);
    });
    textos.forEach((d, id) => { if (!vivos.has(id)) { d.remove(); textos.delete(id); } });
    sincronizarControles();
  }

  function criarCaixaTexto(o) {
    const corpo = h('span', { contenteditable: 'true', spellcheck: true, style: { outline: 'none' } });
    const pega = h('span', { class: 'pega so-tela', contenteditable: 'false', title: 'Arrastar' }, '⠿');
    const d = h('div', { class: 'enmg-txt' }, pega, corpo);
    d.corpo = corpo;
    corpo.addEventListener('focus', () => { guardar(); selecionar(o.id); });
    corpo.addEventListener('input', () => { const x = pegar(o.id); if (x) x.texto = corpo.textContent; });
    corpo.addEventListener('blur', () => {
      const x = pegar(o.id);
      if (x && !x.texto.trim()) { objs = objs.filter((y) => y.id !== o.id); if (selId === o.id) selId = null; desenhar(); }
    });
    corpo.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') corpo.blur(); });
    pega.addEventListener('pointerdown', (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      const x = pegar(o.id); if (!x) return;
      guardar(); selecionar(o.id);
      const ini = ponto(ev); const orig = { x: x.x, y: x.y };
      arrastar(ev, (p) => { x.x = orig.x + p.x - ini.x; x.y = orig.y + p.y - ini.y; desenhar(); }, null, pega);
    });
    return d;
  }

  function selecionar(id) {
    selId = id;
    const o = pegar(id);
    if (o) { est.cor = o.cor; if (o.tam) est.tam = o.tam; if ('cheio' in o) est.cheio = o.cheio; }
    desenhar();
  }

  function ponto(ev) {
    const r = fig.getBoundingClientRect();
    return { x: (ev.clientX - r.left) / r.width * MAPA.w, y: (ev.clientY - r.top) / r.height * MAPA.h };
  }
  // o arrasto fica preso num elemento que não é redesenhado (o svg, ou a alça do texto)
  function arrastar(ev0, mover, fim, alvo = svg) {
    try { alvo.setPointerCapture(ev0.pointerId); } catch (e) { /* ok */ }
    const mv = (ev) => { (ev.getCoalescedEvents ? ev.getCoalescedEvents() : [ev]).forEach((e) => mover(ponto(e))); };
    const up = () => { alvo.removeEventListener('pointermove', mv); alvo.removeEventListener('pointerup', up); alvo.removeEventListener('pointercancel', up); if (fim) fim(); };
    alvo.addEventListener('pointermove', mv); alvo.addEventListener('pointerup', up); alvo.addEventListener('pointercancel', up);
  }

  svg.addEventListener('pointerdown', (ev) => {
    if (ev.button > 0) return;
    ev.preventDefault();
    if (document.activeElement && document.activeElement.isContentEditable) document.activeElement.blur();
    const p = ponto(ev);
    const alca = ev.target.getAttribute('data-alca');
    const idAlvo = ev.target.getAttribute('data-id') || ev.target.getAttribute('data-dono');

    // alças: raio do círculo e pontas da linha
    if (alca) {
      const o = pegar(idAlvo); if (!o) return;
      guardar();
      arrastar(ev, (q) => {
        if (alca === 'raio') { o.r = Math.max(8, Math.hypot(q.x - o.x, q.y - o.y)); est.tam = Math.max(1, Math.min(10, Math.round((o.r - 10) / 7))); o.tam = est.tam; }
        else { const n = alca.slice(1); o['x' + n] = q.x; o['y' + n] = q.y; }
        desenhar();
      });
      return;
    }
    // clicou numa marcação: seleciona e move (em qualquer ferramenta, menos o traço livre)
    const alvoObj = idAlvo ? pegar(idAlvo) : null;
    const puxarLinha = est.ferr === 'linha' && alvoObj && alvoObj.tipo !== 'linha';
    if (idAlvo && est.ferr !== 'livre' && !puxarLinha) {
      const o = pegar(idAlvo); if (!o) return;
      guardar(); selecionar(o.id);
      const ini = p;
      const orig = JSON.parse(JSON.stringify(o));
      arrastar(ev, (q) => {
        const dx = q.x - ini.x; const dy = q.y - ini.y;
        if (o.tipo === 'circulo' || o.tipo === 'texto') { o.x = orig.x + dx; o.y = orig.y + dy; }
        else if (o.tipo === 'linha') { o.x1 = orig.x1 + dx; o.y1 = orig.y1 + dy; o.x2 = orig.x2 + dx; o.y2 = orig.y2 + dy; }
        else if (o.tipo === 'livre') { o.pts = orig.pts.map(([x, y]) => [x + dx, y + dy]); }
        desenhar();
      });
      return;
    }
    // espaço vazio: faz o que a ferramenta manda
    const base = { id: 'm' + (seq++), cor: est.cor, tam: est.tam };
    if (est.ferr === 'mover') { selId = null; desenhar(); return; }
    guardar();
    if (est.ferr === 'circulo') {
      const o = Object.assign(base, { tipo: 'circulo', x: p.x, y: p.y, r: raioDe(est.tam), cheio: est.cheio });
      objs.push(o); selecionar(o.id);
      arrastar(ev, (q) => { o.x = q.x; o.y = q.y; desenhar(); });
    } else if (est.ferr === 'linha') {
      const o = Object.assign(base, { tipo: 'linha', x1: p.x, y1: p.y, x2: p.x, y2: p.y, esp: espDe(est.tam) });
      objs.push(o); selecionar(o.id);
      arrastar(ev, (q) => { o.x2 = q.x; o.y2 = q.y; desenhar(); }, () => {
        if (Math.hypot(o.x2 - o.x1, o.y2 - o.y1) < 6) { objs = objs.filter((x) => x !== o); historico.pop(); selId = null; desenhar(); }
      });
    } else if (est.ferr === 'livre') {
      const o = Object.assign(base, { tipo: 'livre', pts: [[p.x, p.y]], esp: espDe(est.tam) * 2.2, cheio: est.cheio });
      objs.push(o); selId = null; desenhar();
      arrastar(ev, (q) => { o.pts.push([q.x, q.y]); desenhar(); });
    } else if (est.ferr === 'texto') {
      const o = Object.assign(base, { tipo: 'texto', x: p.x, y: p.y, texto: '' });
      objs.push(o); selId = o.id; desenhar();
      historico.pop();                 // o "guardar" do foco já cobre
      const d = textos.get(o.id);
      if (d) d.corpo.focus();
    }
  });

  // ---------- barra de ferramentas do verso ----------
  const FERRS = [['mover', '👆 Mover'], ['circulo', '⚫ Círculo'], ['linha', '╱ Linha'], ['texto', '🔤 Texto'], ['livre', '✏️ Livre']];
  const bFerr = {};
  FERRS.forEach(([k, r]) => { bFerr[k] = h('button', { type: 'button', class: 'btn pequeno', onclick: () => escolherFerr(k) }, r); });
  function escolherFerr(k) {
    est.ferr = k;
    Object.entries(bFerr).forEach(([x, b]) => b.classList.toggle('ativo', x === k));
    fig.className = 'enmg-fig f-' + k;
    dicaFerr.textContent = DICAS[k];
  }
  const DICAS = {
    mover: 'Clique numa marcação para selecionar e arraste para mover. Delete apaga a selecionada.',
    circulo: 'Clique no local para pôr um círculo (pode pôr quantos precisar). Arraste a bolinha branca da borda para mudar o tamanho.',
    linha: 'Clique e arraste da marcação para fora. Depois dá para mover as pontas.',
    texto: 'Clique onde quer escrever. Para mover a caixa, arraste o ⠿ azul do lado esquerdo.',
    livre: 'Pinte com o mouse ou o dedo. "Transparente" funciona como marca-texto.'
  };
  const CORES = [['#D32F2F', 'Vermelho'], ['#1565C0', 'Azul'], ['#2E7D32', 'Verde'], ['#111111', 'Preto']];
  const bCores = CORES.map(([cor, nome]) => h('button', { type: 'button', class: 'enmg-cor', title: nome, style: { background: cor }, onclick: () => {
    est.cor = cor;
    const o = pegar(selId); if (o) { guardar(); o.cor = cor; }
    desenhar();
  } }));
  const tamanho = h('input', { type: 'range', min: 1, max: 10, step: 1, value: est.tam, title: 'Tamanho' });
  tamanho.addEventListener('pointerdown', () => { if (pegar(selId)) guardar(); });
  tamanho.addEventListener('keydown', () => { if (pegar(selId)) guardar(); });
  tamanho.addEventListener('input', () => {
    est.tam = +tamanho.value;
    const o = pegar(selId);
    if (o) {
      o.tam = est.tam;
      if (o.tipo === 'circulo') o.r = raioDe(est.tam);
      if (o.tipo === 'linha') o.esp = espDe(est.tam);
      if (o.tipo === 'livre') o.esp = espDe(est.tam) * 2.2;
      desenhar();
    }
  });
  const bCheio = h('button', { type: 'button', class: 'btn pequeno', title: 'Preenchimento dos círculos e do traço livre', onclick: () => {
    est.cheio = !est.cheio;
    const o = pegar(selId); if (o && 'cheio' in o) { guardar(); o.cheio = est.cheio; }
    desenhar();
  } });
  function sincronizarControles() {
    bCores.forEach((b, i) => b.classList.toggle('ativo', CORES[i][0] === est.cor));
    tamanho.value = est.tam;
    bCheio.textContent = est.cheio ? '● Cheio' : '◐ Transparente';
  }
  function apagarSelecionado() {
    if (!pegar(selId)) return;
    guardar(); objs = objs.filter((o) => o.id !== selId); selId = null; desenhar();
  }
  function desfazer() {
    if (!historico.length) return;
    objs = JSON.parse(historico.pop()); selId = null;
    textos.forEach((d) => d.remove()); textos.clear();
    desenhar();
  }
  const dicaFerr = h('div', { class: 'dica' });
  const ferramentas = h('div', { class: 'enmg-ferr so-tela' },
    h('b', null, 'Verso:'), ...FERRS.map(([k]) => bFerr[k]),
    h('span', { class: 'sep' }), ...bCores,
    h('span', { class: 'sep' }), h('span', { class: 'mudo' }, 'Tamanho'), tamanho, bCheio,
    h('span', { class: 'sep' }),
    h('button', { type: 'button', class: 'btn pequeno', onclick: apagarSelecionado }, '🗑️ Apagar'),
    h('button', { type: 'button', class: 'btn pequeno', onclick: desfazer }, '↩️ Desfazer'),
    h('button', { type: 'button', class: 'btn pequeno', onclick: () => { if (objs.length) { guardar(); objs = []; selId = null; desenhar(); } } }, 'Limpar o verso'),
    dicaFerr);

  const teclas = (ev) => {
    if (!document.body.contains(fig)) { document.removeEventListener('keydown', teclas); return; }
    const editando = document.activeElement && (document.activeElement.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName));
    if (editando) return;
    if ((ev.key === 'Delete' || ev.key === 'Backspace') && pegar(selId)) { ev.preventDefault(); apagarSelecionado(); }
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') { ev.preventDefault(); desfazer(); }
  };
  document.addEventListener('keydown', teclas);

  // ============================================================
  // DADOS DO PACIENTE — cadastro ou espelho CELK
  // ============================================================
  function carregar(p) {
    por(f.nome, String(p.nome || '').toUpperCase());
    f.nasc.value = p.nascimento || '';
    por(f.idade, idadeEmAnos(p.nascimento));
    const sx = String(p.sexo || '').toUpperCase();
    por(f.sexo, sx.startsWith('F') ? 'FEM.' : sx.startsWith('M') ? 'MASC.' : '');
    por(f.cns, fmtCns(p.cns)); por(f.cpf, fmtCpf(p.cpf)); por(f.rg, '');
    por(f.mae, String(p.mae || '').toUpperCase());
    por(f.tel, fmtTelefone(p.telefone));
    extra.numero = String(p.numero || '').toUpperCase(); extra.complemento = String(p.complemento || '').toUpperCase();
    extra.rua = String(p.rua || '').toUpperCase(); extra.bairro = String(p.bairro || '').toUpperCase();
    por(f.cep, fmtCep(p.cep));
    por(f.end, montarEndereco(extra.rua, extra.bairro));
    if (p.municipio) por(f.mun, String(p.municipio).toUpperCase());
    if (p.uf) por(f.uf, String(p.uf).toUpperCase());
    if (soDigitos(p.cep).length === 8) preencherCep();
  }

  // cadastro do site
  const resultados = h('div', { class: 'enmg-busca-res' });
  const campoBusca = h('input', { type: 'search', placeholder: 'Nome, Cartão SUS ou CPF', autocomplete: 'off' });
  const buscar = atrasar(async (termo) => {
    resultados.innerHTML = '';
    if (String(termo || '').trim().length < 3) return;
    try {
      const r = await dados.buscarPacientes(termo);
      resultados.innerHTML = '';
      if (!r.lista.length) { resultados.appendChild(h('div', { class: 'mudo pequeno', style: { padding: '8px 10px' } }, 'Não está no cadastro. Use o espelho do CELK ou digite na folha.')); return; }
      r.lista.forEach((p) => resultados.appendChild(h('button', { type: 'button', onclick: async () => {
        try {
          const c = await dados.pacientePorId(p.id);
          carregar({ nome: c.nome, nascimento: c.nascimento ? isoParaBR(c.nascimento) : '', sexo: c.sexo, cns: c.cns, cpf: c.cpf, mae: c.nome_mae,
            telefone: c.telefone, cep: c.cep, numero: c.numero, complemento: c.complemento });
          resultados.innerHTML = ''; campoBusca.value = '';
          conferirDocs();
          toast(c.nome, '✅ Paciente carregado', 'ok', 3);
        } catch (e) { toast(e.message, 'Erro', 'erro'); }
      } }, h('strong', null, p.nome), h('span', null, (p.nasc ? 'Nasc. ' + p.nasc + ' · ' : '') + 'CNS ' + (p.cns || '—')))));
    } catch (e) {
      resultados.innerHTML = '<div class="msg erro">' + esc(e.message) + '</div>';
    }
  });
  campoBusca.addEventListener('input', () => buscar(campoBusca.value));

  // espelho do CELK (PDF) — rua, bairro e cidade vêm direto do texto do espelho
  function enderecoDoEspelho(texto) {
    const linha = (re) => { const m = texto.match(re); return m ? m[1].trim() : ''; };
    const tipo = linha(/Tp\.?\s*Logradouro:[ \t]*([^\n\r]*)/i);
    let rua = linha(/^[ \t]*Logradouro:[ \t]*([^\n\r]*)/im).split(/\s+N[.°º]:?\s*\d/)[0].split(/Complemento:|Bairro:/i)[0].trim();
    if (rua && tipo && !new RegExp('^' + tipo + '\\b', 'i').test(rua)) rua = tipo + ' ' + rua;
    const bairro = linha(/Bairro:[ \t]*([^\n\r]*)/i).split(/Cidade:|CEP:|N[.°º]:?\s*\d/i)[0].trim();
    const cid = texto.match(/Cidade:\s*(?:\(\s*\d+\s*\))?\s*([^\n\r]*?)\s+UF:\s*([A-Z]{2})/i);
    return { rua, bairro, municipio: cid ? cid[1].trim() : '', uf: cid ? cid[2] : '' };
  }
  const arquivoEspelho = h('input', { type: 'file', accept: 'application/pdf,.pdf', style: { display: 'none' } });
  const bEspelho = h('button', { type: 'button', class: 'btn', title: 'Para quem ainda não está no cadastro do site', onclick: () => arquivoEspelho.click() }, '📄 Ler espelho CELK');
  async function lerEspelho(arq) {
    if (!arq) return;
    const original = bEspelho.textContent;
    bEspelho.disabled = true; bEspelho.textContent = 'Lendo…';
    try {
      const t = await extrairTextoPdf(await arq.arrayBuffer());
      if (!t.temTexto) { alerta('Espelho sem texto', 'Esse PDF parece ser uma imagem (foto ou digitalização). Baixe o espelho direto do CELK, ou digite os dados na folha.'); return; }
      const d = interpretarTextoEspelho(t.texto);
      if (!d.nome) { alerta('Não reconheci o espelho', 'Não achei o nome do paciente nesse PDF. Confira se é o espelho do cadastro do CELK.'); return; }
      const end = enderecoDoEspelho(t.texto);
      carregar(Object.assign({ nome: d.nome, nascimento: d.nascimento, sexo: d.sexo, cns: d.cns, cpf: d.cpf, mae: d.mae, telefone: d.telefone, cep: d.cep, numero: d.numCasa, complemento: d.complemento }, end));
      const falta = camposFaltantes(d);
      conferirDocs(falta.length ? ['Espelho sem: ' + falta.join(', ')] : []);
      toast(d.nome, '✅ Dados do espelho CELK', 'ok', 4);
    } catch (e) {
      alerta('Não consegui ler o espelho', esc(e.message));
    } finally {
      bEspelho.disabled = false; bEspelho.textContent = original; arquivoEspelho.value = '';
    }
  }
  arquivoEspelho.addEventListener('change', () => lerEspelho(arquivoEspelho.files[0]));
  // também aceita o PDF arrastado para cima da folha
  [frente, bEspelho].forEach((alvo) => {
    alvo.addEventListener('dragover', (ev) => { if ([...(ev.dataTransfer.items || [])].some((i) => i.kind === 'file')) ev.preventDefault(); });
    alvo.addEventListener('drop', (ev) => { const a = ev.dataTransfer.files[0]; if (a && /pdf$/i.test(a.type || a.name)) { ev.preventDefault(); lerEspelho(a); } });
  });

  // estabelecimento
  const estab = h('select');
  let estabelecimentos = [];
  estab.addEventListener('change', () => {
    const e = estabelecimentos.find((x) => String(x.id) === estab.value);
    if (e) por(f.estab, String(e.nome || '').toUpperCase());
  });
  dados.listarEstabelecimentos().then((lista) => {
    estabelecimentos = (lista || []).slice().sort((a, b) => (b.padrao ? 1 : 0) - (a.padrao ? 1 : 0));
    estab.innerHTML = '';
    estabelecimentos.forEach((e) => estab.appendChild(h('option', { value: String(e.id) }, (e.padrao ? '⭐ ' : '') + e.nome)));
    if (estabelecimentos.length) por(f.estab, String(estabelecimentos[0].nome || '').toUpperCase());
    else por(f.estab, (u.nome || '').toUpperCase());
  }).catch(() => por(f.estab, (u.nome || '').toUpperCase()));

  // ============================================================
  // IMPRIMIR / SALVAR PDF
  // ============================================================
  const mesa = h('div', { class: 'enmg-mesa' }, frente, ferramentas, verso);

  function nomeArquivo() {
    const n = String(f.nome.value || 'PACIENTE').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^A-Z0-9 ]/g, '').trim().replace(/\s+/g, '_') || 'PACIENTE';
    return 'ENMG_' + n + '_' + hojeBR().replace(/\//g, '-');
  }
  function imprimir() {
    if (!f.nome.value.trim()) { toast('Preencha o nome do paciente.', 'Atenção', 'aviso'); f.nome.focus(); return; }
    const cheios = [clinicos, motor, sensitivo].filter((t) => t.classList.contains('cheio'));
    if (cheios.length) { alerta('Texto passou das linhas', 'Algum texto clínico não coube nas linhas da folha (marcado com uma faixa vermelha). Resuma para não sair cortado.'); return; }
    if (document.activeElement) document.activeElement.blur();
    selId = null; desenhar();
    const lugar = h('div', { id: 'enmg-impressao' });
    const marcador = document.createComment('enmg');
    mesa.replaceWith(marcador);
    [frente, verso].forEach((x) => lugar.appendChild(x));
    document.body.appendChild(lugar);
    document.body.classList.add('enmg-imprimindo');
    const pagina = h('style', null, '@page { size: A4; margin: 0; }');
    document.head.appendChild(pagina);
    const tituloAntes = document.title;
    document.title = nomeArquivo();
    const voltar = () => {
      window.removeEventListener('afterprint', voltar);
      document.title = tituloAntes;
      pagina.remove();
      document.body.classList.remove('enmg-imprimindo');
      mesa.insertBefore(frente, ferramentas); mesa.appendChild(verso);
      marcador.replaceWith(mesa); lugar.remove();
    };
    window.addEventListener('afterprint', voltar);
    setTimeout(() => window.print(), 50);
  }

  function limparTudo() {
    ['nome', 'sexo', 'nasc', 'idade', 'tel', 'cns', 'cpf', 'rg', 'mae', 'end', 'cep', 'outros'].forEach((k) => por(f[k], ''));
    por(f.mun, (u.municipio || '').toUpperCase()); por(f.uf, (u.uf || '').toUpperCase());
    f.dataSolic.value = hojeBR();
    extra.numero = ''; extra.complemento = '';
    [clinicos, motor, sensitivo].forEach((t) => { t.value = ''; t.ajustar(); });
    Object.values(segs).forEach((c) => { c.checked = false; }); segOutros.checked = false;
    objs = []; selId = null; historico.length = 0; desenhar();
    avisos.textContent = ''; campoBusca.focus();
  }

  const barra = h('div', { class: 'enmg-barra so-tela' }, h('section', { class: 'card' }, h('div', { class: 'card-conteudo' },
    h('div', { class: 'campo enmg-busca' }, h('label', null, 'Buscar no cadastro'), campoBusca, resultados),
    bEspelho, arquivoEspelho,
    h('div', { class: 'campo', style: { flex: '0 1 240px' } }, h('label', null, 'Estabelecimento'), estab),
    h('button', { type: 'button', class: 'btn principal', onclick: imprimir }, '🖨️ Imprimir / salvar PDF'),
    h('button', { type: 'button', class: 'btn', onclick: () => { if (confirm('Apagar tudo o que foi preenchido?')) limparTudo(); } }, '✨ Limpar'),
    avisos)));

  area.append(
    h('div', { class: 'titulo-tela' }, h('div', null,
      h('h1', null, '⚡ Eletroneuromiografia'),
      h('p', null, 'Preencha direto na folha. Os dados do paciente vêm do cadastro ou do espelho do CELK (pode arrastar o PDF para a folha). Para salvar em PDF, escolha "Salvar como PDF" na janela de impressão — o nome do arquivo já vem certo.'))),
    barra, mesa);
  escolherFerr('circulo');
  desenhar();
  campoBusca.focus();
}
