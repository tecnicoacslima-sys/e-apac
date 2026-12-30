/**
 * CONFERÊNCIA DE ESPELHOS — regras puras (sem tela e sem Supabase),
 * portadas do Conferencia.gs. Dá para testar no Node.
 *
 * Compara, campo a campo, o espelho SUS/CADSUS, a ficha CELK, o documento
 * de identidade e o comprovante de endereço do MESMO paciente.
 */
import { partesData, limparNomeArquivo } from './texto.js';

export const CONF = {
  MAX_TOKENS: 2500,
  LIMITE_MB: 22,          // a IA aceita ~32 MB por pedido; o base64 aumenta ~33%
  MAX_ARQUIVOS_FONTE: 3   // ex.: RG frente + verso
};

export const CONF_CAMPOS = [
  'Nome Completo', 'Data de Nascimento', 'CNS', 'CPF', 'Nome da Mãe', 'Nome do Pai',
  'Sexo', 'Raça/Cor', 'CEP', 'Bairro', 'Logradouro', 'Número', 'Telefone',
  'Município de Nascimento', 'País de Origem'
];

export const CONF_FONTES = [
  { chave: 'sus',                  label: 'SUS / CADSUS',            curto: 'SUS / CADSUS',    obrigatoria: false },
  { chave: 'celk',                 label: 'CELK',                    curto: 'CELK',            obrigatoria: false },
  { chave: 'doc_identidade',       label: 'Documento de Identidade', curto: 'Doc. Identidade', obrigatoria: false },
  { chave: 'comprovante_endereco', label: 'Comprovante de Endereço', curto: 'Comp. Endereço',  obrigatoria: false }
];

export const TIPOS_ACEITOS = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

/** Tipo do arquivo pelo nome quando o navegador não informa. */
export function tipoDoArquivo(arquivo) {
  const t = String(arquivo && arquivo.type || '').toLowerCase();
  if (t) return t === 'image/jpg' ? 'image/jpeg' : t;
  const n = String(arquivo && arquivo.name || '').toLowerCase();
  if (n.endsWith('.pdf')) return 'application/pdf';
  if (/\.jpe?g$/.test(n)) return 'image/jpeg';
  if (n.endsWith('.png')) return 'image/png';
  if (n.endsWith('.webp')) return 'image/webp';
  return '';
}

/**
 * Confere a escolha antes de mandar para a IA.
 * selecao = { sus: [File…], celk: [File…], … } → '' se está tudo certo, ou o motivo.
 */
export function validarSelecao(selecao) {
  const presentes = CONF_FONTES.filter((f) => (selecao[f.chave] || []).length);
  if (presentes.length < 2) return 'Escolha os arquivos de pelo menos 2 documentos para comparar.';

  const vistos = new Map();
  let total = 0;
  for (const f of presentes) {
    const lista = selecao[f.chave];
    if (lista.length > CONF.MAX_ARQUIVOS_FONTE) {
      return 'Em "' + f.label + '" cabem no máximo ' + CONF.MAX_ARQUIVOS_FONTE + ' arquivos.';
    }
    for (const a of lista) {
      if (TIPOS_ACEITOS.indexOf(tipoDoArquivo(a)) === -1) {
        return '"' + a.name + '" não é PDF nem foto (JPG/PNG).';
      }
      const chave = a.name + '|' + a.size;
      if (vistos.has(chave) && vistos.get(chave) !== f.chave) {
        return 'O arquivo "' + a.name + '" foi escolhido em mais de um documento.';
      }
      vistos.set(chave, f.chave);
      total += a.size || 0;
    }
  }
  if (total > CONF.LIMITE_MB * 1024 * 1024) {
    return 'Os arquivos somam ' + (total / 1048576).toFixed(1).replace('.', ',') + ' MB; o limite é ' +
      CONF.LIMITE_MB + ' MB. Use PDFs menores (ex.: reduza a resolução das fotos).';
  }
  return '';
}

/** O system prompt da IA (montarPromptConferencia_). unidade = { nome, municipio, uf } */
export function montarPromptConferencia(fontesPresentes, unidade = {}) {
  const local = unidade.municipio ? unidade.municipio + (unidade.uf ? '-' + unidade.uf : '') : '';
  const listaFontes = fontesPresentes.map((f) => f.label).join(', ');
  const camposTexto = CONF_CAMPOS.map((c, i) => (i + 1) + '. ' + c).join(', ');

  return 'Você é um especialista em conferência de cadastros de pacientes do SUS, trabalhando para uma unidade de saúde no Brasil (' +
    (unidade.nome || 'unidade de saúde') + (local ? ', ' + local : '') + ').\n\n' +
    'Você receberá entre 2 e 4 documentos (PDF ou foto) referentes ao MESMO paciente, podendo ser: espelho do SUS/CADSUS, ficha do sistema CELK, documento de identidade (RG, CNH ou CNH Digital) e comprovante de endereço. Nem todos os documentos estarão necessariamente presentes. Um mesmo documento pode vir em mais de um arquivo (ex.: frente e verso do RG).\n\n' +
    'Documentos fornecidos nesta análise: ' + listaFontes + '.\n\n' +
    'Extraia e compare estes campos entre TODOS os documentos fornecidos: ' + camposTexto + '.\n\n' +
    'Regras:\n' +
    '- Compare cada documento contra os demais por campo. Nem todo campo existe em todo documento (ex: CNS só em SUS/CELK).\n' +
    '- Ignore diferenças triviais de formatação (pontos, traços, maiúsculas, espaços).\n' +
    '- Campo ausente em um documento = valor null para essa fonte, NÃO é divergência, é "não verificável". EXCEÇÃO: Nome do Pai (regra a seguir).\n' +
    '- NOME DO PAI — leia com cuidado, os processos voltam por causa dele:\n' +
    '  • Procure a filiação em CADA documento separadamente (no RG costuma estar no verso; na CNH, no campo "Filiação") e transcreva só o que está escrito naquele documento. NUNCA copie o nome do pai de um documento para outro.\n' +
    '  • Campo do pai em branco ou inexistente = null. "SEM INFORMAÇÃO", "NÃO DECLARADO" etc.: transcreva como está. Se existe um nome mas não dá para ler, escreva "ILEGÍVEL".\n' +
    '  • Nome do pai presente em um documento (SUS, CELK ou identidade) e ausente em outro É "divergente": diga na observação onde consta e onde falta, e cite no resumo.\n' +
    '  • Se o pai não consta em NENHUM dos documentos, é "ok", sem observação.\n' +
    '  • O comprovante de endereço não conta para o nome do pai.\n' +
    '- Atenção especial quando dois documentos concordam mas um terceiro diverge - reportar com destaque.\n' +
    '- No comprovante de endereço, o titular pode ser outra pessoa (familiar): compare só os campos de endereço (CEP, Bairro, Logradouro, Número) e diga na observação se o titular é outra pessoa.\n' +
    '- Espelho SUS/CADSUS — NÃO são erros (marque "ok" se o resto confere):\n' +
    '  • Números com barra depois do nome do logradouro (ex.: "RUA DOS FLAMBOYANTS 1/99998", "AV BRASIL 2/1998"): é a faixa de numeração do CEP que o CADSUS traz sozinho (lado ímpar/par da rua). Ignore essa faixa e compare só o nome do logradouro e o CEP.\n' +
    '  • Bairro abreviado ou cortado no espelho impresso (ex.: "RESIDENCIAL DAS", "RESID DAS PALMEIRAS", "RES DAS PALMEIRAS", "JD PRIMAVERA"): é limite de espaço do layout do espelho. Se o começo bate com o bairro dos outros documentos, é "ok".\n' +
    '  • Nesses dois casos não escreva observação e não cite o assunto no resumo.\n' +
    '- CEP e endereço — NÃO são erros (marque "ok" se o resto confere):\n' +
    '  • Formato do CEP: "78450000", "78.450-000", "78450-000", "78.450000" são o MESMO CEP. Compare só os números.\n' +
    '  • CEP geral/antigo do município (termina em "000", ex.: 78450-000) SÓ no comprovante de endereço (conta de água ou luz, a concessionária usa o CEP antigo): se bairro, logradouro e número forem compatíveis entre os documentos, o CEP é "ok".\n' +
    '  • Comprovante com logradouro "RUA INDEFINIDA", "INDEFINIDO", "NÃO INFORMADO" ou sem nome de rua, ou número "S/N" / "SEM NÚMERO": o comprovante não informa esse dado; não é divergência. Se os outros documentos concordam entre si, o campo é "ok".\n' +
    '  • Nesses casos não escreva observação e não cite o assunto no resumo.\n' +
    '- CEP geral/antigo (termina em "000", ex.: 78450-000) no SUS/CADSUS ou no CELK É divergência, mesmo que os outros campos confiram: o cadastro precisa ter o CEP atualizado do logradouro. Marque o CEP como "divergente", diga na observação em qual sistema está o CEP geral e cite no resumo.\n' +
    '- Observação: APENAS quando status for "divergente" ou "atencao". Máximo 1 frase curta e direta (até ~20 palavras), indicando só quais fontes divergem e a ação sugerida. NÃO escreva observação para campos "ok".\n\n' +
    'Responda SOMENTE com JSON válido, sem texto antes ou depois, sem markdown:\n' +
    '{\n' +
    '  "paciente": "nome completo ou null",\n' +
    '  "cns": "CNS ou null",\n' +
    '  "campos": [\n' +
    '    {\n' +
    '      "campo": "nome do campo",\n' +
    '      "sus": "valor ou null",\n' +
    '      "celk": "valor ou null",\n' +
    '      "doc_identidade": "valor ou null",\n' +
    '      "comprovante_endereco": "valor ou null",\n' +
    '      "status": "ok | divergente | atencao",\n' +
    '      "observacao": "frase curta ou null (null se status=ok)"\n' +
    '    }\n' +
    '  ],\n' +
    '  "resumo": "resumo geral em até 2 frases curtas das divergências mais importantes"\n' +
    '}\n\n' +
    'Status: "ok" = todos os documentos com o campo concordam. "divergente" = pelo menos dois documentos com o campo têm valores claramente diferentes. "atencao" = campo ausente em parte dos documentos, ou diferença pequena (abreviação, grafia) que merece checagem.';
}

/**
 * Monta o "content" do pedido à IA.
 * partes = [{ chave, label, tipo: 'application/pdf'|'image/jpeg'…, base64, ordem, total }]
 */
export function montarConteudoIA(partes) {
  const conteudo = [];
  partes.forEach((p) => {
    const titulo = p.total > 1 ? p.label + ' (arquivo ' + p.ordem + ' de ' + p.total + ')' : p.label;
    if (p.tipo === 'application/pdf') {
      conteudo.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: p.base64 }, title: titulo });
    } else {
      conteudo.push({ type: 'text', text: 'A imagem a seguir é: ' + titulo + '.' });
      conteudo.push({ type: 'image', source: { type: 'base64', media_type: p.tipo, data: p.base64 } });
    }
  });
  conteudo.push({ type: 'text', text: 'Compare os campos dos documentos fornecidos conforme instruído no system prompt.' });
  return conteudo;
}

/** "null", "", "—" viram null; o resto vira texto limpo. */
function valor(v) {
  if (v === null || v === undefined) return null;
  const t = String(v).replace(/\s+/g, ' ').trim();
  if (!t || /^(null|nulo|n\/a|-|—|não consta|nao consta)$/i.test(t)) return null;
  return t;
}

export function normalizarStatus(s) {
  const t = String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (t === 'ok' || /conforme/.test(t)) return 'ok';
  if (/diverg/.test(t)) return 'divergente';
  return 'atencao';
}

/** Deixa a resposta da IA num formato confiável. Lança erro se não veio a lista de campos. */
export function normalizarResultado(obj, fontesPresentes) {
  if (!obj || !Array.isArray(obj.campos) || !obj.campos.length) {
    throw new Error('A IA não devolveu a lista de campos. Tente de novo.');
  }
  const presentes = new Set((fontesPresentes || CONF_FONTES).map((f) => f.chave));
  const campos = obj.campos.map((c) => {
    const item = { campo: valor(c && c.campo) || '—' };
    CONF_FONTES.forEach((f) => { item[f.chave] = presentes.has(f.chave) ? valor(c[f.chave]) : null; });
    item.status = normalizarStatus(c.status);
    item.observacao = item.status === 'ok' ? null : valor(c.observacao);
    return item;
  });
  const ajustadosEndereco = ajustarRegrasEndereco(campos);
  const pai = ajustarNomePai(campos, presentes);
  const ajustados = ajustadosEndereco || pai.mudou;
  let resumo = valor(obj.resumo) || '';
  if (ajustados && campos.every((c) => c.status === 'ok')) resumo = 'Todos os campos conferem entre os documentos.';
  // CEP geral no SUS/CELK e pai que falta: garante que o resumo cite (a IA pode ter dito "tudo confere")
  const cepGeralObs = campos.map((c) => c._cepGeral).filter(Boolean)[0];
  campos.forEach((c) => { delete c._cepGeral; });
  const avisos = [];
  if (pai.aviso) avisos.push({ obs: pai.aviso, citado: /\bpai\b/i });
  if (cepGeralObs) avisos.push({ obs: cepGeralObs, citado: /CEP/i });
  const faltamCitar = avisos.filter((a) => !a.citado.test(resumo)).map((a) => a.obs);
  if (faltamCitar.length) {
    const conferem = /todos os (campos|dados) conferem|cadastro em bom estado|sem diverg/i.test(resumo) &&
      campos.filter((c) => c.status !== 'ok').length === avisos.length;
    resumo = (conferem || !resumo ? '' : resumo.replace(/\s*$/, '') + ' ') + faltamCitar.join(' ');
  }
  return {
    paciente: (valor(obj.paciente) || '').toUpperCase(),
    cns: String(valor(obj.cns) || '').replace(/\D/g, ''),
    campos,
    resumo
  };
}

// ------------------------------------------------------------
// REGRAS DO ESPELHO SUS (rede de segurança, caso a IA ainda marque)
// ------------------------------------------------------------
/** Maiúsculas, sem acento, sem pontuação, espaços simples */
function simplificar(t) {
  return String(t || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9]+/g, ' ').trim();
}

/** "RUA DOS FLAMBOYANTS 1/99998" → "RUA DOS FLAMBOYANTS" (faixa de numeração do CEP no CADSUS) */
export function tirarFaixaCep(logradouro) {
  return String(logradouro || '').replace(/[\s,-]*\d+\s*\/\s*\d+\s*$/, '').trim();
}

/** "JD" abrevia "JARDIM": mesma 1ª letra e as letras aparecem na ordem (RES, RESID, PQ, VL…) */
function abreviaPalavra(curta, longa) {
  if (!curta || !longa || curta[0] !== longa[0]) return false;
  if (longa.startsWith(curta)) return true;
  if (/\d/.test(curta) || /\d/.test(longa)) return false;
  let j = 0;
  for (const ch of longa) { if (ch === curta[j]) j++; if (j === curta.length) return true; }
  return false;
}

/**
 * O texto do SUS é o dos outros documentos abreviado e/ou cortado no fim?
 * "RESIDENCIAL DAS" / "RESID DAS PALMEIRAS" / "RES DAS PALMEIRAS" ≈ "RESIDENCIAL DAS PALMEIRAS"
 */
export function abreviadoOuCortado(sus, outro) {
  const a = simplificar(sus).split(' ').filter(Boolean);
  const b = simplificar(outro).split(' ').filter(Boolean);
  if (!a.length || a.length > b.length) return false;
  return a.every((p, i) => p === b[i] || abreviaPalavra(p, b[i]));
}

/**
 * Os documentos (fora os de `excluir`) concordam entre si? Devolve o valor, ou null.
 * Padrão: todos menos o SUS.
 */
function valorDosOutros(c, excluir = ['sus']) {
  const outros = CONF_FONTES.filter((f) => excluir.indexOf(f.chave) === -1).map((f) => c[f.chave]).filter(Boolean);
  if (!outros.length) return null;
  const base = simplificar(outros[0]);
  return outros.every((v) => simplificar(v) === base) ? outros[0] : null;
}

// ------------------------------------------------------------
// NOME DO PAI: consta em um documento e falta em outro = divergência
// ------------------------------------------------------------
/** O campo do pai não traz nome: vazio, "SEM INFORMAÇÃO", "NÃO DECLARADO", "IGNORADO", "XXXX", "***"… */
export function paiNaoInformado(v) {
  const t = simplificar(v);
  return !/[A-Z]/.test(t) || /^X+( X+)*$/.test(t) ||
    /^(PAI )?(SEM (INFORMAC|REGISTRO|DADOS|PAI)|NAO (DECLARAD|INFORMAD|CONST|IDENTIFICAD|REGISTRAD|POSSUI|TEM\b)|NADA CONSTA|IGNORAD|DESCONHECID|EM BRANCO|NULL$|N A$)/.test(t);
}

const NOME_FONTE_PAI = { sus: 'SUS', celk: 'CELK', doc_identidade: 'documento' };
const listar = (chaves) => chaves.map((k) => NOME_FONTE_PAI[k]).join(' e ');

/**
 * Regra do nome do pai (não depende do status que a IA deu):
 *  • consta em um (SUS, CELK ou documento) e falta em outro → "divergente";
 *  • o documento não mostra nem a mãe (ex.: só a frente do RG) ou está ilegível → "atencao";
 *  • não consta em nenhum → "ok".
 * Nomes diferentes entre si continuam com o status da IA.
 * presentes = Set com as fontes anexadas. Devolve { mudou, aviso } — aviso vai para o resumo.
 */
export function ajustarNomePai(campos, presentes) {
  const achar = (nome) => campos.find((c) => simplificar(c.campo) === nome);
  const fontes = Object.keys(NOME_FONTE_PAI).filter((k) => presentes.has(k));
  if (fontes.length < 2) return { mudou: false, aviso: '' };

  const mae = achar('NOME DA MAE');
  const pai = achar('NOME DO PAI');
  if (!pai) {
    const novo = { campo: 'Nome do Pai' };
    CONF_FONTES.forEach((f) => { novo[f.chave] = null; });
    novo.status = 'atencao';
    novo.observacao = 'A IA não devolveu o nome do pai; conferir à mão nos documentos.';
    campos.splice(mae ? campos.indexOf(mae) + 1 : campos.length, 0, novo);
    return { mudou: true, aviso: novo.observacao };
  }

  const tem = [], falta = [], incerto = [];
  fontes.forEach((k) => {
    if (/^ILEGIVE/.test(simplificar(pai[k]))) incerto.push(k);
    else if (!paiNaoInformado(pai[k])) tem.push(k);
    else if (k === 'doc_identidade' && !pai[k] && !(mae && mae[k])) incerto.push(k);
    else falta.push(k);
  });

  if (tem.length && falta.length) {
    const nomesDiferem = tem.some((k) => simplificar(pai[k]) !== simplificar(pai[tem[0]]));
    const obs = 'Nome do pai consta no ' + listar(tem) + ' e falta no ' + listar(falta) +
      (nomesDiferem ? '; os nomes informados também não são iguais' : '') + '. Acertar antes de enviar.';
    pai.status = 'divergente';
    pai.observacao = obs;
    return { mudou: true, aviso: obs };
  }
  if (incerto.length && pai.status !== 'divergente') {
    const obs = incerto.indexOf('doc_identidade') !== -1
      ? 'Não deu para ler a filiação no documento; anexar o verso ou uma foto melhor e conferir o nome do pai.'
      : 'Nome do pai ilegível no ' + listar(incerto) + '; conferir à mão.';
    pai.status = 'atencao';
    pai.observacao = obs;
    return { mudou: true, aviso: obs };
  }
  if (!tem.length && !incerto.length && pai.status !== 'ok') {
    pai.status = 'ok';
    pai.observacao = null;
    return { mudou: true, aviso: '' };
  }
  return { mudou: false, aviso: '' };
}

// ------------------------------------------------------------
// CEP: só os números contam; CEP geral do município (…000) não é erro
// ------------------------------------------------------------
/** "78.450-000" / "78450000" / "78.450000" → "78450000" */
export function digitosCep(v) {
  return String(v || '').replace(/\D/g, '');
}

/** CEP geral/antigo do município: 8 números terminados em 000 (ex.: 78450-000). */
export function cepGeral(v) {
  const d = digitosCep(v);
  return d.length === 8 && d.endsWith('000');
}

/** Comprovante sem nome de rua: "RUA INDEFINIDA", "INDEFINIDO", "NÃO INFORMADO", "SEM NOME"… */
export function logradouroIndefinido(v) {
  const t = simplificar(v);
  if (!t) return false;
  return /\bINDEFINID|\bNAO INFORMAD|\bSEM NOME\b|\bSEM DENOMINACAO\b|\bNAO CONSTA\b/.test(t) ||
    /^(RUA|AVENIDA|AV|R|ESTRADA|TRAVESSA)$/.test(t);
}

/** Número que não informa nada: "S/N", "SN", "SEM NÚMERO", "0". */
export function numeroSemNumero(v) {
  const t = simplificar(v);
  return /^(S N|SN|S NUMERO|SEM NUMERO|SEM N|0+)$/.test(t);
}

/**
 * Regras de endereço que NÃO são erros (rede de segurança, caso a IA ainda marque):
 *  • SUS: faixa de numeração no logradouro ("RUA X 1/99998") e bairro abreviado/cortado;
 *  • comprovante com "RUA INDEFINIDA" ou número "S/N": o dado não foi informado ali;
 *  • CEP: só os números contam (78.450-000 = 78450000); CEP geral/antigo (…000),
 *    comum em conta de água e luz, não é erro quando bairro, logradouro e número conferem.
 * Muda o campo para "ok" quando só sobra essa diferença. Devolve true se mudou algo.
 */
export function ajustarRegrasEndereco(campos) {
  const achar = (nome) => campos.find((c) => simplificar(c.campo) === nome);
  let mudou = false;
  const conformar = (c) => { c.status = 'ok'; c.observacao = null; mudou = true; };
  const comp = 'comprovante_endereco';

  const cep = achar('CEP');
  // CEPs iguais só pelos números (sem contar os gerais)
  const cepsEspecificos = cep ? CONF_FONTES.map((f) => cep[f.chave]).filter(Boolean).filter((v) => !cepGeral(v)).map(digitosCep) : [];
  const cepCompativel = !cep || cep.status === 'ok' || cepsEspecificos.every((d) => d === cepsEspecificos[0]);

  // 1) LOGRADOURO — faixa do CEP no SUS; "rua indefinida" no comprovante
  const log = achar('LOGRADOURO');
  if (log && log.status !== 'ok') {
    const indefinido = !!(log[comp] && logradouroIndefinido(log[comp]));
    // fontes que contam: todas com valor, menos o comprovante quando ele diz "rua indefinida"
    const valores = CONF_FONTES.filter((f) => log[f.chave] && !(indefinido && f.chave === comp))
      .map((f) => (f.chave === 'sus' ? tirarFaixaCep(log[f.chave]) : log[f.chave]));
    const parecidos = (a, b) => simplificar(a) === simplificar(b) || abreviadoOuCortado(a, b) || abreviadoOuCortado(b, a);
    const batem = valores.every((a) => valores.every((b) => parecidos(a, b)));
    // só a faixa do SUS era a diferença → exige CEP compatível (como antes); "rua indefinida" → não exige
    if (valores.length && batem && (indefinido || cepCompativel)) conformar(log);
  }

  // 2) BAIRRO — abreviado/cortado no SUS
  const bairro = achar('BAIRRO');
  if (bairro && bairro.status !== 'ok' && bairro.sus) {
    const outros = valorDosOutros(bairro);
    if (outros && abreviadoOuCortado(bairro.sus, outros)) conformar(bairro);
  }

  // 3) NÚMERO — "S/N" no comprovante
  const num = achar('NUMERO');
  if (num && num.status !== 'ok' && num[comp] && numeroSemNumero(num[comp])) {
    const outros = valorDosOutros(num, [comp]);
    const quantos = CONF_FONTES.filter((f) => f.chave !== comp && num[f.chave]).length;
    if (outros || quantos <= 1) conformar(num);
  }

  // 4) CEP — formato diferente ou CEP geral/antigo, com o endereço compatível
  if (cep && cep.status !== 'ok') {
    const enderecoOk = ['BAIRRO', 'LOGRADOURO', 'NUMERO'].every((n) => { const c = achar(n); return !c || c.status === 'ok'; });
    const todos = CONF_FONTES.map((f) => cep[f.chave]).filter(Boolean).map(digitosCep);
    const soFormato = todos.length > 0 && todos.every((d) => d === todos[0]);
    if (soFormato || (enderecoOk && cepCompativel)) conformar(cep);
  }

  // 5) CEP geral/antigo no SUS ou no CELK — é divergência (o cadastro precisa do CEP atualizado).
  //    Só no comprovante de endereço o CEP geral é aceito.
  if (cep) {
    const comGeral = CONF_FONTES.filter((f) => (f.chave === 'sus' || f.chave === 'celk') && cep[f.chave] && cepGeral(cep[f.chave]));
    if (comGeral.length) {
      const nomes = comGeral.map((f) => f.chave === 'sus' ? 'SUS' : 'CELK').join(' e ');
      const especifico = CONF_FONTES.map((f) => cep[f.chave]).filter((v) => v && !cepGeral(v))[0];
      const obs = 'CEP geral (…-000) no ' + nomes + '; atualizar para o CEP do logradouro' +
        (especifico ? ' (' + formatarCep(especifico) + ')' : '') + '.';
      if (cep.status !== 'divergente') mudou = true;
      cep.status = 'divergente';
      cep.observacao = obs;
      cep._cepGeral = obs;
    }
  }
  return mudou;
}

/** "78450250" → "78450-250" */
function formatarCep(v) {
  const d = digitosCep(v);
  return d.length === 8 ? d.slice(0, 5) + '-' + d.slice(5) : String(v);
}

/** Nome antigo (mantido para quem ainda chama). */
export const ajustarRegrasSus = ajustarRegrasEndereco;

export function contarStatus(campos) {
  const n = { ok: 0, divergente: 0, atencao: 0, total: (campos || []).length };
  (campos || []).forEach((c) => { n[normalizarStatus(c.status)]++; });
  return n;
}

export const ROTULO_STATUS = { ok: '✅ Conforme', divergente: '❌ Divergente', atencao: '⚠️ Atenção' };
export const TEXTO_STATUS = { ok: 'Conforme', divergente: 'Divergente', atencao: 'Atenção' };

/** Fontes que aparecem numa conferência já gravada (para as antigas, importadas). */
export function fontesDaConferencia(conf) {
  const marcadas = Array.isArray(conf.fontes) && conf.fontes.length ? conf.fontes
    : CONF_FONTES.filter((f) => (conf.campos || []).some((c) => c[f.chave])).map((f) => f.chave);
  return CONF_FONTES.filter((f) => marcadas.indexOf(f.chave) !== -1);
}

/** relatorios/<unidade>/2026/10/2026-10-07_NOME_DO_PACIENTE.pdf (com _HHMM se pedir) */
export function caminhoRelatorio(unidadeId, paciente, data = new Date(), comHora = false) {
  const p = partesData(data);
  const nome = limparNomeArquivo(String(paciente || '').toUpperCase()).replace(/_+/g, '_').substring(0, 50) || 'PACIENTE';
  return unidadeId + '/' + p.ano + '/' + p.mes + '/' + p.ano + '-' + p.mes + '-' + p.dia + '_' + nome +
    (comHora ? '_' + p.hora + p.min + p.seg : '') + '.pdf';
}
