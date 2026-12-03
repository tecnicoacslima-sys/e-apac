/**
 * ADMIN (só você) — antes: planilha PAINEL_CONSUMO_IA.
 *   Unidades (ativo, limite, código de acesso à IA: programa de computador e planilha antiga)
 *   Usuários (convidar, ligar à unidade, papel)
 *   Consumo por mês e unidade + preços / margem / câmbio
 * 🧾 Fatura de consumo de IA em PDF: botão em cada linha de Consumo e preços.
 */
import * as dados from '../dados.js';
import { h, toast, modal, confirmar, comCarregando, alerta, baixarPdf } from '../ui.js';
import { montarFatura, nomeArquivoFatura } from '../lib/fatura.js';
import { gerarPdfFatura } from '../lib/pdf-fatura.js';
import { esc, fmtNum, rotuloMes, partesData } from '../lib/texto.js';

export async function montar(area) {
  const conteudo = h('div');
  const abas = h('div', { class: 'abas' });
  const abrir = (qual) => {
    abas.querySelectorAll('button').forEach((b) => b.classList.toggle('ativa', b.dataset.aba === qual));
    conteudo.innerHTML = '';
    ({ unidades: abaUnidades, usuarios: abaUsuarios, consumo: abaConsumo })[qual](conteudo);
  };
  [['unidades', '🏥 Unidades'], ['usuarios', '👥 Usuários'], ['consumo', '📊 Consumo e preços']]
    .forEach(([k, r]) => abas.appendChild(h('button', { 'data-aba': k, onclick: () => abrir(k) }, r)));
  area.append(
    h('div', { class: 'titulo-tela' }, h('div', null, h('h1', null, '🛡️ Administração'),
      h('p', null, 'Você vê e mexe nas unidades, usuários e consumo. Pacientes de outras unidades continuam invisíveis para você (LGPD).'))),
    abas, conteudo);
  abrir('unidades');
}

// ============================================================
// UNIDADES
// ============================================================
async function abaUnidades(area) {
  const corpo = h('tbody');
  const p = partesData();
  const mesAtual = p.ano + '-' + p.mes;

  const carregar = async () => {
    corpo.innerHTML = '<tr><td colspan="6"><div class="carregando"><span class="spinner"></span>Carregando…</div></td></tr>';
    try {
      const [unidades, resumo] = await Promise.all([dados.listarUnidades(), dados.resumoConsumo()]);
      const tokensMes = new Map(resumo.filter((r) => r.mes === mesAtual)
        .map((r) => [r.unidade_id, Number(r.tokens_entrada) + Number(r.tokens_saida)]));
      corpo.innerHTML = '';
      unidades.forEach((u) => {
        const usado = tokensMes.get(u.id) || 0;
        const limite = h('input', { class: 'celula', value: u.limite_mensal_tokens || '', placeholder: 'sem limite', style: { width: '120px' }, inputmode: 'numeric' });
        limite.addEventListener('change', async () => {
          const v = parseInt(limite.value.replace(/\D/g, ''), 10) || null;
          try { await dados.atualizarUnidade(u.id, { limite_mensal_tokens: v }); toast('Limite salvo.', u.nome, 'ok', 3); }
          catch (e) { toast(e.message, '❌', 'erro'); }
        });
        const ativo = h('input', { type: 'checkbox', checked: u.ativo, onchange: async (e) => {
          try { await dados.atualizarUnidade(u.id, { ativo: e.target.checked }); toast(e.target.checked ? 'IA ligada.' : 'IA desligada.', u.nome, 'ok', 3); }
          catch (err) { toast(err.message, '❌', 'erro'); e.target.checked = !e.target.checked; }
        } });
        corpo.appendChild(h('tr', null,
          h('td', null, h('strong', null, u.nome), h('div', { class: 'mudo pequeno' }, [u.municipio, u.uf].filter(Boolean).join('/'))),
          h('td', { class: 'centro' }, ativo),
          h('td', null, limite),
          h('td', { class: 'num' }, fmtNum(usado)),
          h('td', null, u.codigo_hash ? '✔ tem código' : h('span', { class: 'mudo' }, '—')),
          h('td', { class: 'direita', style: { whiteSpace: 'nowrap' } },
            h('button', { class: 'btn pequeno', onclick: () => gerarCodigo(u) }, '🔑 Código de acesso à IA'), ' ',
            u.id === dados.sessao.unidade.id ? null
              : h('button', { class: 'btn pequeno perigo', title: 'Apaga pacientes, protocolo, APACs e conferências desta unidade',
                  onclick: () => limparUnidade(u, carregar) }, '🧹 Limpar dados'))));
      });
    } catch (e) {
      corpo.innerHTML = '<tr><td colspan="6"><div class="msg erro">' + esc(e.message) + '</div></td></tr>';
    }
  };

  area.append(h('div', { class: 'card' }, h('div', { class: 'card-conteudo' },
    h('div', { class: 'botoes', style: { marginBottom: '10px' } },
      h('button', { class: 'btn principal', onclick: () => novaUnidade(carregar) }, '➕ Nova unidade')),
    h('div', { class: 'tabela-rolagem' }, h('table', { class: 'tabela' },
      h('thead', null, h('tr', null, h('th', null, 'Unidade'), h('th', { class: 'centro' }, 'IA ligada'),
        h('th', null, 'Limite mensal (tokens)'), h('th', { class: 'num' }, 'Usado no mês'), h('th', null, 'Código de IA'), h('th', null, ''))),
      corpo)),
    h('p', { class: 'mudo pequeno' }, 'Referência: uma Conferência de Espelhos com 4 documentos usa cerca de 14 mil tokens.'))));
  carregar();
}

async function novaUnidade(aoCriar) {
  const unidades = await dados.listarUnidades();
  const nome = h('input');
  const municipio = h('input', { value: dados.sessao.unidade.municipio });
  const uf = h('input', { value: dados.sessao.unidade.uf, maxlength: 2, style: { textTransform: 'uppercase' } });
  const limite = h('input', { placeholder: 'em branco = sem limite', inputmode: 'numeric' });
  const copiar = h('select', null, h('option', { value: '' }, '— não copiar —'),
    ...unidades.map((u) => h('option', { value: u.id, selected: u.id === dados.sessao.unidade.id }, u.nome)));
  const status = h('div');
  const janela = modal({
    titulo: '➕ Nova unidade',
    conteudo: h('div', null,
      h('div', { class: 'campo' }, h('label', null, 'Nome da unidade'), nome),
      h('div', { class: 'form-simples', style: { gridTemplateColumns: '1fr 80px' } },
        h('div', { class: 'campo' }, h('label', null, 'Município'), municipio),
        h('div', { class: 'campo' }, h('label', null, 'UF'), uf)),
      h('div', { class: 'campo' }, h('label', null, 'Limite mensal de tokens'), limite),
      h('div', { class: 'campo' }, h('label', null, 'Copiar CNES, profissionais e Referência SIGTAP de'), copiar),
      status),
    botoes: [{ texto: 'Cancelar' }, { texto: 'Criar', classe: 'principal', acao: async (fechar) => {
      const btn = janela.el.querySelector('.modal-rodape .principal');
      await comCarregando(btn, 'Criando…', async () => {
        try {
          await dados.criarUnidade({ nome: nome.value.trim(), municipio: municipio.value.trim(), uf: uf.value.trim().toUpperCase(),
            limite: parseInt(limite.value.replace(/\D/g, ''), 10) || null, copiarDe: copiar.value || null });
          fechar(); toast(nome.value, '✅ Unidade criada'); aoCriar();
        } catch (e) { status.innerHTML = '<div class="msg erro">' + esc(e.message) + '</div>'; }
      });
    } }]
  });
}

/** 🧹 Zera os dados de uma unidade (ex.: a Unidade Teste entre demonstrações). */
function limparUnidade(u, aoTerminar) {
  const cadastros = h('input', { type: 'checkbox' });
  const confirmacao = h('input', { placeholder: u.nome, autocomplete: 'off' });
  const status = h('div');
  const janela = modal({
    titulo: '🧹 Limpar dados · ' + u.nome,
    largura: 560,
    conteudo: h('div', null,
      h('div', { class: 'msg aviso', style: { marginTop: 0 } },
        h('b', null, 'Isto apaga de vez, sem volta: '),
        'pacientes, Protocolo/Check-list, APACs geradas e conferências de ', h('b', null, u.nome), '.'),
      h('p', { class: 'pequeno' }, 'Continuam: a unidade, os usuários ligados a ela e o histórico de consumo da IA.'),
      h('label', { style: { display: 'flex', gap: '8px', alignItems: 'flex-start', margin: '8px 0 12px', cursor: 'pointer' } },
        cadastros, h('span', null, 'Apagar também os cadastros: CNES, profissionais e Referência SIGTAP')),
      h('div', { class: 'campo' }, h('label', null, 'Para confirmar, digite o nome da unidade: ' + u.nome), confirmacao),
      status),
    botoes: [
      { texto: 'Cancelar' },
      { texto: '🧹 Apagar os dados', classe: 'perigo', acao: async () => {
        status.innerHTML = '';
        if (confirmacao.value.trim().replace(/\s+/g, ' ').toUpperCase() !== u.nome.trim().replace(/\s+/g, ' ').toUpperCase()) {
          status.innerHTML = '<div class="msg erro">Digite exatamente o nome da unidade: ' + esc(u.nome) + '</div>';
          return;
        }
        const btn = janela.el.querySelector('.modal-rodape .perigo');
        await comCarregando(btn, 'Apagando…', async () => {
          try {
            const r = await dados.limparUnidade(u.id, confirmacao.value, cadastros.checked);
            const linhas = [
              fmtNum(r.pacientes) + ' paciente(s)', fmtNum(r.protocolo) + ' linha(s) do protocolo',
              fmtNum(r.apacs) + ' APAC(s) gerada(s)', fmtNum(r.conferencias) + ' conferência(s)'];
            if (cadastros.checked) {
              linhas.push(fmtNum(r.estabelecimentos) + ' CNES', fmtNum(r.profissionais) + ' profissional(is)',
                fmtNum(r.referencia) + ' linha(s) da Referência SIGTAP');
            }
            janela.corpo.innerHTML = '';
            janela.corpo.appendChild(h('div', { class: 'msg ok', style: { marginTop: 0 } },
              h('b', null, '✅ ' + u.nome + ' foi limpa. Apagado:'),
              h('ul', { style: { margin: '6px 0 0 18px', padding: 0 } }, ...linhas.map((t) => h('li', null, t)))));
            janela.corpo.appendChild(h('p', { class: 'pequeno mudo' },
              'Os PDFs antigos dessa unidade não aparecem mais em lugar nenhum do sistema. Se quiser liberar o espaço, ' +
              'apague a pasta da unidade no Supabase ▸ Storage (o nome da pasta é o código ' + u.id + ').'));
            janela.definirBotoes([{ texto: 'Fechar', classe: 'principal' }]);
            if (aoTerminar) aoTerminar();
          } catch (e) {
            status.innerHTML = '<div class="msg erro">' + esc(e.message) + '</div>';
          }
        });
      } }
    ]
  });
}

async function gerarCodigo(u) {
  const ok = await confirmar('🔑 Código de acesso à IA',
    'Gerar um código novo para <b>' + esc(u.nome) + '</b>?<br><br>Ele liga a IA no <b>programa de computador</b> ' +
    '(Ferramentas ▸ Acesso à IA) e nas planilhas antigas. O consumo aparece no nome desta unidade. ' +
    (u.codigo_hash ? '<b>O código anterior para de valer na hora.</b>' : ''), { sim: 'Gerar código' });
  if (!ok) return;
  try {
    const codigo = await dados.gerarCodigoLegado(u.id);
    const url = (window.APAC_CONFIG.SUPABASE_URL || '').replace(/\/$/, '') + '/functions/v1/ia';
    const campo = (v) => h('input', { value: v, readonly: true, style: { width: '100%', fontFamily: 'monospace', padding: '7px' }, onclick: (e) => e.target.select() });
    modal({
      titulo: '🔑 ' + u.nome,
      conteudo: h('div', null,
        h('div', { class: 'campo' }, h('label', null, 'Código de acesso'), campo(codigo)),
        h('p', { class: 'pequeno', style: { marginTop: 0 } }, '💻 ', h('b', null, 'Programa de computador:'), ' cole o código em Ferramentas ▸ Acesso à IA.'),
        h('div', { class: 'campo' }, h('label', null, 'Endereço do servidor (só para planilha antiga, no lugar do /exec)'), campo(url)),
        h('div', { class: 'msg aviso' }, '⚠️ Copie e guarde o código agora. Ele não é gravado e não aparece de novo.')),
      botoes: [{ texto: 'Fechar', classe: 'principal' }]
    });
  } catch (e) {
    toast(e.message, '❌', 'erro');
  }
}

// ============================================================
// USUÁRIOS
// ============================================================
const TRATAMENTOS = ['', 'Dr.', 'Dra.', 'Enf.', 'Ft.', 'Psic.', 'Nutr.'];
async function abaUsuarios(area) {
  const corpo = h('tbody');
  let unidades = [];

  const carregar = async () => {
    corpo.innerHTML = '<tr><td colspan="5"><div class="carregando"><span class="spinner"></span>Carregando…</div></td></tr>';
    try {
      const [perfis, us] = await Promise.all([dados.listarPerfis(), dados.listarUnidades()]);
      unidades = us;
      corpo.innerHTML = '';
      perfis.forEach((p) => {
        const eu = p.user_id === dados.sessao.perfil.user_id;
        const selUn = h('select', { disabled: eu },
          h('option', { value: '' }, '— sem unidade —'),
          ...unidades.map((u) => h('option', { value: u.id, selected: u.id === p.unidade_id }, u.nome)));
        const selPapel = h('select', { disabled: eu },
          h('option', { value: 'usuario', selected: p.papel === 'usuario' }, 'Usuário'),
          h('option', { value: 'profissional', selected: p.papel === 'profissional' }, 'Profissional (médico, enfermeiro, fisio)'),
          h('option', { value: 'apoio', selected: p.papel === 'apoio' }, 'Apoio (coordenação, recepção)'),
          h('option', { value: 'admin', selected: p.papel === 'admin' }, 'Administrador'));
        const salvar = async (campos) => {
          try { await dados.atualizarPerfil(p.user_id, campos); toast('Salvo.', p.email, 'ok', 3); }
          catch (e) { toast(e.message, '❌', 'erro'); }
        };
        selUn.addEventListener('change', () => salvar({ unidade_id: selUn.value || null }));
        selPapel.addEventListener('change', () => salvar({ papel: selPapel.value }));
        // tratamento + nome: aparecem no canto de cima ("Dra. Naiara") e nos pedidos de cadastro
        const selTrat = h('select', { title: 'Tratamento' }, ...TRATAMENTOS.map((t) => h('option', { value: t, selected: (p.tratamento || '') === t }, t || '—')));
        const campoNome = h('input', { type: 'text', value: p.nome || '', placeholder: 'Nome', maxlength: 60, style: { minWidth: '140px' } });
        selTrat.addEventListener('change', () => salvar({ tratamento: selTrat.value }));
        campoNome.addEventListener('change', () => salvar({ nome: campoNome.value.trim() }));
        corpo.appendChild(h('tr', null,
          h('td', null, h('strong', null, p.email)),
          h('td', null, h('div', { style: { display: 'flex', gap: '4px' } }, selTrat, campoNome)),
          h('td', null, selUn), h('td', null, selPapel),
          h('td', { class: 'mudo pequeno' }, eu ? '(você)' : '')));
      });
    } catch (e) {
      corpo.innerHTML = '<tr><td colspan="5"><div class="msg erro">' + esc(e.message) + '</div></td></tr>';
    }
  };

  const convidar = () => {
    const email = h('input', { type: 'email' });
    const nome = h('input');
    const un = h('select', null, ...unidades.map((u) => h('option', { value: u.id }, u.nome)));
    const papel = h('select', null, h('option', { value: 'usuario' }, 'Usuário'),
      h('option', { value: 'profissional' }, 'Profissional (médico, enfermeiro, fisio)'), h('option', { value: 'apoio' }, 'Apoio (coordenação, recepção)'),
      h('option', { value: 'admin' }, 'Administrador'));
    const status = h('div');
    const janela = modal({
      titulo: '✉️ Convidar usuário',
      conteudo: h('div', null,
        h('div', { class: 'campo' }, h('label', null, 'E-mail'), email),
        h('div', { class: 'campo' }, h('label', null, 'Nome'), nome),
        h('div', { class: 'campo' }, h('label', null, 'Unidade'), un),
        h('div', { class: 'campo' }, h('label', null, 'Papel'), papel),
        h('p', { class: 'mudo pequeno' }, 'A pessoa recebe um e-mail com um link para criar a senha. ' +
          'Profissional vê só SIGTAP, Regulação e o bloco Formulários. Apoio vê o mesmo + Pacientes (cadastrar e corrigir) e os pedidos de cadastro.'),
        status),
      botoes: [{ texto: 'Cancelar' }, { texto: 'Enviar convite', classe: 'principal', acao: async (fechar) => {
        const btn = janela.el.querySelector('.modal-rodape .principal');
        await comCarregando(btn, 'Enviando…', async () => {
          try {
            if (email.value.trim().toLowerCase() === String(dados.sessao.perfil.email || '').toLowerCase()) {
              throw new Error('Este é o seu próprio e-mail. Convidar você mesmo tiraria o seu acesso de administrador. ' +
                'Para testar outra unidade, use outro e-mail (ex.: um Gmail só para demonstração).');
            }
            const msg = await dados.convidarUsuario({ email: email.value, nome: nome.value, unidade_id: un.value, papel: papel.value });
            fechar(); toast(msg, '✅ Convite'); carregar();
          } catch (e) { status.innerHTML = '<div class="msg erro">' + esc(e.message) + '</div>'; }
        });
      } }]
    });
  };

  area.append(h('div', { class: 'card' }, h('div', { class: 'card-conteudo' },
    h('div', { class: 'botoes', style: { marginBottom: '10px' } }, h('button', { class: 'btn principal', onclick: convidar }, '✉️ Convidar usuário')),
    h('div', { class: 'tabela-rolagem' }, h('table', { class: 'tabela' },
      h('thead', null, h('tr', null, h('th', null, 'E-mail'), h('th', null, 'Como aparece (tratamento e nome)'), h('th', null, 'Unidade'), h('th', null, 'Papel'), h('th', null, ''))),
      corpo)))));
  carregar();
}

// ============================================================
// CONSUMO E PREÇOS
// ============================================================
async function abaConsumo(area) {
  const corpo = h('tbody');
  const precosBox = h('div');
  area.append(h('div', { class: 'grade-cards', style: { gridTemplateColumns: 'minmax(0, 2fr) minmax(280px, 1fr)' } },
    h('section', { class: 'card' }, h('h2', null, '📊 Consumo por mês e unidade (só chamadas OK)'),
      h('div', { class: 'card-conteudo' }, h('div', { class: 'tabela-rolagem', style: { maxHeight: '60vh' } }, h('table', { class: 'tabela' },
        h('thead', null, h('tr', null, h('th', null, 'Mês'), h('th', null, 'Unidade'), h('th', { class: 'num' }, 'Chamadas'),
          h('th', { class: 'num' }, 'Entrada'), h('th', { class: 'num' }, 'Saída'), h('th', { class: 'num' }, 'Custo US$'),
          h('th', { class: 'num' }, 'c/ margem US$'), h('th', { class: 'num' }, 'Valor R$'), h('th', null, ''))),
        corpo)))),
    h('section', { class: 'card' }, h('h2', null, '💲 Preços, margem e câmbio'), h('div', { class: 'card-conteudo' }, precosBox))));

  const carregar = async () => {
    try {
      const r = await dados.resumoConsumo();
      corpo.innerHTML = '';
      if (!r.length) corpo.innerHTML = '<tr><td colspan="9" class="vazio-tabela">Nenhum uso registrado.</td></tr>';
      r.forEach((x) => corpo.appendChild(h('tr', null,
        h('td', null, rotuloMes(x.mes)), h('td', null, x.unidade), h('td', { class: 'num' }, fmtNum(x.chamadas)),
        h('td', { class: 'num' }, fmtNum(x.tokens_entrada)), h('td', { class: 'num' }, fmtNum(x.tokens_saida)),
        h('td', { class: 'num' }, fmtNum(x.custo_usd, 4)), h('td', { class: 'num' }, fmtNum(x.com_margem_usd, 4)),
        h('td', { class: 'num' }, h('b', null, 'R$ ' + fmtNum(x.valor_reais, 2))),
        h('td', null, h('button', { class: 'btn pequeno', title: 'Gerar a fatura em PDF deste mês para esta unidade',
          onclick: () => abrirFatura(x, r) }, '🧾 Fatura')))));
    } catch (e) {
      corpo.innerHTML = '<tr><td colspan="9"><div class="msg erro">' + esc(e.message) + '</div></td></tr>';
    }
  };

  const p = (await dados.lerPrecos()) || {};
  const campo = (rot, k, v) => {
    const el = h('input', { value: v ?? '', inputmode: 'decimal' });
    el.dataset.k = k;
    return h('div', { class: 'campo' }, h('label', null, rot), el);
  };
  const form = h('div', null,
    campo('Preço da entrada (US$ por milhão de tokens)', 'preco_entrada', p.preco_entrada),
    campo('Preço da saída (US$ por milhão de tokens)', 'preco_saida', p.preco_saida),
    campo('Sua margem (%)', 'margem', p.margem !== undefined ? Number(p.margem) * 100 : ''),
    campo('Câmbio (R$ por US$)', 'cambio', p.cambio));
  const status = h('div');
  const salvar = h('button', { class: 'btn principal' }, 'Salvar preços');
  salvar.addEventListener('click', async () => {
    const n = (k) => Number(String(form.querySelector('[data-k="' + k + '"]').value).replace(',', '.')) || 0;
    try {
      await dados.salvarPrecos({ preco_entrada: n('preco_entrada'), preco_saida: n('preco_saida'), margem: n('margem') / 100, cambio: n('cambio') });
      status.innerHTML = '<div class="msg ok">✅ Preços salvos.</div>';
      carregar();
    } catch (e) { status.innerHTML = '<div class="msg erro">' + esc(e.message) + '</div>'; }
  });
  precosBox.append(form, h('p', { class: 'mudo pequeno' }, 'Use os preços do modelo em uso, da tabela de preços da Anthropic.'), status, salvar);
  carregar();
}

// ============================================================
// 🧾 FATURA DE CONSUMO DE IA (antes: PAINEL_CONSUMO_IA ▸ Gerar fatura)
// ============================================================
const CHAVE_EMISSOR = 'apac.faturaEmissor';
function lerEmissor() {
  try { return JSON.parse(localStorage.getItem(CHAVE_EMISSOR) || 'null'); } catch (e) { return null; }
}

function abrirFatura(linhaResumo, resumoTodo) {
  const salvo = lerEmissor() || {};
  const contato = h('input', { value: salvo.contato || 'apacdigital.com.br · tecnicoacslima@gmail.com · (65) 99290-5684', style: { width: '100%' } });
  const dias = h('input', { type: 'number', min: 0, max: 60, value: salvo.dias ?? 10, style: { width: '90px' } });
  const janela = modal({
    titulo: '🧾 Fatura · ' + linhaResumo.unidade + ' · ' + rotuloMes(linhaResumo.mes),
    largura: 560,
    conteudo: h('div', null,
      h('p', { style: { marginTop: 0 } }, 'Valor do mês: ', h('b', null, 'R$ ' + fmtNum(linhaResumo.valor_reais, 2)),
        ' · ' + fmtNum(linhaResumo.chamadas) + ' chamadas.'),
      h('div', { class: 'campo' }, h('label', null, 'Contato do emissor (aparece embaixo do logo)'), contato),
      h('div', { class: 'campo' }, h('label', null, 'Vencimento (dias depois da emissão)'), dias),
      h('p', { class: 'pequeno mudo' }, 'O valor usa os preços, a margem e o câmbio salvos ao lado. Uma cópia fica guardada na nuvem (pasta faturas).')),
    botoes: [
      { texto: 'Cancelar' },
      { texto: '🧾 Gerar e baixar PDF', classe: 'principal', acao: async (fechar) => {
        const botao = janela.el.querySelector('.modal-rodape .principal');
        try {
          await comCarregando(botao, 'Gerando…', async () => {
            try { localStorage.setItem(CHAVE_EMISSOR, JSON.stringify({ contato: contato.value, dias: Number(dias.value) || 0 })); } catch (e) { /* tudo bem */ }
            const { bytes, nome } = await gerarFaturaPdf(linhaResumo, resumoTodo, { contato: contato.value.trim(), dias: Number(dias.value) || 0 });
            baixarPdf(bytes, nome);
            toast(nome, '🧾 Fatura gerada');
          });
          fechar();
        } catch (e) { alerta('Não gerou a fatura', esc(e.message)); }
      } }
    ]
  });
}

async function gerarFaturaPdf(x, resumoTodo, { contato, dias }) {
  const mesma = (y) => (x.unidade_id ? y.unidade_id === x.unidade_id : (!y.unidade_id && y.unidade === x.unidade));
  const [linhas, precos, unidades] = await Promise.all([
    dados.usoIaDoMes(x.unidade_id, x.unidade, x.mes), dados.lerPrecos(), dados.listarUnidades().catch(() => [])]);
  const un = (unidades || []).find((u) => u.id === x.unidade_id);
  const fatura = montarFatura({
    mes: x.mes, unidade: x.unidade, linhas, precos,
    historico: resumoTodo.filter(mesma).map((y) => ({ mes: y.mes, valor_reais: y.valor_reais })),
    diasVencimento: dias
  });
  let marca = null;
  try { const r = await fetch('img/logo-relatorio.png'); if (r.ok) marca = { bytes: new Uint8Array(await r.arrayBuffer()), tipo: 'image/png' }; } catch (e) { /* sem logo */ }
  const bytes = await gerarPdfFatura(window.PDFLib, fatura, {
    marca, emissor: { nome: 'APAC digital', contato },
    clienteLocal: un ? [un.municipio, un.uf].filter(Boolean).join('/') : ''
  });
  const nome = nomeArquivoFatura(x.mes, x.unidade);
  try { await dados.substituirArquivo('faturas', x.mes + '/' + nome, bytes, 'application/pdf'); } catch (e) { /* a cópia na nuvem é extra */ }
  return { bytes, nome };
}

