/**
 * TODA a conversa com o Supabase fica aqui (banco, arquivos, login e IA).
 * As telas só chamam estas funções.
 */

const cfg = window.APAC_CONFIG || {};

export const configurado = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY &&
  !/COLE_AQUI/.test(cfg.SUPABASE_URL + cfg.SUPABASE_ANON_KEY));

export const sb = configurado
  ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    })
  : null;

/** Quem está usando (preenchido pelo app.js ao entrar). */
export const sessao = { perfil: null, unidade: null };

// ---------------- ERROS EM PORTUGUÊS ----------------
export function traduzirErro(erro) {
  const msg = String((erro && (erro.message || erro.error_description || erro.msg)) || erro || '');
  if (/Failed to fetch|NetworkError|Load failed/i.test(msg)) return 'Sem conexão com o servidor. Confira a internet e tente de novo.';
  if (/Invalid login credentials/i.test(msg)) return 'E-mail ou senha incorretos.';
  if (/Email not confirmed/i.test(msg)) return 'Este e-mail ainda não foi confirmado. Abra o convite que chegou no seu e-mail.';
  if (/row-level security|permission denied|42501/i.test(msg)) return 'Sem permissão para isso. Confira se você está na unidade certa.';
  if (/JWT expired|invalid JWT|not authenticated/i.test(msg)) return 'Sua sessão expirou. Entre de novo.';
  if (/duplicate key/i.test(msg)) return 'Esse registro já existe.';
  if (/Password should be at least/i.test(msg)) return 'A senha precisa ter pelo menos 6 caracteres.';
  return msg || 'Erro desconhecido.';
}

function ok(res) {
  if (res.error) throw new Error(traduzirErro(res.error));
  return res.data;
}

/** Busca TODAS as linhas (o Supabase entrega no máximo 1.000 por vez). */
async function todas(montarConsulta, lote = 1000) {
  const lista = [];
  for (let inicio = 0; ; inicio += lote) {
    const parte = ok(await montarConsulta().range(inicio, inicio + lote - 1));
    lista.push(...parte);
    if (parte.length < lote) break;
  }
  return lista;
}

// ---------------- LOGIN ----------------
export async function entrar(email, senha) {
  ok(await sb.auth.signInWithPassword({ email: email.trim(), password: senha }));
}
export async function sair() { await sb.auth.signOut(); }
export async function esqueciSenha(email) {
  ok(await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: location.origin + location.pathname }));
}
export async function definirSenha(senha) { ok(await sb.auth.updateUser({ password: senha })); }
export async function sessaoAtual() { return (await sb.auth.getSession()).data.session; }
/** Avisa quando o login muda: cb('PASSWORD_RECOVERY' | 'SIGNED_OUT' | …) */
export function aoMudarLogin(cb) { sb.auth.onAuthStateChange((evento) => cb(evento)); }

export async function carregarPerfil() {
  const p = ok(await sb.rpc('meu_perfil'));
  sessao.perfil = p;
  sessao.unidade = p ? p.unidade : null;
  return p;
}
export const souAdmin = () => sessao.perfil && sessao.perfil.papel === 'admin';
/** Médicas, enfermeiras, fisioterapeutas: só SIGTAP, Regulação e os formulários. */
export const souProfissional = () => sessao.perfil && sessao.perfil.papel === 'profissional';
/** Coordenação e recepção: o mesmo que a profissional + cadastro de pacientes e pedidos (cobre o administrativo). */
export const souApoio = () => sessao.perfil && sessao.perfil.papel === 'apoio';

// ---------------- PACIENTES ----------------
export async function pacientePorCns(cns) {
  const r = ok(await sb.from('pacientes').select('*').eq('cns', cns).order('atualizado_em', { ascending: false }).limit(1));
  return r[0] || null;
}
export async function pacienteExistente(cns, cpf) {
  const filtros = [];
  if (cns) filtros.push('cns.eq.' + cns);
  if (cpf) filtros.push('cpf.eq.' + cpf);
  if (!filtros.length) return null;
  const r = ok(await sb.from('pacientes').select('*').or(filtros.join(',')).limit(1));
  return r[0] || null;
}
export async function pacientePorId(id) {
  return ok(await sb.from('pacientes').select('*').eq('id', id).single());
}
export async function buscarPacientes(termo) {
  return ok(await sb.rpc('buscar_pacientes', { p_termo: termo }));
}
export async function listarPacientes(termo, pagina = 0, porPagina = 50) {
  let q = sb.from('pacientes').select('id, cns, nome, nascimento, cpf, telefone', { count: 'exact' });
  const t = String(termo || '').trim();
  if (t) {
    const dig = t.replace(/\D/g, '');
    if (dig.length >= 5 && dig.length === t.replace(/[\s.\-]/g, '').length) q = q.or('cns.like.*' + dig + '*,cpf.like.*' + dig + '*');
    else {
      const norm = t.toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[%,()]/g, ' ').trim();
      norm.split(/\s+/).forEach((w) => { q = q.ilike('nome_busca', '%' + w + '%'); });
    }
  }
  const res = await q.order('nome').range(pagina * porPagina, pagina * porPagina + porPagina - 1);
  return { lista: ok(res), total: res.count || 0 };
}
export async function salvarPaciente(p) {
  const campos = { ...p };
  delete campos.id; delete campos.nome_busca; delete campos.criado_em; delete campos.atualizado_em; delete campos.unidade_id;
  if (p.id) return ok(await sb.from('pacientes').update(campos).eq('id', p.id).select().single());
  return ok(await sb.from('pacientes').insert(campos).select().single());
}
export async function excluirPaciente(id) { ok(await sb.from('pacientes').delete().eq('id', id)); }

// ---------------- PEDIDOS DE CADASTRO (profissional → administrativo) ----------------
/** A profissional não achou o paciente: pede ao administrativo para cadastrar. */
export async function criarPedidoCadastro(termo, recado) {
  return ok(await sb.from('pedidos_cadastro').insert({ termo: String(termo || '').trim(), recado: String(recado || '').trim() }).select().single());
}
/** Profissional: os seus pedidos. Administrativo: todos da unidade. */
export async function listarPedidosCadastro({ soPendentes = false, limite = 50 } = {}) {
  let q = sb.from('pedidos_cadastro').select('*');
  if (soPendentes) q = q.eq('status', 'pendente');
  return ok(await q.order('criado_em', { ascending: false }).limit(limite));
}
export async function contarPedidosPendentes() {
  const r = await sb.from('pedidos_cadastro').select('id', { count: 'exact', head: true }).eq('status', 'pendente');
  if (r.error) throw r.error;
  return r.count || 0;
}
export async function responderPedidoCadastro(id, status, { resposta = '', pacienteId = null } = {}) {
  ok(await sb.from('pedidos_cadastro').update({
    status, resposta: String(resposta || '').trim(), paciente_id: pacienteId,
    atendido_em: new Date().toISOString(), atendido_por: sessao.perfil.user_id
  }).eq('id', id));
}
export async function cancelarPedidoCadastro(id) { ok(await sb.from('pedidos_cadastro').delete().eq('id', id)); }

// ---------------- CADASTROS (CNES, profissionais, referência) ----------------
export async function listarEstabelecimentos() {
  return todas(() => sb.from('estabelecimentos').select('*').order('nome'));
}
export async function listarProfissionais() {
  return todas(() => sb.from('profissionais').select('*').order('numero'));
}
export async function listarReferencia() {
  return todas(() => sb.from('referencia_sigtap').select('*').order('procedimento'));
}
export async function cadastrarProfissional(nome, documento, tipo) {
  return ok(await sb.rpc('cadastrar_profissional', { p_nome: nome, p_documento: documento, p_tipo: tipo }));
}
/**
 * Marca o estabelecimento ou o profissional que já vem escolhido em toda APAC nova da unidade.
 * Só um por tabela. id = null → a unidade fica sem padrão.
 */
export async function definirPadrao(tabela, id) {
  ok(await sb.from(tabela).update({ padrao: false }).eq('padrao', true));
  if (id) ok(await sb.from(tabela).update({ padrao: true }).eq('id', id));
}
/** Salva uma linha de cadastro (tabela = estabelecimentos | profissionais | referencia_sigtap) */
export async function salvarCadastro(tabela, linha) {
  const campos = { ...linha };
  delete campos.id; delete campos.unidade_id; delete campos.criado_em;
  if (linha.id) return ok(await sb.from(tabela).update(campos).eq('id', linha.id).select().single());
  return ok(await sb.from(tabela).insert(campos).select().single());
}
export async function excluirCadastro(tabela, id) { ok(await sb.from(tabela).delete().eq('id', id)); }

// ---------------- SIGTAP ----------------
export async function buscarSigtap(termo, limite = 60) {
  return ok(await sb.rpc('buscar_sigtap', { p_termo: termo, p_limite: limite }));
}
/** { mapa: Map(codigo → {nome, habilitacoes}), competencia } da tabela mais recente, só dos códigos pedidos */
export async function sigtapPorCodigos(codigos) {
  const comp = ok(await sb.from('sigtap_procedimentos').select('competencia').order('competencia', { ascending: false }).limit(1));
  if (!comp.length) return { mapa: null, competencia: '' };
  const competencia = comp[0].competencia;
  const mapa = new Map();
  const lista = codigos.filter(Boolean);
  if (lista.length) {
    const linhas = ok(await sb.from('sigtap_procedimentos').select('codigo, nome, habilitacoes')
      .eq('competencia', competencia).in('codigo', lista));
    linhas.forEach((l) => mapa.set(l.codigo, { nome: l.nome, habilitacoes: l.habilitacoes }));
  }
  // .has() da regra antiga precisa saber se o código existe na tabela inteira:
  // aqui o mapa só tem os códigos pedidos, que são exatamente os que a regra consulta.
  return { mapa, competencia };
}
/** Grava uma parte da tabela SIGTAP (substitui códigos repetidos da mesma competência). */
export async function gravarSigtapLote(linhas) {
  ok(await sb.from('sigtap_procedimentos').upsert(linhas, { onConflict: 'competencia,codigo' }));
}
/** Apaga uma competência inteira. */
export async function apagarCompetencia(competencia) {
  ok(await sb.from('sigtap_procedimentos').delete().eq('competencia', competencia));
}
/** Apaga todas as competências mais antigas que a informada. */
export async function apagarCompetenciasAnteriores(competencia) {
  ok(await sb.from('sigtap_procedimentos').delete().lt('competencia', competencia));
}
/** Set com todos os códigos de uma competência. */
export async function codigosDaCompetencia(competencia) {
  const linhas = await todas(() => sb.from('sigtap_procedimentos').select('codigo').eq('competencia', competencia).order('codigo'));
  return new Set(linhas.map((l) => l.codigo));
}
export async function infoSigtap() {
  const comp = ok(await sb.from('sigtap_procedimentos').select('competencia').order('competencia', { ascending: false }).limit(1));
  if (!comp.length) return { competencia: '', total: 0 };
  const res = await sb.from('sigtap_procedimentos').select('codigo', { count: 'exact', head: true }).eq('competencia', comp[0].competencia);
  return { competencia: comp[0].competencia, total: res.count || 0 };
}

// ---------------- RASCUNHO (o formulário em andamento) ----------------
export async function carregarRascunho() {
  const r = ok(await sb.from('rascunhos').select('dados').eq('user_id', sessao.perfil.user_id).maybeSingle());
  return r ? r.dados : null;
}
export async function salvarRascunho(dados) {
  ok(await sb.from('rascunhos').upsert({
    user_id: sessao.perfil.user_id, unidade_id: sessao.unidade.id, dados, atualizado_em: new Date().toISOString()
  }));
}

// ---------------- APACs E ARQUIVOS ----------------
export async function enviarArquivo(bucket, caminho, bytes, tipo = 'application/pdf') {
  const res = await sb.storage.from(bucket).upload(caminho, new Blob([bytes], { type: tipo }), { contentType: tipo, upsert: false });
  if (res.error) {
    const e = new Error(traduzirErro(res.error));
    e.jaExiste = /exists|Duplicate/i.test(res.error.message || '') || res.error.statusCode === '409';
    throw e;
  }
  return res.data.path;
}
export async function substituirArquivo(bucket, caminho, bytes, tipo) {
  ok(await sb.storage.from(bucket).upload(caminho, new Blob([bytes], { type: tipo }), { contentType: tipo, upsert: true }));
  return caminho;
}
export async function linkTemporario(bucket, caminho, segundos = 600) {
  return ok(await sb.storage.from(bucket).createSignedUrl(caminho, segundos)).signedUrl;
}
export async function baixarArquivo(bucket, caminho) {
  return ok(await sb.storage.from(bucket).download(caminho));
}
/** Apaga um arquivo guardado. Não avisa erro (usado para limpar arquivo antigo). */
export async function removerArquivo(bucket, caminho) {
  try { await sb.storage.from(bucket).remove([caminho]); } catch (e) { /* tudo bem */ }
}
/** Link permanente de um bucket PÚBLICO (só para arquivos sem dados reais, ex.: exemplos). */
export function linkPublico(bucket, caminho, nomeDownload) {
  return sb.storage.from(bucket).getPublicUrl(caminho, nomeDownload ? { download: nomeDownload } : undefined).data.publicUrl;
}
export async function registrarApac(linha) {
  return ok(await sb.from('apacs').insert(linha).select('id').single());
}
export async function cancelarApac(id, motivo) {
  const r = ok(await sb.rpc('cancelar_apac', { p_id: id, p_motivo: motivo }));
  // o QR deixa de abrir o PDF: tira também a cópia pública (se não der, a verificação já esconde o link)
  if (r && r.verificacao_path) { try { await sb.storage.from('verificacao').remove([r.verificacao_path]); } catch (e) { /* tudo bem */ } }
  return r;
}
/** As últimas APACs geradas; texto = parte do nome, CNS, código ou nome do procedimento. */
export async function listarApacs(limite = 100, texto = '') {
  let q = sb.from('apacs').select('*');
  const t = String(texto || '').trim().replace(/[%,()*]/g, ' ').trim();
  if (t) q = q.or('paciente_nome.ilike.*' + t + '*,paciente_cns.ilike.*' + t + '*,proc_codigo.ilike.*' + t + '*,proc_nome.ilike.*' + t + '*');
  return ok(await q.order('criado_em', { ascending: false }).limit(limite)) || [];
}

// ---------------- 📋 PRONTUÁRIO (histórico de cada APAC) ----------------
/** Pacientes que já têm APAC gerada; texto = parte do nome ou do Cartão SUS. */
export async function pacientesComApac(texto) {
  const t = String(texto || '').trim().replace(/[%,()*]/g, ' ').trim();
  const dig = t.replace(/\D/g, '');
  let q = sb.from('apacs').select('paciente_nome, paciente_cns, criado_em');
  if (dig.length >= 6 && dig.length === t.replace(/[\s.\-]/g, '').length) q = q.ilike('paciente_cns', '*' + dig + '*');
  else t.split(/\s+/).filter(Boolean).forEach((w) => { q = q.ilike('paciente_nome', '*' + w + '*'); });
  const linhas = ok(await q.order('criado_em', { ascending: false }).limit(1000)) || [];
  const mapa = new Map();
  linhas.forEach((l) => {
    const p = mapa.get(l.paciente_cns);
    if (p) p.total++;
    else mapa.set(l.paciente_cns, { cns: l.paciente_cns, nome: l.paciente_nome, ultima: l.criado_em, total: 1 });
  });
  return [...mapa.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}
/** Todas as APACs de um paciente (pelo Cartão SUS), das mais novas para as mais antigas. */
export async function apacsDoPaciente(cns) {
  return ok(await sb.from('apacs').select('*').eq('paciente_cns', cns).order('criado_em', { ascending: false })) || [];
}
/** Eventos (histórico) das APACs pedidas, em ordem de data. */
export async function eventosDasApacs(ids) {
  const lista = [];
  for (let i = 0; i < ids.length; i += 150) {
    const parte = ok(await sb.from('apac_eventos').select('*').in('apac_id', ids.slice(i, i + 150))
      .order('data').order('criado_em'));
    lista.push(...parte);
  }
  return lista;
}
/** Grava um evento: { apac_id, data, tipo, descricao, apacs_relacionadas } */
export async function registrarEventoApac(evento) {
  const p = sessao.perfil || {};
  return ok(await sb.from('apac_eventos').insert({ ...evento, criado_por_nome: p.nome || p.email || '' }).select('id').single());
}
export async function excluirEventoApac(id) { ok(await sb.from('apac_eventos').delete().eq('id', id)); }
/** Guarda o PDF comprovante de um evento (ex.: folha da devolução digitalizada). Devolve o caminho. */
export async function anexarComprovanteEvento(eventoId, bytes) {
  const u = sessao.unidade || {};
  const agora = new Date();
  const caminho = u.id + '/devolucoes/' + agora.getFullYear() + '/' + String(agora.getMonth() + 1).padStart(2, '0') +
    '/evento_' + eventoId + '_' + agora.getTime() + '.pdf';
  await substituirArquivo('apacs', caminho, bytes, 'application/pdf');
  ok(await sb.from('apac_eventos').update({ anexo_path: caminho }).eq('id', eventoId));
  return caminho;
}
/** Grava vários eventos de uma vez: [{ apac_id, data, tipo, descricao }] */
export async function registrarEventosApac(lista) {
  if (!lista.length) return [];
  const p = sessao.perfil || {};
  const nome = p.nome || p.email || '';
  return ok(await sb.from('apac_eventos').insert(lista.map((e) => ({ apacs_relacionadas: [], ...e, criado_por_nome: nome }))).select('id')) || [];
}
/** APACs (não canceladas) com os códigos SIGTAP pedidos — para achar a APAC de cada linha do protocolo. */
export async function apacsPorCodigos(codigos) {
  const lista = [];
  const cods = [...new Set(codigos.filter(Boolean))];
  for (let i = 0; i < cods.length; i += 100) {
    const parte = ok(await sb.from('apacs').select('id, paciente_nome, paciente_cns, proc_codigo, assinatura, criado_em')
      .in('proc_codigo', cods.slice(i, i + 100)).is('cancelada_em', null)
      .order('criado_em', { ascending: false }).limit(3000));
    lista.push(...(parte || []));
  }
  return lista;
}

// ---------------- CONFERÊNCIAS ----------------
/** Grava uma conferência. Devolve { id, criado_em }. */
export async function registrarConferencia(linha) {
  return ok(await sb.from('conferencias').insert(linha).select('id, criado_em').single());
}
/** As 100 conferências mais recentes; texto = parte do nome ou do CNS (6+ números). */
export async function listarConferencias(texto, limite = 100) {
  let q = sb.from('conferencias').select('id, criado_em, paciente, cns, fontes, campos, resumo, relatorio_path');
  const t = String(texto || '').trim().replace(/[%,()*]/g, ' ').trim();
  if (t) {
    const dig = t.replace(/\D/g, '');
    q = dig.length >= 6 ? q.ilike('cns', '*' + dig + '*') : q.ilike('paciente', '*' + t.toUpperCase() + '*');
  }
  return ok(await q.order('criado_em', { ascending: false }).limit(limite)) || [];
}

// ---------------- QUALIFICAÇÕES (laudo + exames × protocolo) ----------------
const COLUNAS_QUALIF = 'id, criado_em, conferencia_id, paciente, cns, procedimento, codigo, cid, laudo, protocolo, itens, situacao, resumo, extras, arquivos, relatorio_path';
/** Grava uma qualificação. Devolve { id, criado_em }. */
export async function registrarQualificacao(linha) {
  return ok(await sb.from('qualificacoes').insert(linha).select('id, criado_em').single());
}
/** As 100 qualificações mais recentes; texto = parte do nome, CNS (6+ números) ou procedimento. */
export async function listarQualificacoes(texto, limite = 100) {
  let q = sb.from('qualificacoes').select(COLUNAS_QUALIF);
  const t = String(texto || '').trim().replace(/[%,()*]/g, ' ').trim();
  if (t) {
    const dig = t.replace(/\D/g, '');
    q = dig.length >= 6 ? q.or('cns.ilike.*' + dig + '*,codigo.ilike.*' + dig + '*')
      : q.or('paciente.ilike.*' + t.toUpperCase() + '*,procedimento.ilike.*' + t + '*');
  }
  return ok(await q.order('criado_em', { ascending: false }).limit(limite)) || [];
}

// ---------------- PROTOCOLO ----------------
export async function salvarProtocolo(p, forcar = false) {
  return ok(await sb.rpc('salvar_protocolo', { p, p_forcar: forcar }));
}
export async function listarProtocolo({ de, ate, texto } = {}) {
  return todas(() => {
    let q = sb.from('protocolo').select('*');
    if (de) q = q.gte('criado_em', de + 'T00:00:00-04:00');
    if (ate) q = q.lte('criado_em', ate + 'T23:59:59-04:00');
    const t = String(texto || '').trim().replace(/[%,()]/g, ' ');
    if (t) q = q.or('nome_paciente.ilike.*' + t + '*,procedimento.ilike.*' + t + '*,codigo.ilike.*' + t + '*');
    return q.order('criado_em', { ascending: false });
  });
}
/** Inclui uma linha digitada à mão no protocolo. Devolve { id }. */
export async function incluirProtocolo(linha) {
  return ok(await sb.from('protocolo').insert(linha).select('id').single());
}
export async function atualizarProtocolo(id, campos) {
  ok(await sb.from('protocolo').update(campos).eq('id', id));
}
export async function excluirProtocolo(id) { ok(await sb.from('protocolo').delete().eq('id', id)); }

// ---------------- IA ----------------
/**
 * Chama a IA pela função "ia" do Supabase (a chave fica no servidor).
 * opcoes = { funcao, system, content, maxTokens } → { texto, entrada, saida, modelo, parou }
 */
export async function chamarIA(opcoes) {
  const { data, error } = await sb.functions.invoke('ia', { body: opcoes });
  if (error) {
    let detalhe = '';
    try { detalhe = (await error.context.json()).erro || ''; } catch (e) { /* sem corpo */ }
    throw new Error(detalhe || 'O servidor de IA não respondeu. Tente de novo em instantes.');
  }
  if (!data || !data.ok) throw new Error((data && data.erro) || 'O servidor de IA recusou o pedido.');
  return data;
}

/** Transforma a resposta da IA em objeto (aceita cercas de markdown ou texto ao redor). */
export function interpretarJsonIA(texto) {
  const limpo = String(texto || '').replace(/```json/gi, '').replace(/```/g, '').trim();
  try { return JSON.parse(limpo); } catch (e) { /* tenta o recorte abaixo */ }
  const ini = limpo.indexOf('{');
  const fim = limpo.lastIndexOf('}');
  if (ini !== -1 && fim > ini) {
    try { return JSON.parse(limpo.substring(ini, fim + 1)); } catch (e2) { /* erro abaixo */ }
  }
  throw new Error('A resposta da IA não veio em JSON válido. Tente novamente.');
}

export async function consumoMes(mes) {
  return ok(await sb.rpc('consumo_mes', { p_mes: mes || null }));
}

// ---------------- UNIDADE ----------------
export async function atualizarMinhaUnidade({ nome, municipio, uf, email_secretaria, logo_path }) {
  ok(await sb.rpc('atualizar_minha_unidade', {
    p_nome: nome, p_municipio: municipio, p_uf: uf,
    p_email_secretaria: email_secretaria ?? null, p_logo_path: logo_path ?? null
  }));
}

// ---------------- ADMIN ----------------
export async function listarUnidades() {
  return ok(await sb.from('unidades').select('*').order('nome'));
}
export async function criarUnidade({ nome, municipio, uf, limite, copiarDe }) {
  return ok(await sb.rpc('criar_unidade', {
    p_nome: nome, p_municipio: municipio, p_uf: uf,
    p_limite: limite || null, p_copiar_de: copiarDe || null
  }));
}
export async function atualizarUnidade(id, campos) { ok(await sb.from('unidades').update(campos).eq('id', id)); }
/** Apaga os dados de uma unidade (cadastros = true apaga também CNES, profissionais e referência). */
export async function limparUnidade(unidadeId, confirmacao, cadastros) {
  return ok(await sb.rpc('limpar_unidade', { p_unidade: unidadeId, p_confirmacao: confirmacao, p_cadastros: cadastros }));
}
export async function gerarCodigoLegado(id) { return ok(await sb.rpc('gerar_codigo_legado', { p_unidade: id })); }
export async function listarPerfis() { return ok(await sb.from('perfis').select('*').order('email')); }
export async function atualizarPerfil(userId, campos) { ok(await sb.from('perfis').update(campos).eq('user_id', userId)); }
export async function convidarUsuario(dadosConvite) {
  const { data, error } = await sb.functions.invoke('admin-usuarios', { body: dadosConvite });
  if (error) throw new Error('Não consegui falar com o servidor: ' + traduzirErro(error));
  if (!data.ok) throw new Error(data.erro);
  return data.msg;
}
export async function resumoConsumo() {
  return ok(await sb.from('resumo_consumo').select('*').order('mes', { ascending: false }).order('unidade'));
}
/** Chamadas de IA de uma unidade num mês (para a fatura). Sem unidade_id: procura pelo nome guardado. */
export async function usoIaDoMes(unidadeId, unidadeNome, mes) {
  return todas(() => {
    let q = sb.from('uso_ia').select('id, criado_em, funcao, tokens_entrada, tokens_saida, status').eq('mes', mes);
    q = unidadeId ? q.eq('unidade_id', unidadeId) : q.eq('unidade_nome', unidadeNome);
    return q.order('id');
  });
}
export async function lerPrecos() {
  return ok(await sb.from('precos').select('*').eq('id', 1).maybeSingle());
}
export async function salvarPrecos(campos) {
  ok(await sb.from('precos').update({ ...campos, atualizado_em: new Date().toISOString() }).eq('id', 1));
}

// ---------------- IMPORTAÇÃO ----------------
export async function inserirEmLotes(tabela, linhas, { lote = 500, aoAvancar, upsert } = {}) {
  let feitos = 0;
  for (let i = 0; i < linhas.length; i += lote) {
    const parte = linhas.slice(i, i + lote);
    const q = upsert
      ? sb.from(tabela).upsert(parte, { onConflict: upsert, ignoreDuplicates: true, defaultToNull: false })
      : sb.from(tabela).insert(parte, { defaultToNull: false });   // coluna que falta numa linha usa o valor padrão do banco
    ok(await q);
    feitos += parte.length;
    if (aoAvancar) aoAvancar(feitos, linhas.length);
  }
  return feitos;
}
export async function lerTodas(tabela, colunas) {
  return todas(() => sb.from(tabela).select(colunas));
}

// ---------------- 💾 CÓPIA DE SEGURANÇA ----------------
/** Tabelas da unidade que entram na cópia (rótulo = nome da aba no Excel) */
export const TABELAS_COPIA = [
  { tabela: 'pacientes',         rotulo: 'Pacientes' },
  { tabela: 'protocolo',         rotulo: 'Protocolo' },
  { tabela: 'apacs',             rotulo: 'APACs geradas' },
  { tabela: 'apac_eventos',      rotulo: 'Histórico das APACs' },
  { tabela: 'conferencias',      rotulo: 'Conferências' },
  { tabela: 'qualificacoes',     rotulo: 'Qualificações' },
  { tabela: 'profissionais',     rotulo: 'Profissionais' },
  { tabela: 'estabelecimentos',  rotulo: 'Estabelecimentos' },
  { tabela: 'referencia_sigtap', rotulo: 'Referência SIGTAP' },
  { tabela: 'sugestoes_sigtap',  rotulo: 'Sugestões SIGTAP' },
  { tabela: 'uso_ia',            rotulo: 'Consumo IA' }
];

/** Lê todas as linhas de cada tabela, só da unidade de quem está logado. */
export async function lerCopiaDeSeguranca(aoProgredir) {
  const uid = sessao.unidade.id;
  const resultado = [];
  for (const t of TABELAS_COPIA) {
    if (aoProgredir) aoProgredir(t.rotulo);
    try {
      const linhas = await todas(() => sb.from(t.tabela).select('*').eq('unidade_id', uid).order('id'));
      resultado.push({ ...t, linhas });
    } catch (e) {
      resultado.push({ ...t, linhas: [], erro: e.message });
    }
  }
  return resultado;
}

