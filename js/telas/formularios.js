/**
 * 🗂️ FORMULÁRIOS PARA DIGITAR (Ferramentas ▸ bloco Formulários: AIH, Bariátrica I/II/III, PTS)
 *
 * Escolhe o paciente (do cadastro, do espelho do CELK em PDF ou digitado) e
 * marca os formulários da Secretaria: bariátrica (Anexos I, II e III), laudo
 * de AIH e PTS. Eles aparecem embaixo como folhas A4 em HTML (lib/formularios-html.js),
 * com a identificação já preenchida e TODOS os campos digitáveis; imprime
 * ou salva em PDF pelo navegador. A eletroneuromiografia tem tela própria.
 *
 * #/formulario/<chave> abre só aquele formulário (é o que o menu usa); #/formulario mostra a lista.
 * Os modelos em branco para imprimir ficam em telas/formularios-pdf.js (#/formularios).
 * Nada é gravado no banco e não gasta IA.
 */
import * as dados from '../dados.js';
import { h, toast, alerta, atrasar } from '../ui.js';
import { esc, isoParaBR, mascararData, hojeBR } from '../lib/texto.js';
import { soDigitos, motivoCNSInvalido, validarCPF } from '../lib/validacao.js';
import { buscarCep } from '../lib/endereco.js';
import { extrairTextoPdf } from '../lib/pdf-texto.js';
import { interpretarTextoEspelho, camposFaltantes, enderecoDoEspelho } from '../lib/espelho-celk.js';
import { valoresDoFormulario, calcularImc, idadeEmAnos } from '../lib/formularios-sms.js';
import { botaoPedirCadastro, linhaMeusPedidos } from '../lib/pedidos.js';
import { FORMS_HTML, ESTILO_FOLHAS, preencherFolhas, ligarMesa, imprimirFolhas, caberArea } from '../lib/formularios-html.js';

const ESTILO = `
.form-grade { display: grid; grid-template-columns: minmax(320px, 1fr) minmax(280px, 380px); gap: 16px; align-items: start; }
.form-linha { display: grid; gap: 8px; }
.form-linha.c2 { grid-template-columns: 1fr 1fr; }
.form-linha.c3 { grid-template-columns: 1fr 1fr 1fr; }
.form-linha.c4 { grid-template-columns: 2fr 1fr 1fr 1fr; }
.form-busca-linha { display: flex; gap: 8px; align-items: flex-end; }
.form-busca-linha .campo { flex: 1; }
.form-busca-linha .btn { margin-bottom: 10px; white-space: nowrap; }
.form-busca-res { display: flex; flex-direction: column; gap: 4px; margin: -4px 0 10px; }
.form-busca-res button { text-align: left; border: 1px solid var(--borda-card); background: #fff; border-radius: 6px; padding: 6px 10px; cursor: pointer; }
.form-busca-res button:hover { border-color: var(--primaria); background: var(--busca-fundo); }
.form-busca-res button span { display: block; font-size: 12px; color: var(--rotulo); }
.form-lista label { display: flex; gap: 8px; align-items: flex-start; padding: 7px 4px; border-bottom: 1px solid var(--borda-card); cursor: pointer; font-size: 14px; }
.form-lista label:last-child { border-bottom: 0; }
.form-lista input { margin-top: 3px; flex: none; }
.form-lista small { display: block; color: var(--rotulo); font-size: 12px; }
.form-imc { font-size: 13px; margin: -4px 0 8px; color: var(--rotulo); }
.form-aviso { font-size: 11.5px; color: var(--erro); margin: -6px 0 8px; }
.form-botoes { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 12px; }
.form-botoes .principal { flex: 1 1 100%; }
.form-botoes .btn:not(.principal) { flex: 1; }
.form-lista a.form-link-enmg { display: block; padding: 7px 4px 7px 26px; font-size: 14px; text-decoration: none; }
.form-lista a.form-link-enmg small { display: block; color: var(--rotulo); font-size: 12px; }
.form-tit-folhas { font-size: 16px; color: var(--primaria); margin: 18px 0 8px; }
@media (max-width: 900px) { .form-grade { grid-template-columns: 1fr; } .form-linha.c4, .form-linha.c3 { grid-template-columns: 1fr 1fr; } }
`;


export async function montar(area) {
  if (!document.getElementById('estilo-formularios')) document.head.appendChild(h('style', { id: 'estilo-formularios' }, ESTILO + ESTILO_FOLHAS));
  const u = dados.sessao.unidade || {};
  // #/formulario/aih → só aquele formulário (item do menu Ferramentas ▸ Formulários)
  const m = location.hash.match(/^#\/formulario\/([a-z0-9]+)/);
  const marcadoDoEndereco = m ? m[1] : '';
  const unico = FORMS_HTML.find((fo) => fo.chave === marcadoDoEndereco) || null;
  // peso e altura: só os anexos I e II da bariátrica usam
  const usaPeso = !unico || ['bariatrica1', 'bariatrica2'].includes(unico.chave);

  const entrada = (props) => h('input', Object.assign({ type: 'text', autocomplete: 'off' }, props));
  const bloco = (rotulo, el) => h('div', { class: 'campo' }, h('label', null, rotulo), el);

  const f = {
    nome: entrada({ class: 'maiusc' }),
    nascimento: entrada({ inputmode: 'numeric', maxlength: 10, placeholder: 'dd/mm/aaaa' }),
    sexo: h('select', null, h('option', { value: '' }, '—'), h('option', { value: 'F' }, 'Feminino'), h('option', { value: 'M' }, 'Masculino')),
    cns: entrada({ inputmode: 'numeric', maxlength: 15 }),
    cpf: entrada({ inputmode: 'numeric', maxlength: 11 }),
    rg: entrada({ class: 'maiusc' }),
    prontuario: entrada({}),
    mae: entrada({ class: 'maiusc' }),
    pai: entrada({ class: 'maiusc', placeholder: 'só o Anexo III da bariátrica pede' }),
    telefone: entrada({ inputmode: 'numeric', maxlength: 11, placeholder: 'DDD + número' }),
    cep: entrada({ inputmode: 'numeric', maxlength: 8 }),
    logradouro: entrada({ class: 'maiusc' }),
    numero: entrada({}),
    complemento: entrada({ class: 'maiusc' }),
    bairro: entrada({ class: 'maiusc' }),
    municipio: entrada({ class: 'maiusc', value: (u.municipio || '').toUpperCase() }),
    uf: entrada({ class: 'maiusc', maxlength: 2, value: (u.uf || '').toUpperCase() }),
    ibge: entrada({ inputmode: 'numeric', maxlength: 7 }),
    estab: h('select'),
    estab_nome: entrada({ class: 'maiusc' }),
    estab_cnes: entrada({ inputmode: 'numeric', maxlength: 7 }),
    peso: entrada({ inputmode: 'decimal', placeholder: 'ex.: 118,5' }),
    altura: entrada({ inputmode: 'decimal', placeholder: 'ex.: 1,62' })
  };
  f.nascimento.addEventListener('input', () => { f.nascimento.value = mascararData(f.nascimento.value); mostrarIdade(); });
  ['cns', 'cpf', 'telefone', 'cep', 'ibge', 'estab_cnes'].forEach((k) => f[k].addEventListener('input', () => { f[k].value = soDigitos(f[k].value); }));

  const avisoDoc = h('div', { class: 'form-aviso' });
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

  const imcTxt = h('div', { class: 'form-imc' }, 'Peso e altura são opcionais (só os formulários de bariátrica usam).');
  const mostrarImc = () => {
    const imc = calcularImc(f.peso.value, f.altura.value);
    imcTxt.innerHTML = imc ? 'IMC: <b>' + esc(imc) + ' kg/m²</b>' : 'Peso e altura são opcionais (só os formulários de bariátrica usam).';
  };
  f.peso.addEventListener('input', mostrarImc);
  f.altura.addEventListener('input', mostrarImc);

  // ---------- CEP → endereço ----------
  const statusCep = h('div', { class: 'mudo pequeno', style: { margin: '-6px 0 8px' } });
  async function preencherCep(sobrescrever) {
    const cep = soDigitos(f.cep.value);
    if (cep.length !== 8) return;
    statusCep.textContent = 'Buscando o CEP…';
    try {
      const r = await buscarCep(cep);
      if (!r) { statusCep.textContent = f.logradouro.value.trim() ? '' : 'CEP não encontrado: preencha o endereço à mão.'; return; }
      const por = (k, v) => { if (v && (sobrescrever || !f[k].value.trim())) f[k].value = v; };
      por('logradouro', r.logradouro); por('bairro', r.bairro); por('municipio', r.municipio); por('uf', r.uf); por('ibge', r.cod_ibge);
      statusCep.textContent = '';
      aplicar();
    } catch (e) {
      statusCep.textContent = 'Não consegui buscar o CEP agora: preencha o endereço à mão.';
    }
  }
  f.cep.addEventListener('change', () => preencherCep(true));

  // ---------- estabelecimento ----------
  const OUTRO = '__outro';
  let estabelecimentos = [];
  const usarEstab = () => {
    const e = estabelecimentos.find((x) => String(x.id) === f.estab.value);
    if (e) { f.estab_nome.value = String(e.nome || '').toUpperCase(); f.estab_cnes.value = e.cnes || ''; }
    blocoEstabManual.style.display = f.estab.value === OUTRO ? '' : 'none';
  };
  f.estab.addEventListener('change', usarEstab);
  const blocoEstabManual = h('div', { class: 'form-linha c2', style: { display: 'none' } },
    bloco('Nome do estabelecimento', f.estab_nome), bloco('CNES', f.estab_cnes));
  dados.listarEstabelecimentos().then((lista) => {
    estabelecimentos = (lista || []).slice().sort((a, b) => (b.padrao ? 1 : 0) - (a.padrao ? 1 : 0));
    f.estab.innerHTML = '';
    estabelecimentos.forEach((e) => f.estab.appendChild(h('option', { value: String(e.id) }, (e.padrao ? '⭐ ' : '') + e.nome + ' · CNES ' + e.cnes)));
    f.estab.appendChild(h('option', { value: OUTRO }, 'Outro (digitar)…'));
    if (!estabelecimentos.length) { f.estab.value = OUTRO; f.estab_nome.value = (u.nome || '').toUpperCase(); }
    usarEstab();
    setTimeout(() => aplicar(), 0);     // as folhas já existem: leva o estabelecimento para elas
  }).catch(() => {
    f.estab.appendChild(h('option', { value: OUTRO }, 'Digitar…'));
    f.estab.value = OUTRO; f.estab_nome.value = (u.nome || '').toUpperCase(); usarEstab();
    setTimeout(() => aplicar(), 0);
  });

  // ---------- busca de paciente ----------
  const resultados = h('div', { class: 'form-busca-res' });
  const campoBusca = h('input', { type: 'search', placeholder: 'Nome, Cartão SUS ou CPF do paciente', autocomplete: 'off' });
  const buscar = atrasar(async (termo) => {
    resultados.innerHTML = '';
    if (String(termo || '').trim().length < 3) return;
    try {
      const r = await dados.buscarPacientes(termo);
      resultados.innerHTML = '';
      if (!r.lista.length) {
        resultados.appendChild(h('div', { class: 'mudo pequeno' }, 'Nenhum paciente encontrado. Use o espelho do CELK, digite os dados abaixo' + (dados.souProfissional() ? ' ou peça o cadastro ao administrativo:' : '.')));
        if (dados.souProfissional()) resultados.appendChild(h('div', null, botaoPedirCadastro(termo, () => meusPedidos.atualizar())));
        return;
      }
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
  // profissional: situação dos pedidos de cadastro que ela fez
  const meusPedidos = dados.souProfissional() ? linhaMeusPedidos() : { atualizar() {} };

  function carregarPaciente(p) {
    f.nome.value = String(p.nome || '').toUpperCase();
    f.nascimento.value = p.nascimento ? isoParaBR(p.nascimento) : '';
    const sx = String(p.sexo || '').toUpperCase();
    f.sexo.value = sx.startsWith('F') ? 'F' : sx.startsWith('M') ? 'M' : '';
    f.cns.value = soDigitos(p.cns); f.cpf.value = soDigitos(p.cpf);
    f.mae.value = String(p.nome_mae || '').toUpperCase();
    f.telefone.value = soDigitos(p.telefone);
    f.prontuario.value = p.prontuario || '';
    f.numero.value = p.numero || ''; f.complemento.value = String(p.complemento || '').toUpperCase();
    f.rg.value = ''; f.pai.value = '';
    ['logradouro', 'bairro', 'ibge'].forEach((k) => { f[k].value = ''; });
    f.cep.value = soDigitos(p.cep);
    mostrarIdade(); conferirDocs();
    toast(p.nome, '✅ Paciente carregado', 'ok', 3);
    aplicar();
    if (f.cep.value.length === 8) preencherCep(true);
  }

  // ---------- espelho do CELK (para quem ainda não está no cadastro) ----------
  const arquivoEspelho = h('input', { type: 'file', accept: 'application/pdf,.pdf', style: { display: 'none' } });
  const bEspelho = h('button', { type: 'button', class: 'btn', title: 'Para quem ainda não está no cadastro do site', onclick: () => arquivoEspelho.click() }, '📄 Ler espelho CELK');
  async function lerEspelho(arq) {
    if (!arq) return;
    const original = bEspelho.textContent;
    bEspelho.disabled = true; bEspelho.textContent = 'Lendo…';
    try {
      const t = await extrairTextoPdf(await arq.arrayBuffer());
      if (!t.temTexto) { alerta('Espelho sem texto', 'Esse PDF parece ser uma imagem (foto ou digitalização). Baixe o espelho direto do CELK, ou digite os dados.'); return; }
      const d = interpretarTextoEspelho(t.texto);
      if (!d.nome) { alerta('Não reconheci o espelho', 'Não achei o nome do paciente nesse PDF. Confira se é o espelho do cadastro do CELK.'); return; }
      const end = enderecoDoEspelho(t.texto);
      f.nome.value = String(d.nome || '').toUpperCase();
      f.nascimento.value = d.nascimento || '';
      const sx = String(d.sexo || '').toUpperCase();
      f.sexo.value = sx.startsWith('F') ? 'F' : sx.startsWith('M') ? 'M' : '';
      f.cns.value = soDigitos(d.cns); f.cpf.value = soDigitos(d.cpf);
      f.mae.value = String(d.mae || '').toUpperCase();
      f.telefone.value = soDigitos(d.telefone);
      f.prontuario.value = d.prontuario || '';
      f.numero.value = d.numCasa || ''; f.complemento.value = String(d.complemento || '').toUpperCase();
      const pai = t.texto.match(/Nome do Pai:[ \t]*([^\n\r]*)/i);
      f.rg.value = ''; f.ibge.value = '';
      f.pai.value = pai ? pai[1].split(/Telefone:|Nome da M/i)[0].trim().toUpperCase() : '';
      f.logradouro.value = String(end.rua || '').toUpperCase();
      f.bairro.value = String(end.bairro || '').toUpperCase();
      if (end.municipio) f.municipio.value = end.municipio.toUpperCase();
      if (end.uf) f.uf.value = end.uf.toUpperCase();
      f.cep.value = soDigitos(d.cep);
      mostrarIdade(); conferirDocs();
      // o CEP só completa o que o espelho não trouxe (e o código IBGE)
      if (f.cep.value.length === 8) preencherCep(false);
      const falta = camposFaltantes(d);
      if (falta.length) toast('Confira: ' + falta.join(', '), '⚠️ Espelho incompleto', 'aviso', 8);
      else toast(d.nome, '✅ Dados do espelho CELK', 'ok', 4);
      aplicar();
    } catch (e) {
      alerta('Não consegui ler o espelho', esc(e.message));
    } finally {
      bEspelho.disabled = false; bEspelho.textContent = original; arquivoEspelho.value = '';
    }
  }
  arquivoEspelho.addEventListener('change', () => lerEspelho(arquivoEspelho.files[0]));
  // também aceita o PDF arrastado para cima do botão ou do campo de busca
  [bEspelho, campoBusca].forEach((alvo) => {
    alvo.addEventListener('dragover', (ev) => { if ([...(ev.dataTransfer.items || [])].some((i) => i.kind === 'file')) ev.preventDefault(); });
    alvo.addEventListener('drop', (ev) => { const a = ev.dataTransfer.files[0]; if (a && /pdf$/i.test(a.type || a.name)) { ev.preventDefault(); lerEspelho(a); } });
  });

  // ---------- formulários (folhas em HTML) ----------
  const mesa = h('div', { class: 'fh-mesa' });
  ligarMesa(mesa);
  const montados = {};          // chave → { titulo, folhas } (montado uma vez: o que foi digitado fica guardado)
  const marcas = {};
  const lista = h('div', { class: 'form-lista' },
    ...FORMS_HTML.map((fo) => {
      marcas[fo.chave] = h('input', { type: 'checkbox', defaultChecked: fo.chave === marcadoDoEndereco });
      marcas[fo.chave].addEventListener('change', mostrarFolhas);
      return h('label', null, marcas[fo.chave], h('span', null, fo.rotulo, h('small', null, fo.desc)));
    }),
    h('a', { class: 'form-link-enmg', href: '#/enmg' }, '⚡ Eletroneuromiografia', h('small', null, 'Tem tela própria, com o mapa do corpo para marcar.')));
  const marcarGrupo = (prefixo, valor) => { FORMS_HTML.forEach((fo) => { if (fo.chave.startsWith(prefixo)) marcas[fo.chave].checked = valor; }); mostrarFolhas(); };

  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const valores = () => {
    const base = {
      nome: f.nome.value, nascimento: f.nascimento.value, sexo: f.sexo.value, cns: f.cns.value, cpf: f.cpf.value, rg: f.rg.value,
      prontuario: f.prontuario.value, mae: f.mae.value, pai: f.pai.value, telefone: f.telefone.value, cep: f.cep.value,
      logradouro: f.logradouro.value, numero: f.numero.value, complemento: f.complemento.value, bairro: f.bairro.value,
      municipio: f.municipio.value, uf: f.uf.value, ibge: f.ibge.value,
      estab_nome: f.estab_nome.value, estab_cnes: f.estab_cnes.value, unidade: f.estab_nome.value || u.nome,
      peso: f.peso.value, altura: f.altura.value
    };
    const v = valoresDoFormulario(base);
    const hoje = new Date();
    v.hoje = hojeBR(hoje);
    v.hoje_dia = String(hoje.getDate()).padStart(2, '0');
    v.hoje_mes = MESES[hoje.getMonth()];
    v.hoje_ano = String(hoje.getFullYear());
    v.peso_num = String(f.peso.value || '').trim().replace('.', ',');
    v.altura_num = String(f.altura.value || '').trim().replace('.', ',');
    return v;
  };
  // os dados do painel vão para todas as folhas (depois dá para corrigir direto na folha)
  const aplicar = () => preencherFolhas(mesa, valores());

  function mostrarFolhas() {
    mesa.innerHTML = '';
    const escolhidos = FORMS_HTML.filter((fo) => marcas[fo.chave].checked);
    if (!escolhidos.length) {
      mesa.appendChild(h('div', { class: 'vazio' }, 'Marque um formulário em "3. Formulários" para ele aparecer aqui, pronto para preencher.'));
      return;
    }
    escolhidos.forEach((fo) => {
      if (!montados[fo.chave]) {
        const folhas = fo.montar();
        montados[fo.chave] = { folhas };
        const temp = h('div', null, ...folhas);
        preencherFolhas(temp, valores());
      }
      mesa.appendChild(h('div', { class: 'fh-nome-form' }, fo.rotulo));
      montados[fo.chave].folhas.forEach((fl) => mesa.appendChild(fl));
    });
    mesa.querySelectorAll('textarea').forEach(caberArea);
  }

  function imprimir() {
    const escolhidos = FORMS_HTML.filter((fo) => marcas[fo.chave].checked);
    if (!escolhidos.length) { toast('Marque pelo menos um formulário.', 'Atenção', 'aviso'); return; }
    if (!f.nome.value.trim()) { toast('Escolha o paciente ou digite o nome.', 'Atenção', 'aviso'); return; }
    const cheio = mesa.querySelector('textarea.cheio');
    if (cheio) { cheio.scrollIntoView({ block: 'center' }); alerta('Texto passou do espaço', 'Algum texto não coube na caixa (marcada com uma faixa vermelha). Resuma para não sair cortado.'); return; }
    const n = String(f.nome.value).toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Z0-9 ]/g, '').trim().replace(/\s+/g, '_') || 'PACIENTE';
    const prefixo = escolhidos.length === 1 ? escolhidos[0].curto : 'FORMULARIOS';
    imprimirFolhas([...mesa.querySelectorAll('.fh-folha')], prefixo + '_' + n + '_' + hojeBR().replace(/\//g, '-'));
  }
  const botaoImprimir = h('button', { type: 'button', class: 'btn principal', onclick: imprimir }, '🖨️ Imprimir / salvar PDF');
  const botaoFolhas = h('button', { type: 'button', class: 'btn', onclick: () => mesa.scrollIntoView({ behavior: 'smooth' }) }, '⬇️ Ir para as folhas');

  const limpar = h('button', { type: 'button', class: 'btn', onclick: () => {
    if (!confirm('Apagar os dados do paciente e tudo o que foi digitado nas folhas?')) return;
    Object.entries(f).forEach(([k, el]) => { if (el.tagName === 'INPUT' && !['municipio', 'uf', 'estab_nome', 'estab_cnes'].includes(k)) el.value = ''; });
    f.sexo.value = ''; mostrarIdade(); mostrarImc(); conferirDocs();
    Object.keys(montados).forEach((c) => delete montados[c]);
    mostrarFolhas(); campoBusca.focus();
  } }, '✨ Limpar');

  // qualquer mudança no painel do paciente/estabelecimento vai para as folhas
  const painel = h('div', { class: 'form-grade' },
      h('section', { class: 'card' }, h('h2', null, '1. Paciente'), h('div', { class: 'card-conteudo' },
        h('div', { class: 'form-busca-linha' }, bloco('Buscar no cadastro', campoBusca), bEspelho, arquivoEspelho), resultados,
        dados.souProfissional() ? meusPedidos : null,
        bloco('Nome completo', f.nome),
        h('div', { class: 'form-linha c3' },
          h('div', { class: 'campo' }, h('label', null, 'Nascimento', idadeTxt), f.nascimento),
          bloco('Sexo', f.sexo), bloco('Nº prontuário', f.prontuario)),
        h('div', { class: 'form-linha c3' }, bloco('Cartão SUS', f.cns), bloco('CPF', f.cpf), bloco('RG', f.rg)),
        avisoDoc,
        bloco('Nome da mãe', f.mae),
        h('div', { class: 'form-linha c2' }, bloco('Nome do pai', f.pai), bloco('Telefone', f.telefone)),
        h('div', { class: 'form-linha c4' }, bloco('CEP', f.cep), bloco('Número', f.numero), bloco('Complemento', f.complemento), bloco('Cód. IBGE', f.ibge)),
        statusCep,
        h('div', { class: 'form-linha c2' }, bloco('Rua', f.logradouro), bloco('Bairro', f.bairro)),
        h('div', { class: 'form-linha c2' }, bloco('Município', f.municipio), bloco('UF', f.uf)),
        usaPeso ? h('div', { class: 'form-linha c2' }, bloco('Peso (kg)', f.peso), bloco('Altura (m)', f.altura)) : null,
        usaPeso ? imcTxt : null)),
      h('div', null,
        h('section', { class: 'card' }, h('h2', null, '2. Estabelecimento'), h('div', { class: 'card-conteudo' },
          bloco('Estabelecimento solicitante', f.estab), blocoEstabManual)),
        h('section', { class: 'card' }, h('h2', null, unico ? '3. Imprimir' : '3. Formulários'), h('div', { class: 'card-conteudo' },
          unico ? h('p', { class: 'pequeno mudo', style: { marginTop: 0 } }, unico.desc + ' Os dados do paciente vão sozinhos para a folha; o resto você digita direto nela.') : null,
          unico ? null : h('div', { class: 'botoes', style: { marginBottom: '6px' } },
            h('button', { type: 'button', class: 'btn pequeno', onclick: () => marcarGrupo('bariatrica', true) }, 'Marcar os 3 da bariátrica'),
            h('button', { type: 'button', class: 'btn pequeno', onclick: () => marcarGrupo('', false) }, 'Desmarcar todos')),
          unico ? null : lista,
          h('div', { class: 'form-botoes' }, botaoImprimir, botaoFolhas, limpar),
          h('p', { class: 'pequeno mudo', style: { marginBottom: 0 } },
            '🔒 Feito no seu computador: os dados não são gravados e não gastam IA. Para salvar em PDF, escolha "Salvar como PDF" na janela de impressão.')))));
  painel.addEventListener('change', aplicar);
  painel.addEventListener('input', atrasar(aplicar, 400));

  area.append(
    h('div', { class: 'titulo-tela' }, h('div', null,
      h('h1', null, unico ? unico.rotulo : '🗂️ Formulários para preencher'),
      h('p', null, 'A identificação vem do cadastro ou do espelho do CELK; o resto você digita direto na folha, lá embaixo. Para imprimir em branco e preencher à caneta, use Ferramentas ▸ Formulários em PDF.'))),
    painel,
    h('h2', { class: 'form-tit-folhas' }, (unico ? '4. Folha' + (unico.chave.startsWith('bariatrica') ? 's' : '') : '4. Folhas') + ' — clique nos campos azuis para digitar'),
    mesa);
  mostrarFolhas();
  campoBusca.focus();
}
