/**
 * 🩺 QUALIFICAÇÃO DO PROCESSO PELO PROTOCOLO — regras puras (sem tela e sem Supabase).
 *
 * Duas etapas com IA:
 *   1ª (QUALIF_LAUDO): lê só o LAUDO APAC e devolve procedimento, CID, especialidade,
 *      solicitante… e escolhe, numa lista de títulos do protocolo, os trechos que valem
 *      para aquele pedido (Nova Mutum primeiro; Estado e SMS como complemento).
 *   2ª (QUALIFICACAO): lê o LAUDO + os EXAMES + o TEXTO dos trechos escolhidos e devolve
 *      o check-list: cada exame/dado exigido → presente, faltando ou atenção.
 *
 * A IA aponta; quem decide é o administrativo. Cada item mostra de qual trecho
 * (e página) do protocolo saiu.
 */
import { partesData, limparNomeArquivo } from './texto.js';

export const QUALIF = {
  MAX_TOKENS_LAUDO: 900,
  MAX_TOKENS_ANALISE: 3500,
  LIMITE_MB: 22,            // laudo + exames por pedido (a IA aceita ~32 MB; o base64 aumenta ~33%)
  LIMITE_EXAMES_IA_MB: 15,  // acima disso os exames são comprimidos só para a análise
  MAX_TRECHOS: 5,
  MESES_ATUALIZADO: 6       // "exame atualizado" sem prazo no protocolo → até 6 meses
};

export const ENDERECO_PROTOCOLO = new URL('../../dados/protocolos-regulacao.json', import.meta.url);

const NOME_FONTE = { mutum: 'Protocolo de Nova Mutum', estado: 'Protocolo do Estado de MT', sms: 'Fluxos da SMS Nova Mutum' };

let base = null;
let carregando = null;

/** Carrega a base dos protocolos (a mesma da tela Regulação). */
export async function carregarProtocolos() {
  if (base) return base;
  if (!carregando) {
    carregando = fetch(ENDERECO_PROTOCOLO.href).then((r) => {
      if (!r.ok) throw new Error('Não encontrei a base dos protocolos (' + r.status + ').');
      return r.json();
    }).then((b) => { base = b; return b; })
      .catch((e) => { carregando = null; throw e; });
  }
  return carregando;
}

/** Trechos que podem ser escolhidos (as orientações gerais do protocolo ficam de fora). */
export function trechosEscolhiveis(b) {
  return (b && b.itens || []).filter((i) => i.grupo !== 'Orientações gerais');
}

/** Lista compacta para a IA escolher: "id | fonte | especialidade | título | códigos" */
export function listaDeTitulos(b) {
  return trechosEscolhiveis(b).map((i) => [
    i.id, i.fonte, i.especialidade, i.titulo,
    (i.codigos || []).length ? 'códigos ' + i.codigos.join(',') : ''
  ].filter(Boolean).join(' | ')).join('\n');
}

export function nomeFonte(fonte) { return NOME_FONTE[fonte] || fonte; }

// ============================================================
// 1ª ETAPA — LAUDO
// ============================================================
export function montarPromptLaudo(b, unidade = {}) {
  const local = unidade.municipio ? unidade.municipio + (unidade.uf ? '-' + unidade.uf : '') : 'Nova Mutum-MT';
  return 'Você trabalha na regulação de uma unidade de saúde do SUS (' + (unidade.nome || 'unidade de saúde') + ', ' + local + ').\n\n' +
    'Você vai receber o LAUDO APAC (laudo para solicitação/autorização de procedimento ambulatorial ou encaminhamento) de um paciente.\n\n' +
    'TAREFA 1 — Extraia do laudo: nome do paciente, CNS, procedimento solicitado (nome e código SIGTAP de 10 dígitos se houver), ' +
    'CID principal (código e descrição), especialidade de destino, profissional solicitante (nome e especialidade/categoria, se aparecer), ' +
    'um resumo da justificativa clínica em até 2 frases e a classificação de risco/prioridade se houver.\n\n' +
    'TAREFA 2 — Na LISTA DE TRECHOS DO PROTOCOLO abaixo, escolha os trechos que valem para ESTE pedido (até ' + QUALIF.MAX_TRECHOS + '), em ordem de importância:\n' +
    '- Prefira SEMPRE a fonte "mutum" (protocolo municipal de Nova Mutum, set/2025). Use "sms" quando for um fluxo específico (DIU, laqueadura, bariátrica, pré-natal, fisioterapia domiciliar…).\n' +
    '- Use "estado" (protocolo de MT, 2011) quando o municipal não tiver o assunto, ou para exames de média/alta complexidade (que trazem pré-requisitos e profissionais solicitantes).\n' +
    '- Escolha pelo CID, pela justificativa e pela especialidade/procedimento. Se nenhum trecho servir, devolva a lista vazia.\n' +
    '- Casos com formulários próprios — escolha TODOS os trechos do fluxo: cirurgia bariátrica/obesidade para cirurgia → "Obesidade" (mutum) + Anexo I + Anexo II + Anexo III + "exames pré-operatórios" (sms); laqueadura/vasectomia → os dois trechos de laqueadura e vasectomia (sms); plástica reparadora pós-bariátrica → a nota explicativa (sms).\n' +
    '- Colonoscopia ou endoscopia digestiva alta → o trecho do exame (mutum) + "Anexo XII" (mutum) + "Risco cirúrgico e pré-operatório — regra da unidade" (sms).\n' +
    '- Cirurgia eletiva (AIH), cirurgia ortopédica, risco cirúrgico / parecer pré-operatório / avaliação cardiológica antes de cirurgia → "Risco cirúrgico e pré-operatório — regra da unidade" (sms) + "Laudo para Internação Hospitalar - AIH" (mutum) + o trecho da especialidade/doença, se houver; para pedido ao cardiologista, também "Parecer Cardiológico – Pré-operatório / Avaliação do Risco Cirúrgico" (estado).\n\n' +
    'LISTA DE TRECHOS DO PROTOCOLO (id | fonte | especialidade | título | códigos):\n' +
    listaDeTitulos(b) + '\n\n' +
    'Responda SOMENTE com JSON válido, sem texto antes ou depois, sem markdown:\n' +
    '{\n' +
    '  "paciente": "nome ou null", "cns": "CNS ou null",\n' +
    '  "procedimento": "nome do procedimento ou null", "codigo": "código SIGTAP (10 dígitos) ou null",\n' +
    '  "cid": "código do CID ou null", "cid_descricao": "descrição do CID ou null",\n' +
    '  "especialidade": "especialidade de destino ou null",\n' +
    '  "solicitante": "nome do profissional ou null", "solicitante_categoria": "especialidade/categoria do solicitante ou null",\n' +
    '  "justificativa": "resumo em até 2 frases ou null", "risco": "classificação de risco/prioridade ou null",\n' +
    '  "trechos": [ { "id": número, "motivo": "por que este trecho vale (até 12 palavras)" } ]\n' +
    '}';
}

/** Monta o conteúdo de UM arquivo (pdf ou imagem) para a IA. */
export function blocoArquivo(p) {
  if (p.tipo === 'application/pdf') {
    return [{ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: p.base64 }, title: p.titulo }];
  }
  return [
    { type: 'text', text: 'A imagem a seguir é: ' + p.titulo + '.' },
    { type: 'image', source: { type: 'base64', media_type: p.tipo, data: p.base64 } }
  ];
}

function valor(v) {
  if (v === null || v === undefined) return null;
  const t = String(v).replace(/\s+/g, ' ').trim();
  if (!t || /^(null|nulo|n\/a|-|—|não consta|nao consta|não informado|nao informado)$/i.test(t)) return null;
  return t;
}

/** Resposta da 1ª etapa → objeto confiável; os trechos viram os itens reais da base. */
export function normalizarLaudo(obj, b) {
  if (!obj || typeof obj !== 'object') throw new Error('A IA não conseguiu ler o laudo. Tente de novo.');
  const porId = new Map(trechosEscolhiveis(b).map((i) => [Number(i.id), i]));
  const vistos = new Set();
  const trechos = [];
  (Array.isArray(obj.trechos) ? obj.trechos : []).forEach((t) => {
    const id = Number(t && (t.id != null ? t.id : t));
    const item = porId.get(id);
    if (!item || vistos.has(id) || trechos.length >= QUALIF.MAX_TRECHOS) return;
    vistos.add(id);
    trechos.push({ ...resumoTrecho(item), motivo: valor(t && t.motivo) || '' });
  });
  const codigo = String(valor(obj.codigo) || '').replace(/\D/g, '');
  return {
    paciente: (valor(obj.paciente) || '').toUpperCase(),
    cns: String(valor(obj.cns) || '').replace(/\D/g, ''),
    procedimento: valor(obj.procedimento) || '',
    codigo: codigo.length === 10 ? codigo : '',
    cid: (valor(obj.cid) || '').toUpperCase().replace(/\s+/g, ''),
    cid_descricao: valor(obj.cid_descricao) || '',
    especialidade: valor(obj.especialidade) || '',
    solicitante: valor(obj.solicitante) || '',
    solicitante_categoria: valor(obj.solicitante_categoria) || '',
    justificativa: valor(obj.justificativa) || '',
    risco: valor(obj.risco) || '',
    trechos
  };
}

/** O que guardamos de cada trecho (sem o texto inteiro). */
export function resumoTrecho(item) {
  return { id: item.id, fonte: item.fonte, grupo: item.grupo, especialidade: item.especialidade, titulo: item.titulo, pagina: item.pagina || null };
}

/** Texto completo dos trechos escolhidos (a partir dos ids). */
export function textosDosTrechos(b, trechos) {
  const porId = new Map((b && b.itens || []).map((i) => [Number(i.id), i]));
  return (trechos || []).map((t) => porId.get(Number(t.id))).filter(Boolean);
}

/** Busca simples, para o usuário trocar o trecho à mão. */
export function buscarTrechos(b, texto, limite = 30) {
  const s = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const termos = s(texto).split(/\s+/).filter((t) => t.length > 1);
  if (!termos.length) return [];
  const lista = trechosEscolhiveis(b).map((i) => {
    const alvo = s(i.titulo + ' ' + i.especialidade + ' ' + i.grupo + ' ' + (i.codigos || []).join(' '));
    const corpo = s(i.texto);
    let pontos = 0;
    termos.forEach((t) => { if (alvo.includes(t)) pontos += 3; else if (corpo.includes(t)) pontos += 1; });
    if (i.fonte === 'mutum') pontos += 0.5;
    return { i, pontos };
  }).filter((x) => x.pontos >= termos.length);
  lista.sort((a, b2) => b2.pontos - a.pontos);
  return lista.slice(0, limite).map((x) => x.i);
}

// ============================================================
// 2ª ETAPA — LAUDO + EXAMES × PROTOCOLO
// ============================================================
export function montarPromptAnalise(laudo, itensProtocolo, hoje = new Date()) {
  const p = partesData(hoje);
  const dataHoje = p.dia + '/' + p.mes + '/' + p.ano;
  const blocos = itensProtocolo.map((i) =>
    '### TRECHO id ' + i.id + ' — ' + nomeFonte(i.fonte) + ' — ' + i.especialidade + ' — ' + i.titulo +
    (i.pagina ? ' (página ' + i.pagina + ')' : '') + '\n' + i.texto).join('\n\n');

  return 'Você confere processos de regulação do SUS em Nova Mutum-MT, antes do envio à central. Hoje é ' + dataHoje + '.\n\n' +
    'Você vai receber o LAUDO APAC de um paciente e, se houver, os EXAMES anexados. Junto dos exames podem vir FORMULÁRIOS e ANEXOS preenchidos (ex.: Anexos I, II e III da cirurgia bariátrica, avaliações de nutricionista e psicólogo, termos e declarações). Abaixo estão os TRECHOS DO PROTOCOLO de regulação que valem para este pedido.\n\n' +
    'Dados já lidos do laudo: procedimento "' + (laudo.procedimento || '?') + '"' + (laudo.codigo ? ' (SIGTAP ' + laudo.codigo + ')' : '') +
    ', CID ' + (laudo.cid || '?') + (laudo.cid_descricao ? ' — ' + laudo.cid_descricao : '') +
    ', solicitante ' + (laudo.solicitante || '?') + (laudo.solicitante_categoria ? ' (' + laudo.solicitante_categoria + ')' : '') + '.\n\n' +
    'TRECHOS DO PROTOCOLO:\n' + blocos + '\n\n' +
    'TAREFA: monte o check-list do que o protocolo exige e confira cada item no laudo e nos exames.\n' +
    'Tipos de item:\n' +
    '- "exame": cada exame/resultado exigido (ex.: TSH, T4 livre, ultrassom de tireoide com descrição do nódulo). Procure nos EXAMES anexados e também no texto do laudo (o médico pode ter transcrito o resultado).\n' +
    '- "clinico": dados que o laudo precisa trazer (sinais e sintomas, medicação com dose, peso, tempo de evolução, tratamento prévio, história familiar…).\n' +
    '- "solicitante": se o protocolo diz quem pode solicitar, confira se o profissional do laudo é um deles.\n' +
    '- "criterio": critério de encaminhamento (o caso se encaixa no "encaminhar quando…"?). Seja prudente: só marque "faltando" se o laudo claramente não mostra o critério.\n' +    '- "resultado": SÓ quando o pedido for cirurgia, bariátrica, procedimento com sedação (colonoscopia, endoscopia) ou risco cirúrgico/pré-operatório. Para cada exame anexado, compare o valor com a FAIXA DE REFERÊNCIA impressa no próprio laudo do laboratório (não use valores de memória). Cada resultado FORA da referência vira um item "resultado" com status "atencao" e evidência no formato "Hemoglobina 9,8 g/dL (ref. 13,5–17,5)". Laudo de ECG, raio-X ou imagem com conclusão alterada também vira "resultado". Dê atenção a: glicemia, hemoglobina glicada, hemoglobina/hematócrito, plaquetas, leucócitos, TP/INR/TTPA, ureia, creatinina, sódio e potássio. Não dê diagnóstico nem diga se pode operar: só aponte o valor fora da referência. Se nada estiver fora, não crie item "resultado". Nos outros pedidos (consultas comuns), exame alterado é o motivo do encaminhamento: NÃO crie item "resultado".\n' +
    '- Regra de idade/comorbidade (quando o trecho "regra da unidade" de risco cirúrgico estiver entre os trechos): calcule a idade pela data de nascimento e hoje; procure comorbidades no laudo e nos anexos. Mais de 60 anos OU comorbidade → item "exame" para o laudo/parecer do cardiologista (ou APAC de risco cirúrgico). Até 60 anos e sem comorbidade → não cobre cardiologista; se houver pedido de risco cardiológico sem justificativa, item "criterio" com "atencao" (protocolo: é devolvido). Cite na evidência a idade e as comorbidades achadas.\n' +
    '- "anexo": quando um trecho é um FORMULÁRIO/ANEXO (ex.: "Anexo I", "Anexo II", "Anexo III", termo, declaração), crie um item para o formulário em si (está anexado? está preenchido por inteiro? tem assinatura e carimbo com o registro do profissional — CRM, CRN, CRP?) e itens para os dados obrigatórios que faltarem nele. O protocolo diz que formulário incompleto é devolvido: na dúvida, marque "atencao".\n' +
    'Regras:\n' +
    '- Use SÓ o que está nos trechos. Não invente exigências que o protocolo não traz.\n' +
    '- Itens alternativos ("T4 livre OU T4 total") viram UM item; basta um deles.\n' +
    '- Status: "ok" = presente e adequado; "faltando" = não encontrado em nenhum arquivo; "atencao" = encontrado mas incompleto, ilegível, sem data, ou fora do prazo.\n' +
    '- Prazo: se o protocolo der prazo, use-o. Se pedir exame "atualizado/recente" sem prazo, considere até ' + QUALIF.MESES_ATUALIZADO + ' meses antes de hoje; mais antigo = "atencao". Sempre informe a data do exame quando houver.\n' +
    '- "encontrado_em": "exames", "anexos", "laudo", "laudo e exames" ou null.\n' +
    '- "evidencia": o que você viu (ex.: "TSH 6,2 em 03/10/2026"), até 15 palavras; null se faltando.\n' +
    '- "trecho_id": id do trecho de onde veio a exigência.\n' +
    '- Liste também, em "exames_sem_uso", os exames anexados que o protocolo não pede (só o nome), e em "arquivos_ilegiveis" o que não deu para ler.\n' +
    '- "situacao": "pronto" se nenhum item está "faltando" nem "atencao"; senão "pendente".\n' +
    '- "pendencias_paciente": frase curta, em linguagem simples para o paciente, dizendo o que ele precisa trazer (null se nada). Se houver resultado alterado, diga que ele precisa voltar à consulta médica para avaliar os exames antes do envio — sem citar doença nem gravidade.\n' +
    '- Se houver item "resultado", comece o "resumo" com: "Exames com resultado fora da referência — avaliar com o médico antes de enviar."\n\n' +
    'Responda SOMENTE com JSON válido, sem texto antes ou depois, sem markdown:\n' +
    '{\n' +
    '  "itens": [ { "tipo": "exame|clinico|solicitante|criterio|anexo|resultado", "item": "nome curto", "status": "ok|faltando|atencao", "encontrado_em": "…", "evidencia": "…", "trecho_id": número } ],\n' +
    '  "exames_sem_uso": ["…"], "arquivos_ilegiveis": ["…"],\n' +
    '  "situacao": "pronto|pendente",\n' +
    '  "resumo": "até 2 frases curtas",\n' +
    '  "pendencias_paciente": "frase ou null"\n' +
    '}';
}

export function normalizarStatusItem(s) {
  const t = String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (t === 'ok' || /presente|conforme/.test(t)) return 'ok';
  if (/falt|ausente/.test(t)) return 'faltando';
  return 'atencao';
}

const TIPOS = ['exame', 'clinico', 'solicitante', 'criterio', 'anexo', 'resultado'];

export function normalizarAnalise(obj, trechos) {
  if (!obj || !Array.isArray(obj.itens)) throw new Error('A IA não devolveu o check-list. Tente de novo.');
  const ids = new Set((trechos || []).map((t) => Number(t.id)));
  const itens = obj.itens.map((c) => {
    const tipo = String(c && c.tipo || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const tid = Number(c && c.trecho_id);
    const status = normalizarStatusItem(c && c.status);
    return {
      tipo: TIPOS.indexOf(tipo) !== -1 ? tipo : 'clinico',
      item: valor(c && c.item) || '—',
      status,
      encontrado_em: status === 'faltando' ? null : valor(c && c.encontrado_em),
      evidencia: status === 'faltando' ? null : valor(c && c.evidencia),
      trecho_id: ids.has(tid) ? tid : null
    };
  }).filter((c) => c.item !== '—');
  const lista = (v) => (Array.isArray(v) ? v.map(valor).filter(Boolean) : []);
  const temPendencia = itens.some((c) => c.status !== 'ok');
  return {
    itens,
    exames_sem_uso: lista(obj.exames_sem_uso),
    arquivos_ilegiveis: lista(obj.arquivos_ilegiveis),
    situacao: temPendencia || !itens.length ? 'pendente' : 'pronto',
    resumo: valor(obj.resumo) || '',
    pendencias_paciente: temPendencia ? (valor(obj.pendencias_paciente) || '') : ''
  };
}

export function contarItens(itens) {
  const n = { ok: 0, faltando: 0, atencao: 0, total: (itens || []).length };
  (itens || []).forEach((c) => { n[normalizarStatusItem(c.status)]++; });
  return n;
}

export const ROTULO_ITEM = { ok: '✅ Presente', faltando: '❌ Faltando', atencao: '⚠️ Atenção' };
export const TEXTO_ITEM = { ok: 'Presente', faltando: 'Faltando', atencao: 'Atenção' };
export const ROTULO_TIPO = { exame: 'Exame', clinico: 'Dado clínico', solicitante: 'Solicitante', criterio: 'Critério', anexo: 'Anexo/formulário', resultado: 'Resultado alterado' };

/** relatorios/<unidade>/2026/12/2026-12-19_QUALIFICACAO_NOME.pdf */
export function caminhoQualificacao(unidadeId, paciente, data = new Date(), comHora = false) {
  const p = partesData(data);
  const nome = limparNomeArquivo(String(paciente || '').toUpperCase()).replace(/_+/g, '_').substring(0, 45) || 'PACIENTE';
  return unidadeId + '/' + p.ano + '/' + p.mes + '/' + p.ano + '-' + p.mes + '-' + p.dia + '_QUALIFICACAO_' + nome +
    (comHora ? '_' + p.hora + p.min + p.seg : '') + '.pdf';
}
