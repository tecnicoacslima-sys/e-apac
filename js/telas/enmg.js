/**
 * ⚡ ELETRONEUROMIOGRAFIA (Ferramentas ▸ Eletroneuromiografia)
 *
 * O formulário do Estado preenchido na tela, por inteiro:
 *  1. paciente (do cadastro ou digitado) e estabelecimento solicitante;
 *  2. parte clínica — dados clínicos, déficit motor, déficit sensitivo,
 *     segmentos (MSD/MSE/MID/MIE/Outros) e data da solicitação;
 *  3. verso — o mapa do corpo, onde se pinta com o mouse ou o dedo as
 *     áreas com alteração sensitiva.
 * Sai o PDF no modelo oficial (2 folhas), pronto para assinar e carimbar.
 *
 * Nada é gravado no banco e não gasta IA.
 */
import * as dados from '../dados.js';
import { h, toast, alerta, comCarregando, atrasar, baixarPdf, abrirPdf } from '../ui.js';
import { esc, isoParaBR, mascararData, hojeBR } from '../lib/texto.js';
import { soDigitos, motivoCNSInvalido, validarCPF } from '../lib/validacao.js';
import { buscarCep } from '../lib/endereco.js';
import { idadeEmAnos, textoSeguro } from '../lib/formularios-sms.js';
import { ARQUIVO_MODELO, BLOCOS, gerarEnmg, arrumarBloco, nomeArquivoEnmg } from '../lib/enmg.js';

const URL_MODELO = new URL('../../protocolos/sms/' + ARQUIVO_MODELO, import.meta.url).href;
const ESCALA_MAPA = 2;          // resolução do desenho: 2 px por ponto do PDF

const ESTILO = `
.enmg-grade { display: grid; grid-template-columns: minmax(320px, 1fr) minmax(320px, 1fr); gap: 16px; align-items: start; }
.enmg-linha { display: grid; gap: 8px; }
.enmg-linha.c2 { grid-template-columns: 1fr 1fr; }
.enmg-linha.c3 { grid-template-columns: 1fr 1fr 1fr; }
.enmg-linha.c4 { grid-template-columns: 2fr 1fr 1fr 1fr; }
.enmg-busca-res { display: flex; flex-direction: column; gap: 4px; margin: -4px 0 10px; }
.enmg-busca-res button { text-align: left; border: 1px solid var(--borda-card); background: #fff; border-radius: 6px; padding: 6px 10px; cursor: pointer; }
.enmg-busca-res button:hover { border-color: var(--primaria); background: var(--busca-fundo); }
.enmg-busca-res button span { display: block; font-size: 12px; color: var(--rotulo); }
.enmg-aviso { font-size: 11.5px; color: var(--erro); margin: -6px 0 8px; }
.enmg-cabe { font-size: 11.5px; margin: -6px 0 10px; color: var(--rotulo); }
.enmg-cabe.apertado { color: #9A6700; }
.enmg-cabe.nao { color: var(--erro); font-weight: 700; }
.enmg-segs { display: flex; flex-wrap: wrap; gap: 6px 14px; align-items: center; margin: 2px 0 10px; }
.enmg-segs label { display: flex; gap: 5px; align-items: center; font-size: 14px; cursor: pointer; }
.enmg-segs small { color: var(--rotulo); font-size: 11.5px; }
.enmg-mapa-barra { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-bottom: 8px; }
.enmg-mapa-barra .sep { width: 1px; align-self: stretch; background: var(--borda-card); margin: 0 2px; }
.enmg-mapa-barra button.ativo { border-color: var(--primaria); background: var(--busca-fundo); font-weight: 700; }
.enmg-cor { width: 22px; height: 22px; border-radius: 50%; border: 2px solid #fff; box-shadow: 0 0 0 1px #9AA5B1; cursor: pointer; padding: 0; }
.enmg-cor.ativo { box-shadow: 0 0 0 2px var(--primaria); }
.enmg-mapa { position: relative; background: #8A96A5; border-radius: var(--raio); padding: 10px; display: flex; justify-content: center; }
.enmg-mapa .folha { position: relative; width: 100%; max-width: 560px; aspect-ratio: 576 / 820; background: #fff; box-shadow: 0 2px 10px rgba(0,0,0,.35); }
.enmg-mapa canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.enmg-mapa canvas.desenho { touch-action: none; cursor: crosshair; }
.enmg-mapa canvas.desenho.borracha { cursor: cell; }
.enmg-botoes { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 12px; }
.enmg-botoes .principal { flex: 1; }
@media (max-width: 1000px) { .enmg-grade { grid-template-columns: 1fr; } .enmg-linha.c4, .enmg-linha.c3 { grid-template-columns: 1fr 1fr; } }
`;

// ------------------------------------------------------------
// pdf.js (o mesmo que o site já usa) — só para mostrar o verso na tela
// ------------------------------------------------------------
let pdfjsPromessa = null;
function carregarPdfjs() {
  if (!pdfjsPromessa) {
    const base = new URL('../../vendor/pdfjs/', import.meta.url);
    pdfjsPromessa = import(new URL('pdf.min.mjs', base).href).then((pdfjs) => {
      pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.mjs', base).href;
      return pdfjs;
    });
  }
  return pdfjsPromessa;
}

let modeloPromessa = null;
function pegarModelo() {
  if (!modeloPromessa) {
    modeloPromessa = fetch(URL_MODELO).then((r) => {
      if (!r.ok) throw new Error('Não encontrei o modelo do formulário (' + r.status + ').');
      return r.arrayBuffer();
    }).catch((e) => { modeloPromessa = null; throw e; });
  }
  return modeloPromessa.then((b) => b.slice(0));   // cópia: pdf.js e pdf-lib "consomem" o buffer
}

export async function montar(area) {
  if (!document.getElementById('estilo-enmg')) document.head.appendChild(h('style', { id: 'estilo-enmg' }, ESTILO));
  const u = dados.sessao.unidade || {};

  const entrada = (props) => h('input', Object.assign({ type: 'text', autocomplete: 'off' }, props));
  const bloco = (rotulo, el) => h('div', { class: 'campo' }, h('label', null, rotulo), el);

  // ============================================================
  // 1. PACIENTE
  // ============================================================
  const f = {
    nome: entrada({ class: 'maiusc' }),
    nascimento: entrada({ inputmode: 'numeric', maxlength: 10, placeholder: 'dd/mm/aaaa' }),
    sexo: h('select', null, h('option', { value: '' }, '—'), h('option', { value: 'F' }, 'Feminino'), h('option', { value: 'M' }, 'Masculino')),
    cns: entrada({ inputmode: 'numeric', maxlength: 15 }),
    cpf: entrada({ inputmode: 'numeric', maxlength: 11 }),
    rg: entrada({ class: 'maiusc' }),
    mae: entrada({ class: 'maiusc' }),
    telefone: entrada({ inputmode: 'numeric', maxlength: 11, placeholder: 'DDD + número' }),
    cep: entrada({ inputmode: 'numeric', maxlength: 8 }),
    logradouro: entrada({ class: 'maiusc' }),
    numero: entrada({}),
    complemento: entrada({ class: 'maiusc' }),
    bairro: entrada({ class: 'maiusc' }),
    municipio: entrada({ class: 'maiusc', value: (u.municipio || '').toUpperCase() }),
    uf: entrada({ class: 'maiusc', maxlength: 2, value: (u.uf || '').toUpperCase() }),
    estab: h('select'),
    estab_nome: entrada({ class: 'maiusc' }),
    estab_cnes: entrada({ inputmode: 'numeric', maxlength: 7 })
  };
  f.nascimento.addEventListener('input', () => { f.nascimento.value = mascararData(f.nascimento.value); mostrarIdade(); });
  ['cns', 'cpf', 'telefone', 'cep', 'estab_cnes'].forEach((k) => f[k].addEventListener('input', () => { f[k].value = soDigitos(f[k].value); }));

  const avisoDoc = h('div', { class: 'enmg-aviso' });
  const conferirDocs = () => {
    const avisos = [];
    const cns = soDigitos(f.cns.value);
    if (cns && motivoCNSInvalido(cns)) avisos.push('Cartão SUS ' + motivoCNSInvalido(cns) + '.');
    const cpf = soDigitos(f.cpf.value);
    if (cpf && (cpf.length !== 11 || !validarCPF(cpf))) avisos.push('CPF com dígito errado.');
    avisoDoc.textContent = avisos.join(' ');
  };
  f.cns.addEventListener('change', conferirDocs);
  f.cpf.addEventListener('change', conferirDocs);

  const idadeTxt = h('span', { class: 'mudo pequeno' });
  function mostrarIdade() {
    const i = idadeEmAnos(f.nascimento.value);
    idadeTxt.textContent = i ? ' · ' + i + ' anos' : '';
  }

  // CEP → endereço
  const statusCep = h('div', { class: 'mudo pequeno', style: { margin: '-6px 0 8px' } });
  async function preencherCep(sobrescrever) {
    const cep = soDigitos(f.cep.value);
    if (cep.length !== 8) return;
    statusCep.textContent = 'Buscando o CEP…';
    try {
      const r = await buscarCep(cep);
      if (!r) { statusCep.textContent = 'CEP não encontrado: preencha o endereço à mão.'; return; }
      const por = (k, v) => { if (v && (sobrescrever || !f[k].value.trim())) f[k].value = v; };
      por('logradouro', r.logradouro); por('bairro', r.bairro); por('municipio', r.municipio); por('uf', r.uf);
      statusCep.textContent = '';
    } catch (e) {
      statusCep.textContent = 'Não consegui buscar o CEP agora: preencha o endereço à mão.';
    }
  }
  f.cep.addEventListener('change', () => preencherCep(true));

  // estabelecimento
  const OUTRO = '__outro';
  let estabelecimentos = [];
  const blocoEstabManual = h('div', { class: 'enmg-linha c2', style: { display: 'none' } },
    bloco('Nome do estabelecimento', f.estab_nome), bloco('CNES', f.estab_cnes));
  const usarEstab = () => {
    const e = estabelecimentos.find((x) => String(x.id) === f.estab.value);
    if (e) { f.estab_nome.value = String(e.nome || '').toUpperCase(); f.estab_cnes.value = e.cnes || ''; }
    blocoEstabManual.style.display = f.estab.value === OUTRO ? '' : 'none';
  };
  f.estab.addEventListener('change', usarEstab);
  dados.listarEstabelecimentos().then((lista) => {
    estabelecimentos = (lista || []).slice().sort((a, b) => (b.padrao ? 1 : 0) - (a.padrao ? 1 : 0));
    f.estab.innerHTML = '';
    estabelecimentos.forEach((e) => f.estab.appendChild(h('option', { value: String(e.id) }, (e.padrao ? '⭐ ' : '') + e.nome + ' · CNES ' + e.cnes)));
    f.estab.appendChild(h('option', { value: OUTRO }, 'Outro (digitar)…'));
    if (!estabelecimentos.length) { f.estab.value = OUTRO; f.estab_nome.value = (u.nome || '').toUpperCase(); }
    usarEstab();
  }).catch(() => {
    f.estab.appendChild(h('option', { value: OUTRO }, 'Digitar…'));
    f.estab.value = OUTRO; f.estab_nome.value = (u.nome || '').toUpperCase(); usarEstab();
  });

  // busca de paciente
  const resultados = h('div', { class: 'enmg-busca-res' });
  const campoBusca = h('input', { type: 'search', placeholder: 'Nome, Cartão SUS ou CPF do paciente', autocomplete: 'off' });
  const buscar = atrasar(async (termo) => {
    resultados.innerHTML = '';
    if (String(termo || '').trim().length < 3) return;
    try {
      const r = await dados.buscarPacientes(termo);
      resultados.innerHTML = '';
      if (!r.lista.length) { resultados.appendChild(h('div', { class: 'mudo pequeno' }, 'Nenhum paciente encontrado. Pode digitar os dados abaixo.')); return; }
      r.lista.forEach((p) => resultados.appendChild(h('button', { type: 'button', onclick: async () => {
        try {
          carregarPaciente(await dados.pacientePorId(p.id));
          resultados.innerHTML = '';
          campoBusca.value = '';
        } catch (e) { toast(e.message, 'Erro', 'erro'); }
      } }, h('strong', null, p.nome), h('span', null, (p.nasc ? 'Nasc. ' + p.nasc + ' · ' : '') + 'CNS ' + (p.cns || '—')))));
    } catch (e) {
      resultados.innerHTML = '<div class="msg erro">' + esc(e.message) + '</div>';
    }
  });
  campoBusca.addEventListener('input', () => buscar(campoBusca.value));

  function carregarPaciente(p) {
    f.nome.value = String(p.nome || '').toUpperCase();
    f.nascimento.value = p.nascimento ? isoParaBR(p.nascimento) : '';
    const sx = String(p.sexo || '').toUpperCase();
    f.sexo.value = sx.startsWith('F') ? 'F' : sx.startsWith('M') ? 'M' : '';
    f.cns.value = soDigitos(p.cns); f.cpf.value = soDigitos(p.cpf);
    f.mae.value = String(p.nome_mae || '').toUpperCase();
    f.telefone.value = soDigitos(p.telefone);
    f.numero.value = p.numero || ''; f.complemento.value = String(p.complemento || '').toUpperCase();
    f.rg.value = '';
    ['logradouro', 'bairro'].forEach((k) => { f[k].value = ''; });
    f.cep.value = soDigitos(p.cep);
    mostrarIdade(); conferirDocs();
    toast(p.nome, '✅ Paciente carregado', 'ok', 3);
    if (f.cep.value.length === 8) preencherCep(true);
  }

  // ============================================================
  // 2. PARTE CLÍNICA
  // ============================================================
  const textos = {
    clinicos: h('textarea', { rows: 3, placeholder: 'Natureza da lesão, tempo de evolução, sintomas' }),
    motor: h('textarea', { rows: 4, placeholder: 'Distribuição e intensidade' }),
    sensitivo: h('textarea', { rows: 4, placeholder: 'Tipo, intensidade, distribuição (marque também no mapa do corpo)' })
  };
  const cabeTxt = {};
  Object.keys(textos).forEach((k) => { cabeTxt[k] = h('div', { class: 'enmg-cabe' }); });

  // fonte do PDF, só para medir se o texto cabe nas linhas do papel
  let fonteMedida = null;
  (async () => {
    try {
      const doc = await window.PDFLib.PDFDocument.create();
      fonteMedida = await doc.embedFont(window.PDFLib.StandardFonts.Helvetica);
      Object.keys(textos).forEach(medir);
    } catch (e) { /* sem medição: o PDF sai do mesmo jeito */ }
  })();
  function medir(k) {
    const el = cabeTxt[k];
    const pautas = BLOCOS[k].linhas.length;
    if (!fonteMedida) { el.textContent = ''; return; }
    const texto = textos[k].value;
    if (!texto.trim()) { el.className = 'enmg-cabe'; el.textContent = pautas + ' linhas no papel. Se ficar em branco, o médico escreve à mão.'; return; }
    const r = arrumarBloco(textoSeguro(texto, fonteMedida), fonteMedida, k);
    if (!r.cabe) {
      el.className = 'enmg-cabe nao';
      el.textContent = '⚠️ Não cabe no papel: sobram ' + r.sobra + ' linha(s). Resuma o texto.';
    } else if (r.apertado) {
      el.className = 'enmg-cabe apertado';
      el.textContent = 'Cabe, mas com letra bem pequena (duas linhas por pauta). Se puder, resuma.';
    } else {
      el.className = 'enmg-cabe';
      el.textContent = '✓ Cabe (' + r.linhas.length + ' de ' + pautas + ' linhas' + (r.tam < 9.5 ? ', letra um pouco menor' : '') + ').';
    }
  }
  Object.keys(textos).forEach((k) => textos[k].addEventListener('input', () => medir(k)));

  const segs = {};
  const linhaSegs = h('div', { class: 'enmg-segs' }, ...['MSD', 'MSE', 'MID', 'MIE'].map((s) => {
    segs[s] = h('input', { type: 'checkbox' });
    return h('label', null, segs[s], s);
  }));
  const outros = entrada({ class: 'maiusc', placeholder: 'ex.: face, tronco' });
  const dataSolic = entrada({ inputmode: 'numeric', maxlength: 10, placeholder: 'dd/mm/aaaa', value: hojeBR() });
  dataSolic.addEventListener('input', () => { dataSolic.value = mascararData(dataSolic.value); });

  // ============================================================
  // 3. MAPA DO CORPO (verso)
  // ============================================================
  const fundo = h('canvas');
  const desenho = h('canvas', { class: 'desenho' });
  const folha = h('div', { class: 'folha' }, fundo, desenho);
  const statusMapa = h('div', { class: 'mudo pequeno', style: { marginBottom: '6px' } }, 'Abrindo o mapa do corpo…');
  let desenhou = false;
  const historico = [];

  (async () => {
    try {
      const pdfjs = await carregarPdfjs();
      const pdf = await pdfjs.getDocument({ data: await pegarModelo() }).promise;
      const pag = await pdf.getPage(2);
      const vp = pag.getViewport({ scale: ESCALA_MAPA });
      [fundo, desenho].forEach((c) => { c.width = Math.round(vp.width); c.height = Math.round(vp.height); });
      await pag.render({ canvasContext: fundo.getContext('2d'), viewport: vp }).promise;
      statusMapa.textContent = 'Pinte com o mouse (ou o dedo, no celular/tablet) as áreas com alteração sensitiva.';
    } catch (e) {
      statusMapa.textContent = 'Não consegui abrir o mapa do corpo: ' + e.message + ' — o verso sai em branco.';
    }
  })();

  const ferramenta = { cor: '#D32F2F', largura: 10, modo: 'marca' };
  const CORES = [['#D32F2F', 'Vermelho'], ['#1565C0', 'Azul'], ['#2E7D32', 'Verde'], ['#111111', 'Preto']];
  const LARGURAS = [['Fina', 4], ['Média', 10], ['Grossa', 22]];

  const botoesCor = CORES.map(([cor, nome]) => h('button', {
    type: 'button', class: 'enmg-cor' + (cor === ferramenta.cor ? ' ativo' : ''), title: nome, style: { background: cor },
    onclick: (ev) => { ferramenta.cor = cor; if (ferramenta.modo === 'borracha') escolherModo('marca'); botoesCor.forEach((b) => b.classList.toggle('ativo', b === ev.currentTarget)); }
  }));
  const botoesLargura = LARGURAS.map(([nome, l]) => h('button', {
    type: 'button', class: 'btn pequeno' + (l === ferramenta.largura ? ' ativo' : ''),
    onclick: (ev) => { ferramenta.largura = l; botoesLargura.forEach((b) => b.classList.toggle('ativo', b === ev.currentTarget)); }
  }, nome));
  const botoesModo = {
    marca: h('button', { type: 'button', class: 'btn pequeno ativo', title: 'Pinta transparente: dá para ver o desenho por baixo', onclick: () => escolherModo('marca') }, '🖍️ Marca-texto'),
    caneta: h('button', { type: 'button', class: 'btn pequeno', title: 'Traço cheio, para contornos e hachuras', onclick: () => escolherModo('caneta') }, '✏️ Caneta'),
    borracha: h('button', { type: 'button', class: 'btn pequeno', onclick: () => escolherModo('borracha') }, '🧽 Borracha')
  };
  function escolherModo(m) {
    ferramenta.modo = m;
    Object.entries(botoesModo).forEach(([k, b]) => b.classList.toggle('ativo', k === m));
    desenho.classList.toggle('borracha', m === 'borracha');
  }
  const botaoDesfazer = h('button', { type: 'button', class: 'btn pequeno', onclick: desfazer }, '↩️ Desfazer');
  const botaoLimparMapa = h('button', { type: 'button', class: 'btn pequeno', onclick: limparMapa }, '🗑️ Limpar o mapa');

  // camada do traço atual (o marca-texto não escurece onde o traço passa duas vezes)
  const traco = h('canvas');
  let pontos = null;
  function ponto(ev) {
    const r = desenho.getBoundingClientRect();
    return { x: (ev.clientX - r.left) * desenho.width / r.width, y: (ev.clientY - r.top) * desenho.height / r.height };
  }
  function redesenharTraco() {
    const ctx = traco.getContext('2d');
    ctx.clearRect(0, 0, traco.width, traco.height);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.lineWidth = ferramenta.largura * (ferramenta.modo === 'borracha' ? 2 : 1) * ESCALA_MAPA / 2;
    ctx.strokeStyle = ferramenta.modo === 'borracha' ? '#000' : ferramenta.cor;
    ctx.fillStyle = ctx.strokeStyle;
    if (pontos.length === 1) {
      ctx.beginPath(); ctx.arc(pontos[0].x, pontos[0].y, ctx.lineWidth / 2, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.beginPath(); ctx.moveTo(pontos[0].x, pontos[0].y);
      for (let i = 1; i < pontos.length; i++) ctx.lineTo(pontos[i].x, pontos[i].y);
      ctx.stroke();
    }
  }
  function mostrarTraco() {
    // mostra o desenho já feito + o traço atual
    const ctx = desenho.getContext('2d');
    ctx.putImageData(historico[historico.length - 1], 0, 0);
    ctx.save();
    if (ferramenta.modo === 'borracha') ctx.globalCompositeOperation = 'destination-out';
    else if (ferramenta.modo === 'marca') ctx.globalAlpha = 0.4;
    ctx.drawImage(traco, 0, 0);
    ctx.restore();
  }
  desenho.addEventListener('pointerdown', (ev) => {
    if (!desenho.width) return;
    ev.preventDefault();
    desenho.setPointerCapture(ev.pointerId);
    traco.width = desenho.width; traco.height = desenho.height;
    historico.push(desenho.getContext('2d').getImageData(0, 0, desenho.width, desenho.height));
    if (historico.length > 40) historico.splice(0, historico.length - 40);
    pontos = [ponto(ev)];
    redesenharTraco(); mostrarTraco();
  });
  desenho.addEventListener('pointermove', (ev) => {
    if (!pontos) return;
    const eventos = ev.getCoalescedEvents ? ev.getCoalescedEvents() : [ev];
    eventos.forEach((e) => pontos.push(ponto(e)));
    redesenharTraco(); mostrarTraco();
  });
  const terminar = () => {
    if (!pontos) return;
    pontos = null;
    desenhou = true;
  };
  desenho.addEventListener('pointerup', terminar);
  desenho.addEventListener('pointercancel', terminar);

  function desfazer() {
    if (!historico.length) return;
    desenho.getContext('2d').putImageData(historico.pop(), 0, 0);
    if (!historico.length) desenhou = false;
  }
  function limparMapa() {
    if (!desenho.width) return;
    const ctx = desenho.getContext('2d');
    historico.push(ctx.getImageData(0, 0, desenho.width, desenho.height));
    ctx.clearRect(0, 0, desenho.width, desenho.height);
    desenhou = false;
  }
  function mapaVazio() {
    if (!desenho.width || !desenhou) return true;
    const px = desenho.getContext('2d').getImageData(0, 0, desenho.width, desenho.height).data;
    for (let i = 3; i < px.length; i += 16) if (px[i]) return false;
    return true;
  }
  const mapaPng = () => new Promise((ok, erro) => desenho.toBlob((b) => (b ? b.arrayBuffer().then(ok, erro) : erro(new Error('desenho vazio'))), 'image/png'));

  // ============================================================
  // GERAR
  // ============================================================
  const valores = () => ({
    nome: f.nome.value, nascimento: f.nascimento.value, sexo: f.sexo.value, cns: f.cns.value, cpf: f.cpf.value, rg: f.rg.value,
    mae: f.mae.value, telefone: f.telefone.value, cep: f.cep.value,
    logradouro: f.logradouro.value, numero: f.numero.value, complemento: f.complemento.value, bairro: f.bairro.value,
    municipio: f.municipio.value, uf: f.uf.value,
    estab_nome: f.estab_nome.value, estab_cnes: f.estab_cnes.value,
    clinicos: textos.clinicos.value, motor: textos.motor.value, sensitivo: textos.sensitivo.value,
    segmentos: Object.keys(segs).filter((s) => segs[s].checked),
    outros: outros.value, data_solic: dataSolic.value
  });

  async function gerar(botao, acao) {
    if (!f.nome.value.trim()) { toast('Escolha o paciente ou digite o nome.', 'Atenção', 'aviso'); return; }
    if (f.nascimento.value && !/^\d{2}\/\d{2}\/\d{4}$/.test(f.nascimento.value)) { toast('Data de nascimento no formato dd/mm/aaaa.', 'Atenção', 'aviso'); return; }
    if (dataSolic.value && !/^\d{2}\/\d{2}\/\d{4}$/.test(dataSolic.value)) { toast('Data da solicitação no formato dd/mm/aaaa (ou deixe em branco).', 'Atenção', 'aviso'); return; }
    if (fonteMedida) {
      const naoCabe = Object.keys(textos).filter((k) => !arrumarBloco(textoSeguro(textos[k].value, fonteMedida), fonteMedida, k).cabe);
      if (naoCabe.length) {
        alerta('Texto grande demais', 'Não cabe no papel: <b>' + naoCabe.map((k) => esc(BLOCOS[k].rotulo)).join(', ') + '</b>. Resuma o texto para não ficar nada de fora.');
        return;
      }
    }
    await comCarregando(botao, 'Gerando…', async () => {
      try {
        const png = mapaVazio() ? null : await mapaPng();
        const bytes = await gerarEnmg(valores(), png, await pegarModelo());
        if (acao === 'abrir') abrirPdf(bytes);
        else baixarPdf(bytes, nomeArquivoEnmg(f.nome.value));
      } catch (e) {
        alerta('Não consegui gerar', esc(e.message));
      }
    });
  }
  const botaoBaixar = h('button', { type: 'button', class: 'btn principal' }, '⬇️ Baixar PDF');
  botaoBaixar.addEventListener('click', () => gerar(botaoBaixar, 'baixar'));
  const botaoAbrir = h('button', { type: 'button', class: 'btn' }, '🖨️ Abrir para imprimir');
  botaoAbrir.addEventListener('click', () => gerar(botaoAbrir, 'abrir'));
  const botaoLimpar = h('button', { type: 'button', class: 'btn', onclick: () => {
    Object.entries(f).forEach(([k, el]) => { if (el.tagName === 'INPUT' && !['municipio', 'uf', 'estab_nome', 'estab_cnes'].includes(k)) el.value = ''; });
    f.sexo.value = '';
    Object.values(textos).forEach((t) => { t.value = ''; });
    Object.values(segs).forEach((c) => { c.checked = false; });
    outros.value = ''; dataSolic.value = hojeBR();
    if (desenho.width) { desenho.getContext('2d').clearRect(0, 0, desenho.width, desenho.height); historico.length = 0; desenhou = false; }
    mostrarIdade(); conferirDocs(); Object.keys(textos).forEach(medir); campoBusca.focus();
  } }, '✨ Limpar tudo');

  // ============================================================
  // TELA
  // ============================================================
  area.append(
    h('div', { class: 'titulo-tela' }, h('div', null,
      h('h1', null, '⚡ Eletroneuromiografia'),
      h('p', null, 'Formulário do Estado preenchido na tela: identificação, parte clínica e o mapa do corpo do verso. Sai o PDF oficial, pronto para assinar e carimbar.'))),
    h('div', { class: 'enmg-grade' },
      h('div', null,
        h('section', { class: 'card' }, h('h2', null, '1. Paciente'), h('div', { class: 'card-conteudo' },
          bloco('Buscar no cadastro', campoBusca), resultados,
          bloco('Nome completo', f.nome),
          h('div', { class: 'enmg-linha c3' },
            h('div', { class: 'campo' }, h('label', null, 'Nascimento', idadeTxt), f.nascimento),
            bloco('Sexo', f.sexo), bloco('Telefone', f.telefone)),
          h('div', { class: 'enmg-linha c3' }, bloco('Cartão SUS', f.cns), bloco('CPF', f.cpf), bloco('RG', f.rg)),
          avisoDoc,
          bloco('Nome da mãe', f.mae),
          h('div', { class: 'enmg-linha c4' }, bloco('CEP', f.cep), bloco('Número', f.numero), bloco('Complemento', f.complemento), bloco('UF', f.uf)),
          statusCep,
          h('div', { class: 'enmg-linha c3' }, bloco('Rua', f.logradouro), bloco('Bairro', f.bairro), bloco('Município', f.municipio)),
          bloco('Estabelecimento solicitante', f.estab), blocoEstabManual)),
        h('section', { class: 'card' }, h('h2', null, '2. Parte clínica'), h('div', { class: 'card-conteudo' },
          bloco('A – Dados clínicos', textos.clinicos), cabeTxt.clinicos,
          bloco('B1 – Déficit motor', textos.motor), cabeTxt.motor,
          bloco('B2 – Déficit sensitivo', textos.sensitivo), cabeTxt.sensitivo,
          h('div', { class: 'campo', style: { marginBottom: 0 } }, h('label', null, '3. Segmentos a serem examinados')),
          linhaSegs,
          h('div', { class: 'enmg-linha c2' }, bloco('Outros segmentos', outros), bloco('Data da solicitação', dataSolic)),
          h('p', { class: 'pequeno mudo', style: { margin: '-4px 0 0' } },
            'MSD/MSE = membro superior direito/esquerdo · MID/MIE = membro inferior direito/esquerdo. A data pode ficar em branco para o médico datar.')))),
      h('div', null,
        h('section', { class: 'card' }, h('h2', null, '3. Verso — alterações sensitivas'), h('div', { class: 'card-conteudo' },
          statusMapa,
          h('div', { class: 'enmg-mapa-barra' },
            botoesModo.marca, botoesModo.caneta, botoesModo.borracha,
            h('span', { class: 'sep' }), ...botoesCor,
            h('span', { class: 'sep' }), ...botoesLargura,
            h('span', { class: 'sep' }), botaoDesfazer, botaoLimparMapa),
          h('div', { class: 'enmg-mapa' }, folha),
          h('div', { class: 'enmg-botoes' }, botaoBaixar, botaoAbrir, botaoLimpar),
          h('p', { class: 'pequeno mudo', style: { marginBottom: 0 } },
            '🔒 Feito no seu computador: os dados não são gravados e não gastam IA. Confira o PDF antes de imprimir.'))))));
  campoBusca.focus();
}
