/**
 * Avisos por código SIGTAP: regras dos fluxos da Secretaria de Nova Mutum
 * que evitam APAC devolvida. Usado pela tela APAC (ao escolher o código e
 * antes de gerar o PDF). Para pôr mais um aviso, acrescente uma linha em AVISOS.
 *   tipo 'bloqueio' → abre a janela ao escolher o código e pergunta antes de gerar a APAC
 *   tipo 'conferir' → igual ao bloqueio, mas é um check-list do que a APAC precisa trazer
 *                     (campo "pergunta" = o que perguntar antes de gerar)
 *   tipo 'lembrete' → só avisa
 */

// Cirurgia plástica reparadora pós-bariátrica (Portaria GM/MS nº 425/2013)
const REPARADORA_POS_BARIATRICA = {
  tipo: 'conferir',
  titulo: '📋 Cirurgia reparadora pós-bariátrica — confira a história clínica',
  html: 'O Ministério da Saúde estabelece critérios para a realização de cirurgias reparadoras pós-bariátricas pelo SUS. ' +
    'Por isso, é importante que a história clínica seja bem detalhada, contendo:' +
    '<ul style="margin:6px 0 8px;padding-left:20px">' +
    '<li>Data da cirurgia bariátrica;</li>' +
    '<li>Peso anterior à cirurgia, peso atual, altura e IMC;</li>' +
    '<li>Quantidade de peso perdido;</li>' +
    '<li>Tempo de estabilidade do peso;</li>' +
    '<li>Região do corpo que necessita de cirurgia reparadora;</li>' +
    '<li>Presença de assaduras, dermatites, infecções recorrentes ou limitações funcionais, quando existentes.</li>' +
    '</ul>' +
    'É importante que o profissional descreva os <b>prejuízos clínicos e funcionais</b> decorrentes do excesso de pele, ' +
    'pois a indicação da cirurgia <b>não deve ser exclusivamente estética</b>.<br><br>' +
    'Quanto mais completa a história clínica, melhor será a avaliação pelo médico regulador.<br>' +
    '<small>Orientações para qualificar a solicitação — referência: Portaria GM/MS nº 425/2013. ' +
    'A nota completa está em Regulação ▸ 📎 Anexos.</small>',
  pergunta: 'A história clínica da APAC já traz todos esses itens?',
  sim: 'Sim, gerar a APAC',
  nao: 'Não, vou completar'
};

const AVISOS = {
  '0204030188': {
    tipo: 'bloqueio',
    titulo: '⚠️ Mamografia de rastreamento não vai por APAC',
    html: '<b>02.04.03.018-8 – Mamografia bilateral para rastreamento</b> é pedida em formulário específico + ficha SISCAN ' +
      '(médico ou enfermeiro) e entregue no Setor de Controle, Avaliação e Auditoria. É agendada pela Carreta do Amor ' +
      '(prioridade: mulheres de 50 a 69 anos, a cada 2 anos).<br><br>' +
      'Só a <b>02.04.03.003-0 – Mamografia</b> (diagnóstica: alto risco, mama alterada ao exame, estadiamento, ' +
      'acompanhamento de câncer operado) vai por APAC.'
  },
  '0204030030': {
    tipo: 'lembrete',
    titulo: 'Mamografia diagnóstica',
    html: 'Vai por APAC (pedido do médico) + formulário específico + ficha SISCAN. ' +
      'Precisa de história clínica, exame físico, hipótese diagnóstica e CID-10.'
  },
  '0413040054': REPARADORA_POS_BARIATRICA, // dermolipectomia abdominal pós-cirurgia bariátrica
  '0413040062': REPARADORA_POS_BARIATRICA, // dermolipectomia braquial pós-cirurgia bariátrica
  '0413040070': REPARADORA_POS_BARIATRICA, // dermolipectomia crural pós-cirurgia bariátrica
  '0413040089': REPARADORA_POS_BARIATRICA, // mamoplastia pós-cirurgia bariátrica
  '0413040259': REPARADORA_POS_BARIATRICA, // dermolipectomia abdominal circunferencial pós-cirurgia bariátrica
  '0415020018': REPARADORA_POS_BARIATRICA  // procedimentos sequenciais de cirurgia plástica reparadora pós-bariátrica
};

/** Devolve { tipo, titulo, html } para o código (10 dígitos, com ou sem pontos) ou null. */
export function avisoDoProcedimento(codigo) {
  const c = String(codigo || '').replace(/\D/g, '');
  return AVISOS[c] || null;
}

/** true quando o aviso abre a janela e pergunta antes de gerar a APAC. */
export function avisoPerguntaAntes(aviso) {
  return !!aviso && (aviso.tipo === 'bloqueio' || aviso.tipo === 'conferir');
}

/** Texto sem HTML (para o aviso rápido). */
export function textoDoAviso(aviso) {
  return String(aviso.html || '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}
