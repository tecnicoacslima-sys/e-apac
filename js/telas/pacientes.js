/**
 * PACIENTES (antes: aba PACIENTES) — buscar, corrigir, cadastrar e excluir.
 * "Novo paciente" lê o espelho do CELK (PDF). Quando vem de um pedido de
 * cadastro de uma profissional (lib/pedidos.js), o pedido é atendido ao salvar.
 */
import * as dados from '../dados.js';
import { h, modal, confirmar, toast, atrasar, comCarregando } from '../ui.js';
import { esc, isoParaBR, brParaISO, mascararData } from '../lib/texto.js';
import { motivoCNSInvalido, validarCPF, soDigitos } from '../lib/validacao.js';
import { extrairTextoPdf } from '../lib/pdf-texto.js';
import { interpretarTextoEspelho, camposFaltantes } from '../lib/espelho-celk.js';

let pagina = 0;
let termo = '';
let corpoTabela, infoTotal, botoesPagina;

export async function montar(area) {
  pagina = 0; termo = '';
  const busca = h('input', { type: 'search', placeholder: 'Nome, Cartão SUS ou CPF', style: { minWidth: '280px' } });
  const recarregar = atrasar(() => { pagina = 0; termo = busca.value; carregar(); });
  busca.addEventListener('input', recarregar);

  corpoTabela = h('tbody');
  infoTotal = h('span', { class: 'mudo pequeno' });
  botoesPagina = h('div', { class: 'botoes' });

  area.append(
    h('div', { class: 'titulo-tela' },
      h('div', null, h('h1', null, '👤 Pacientes'), h('p', null, 'Cadastro de pacientes da unidade. Clique numa linha para corrigir.')),
      h('button', { class: 'btn principal', onclick: () => editar(null) }, '➕ Novo paciente')),
    h('div', { class: 'card' }, h('div', { class: 'card-conteudo' },
      h('div', { class: 'filtros' }, h('div', { class: 'campo' }, h('label', null, 'Buscar'), busca), infoTotal),
      h('div', { class: 'tabela-rolagem' }, h('table', { class: 'tabela' },
        h('thead', null, h('tr', null, h('th', null, 'Nome'), h('th', null, 'Cartão SUS'), h('th', null, 'Nascimento'),
          h('th', null, 'CPF'), h('th', null, 'Telefone'))),
        corpoTabela)),
      h('div', { style: { marginTop: '10px' } }, botoesPagina))));
  busca.focus();
  await carregar();
  // veio do aviso "Pedidos de cadastro" (#/pacientes/pedido/123) → abre o Novo paciente com o pedido
  await abrirPedidoDoEndereco();
}

async function abrirPedidoDoEndereco() {
  const m = location.hash.match(/^#\/pacientes\/pedido\/(\d+)/);
  if (!m) return;
  history.replaceState(null, '', '#/pacientes');      // recarregar a página não abre de novo
  try {
    const lista = await dados.listarPedidosCadastro({ limite: 100 });
    const ped = lista.find((x) => String(x.id) === m[1]);
    if (!ped) { toast('Não achei esse pedido.', 'Pedido de cadastro', 'aviso'); return; }
    if (ped.status !== 'pendente') { toast('Esse pedido já foi respondido.', 'Pedido de cadastro', 'aviso'); return; }
    try { ped.resposta_rascunho = sessionStorage.getItem('pedido-resposta-' + ped.id) || ''; sessionStorage.removeItem('pedido-resposta-' + ped.id); } catch (e) { /* ok */ }
    editar(null, ped);
  } catch (e) { toast(e.message, 'Erro', 'erro'); }
}

async function carregar() {
  corpoTabela.innerHTML = '<tr><td colspan="5"><div class="carregando"><span class="spinner"></span>Carregando…</div></td></tr>';
  try {
    const r = await dados.listarPacientes(termo, pagina, 50);
    corpoTabela.innerHTML = '';
    if (!r.lista.length) corpoTabela.innerHTML = '<tr><td colspan="5" class="vazio-tabela">Nenhum paciente encontrado.</td></tr>';
    r.lista.forEach((p) => {
      const cnsRuim = p.cns && motivoCNSInvalido(p.cns);
      corpoTabela.appendChild(h('tr', { style: { cursor: 'pointer' }, onclick: () => editar(p.id) },
        h('td', null, h('strong', null, p.nome)),
        h('td', { title: cnsRuim || '' }, (p.cns || '—') + (cnsRuim ? ' ⚠️' : '')),
        h('td', null, isoParaBR(p.nascimento)),
        h('td', null, p.cpf || ''),
        h('td', null, p.telefone || '')));
    });
    infoTotal.textContent = r.total.toLocaleString('pt-BR') + ' paciente(s)';
    botoesPagina.innerHTML = '';
    const paginas = Math.ceil(r.total / 50);
    if (paginas > 1) {
      botoesPagina.append(
        h('button', { class: 'btn pequeno', disabled: pagina === 0, onclick: () => { pagina--; carregar(); } }, '← Anterior'),
        h('span', { class: 'mudo pequeno' }, 'Página ' + (pagina + 1) + ' de ' + paginas),
        h('button', { class: 'btn pequeno', disabled: pagina >= paginas - 1, onclick: () => { pagina++; carregar(); } }, 'Próxima →'));
    }
  } catch (e) {
    corpoTabela.innerHTML = '<tr><td colspan="5"><div class="msg erro">' + esc(e.message) + '</div></td></tr>';
  }
}

const CAMPOS = [
  { k: 'nome', rot: 'Nome completo', largo: true },
  { k: 'cns', rot: 'Cartão SUS (CNS)', num: 15 },
  { k: 'cpf', rot: 'CPF', num: 11 },
  { k: 'nascimento', rot: 'Data de nascimento', data: true },
  { k: 'sexo', rot: 'Sexo', lista: ['', 'Masculino', 'Feminino'] },
  { k: 'nome_mae', rot: 'Nome da mãe', largo: true },
  { k: 'telefone', rot: 'Telefone (com DDD)', num: 11 },
  { k: 'cep', rot: 'CEP', num: 8 },
  { k: 'numero', rot: 'Número' },
  { k: 'complemento', rot: 'Complemento' },
  { k: 'prontuario', rot: 'Nº prontuário' }
];

async function editar(id, pedido = null) {
  let p = { nome: '', cns: '', cpf: '', nascimento: null, sexo: '', nome_mae: '', telefone: '', cep: '', numero: '', complemento: '', prontuario: '' };
  if (id) p = await dados.pacientePorId(id);
  if (pedido) {
    // o que a profissional colou: Cartão SUS, CPF ou nome
    const d = soDigitos(pedido.termo);
    if (d.length === 15 && d.length === pedido.termo.replace(/[\s.\-]/g, '').length) p.cns = d;
    else if (d.length === 11 && d.length === pedido.termo.replace(/[\s.\-]/g, '').length) p.cpf = d;
    else p.nome = String(pedido.termo).toUpperCase();
  }

  const ent = {};
  const status = h('div');
  const grade = h('div', { class: 'form-simples' }, ...CAMPOS.map((c) => {
    let el;
    const valor = c.data ? isoParaBR(p[c.k]) : (p[c.k] || '');
    if (c.lista) el = h('select', null, ...c.lista.map((o) => h('option', { value: o, selected: o === valor }, o || '—')));
    else el = h('input', { type: 'text', value: valor, maxlength: c.data ? 10 : (c.num || null), inputmode: c.num || c.data ? 'numeric' : null });
    if (c.data) el.addEventListener('input', () => { el.value = mascararData(el.value); });
    if (c.num) el.addEventListener('input', () => { el.value = soDigitos(el.value).substring(0, c.num); });
    ent[c.k] = el;
    return h('div', { class: 'campo', style: c.largo ? { gridColumn: '1 / -1' } : null }, h('label', null, c.rot), el);
  }));

  // ---------- espelho do CELK → preenche o formulário ----------
  const arquivo = h('input', { type: 'file', accept: 'application/pdf,.pdf', style: { display: 'none' } });
  const bEspelho = h('button', { type: 'button', class: 'btn', onclick: () => arquivo.click() }, '📄 Ler espelho CELK');
  arquivo.addEventListener('change', async () => {
    const arq = arquivo.files[0]; if (!arq) return;
    await comCarregando(bEspelho, 'Lendo…', async () => {
      try {
        const t = await extrairTextoPdf(await arq.arrayBuffer());
        if (!t.temTexto) { status.innerHTML = '<div class="msg erro">Esse PDF parece ser uma imagem. Baixe o espelho direto do CELK.</div>'; return; }
        const d = interpretarTextoEspelho(t.texto);
        if (!d.nome) { status.innerHTML = '<div class="msg erro">Não achei o nome do paciente nesse PDF. Confira se é o espelho do CELK.</div>'; return; }
        const por = (k, v) => { if (ent[k] && v) ent[k].value = v; };
        por('nome', d.nome); por('cns', soDigitos(d.cns)); por('cpf', soDigitos(d.cpf)); por('nascimento', d.nascimento);
        if (d.sexo) ent.sexo.value = /^f/i.test(d.sexo) ? 'Feminino' : 'Masculino';
        por('nome_mae', d.mae); por('telefone', soDigitos(d.telefone)); por('cep', d.cep); por('numero', d.numCasa);
        por('complemento', d.complemento); por('prontuario', d.prontuario);
        const falta = camposFaltantes(d);
        status.innerHTML = falta.length ? '<div class="msg aviso">Lido do espelho. Confira: ' + esc(falta.join(', ')) + '.</div>'
          : '<div class="msg ok">✅ Dados lidos do espelho. Confira e salve.</div>';
      } catch (e) { status.innerHTML = '<div class="msg erro">' + esc(e.message) + '</div>'; }
      finally { arquivo.value = ''; }
    });
  });
  const faixaPedido = pedido ? h('div', { class: 'msg aviso', style: { marginBottom: '10px' } },
    '📨 Pedido de ', h('b', null, pedido.criado_por_nome || 'profissional'), ': ', h('b', null, pedido.termo),
    pedido.recado ? ' — ' + pedido.recado : '', h('br'), 'Ao salvar, ela recebe o aviso de que o paciente foi cadastrado.') : null;

  const janela = modal({
    titulo: id ? '✏️ Corrigir paciente' : '➕ Novo paciente',
    largura: 640,
    conteudo: h('div', null, faixaPedido,
      h('div', { style: { display: 'flex', justifyContent: 'flex-end', marginBottom: '8px' } }, bEspelho, arquivo),
      grade, status),
    botoes: [
      ...(id && !dados.souApoio() ? [{ texto: '🗑️ Excluir', classe: 'perigo', acao: async (fechar) => {
        if (!await confirmar('Excluir paciente', 'Excluir <b>' + esc(p.nome) + '</b> do cadastro? Isso não pode ser desfeito.', { sim: 'Excluir', perigo: true })) return;
        try { await dados.excluirPaciente(id); fechar(); toast(p.nome, '🗑️ Excluído'); carregar(); }
        catch (e) { status.innerHTML = '<div class="msg erro">' + esc(e.message) + '</div>'; }
      } }] : []),
      { texto: 'Cancelar' },
      { texto: 'Salvar', classe: 'principal', acao: async (fechar) => {
        const novo = { id };
        CAMPOS.forEach((c) => { novo[c.k] = ent[c.k].value.trim(); });
        const avisos = [];
        if (!novo.nome) { status.innerHTML = '<div class="msg erro">Digite o nome.</div>'; return; }
        if (novo.nascimento) {
          const iso = brParaISO(novo.nascimento);
          if (!iso) { status.innerHTML = '<div class="msg erro">Data de nascimento inválida (use dd/mm/aaaa).</div>'; return; }
          novo.nascimento = iso;
        } else novo.nascimento = null;
        if (novo.cns && motivoCNSInvalido(novo.cns)) avisos.push('Cartão SUS ' + motivoCNSInvalido(novo.cns));
        if (novo.cpf && !validarCPF(novo.cpf)) avisos.push('CPF com dígito errado');
        if (avisos.length && !await confirmar('⚠️ Conferir', 'Atenção: ' + esc(avisos.join(' · ')) + '.<br>Salvar mesmo assim?', { sim: 'Salvar mesmo assim' })) return;
        const botao = janela.el.querySelector('.modal-rodape .principal');
        await comCarregando(botao, 'Salvando…', async () => {
          try {
            const salvo = await dados.salvarPaciente(novo);
            if (pedido) {
              try {
                await dados.responderPedidoCadastro(pedido.id, 'atendido', { pacienteId: salvo && salvo.id, resposta: pedido.resposta_rascunho || 'Cadastrado, pode buscar pelo Cartão SUS' });
                window.dispatchEvent(new Event('pedidos-mudaram'));
              } catch (e) { toast('Paciente salvo, mas não consegui marcar o pedido: ' + e.message, '⚠️', 'aviso'); }
            }
            fechar(); toast(novo.nome.toUpperCase(), pedido ? '✅ Paciente salvo e pedido atendido' : '✅ Paciente salvo'); carregar();
          }
          catch (e) { status.innerHTML = '<div class="msg erro">' + esc(e.message) + '</div>'; }
        });
      } }
    ]
  });
}
