/**
 * PEDIDOS DE CADASTRO — a profissional não acha o paciente no cadastro e pede
 * ao administrativo para cadastrar (com o espelho do CELK). O administrativo
 * vê um aviso destacado no topo, com som, e cadastra pela tela Pacientes.
 *
 *  • botaoPedirCadastro(termo)  — botão para as telas de formulário
 *  • linhaMeusPedidos()         — "📨 Meus pedidos" (situação de cada um)
 *  • iniciarAvisoPedidos(onde)  — aviso + som para o administrativo (app.js)
 */
import * as dados from '../dados.js';
import { h, modal, toast, confirmar, comCarregando } from '../ui.js';
import { esc } from './texto.js';

export const ESTILO_PEDIDOS = `
.ped-aviso { display: none; align-items: center; gap: 12px; flex-wrap: wrap; background: #FFF4CC; border-bottom: 3px solid #E0A800; color: #5C4300;
  padding: 10px 18px; font-weight: 700; font-size: 14px; }
.ped-aviso.ativo { display: flex; animation: ped-pisca 1.2s ease-in-out 3; }
.ped-aviso .btn { background: #fff; }
@keyframes ped-pisca { 50% { background: #FFE07A; } }
.ped-lista { display: flex; flex-direction: column; gap: 8px; max-height: 60vh; overflow-y: auto; }
.ped-item { border: 1px solid var(--borda-card); border-radius: 8px; padding: 9px 11px; background: #fff; }
.ped-item b { color: var(--primaria); }
.ped-item .meta { font-size: 12px; color: var(--rotulo); margin-top: 2px; }
.ped-item .recado { font-size: 13px; margin-top: 4px; background: #F7F9FA; border-radius: 5px; padding: 4px 7px; }
.ped-item .acoes { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 7px; }
.ped-sit { display: inline-block; font-size: 11.5px; font-weight: 700; border-radius: 10px; padding: 1px 8px; margin-left: 6px; }
.ped-sit.pendente { background: #FFF4CC; color: #7A5A00; }
.ped-sit.atendido { background: #DCF2E3; color: #1F5C38; }
.ped-sit.recusado { background: #FBE2E2; color: #8A1C1C; }
.ped-meus { font-size: 12.5px; margin: -2px 0 10px; }
.ped-meus a { cursor: pointer; }
`;

function estilo() {
  if (!document.getElementById('estilo-pedidos')) document.head.appendChild(h('style', { id: 'estilo-pedidos' }, ESTILO_PEDIDOS));
}

const quando = (iso) => {
  const d = new Date(iso);
  return d.toLocaleDateString('pt-BR') + ' às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
};
const SIT = { pendente: '⏳ aguardando', atendido: '✅ cadastrado', recusado: '✖ não cadastrado' };
const selo = (s) => h('span', { class: 'ped-sit ' + s }, SIT[s] || s);

// ============================================================
// LADO DA PROFISSIONAL
// ============================================================
/** Janela para pedir o cadastro de um paciente. */
export function abrirPedido(termoInicial = '', aoEnviar) {
  estilo();
  const termo = h('input', { type: 'text', value: String(termoInicial || '').trim(), placeholder: 'Cole o Cartão SUS (ou CPF, ou o nome completo)' });
  const recado = h('textarea', { rows: 2, maxlength: 300, placeholder: 'Opcional. Ex.: preciso para hoje, laudo de AIH' });
  const status = h('div');
  const janela = modal({
    titulo: '📨 Pedir cadastro ao administrativo',
    conteudo: h('div', null,
      h('p', { class: 'mudo pequeno', style: { marginTop: 0 } }, 'O administrativo recebe um aviso, cadastra o paciente pelo espelho do CELK e você é avisada aqui. Depois é só colar o Cartão SUS na busca.'),
      h('div', { class: 'campo' }, h('label', null, 'Paciente'), termo),
      h('div', { class: 'campo' }, h('label', null, 'Recado'), recado),
      status),
    botoes: [{ texto: 'Cancelar' }, { texto: 'Enviar pedido', classe: 'principal', acao: async (fechar) => {
      if (termo.value.trim().length < 3) { status.innerHTML = '<div class="msg erro">Cole o Cartão SUS, o CPF ou o nome do paciente.</div>'; return; }
      const botao = janela.el.querySelector('.modal-rodape .principal');
      await comCarregando(botao, 'Enviando…', async () => {
        try {
          await dados.criarPedidoCadastro(termo.value, recado.value);
          fechar();
          toast('O administrativo vai receber o aviso.', '📨 Pedido enviado', 'ok', 5);
          if (aoEnviar) aoEnviar();
        } catch (e) { status.innerHTML = '<div class="msg erro">' + esc(e.message) + '</div>'; }
      });
    } }]
  });
  setTimeout(() => (termo.value ? recado : termo).focus(), 50);
}

/** Botão "Pedir cadastro" para quando a busca não acha o paciente. */
export function botaoPedirCadastro(termo, aoEnviar) {
  return h('button', { type: 'button', class: 'btn pequeno', onclick: (ev) => { ev.stopPropagation(); abrirPedido(termo, aoEnviar); } }, '📨 Pedir cadastro ao administrativo');
}

/** Linha "📨 Meus pedidos de cadastro: 1 aguardando · 2 cadastrados" (abre a lista). */
export function linhaMeusPedidos() {
  estilo();
  const linha = h('div', { class: 'ped-meus mudo' });
  const atualizar = async () => {
    try {
      const lista = await dados.listarPedidosCadastro({ limite: 30 });
      linha.innerHTML = '';
      if (!lista.length) return;
      const n = (s) => lista.filter((p) => p.status === s).length;
      const partes = [n('pendente') ? n('pendente') + ' aguardando' : '', n('atendido') ? n('atendido') + ' cadastrado(s)' : '', n('recusado') ? n('recusado') + ' não cadastrado(s)' : ''].filter(Boolean);
      linha.append('📨 ', h('a', { onclick: () => listaMeus(lista, atualizar) }, 'Meus pedidos de cadastro'), ': ' + partes.join(' · '));
    } catch (e) { /* sem a tabela ou sem rede: não mostra nada */ }
  };
  linha.atualizar = atualizar;
  atualizar();
  return linha;
}

function listaMeus(lista, atualizar) {
  const corpo = h('div', { class: 'ped-lista' }, ...lista.map((p) => h('div', { class: 'ped-item' },
    h('div', null, h('b', null, p.termo), selo(p.status)),
    h('div', { class: 'meta' }, 'Pedido em ' + quando(p.criado_em) + (p.atendido_em ? ' · respondido em ' + quando(p.atendido_em) : '')),
    p.recado ? h('div', { class: 'recado' }, '📝 ' + p.recado) : null,
    p.resposta ? h('div', { class: 'recado' }, '💬 Administrativo: ' + p.resposta) : null,
    p.status === 'atendido' ? h('div', { class: 'meta' }, 'Cole o Cartão SUS na busca do cadastro para preencher o formulário.') : null,
    p.status === 'pendente' ? h('div', { class: 'acoes' }, h('button', { type: 'button', class: 'btn pequeno', onclick: async () => {
      try { await dados.cancelarPedidoCadastro(p.id); toast('Pedido cancelado.', '', 'ok', 3); janela.fechar(); atualizar(); } catch (e) { toast(e.message, 'Erro', 'erro'); }
    } }, 'Cancelar pedido')) : null)));
  const janela = modal({ titulo: '📨 Meus pedidos de cadastro', largura: 560, conteudo: corpo, botoes: [{ texto: 'Fechar' }] });
}

// ============================================================
// LADO DO ADMINISTRATIVO
// ============================================================
let ultimoTotal = null;
let timer = null;
let somCtx = null;
let somPendente = false;      // chegou pedido mas o navegador ainda não deixou tocar

/**
 * O navegador só deixa a página tocar som depois de um clique nela.
 * Então o som é "destravado" no primeiro clique; se chegou pedido antes
 * disso, ele toca nesse primeiro clique.
 */
function destravarSom() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  if (!somCtx) somCtx = new Ctx();
  const tocar = () => { if (somPendente) { somPendente = false; tocarAviso(); } };
  if (somCtx.state === 'suspended') somCtx.resume().then(tocar).catch(() => {}); else tocar();
}
['pointerdown', 'keydown'].forEach((ev) => document.addEventListener(ev, destravarSom, { capture: true }));

/** Dois toques curtos (sem arquivo de som). */
function tocarAviso() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!somCtx) somCtx = new Ctx();
    const ctx = somCtx;
    if (ctx.state !== 'running') { somPendente = true; ctx.resume().catch(() => {}); return; }
    [[880, 0], [1175, 0.22]].forEach(([freq, t]) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.2);
      o.connect(g); g.connect(ctx.destination);
      o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.22);
    });
  } catch (e) { /* sem som */ }
}

/**
 * Aviso destacado no topo (abaixo do menu), conferido a cada 45 s.
 * Toca o som quando chega pedido novo com o site aberto.
 */
export function iniciarAvisoPedidos(onde) {
  estilo();
  const texto = h('span');
  const aviso = h('div', { class: 'ped-aviso', role: 'status' }, texto,
    h('button', { type: 'button', class: 'btn pequeno', onclick: () => abrirListaAdm() }, 'Ver pedidos'));
  onde.appendChild(aviso);
  const conferir = async () => {
    try {
      const n = await dados.contarPedidosPendentes();
      texto.textContent = '🔔 ' + n + (n === 1 ? ' pedido de cadastro de paciente esperando você' : ' pedidos de cadastro de paciente esperando você');
      aviso.classList.toggle('ativo', n > 0);
      if ((ultimoTotal === null && n > 0) || (ultimoTotal !== null && n > ultimoTotal)) {
        tocarAviso();
        aviso.classList.remove('ativo'); void aviso.offsetWidth; aviso.classList.add('ativo');   // pisca de novo
      }
      ultimoTotal = n;
    } catch (e) { /* tenta de novo no próximo ciclo */ }
  };
  clearInterval(timer);
  timer = setInterval(conferir, 45000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) conferir(); });
  window.addEventListener('pedidos-mudaram', conferir);
  conferir();
}

/** Lista dos pedidos para o administrativo, com as ações. */
export async function abrirListaAdm() {
  estilo();
  let lista = [];
  try { lista = await dados.listarPedidosCadastro({ limite: 60 }); } catch (e) { toast(e.message, 'Erro', 'erro'); return; }
  const pend = lista.filter((p) => p.status === 'pendente');
  const resolvidos = lista.filter((p) => p.status !== 'pendente').slice(0, 10);
  const item = (p) => {
    const campoResp = h('input', { type: 'text', maxlength: 300, placeholder: 'Resposta para ' + (p.criado_por_nome || 'a profissional') + ' (opcional). Ex.: cadastrado, pode buscar pelo Cartão SUS' });
    return h('div', { class: 'ped-item' },
    h('div', null, h('b', null, p.termo), selo(p.status)),
    h('div', { class: 'meta' }, 'Pedido por ' + (p.criado_por_nome || 'profissional') + ' em ' + quando(p.criado_em)),
    p.recado ? h('div', { class: 'recado' }, '📝 ' + p.recado) : null,
    p.resposta ? h('div', { class: 'recado' }, '💬 ' + p.resposta) : null,
    p.status === 'pendente' ? h('div', { class: 'campo', style: { margin: '8px 0 0' } }, h('label', null, '💬 Responder'), campoResp) : null,
    p.status === 'pendente' ? h('div', { class: 'acoes' },
      h('button', { type: 'button', class: 'btn pequeno principal', onclick: () => {
        janela.fechar();
        // a resposta escrita vai junto quando o paciente for salvo
        try { sessionStorage.setItem('pedido-resposta-' + p.id, campoResp.value.trim()); } catch (e) { /* sem problema */ }
        // a tela Pacientes lê o número do pedido no endereço e abre o "Novo paciente" já com ele
        location.hash = '#/pacientes/pedido/' + p.id;
      } }, '➕ Cadastrar agora'),
      h('button', { type: 'button', class: 'btn pequeno', onclick: () => responder(p, 'atendido', campoResp.value.trim() || 'Já estava cadastrado, pode buscar pelo Cartão SUS') }, '✅ Já está no cadastro'),
      h('button', { type: 'button', class: 'btn pequeno', onclick: () => {
        if (!campoResp.value.trim()) { campoResp.focus(); campoResp.placeholder = 'Escreva o motivo aqui (ela vai ler) e clique de novo'; toast('Escreva o motivo no campo "Responder".', 'Falta o motivo', 'aviso', 4); return; }
        responder(p, 'recusado', campoResp.value.trim());
      } }, '✖ Não dá para cadastrar')) : null);
  };
  async function responder(p, status, resposta = '') {
    if (status === 'atendido' && !await confirmar('Marcar como atendido', 'Avisar que <b>' + esc(p.termo) + '</b> já está no cadastro?', { sim: 'Sim, avisar' })) return;
    try {
      await dados.responderPedidoCadastro(p.id, status, { resposta });
      toast('Resposta enviada para ' + (p.criado_por_nome || 'a profissional') + '.', '✅ Pronto', 'ok', 4);
      janela.fechar();
      window.dispatchEvent(new Event('pedidos-mudaram'));
    } catch (e) { toast(e.message, 'Erro', 'erro'); }
  }
  const janela = modal({
    titulo: '🔔 Pedidos de cadastro de paciente', largura: 600,
    conteudo: h('div', null,
      pend.length ? h('div', { class: 'ped-lista' }, ...pend.map(item)) : h('p', { class: 'mudo' }, 'Nenhum pedido esperando. 🎉'),
      resolvidos.length ? h('details', { style: { marginTop: '12px' } }, h('summary', { class: 'pequeno' }, 'Últimos respondidos'),
        h('div', { class: 'ped-lista', style: { marginTop: '8px' } }, ...resolvidos.map(item))) : null),
    botoes: [{ texto: 'Fechar' }]
  });
}
