/**
 * Abertura do sistema: confere a configuração, faz o login, monta o
 * topo com o menu e troca de tela conforme o endereço (#/apac, #/pacientes…).
 */
import * as dados from './dados.js';
import { h, toast } from './ui.js';
import { esc } from './lib/texto.js';
import { vigiarVersao } from './lib/versao.js';

const TELAS = {
  apac:        { rotulo: 'APAC',        carregar: () => import('./telas/apac.js') },
  pacientes:   { rotulo: 'Pacientes',   carregar: () => import('./telas/pacientes.js'), apoio: true },
  protocolo:   { rotulo: 'Protocolo',   carregar: () => import('./telas/protocolo.js') },
  prontuario:  { rotulo: 'Prontuário',  carregar: () => import('./telas/prontuario.js') },
  conferencia: { rotulo: 'Conferência', carregar: () => import('./telas/conferencia.js') },
  sigtap:      { rotulo: 'SIGTAP',      carregar: () => import('./telas/sigtap.js'), profissional: true },
  regulacao:   { rotulo: 'Regulação',   carregar: () => import('./telas/regulacao.js'), profissional: true },
  cadastros:   { rotulo: 'Cadastros',   carregar: () => import('./telas/cadastros.js') },
  ferramentas: { rotulo: 'Ferramentas', carregar: () => import('./telas/ferramentas.js'), profissional: true },
  exemplos:    { rotulo: 'Exemplos',    carregar: () => import('./telas/exemplos.js'), soTeste: true },
  importar:    { rotulo: 'Importar',    carregar: () => import('./telas/importar.js'), escondido: true },
  juntar:      { rotulo: 'Juntar PDFs', carregar: () => import('./telas/juntar-pdf.js'), escondido: true },
  declaracao:  { rotulo: 'Declaração de ciência', carregar: () => import('./telas/declaracao.js'), escondido: true },
  ecg:         { rotulo: 'Juntar ECG',  carregar: () => import('./telas/ecg.js'), escondido: true },
  documentos:  { rotulo: 'Documentos em PDF', carregar: () => import('./telas/documentos.js'), escondido: true },
  formularios: { rotulo: 'Formulários em PDF', carregar: () => import('./telas/formularios-pdf.js'), escondido: true, profissional: true },
  formulario:  { rotulo: 'Formulário', carregar: () => import('./telas/formularios.js'), escondido: true, profissional: true },
  enmg:        { rotulo: 'Eletroneuromiografia', carregar: () => import('./telas/enmg.js'), escondido: true, profissional: true },
  admin:       { rotulo: 'Admin',       carregar: () => import('./telas/admin.js'), soAdmin: true }
};

/**
 * Submenu de Ferramentas (abre ao passar o mouse em "Ferramentas" no topo).
 * Cada item abre só aquela ferramenta: #/ferramentas/<chave>
 * (ou, quando tem "tela", vai direto para ela: #/<tela>).
 * A tela Ferramentas usa esta mesma lista (rótulos num lugar só).
 */
export const SUB_FERRAMENTAS = [
  { chave: 'copia',    icone: '💾', rotulo: 'Cópia de segurança',       desc: 'Baixa todos os dados da unidade numa planilha Excel.' },
  { chave: 'consumo',  icone: '📊', rotulo: 'Consumo da IA',            desc: 'Chamadas e tokens usados em cada mês.' },
  { chave: 'juntar',   icone: '📎', rotulo: 'Juntar PDFs',              desc: 'Vários PDFs e fotos num arquivo só.' },
  { chave: 'declaracao', icone: '📝', rotulo: 'Declaração de ciência',  desc: 'Nome ou nome da mãe diferente entre certidão, CPF e CELK.', tela: 'declaracao' },
  { chave: 'ecg',      icone: '💓', rotulo: 'Juntar ECG',               desc: 'Eletro digitalizado em 2 partes → 1 folha A4.', tela: 'ecg' },
  { chave: 'documentos', icone: '🪪', rotulo: 'Documentos em PDF',     desc: 'Foto do RG, CNH ou comprovante de endereço → folha A4.', tela: 'documentos' },
  { chave: 'unidade',  icone: '✏️', rotulo: 'Dados da unidade',         desc: 'Nome, município, e-mail da secretaria e brasão.' },
  { chave: 'cartoes',  icone: '💳', rotulo: 'Conferir Cartões SUS',     desc: 'Confere o CNS e o CPF de profissionais e pacientes.' },
  { chave: 'teste-ia', icone: '🔌', rotulo: 'Acesso à IA',              desc: 'Confere se a IA está respondendo.' },
  { chave: 'sigtap',   icone: '📦', rotulo: 'Atualizar tabela SIGTAP',  desc: 'Monta a tabela oficial pelo .zip do DATASUS.', soAdmin: true },
  { chave: 'importar', icone: '📥', rotulo: 'Importar planilha antiga', desc: 'Traz os dados da planilha GERADORA (.xlsx).' },
  // ----- bloco "Formulários" (coluna própria no menu) -----
  { chave: 'enmg',     icone: '⚡', rotulo: 'Eletroneuromiografia',     desc: 'Formulário do Estado: preenche na folha, lê o espelho CELK e marca o verso.', tela: 'enmg', profissional: true, grupo: 'Formulários' },
  { chave: 'f-aih',    icone: '🏥', rotulo: 'Laudo de AIH (internação)', desc: 'Todos os campos do laudo, com a identificação do paciente.', tela: 'formulario/aih', profissional: true, grupo: 'Formulários' },
  { chave: 'f-bariatrica1', icone: '⚖️', rotulo: 'Bariátrica — Anexo I (médico)', desc: 'Avaliação inicial, critérios de inclusão e exclusão.', tela: 'formulario/bariatrica1', profissional: true, grupo: 'Formulários' },
  { chave: 'f-bariatrica2', icone: '🥗', rotulo: 'Bariátrica — Anexo II (nutricionista)', desc: 'Hábitos, exame físico, história clínica e do peso.', tela: 'formulario/bariatrica2', profissional: true, grupo: 'Formulários' },
  { chave: 'f-bariatrica3', icone: '🧠', rotulo: 'Bariátrica — Anexo III (psicólogo)', desc: 'Hipóteses diagnósticas, tratamentos e conduta.', tela: 'formulario/bariatrica3', profissional: true, grupo: 'Formulários' },
  { chave: 'f-pts',    icone: '🧩', rotulo: 'Projeto Terapêutico Singular', desc: 'Identificação e os 8 itens do PTS.', tela: 'formulario/pts', profissional: true, grupo: 'Formulários' },
  { chave: 'formularios', icone: '🖨️', rotulo: 'Formulários em PDF', desc: 'Os modelos oficiais em branco, para imprimir e preencher à caneta.', tela: 'formularios', profissional: true, grupo: 'Formulários' },
  // só no programa de computador
  { chave: 'senha',    icone: '🔑', rotulo: 'Trocar a senha',           desc: 'Troca a senha da unidade neste computador.', soComputador: true },
  { chave: 'pasta',    icone: '🗂️', rotulo: 'Pasta dos dados',          desc: 'Onde ficam o banco, os PDFs e as cópias.', soComputador: true }
];
/**
 * Quem vê cada ferramenta.
 * No programa de computador não existe administrador: lá, a unidade é a dona da
 * própria tabela SIGTAP, então "Atualizar tabela SIGTAP" aparece para ela.
 */
export function ferramentasVisiveis() {
  return SUB_FERRAMENTAS.filter((f) => {
    if ((dados.souProfissional() || dados.souApoio()) && !f.profissional) return false;   // profissional e apoio: só os formulários
    if (f.soComputador && !dados.desktop) return false;
    if (f.soAdmin && !(dados.souAdmin() || dados.desktop)) return false;
    return true;
  });
}

const app = document.getElementById('app');

/** A tela "Exemplos" só aparece para a unidade TESTE (demonstração) e para o administrador. */
function unidadeDeTeste() {
  const nome = (dados.sessao.unidade && dados.sessao.unidade.nome) || '';
  return nome.trim().toUpperCase() === 'TESTE';
}
/**
 * Login de profissional (médica, enfermeira, fisioterapeuta): só as telas marcadas
 * com "profissional: true". O banco também barra o resto (políticas do Supabase).
 */
function podeVer(t) {
  if (dados.souProfissional() && !t.profissional) return false;
  if (dados.souApoio() && !(t.profissional || t.apoio)) return false;   // apoio: + Pacientes
  if (t.soAdmin && !dados.souAdmin()) return false;
  if (t.soTeste && !(unidadeDeTeste() || dados.souAdmin())) return false;
  return true;
}
let telaAtual = null;

// ============================================================
// INÍCIO
// ============================================================
async function iniciar() {
  if (!dados.configurado) return mostrarFaltaConfig();

  const hashInicial = window.__hashInicial || '';
  const veioDeConvite = /type=(invite|recovery|signup)/.test(hashInicial);

  dados.aoMudarLogin((evento) => {
    if (evento === 'PASSWORD_RECOVERY') mostrarDefinirSenha('Defina sua nova senha');
    if (evento === 'SIGNED_OUT') mostrarLogin();
  });

  const sessao = await dados.sessaoAtual();
  if (!sessao) return mostrarLogin();
  if (veioDeConvite) return mostrarDefinirSenha('Bem-vindo! Crie sua senha');
  await entrarNoSistema();
}

async function entrarNoSistema() {
  try {
    await dados.carregarPerfil();
  } catch (e) {
    return mostrarErroGeral('Não consegui carregar seu perfil: ' + e.message);
  }
  const p = dados.sessao.perfil;
  if (!p) return mostrarErroGeral('Seu login não tem perfil. Fale com o administrador.');
  if (!dados.sessao.unidade) {
    return mostrarErroGeral('Seu usuário (' + esc(p.email) + ') ainda não está ligado a nenhuma unidade. ' +
      'Peça ao administrador para ligar você à sua unidade na tela Admin.', true);
  }
  montarEstrutura();
  window.addEventListener('hashchange', abrirTelaDoEndereco);
  abrirTelaDoEndereco();
}

// ============================================================
// ESTRUTURA (topo + menu + área da tela)
// ============================================================
function montarEstrutura() {
  const u = dados.sessao.unidade;
  const p = dados.sessao.perfil;
  const menu = h('nav', { class: 'menu', 'aria-label': 'Menu principal' });
  Object.entries(TELAS).forEach(([chave, t]) => {
    if (t.escondido) return;
    if (!podeVer(t)) return;
    if (chave === 'ferramentas') { menu.appendChild(grupoFerramentas(t)); return; }
    menu.appendChild(h('a', { href: '#/' + chave, 'data-tela': chave }, t.rotulo));
  });

  app.innerHTML = '';
  app.appendChild(h('header', { class: 'topo' },
    h('div', { class: 'marca' },
      h('img', { class: 'logo-topo', src: 'img/logo-branca.svg', alt: 'APAC digital' }),
      h('span', { id: 'subtitulo-unidade' }, subtituloUnidade(u))),
    menu,
    h('div', { class: 'usuario' },
      h('span', null, (p.tratamento ? p.tratamento + ' ' : '') + (p.nome || p.email)),
      h('button', { type: 'button', onclick: async () => { await dados.sair(); } }, 'Sair'))));
  // aviso de pedidos de cadastro (só para o administrativo; a profissional é quem pede)
  const faixa = h('div', { id: 'faixa-avisos' });
  app.appendChild(faixa);
  if (!dados.souProfissional() && !dados.desktop) {
    import('./lib/pedidos.js').then((m) => m.iniciarAvisoPedidos(faixa)).catch((e) => console.warn('Aviso de pedidos:', e));
  }
  app.appendChild(h('main', { id: 'tela' }));
  app.appendChild(h('footer', { class: 'rodape-site' }, 'APAC digital · apacdigital.com.br · ',
    h('a', { href: 'privacidade/', target: '_blank', rel: 'noopener' }, 'Privacidade e LGPD')));
}

/**
 * "Ferramentas ▾" no topo + a lista que abre embaixo (em cascata).
 * Computador: clicar abre a lista; clicar de novo, num item, fora dela ou Esc fecha.
 * Celular (tela estreita): o clique abre a página com os atalhos (#/ferramentas).
 */
const CELULAR = '(max-width: 720px)';
function grupoFerramentas(t) {
  const grupo = h('div', { class: 'menu-grupo' });
  const fechar = () => grupo.classList.remove('aberto');
  const cliqueNoTitulo = (e) => {
    if (window.matchMedia(CELULAR).matches) { fechar(); return; }   // celular: segue para a página
    e.preventDefault();
    grupo.classList.toggle('aberto');
  };
  document.addEventListener('click', (e) => { if (!grupo.contains(e.target)) fechar(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fechar(); });
  grupo.append(
    h('a', { href: '#/ferramentas', 'data-tela': 'ferramentas', 'aria-haspopup': 'true', onclick: cliqueNoTitulo }, t.rotulo, h('span', { class: 'seta' }, ' ▾')),
    h('div', { class: 'submenu', role: 'menu' }, ...colunasDoSubmenu(fechar)));
  return grupo;
}

/** Itens do submenu: as ferramentas numa coluna e o bloco "Formulários" em outra. */
function colunasDoSubmenu(fechar) {
  const item = (f) => h('a', { href: enderecoFerramenta(f), role: 'menuitem', onclick: fechar }, h('span', { class: 'ico' }, f.icone), f.rotulo);
  const lista = ferramentasVisiveis();
  const soltas = lista.filter((f) => !f.grupo);
  const forms = lista.filter((f) => f.grupo === 'Formulários');
  const cols = [];
  if (soltas.length) cols.push(h('div', { class: 'col' }, ...soltas.map(item)));
  if (forms.length) cols.push(h('div', { class: 'col' }, h('div', { class: 'tit-grupo' }, 'Formulários'), ...forms.map(item)));
  return cols;
}

/** Endereço de uma ferramenta: a tela própria, se tiver, ou a página dentro de Ferramentas. */
export function enderecoFerramenta(f) {
  return f.tela ? '#/' + f.tela : '#/ferramentas/' + f.chave;
}

export function subtituloUnidade(u) {
  if (!u) return '';
  const local = u.municipio ? u.municipio + (u.uf ? '/' + u.uf : '') : u.uf;
  return local ? u.nome + ' · ' + local : u.nome;
}

/** Usado pela tela Ferramentas depois de mudar os dados da unidade. */
export function atualizarSubtitulo() {
  const el = document.getElementById('subtitulo-unidade');
  if (el) el.textContent = subtituloUnidade(dados.sessao.unidade);
}

async function abrirTelaDoEndereco() {
  const m = location.hash.match(/^#\/([a-z]+)/);
  const inicial = dados.souProfissional() ? 'enmg' : dados.souApoio() ? 'pacientes' : 'apac';
  let chave = m ? m[1] : inicial;
  if (!TELAS[chave] || !podeVer(TELAS[chave])) chave = inicial;

  document.querySelectorAll('.menu a').forEach((a) => a.classList.toggle('ativo', a.dataset.tela === chave));
  const area = document.getElementById('tela');
  if (!area) return;

  if (telaAtual && telaAtual.desmontar) {
    try { telaAtual.desmontar(); } catch (e) { console.warn(e); }
  }
  area.innerHTML = '<div class="carregando"><span class="spinner"></span>Carregando…</div>';
  try {
    const modulo = await TELAS[chave].carregar();
    area.innerHTML = '';
    telaAtual = modulo;
    await modulo.montar(area);
    document.title = TELAS[chave].rotulo + ' · APAC digital';
  } catch (e) {
    console.error(e);
    area.innerHTML = '';
    area.appendChild(h('div', { class: 'msg erro' }, '❌ ' + e.message));
  }
}

// ============================================================
// LOGIN
// ============================================================
/**
 * Moldura das telas de acesso (login, criar senha, avisos):
 * faixa verde no alto, caixa central com o logo e o nome do sistema,
 * área do formulário com fundo decorado e rodapé com os direitos.
 */
function telaAcesso(...conteudo) {
  return h('div', { class: 'acesso' },
    h('div', { class: 'acesso-caixa' },
      h('div', { class: 'acesso-topo' },
        h('img', { class: 'acesso-logo', src: 'img/logo.svg', alt: 'APAC digital' }),
        h('div', { class: 'acesso-org' },
          h('b', null, 'GERADORA DE APAC EXTERNA'),
          h('span', null, 'Protocolo · Conferência de espelhos · SIGTAP'))),
      h('div', { class: 'acesso-corpo' }, h('div', { class: 'acesso-conteudo' }, ...conteudo))),
    h('div', { class: 'acesso-rodape' },
      h('img', { src: 'img/icone.svg', alt: '' }),
      h('div', null,
        h('div', null, '© ' + new Date().getFullYear() + ' APAC digital. Todos os direitos reservados.'),
        h('div', null, 'Geradora de APAC Externa online')),
      h('div', { class: 'acesso-links' },
        h('a', { href: 'privacidade/', target: '_blank', rel: 'noopener' }, '🔒 Privacidade e LGPD'),
        h('a', { href: 'https://apacdigital.com.br' }, 'apacdigital.com.br'))));
}

// ============================================================
// LOGIN
// ============================================================
function mostrarLogin() {
  window.removeEventListener('hashchange', abrirTelaDoEndereco);
  const email = h('input', { type: 'email', id: 'email', autocomplete: 'username', required: true });
  const senha = h('input', { type: 'password', id: 'senha', autocomplete: 'current-password', required: true });
  const status = h('div');
  const botao = h('button', { class: 'btn principal acesso-entrar', type: 'submit' }, 'ENTRAR');

  const esqueci = h('button', { class: 'btn link', type: 'button', onclick: async () => {
    if (!email.value.trim()) { status.innerHTML = '<div class="msg aviso">Digite seu e-mail acima e clique de novo em "Esqueci minha senha".</div>'; return; }
    try {
      await dados.esqueciSenha(email.value);
      status.innerHTML = '<div class="msg ok">Enviamos um link para ' + esc(email.value) + '. Abra o e-mail e siga o link para criar uma senha nova.</div>';
    } catch (err) {
      status.innerHTML = '<div class="msg erro">' + esc(err.message) + '</div>';
    }
  } }, 'Esqueci minha senha');

  const form = h('form', { class: 'acesso-form', onsubmit: async (e) => {
      e.preventDefault();
      status.innerHTML = '';
      botao.disabled = true;
      botao.innerHTML = '<span class="spinner"></span>Entrando…';
      try {
        await dados.entrar(email.value, senha.value);
        await entrarNoSistema();
      } catch (err) {
        status.innerHTML = '<div class="msg erro">' + esc(err.message) + '</div>';
        botao.disabled = false;
        botao.textContent = 'ENTRAR';
      }
    } },
    h('h1', null, '🔒 Acessar o sistema:'),
    h('div', { class: 'campo' }, h('label', { for: 'email' }, 'E-mail'), email),
    h('div', { class: 'campo' }, h('label', { for: 'senha' }, 'Senha'), senha),
    h('div', { class: 'acesso-acoes' }, botao, esqueci),
    status);

  app.innerHTML = '';
  app.appendChild(telaAcesso(form));
  email.focus();
}

function mostrarDefinirSenha(titulo) {
  const s1 = h('input', { type: 'password', autocomplete: 'new-password', minlength: 6 });
  const s2 = h('input', { type: 'password', autocomplete: 'new-password', minlength: 6 });
  const status = h('div');
  const form = h('form', { class: 'acesso-form', onsubmit: async (e) => {
      e.preventDefault();
      if (s1.value.length < 6) { status.innerHTML = '<div class="msg erro">A senha precisa ter pelo menos 6 caracteres.</div>'; return; }
      if (s1.value !== s2.value) { status.innerHTML = '<div class="msg erro">As duas senhas não são iguais.</div>'; return; }
      try {
        await dados.definirSenha(s1.value);
        history.replaceState(null, '', location.pathname + '#/apac');
        toast('Senha salva.', '✅ Pronto');
        await entrarNoSistema();
      } catch (err) {
        status.innerHTML = '<div class="msg erro">' + esc(err.message) + '</div>';
      }
    } },
    h('h1', null, '🔑 ' + titulo),
    h('p', { class: 'acesso-sub' }, 'Escolha uma senha com pelo menos 6 caracteres.'),
    h('div', { class: 'campo' }, h('label', null, 'Nova senha'), s1),
    h('div', { class: 'campo' }, h('label', null, 'Repita a senha'), s2),
    h('div', { class: 'acesso-acoes' }, h('button', { class: 'btn principal acesso-entrar', type: 'submit' }, 'SALVAR SENHA E ENTRAR')),
    status);
  app.innerHTML = '';
  app.appendChild(telaAcesso(form));
  s1.focus();
}

function mostrarErroGeral(html, comSair) {
  app.innerHTML = '';
  app.appendChild(telaAcesso(
    h('div', { class: 'acesso-form' },
      h('div', { class: 'msg aviso', html }),
      comSair ? h('button', { class: 'btn', onclick: () => dados.sair() }, 'Sair') : null)));
}

function mostrarFaltaConfig() {
  app.innerHTML = '';
  app.appendChild(telaAcesso(
    h('div', { class: 'acesso-form' },
      h('h1', null, '⚙️ Falta um passo'),
      h('div', { class: 'msg info', html:
        'Abra o arquivo <b>config.js</b> (na mesma pasta deste site) e cole o <b>Project URL</b> e a ' +
        '<b>anon key</b> do seu projeto no Supabase.<br><br>Onde achar: Supabase ▸ seu projeto ▸ ' +
        '<b>Project Settings ▸ API</b>.' }))));
}

iniciar().catch((e) => mostrarErroGeral('Erro ao abrir: ' + esc(e.message)));
vigiarVersao();
