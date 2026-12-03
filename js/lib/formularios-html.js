/**
 * FORMULÁRIOS EM HTML — os formulários da Secretaria refeitos de verdade
 * (não é um PDF com caixas por cima): todos os campos digitáveis na folha,
 * caixinhas de marcar e folhas A4 prontas para imprimir ou salvar em PDF.
 *
 *  • Laudo de AIH (internação)
 *  • Bariátrica — Anexo I (médico), Anexo II (nutricionista), Anexo III (psicólogo)
 *  • Projeto Terapêutico Singular (PTS)
 *
 * Os campos de identificação têm data-campo="nome", "cns"… e são
 * preenchidos por preencherFolhas() com os dados do paciente.
 * Caixinhas com o mesmo data-grupo funcionam como "escolha uma".
 * Usado por telas/formularios.js.
 */
import { h } from '../ui.js';

const IMG = (n) => new URL('../../img/formularios/' + n, import.meta.url).href;

export const ESTILO_FOLHAS = `
.fh-mesa { background: #8A96A5; border-radius: var(--raio); padding: 18px; display: flex; flex-direction: column; align-items: center; gap: 18px; overflow-x: auto; }
.fh-mesa .vazio { color: #F4F7F5; padding: 40px 10px; text-align: center; }
.fh-nome-form { width: 210mm; max-width: 100%; color: #fff; font-weight: 700; font-size: 14px; margin-bottom: -10px; }
.fh-folha { width: 210mm; height: 297mm; flex: none; background: #fff; box-shadow: 0 2px 12px rgba(0,0,0,.35); padding: 9mm 12mm 8mm; box-sizing: border-box;
  position: relative; overflow: hidden; font: 10.5pt "Times New Roman", Times, serif; color: #111; line-height: 1.25;
  -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.fh-folha * { box-sizing: border-box; }
.fh-in { width: 100%; min-width: 0; border: 0; border-radius: 2px; background: #EAF1FB; padding: 0 1mm; height: 5.2mm; display: block;
  font: 600 9.5pt Arial, Helvetica, sans-serif; color: #0B2A6B; text-transform: uppercase; outline: none; }
.fh-in.min { text-transform: none; }
.fh-in.inline { display: inline-block; width: auto; vertical-align: baseline; }
.fh-in:focus, .fh-ta:focus { background: #DCE9FA; box-shadow: 0 0 0 1px #6C9BD8; }
.fh-ta { display: block; width: 100%; border: 1px dashed #9DB6D6; border-radius: 3px; background: #EAF1FB; resize: none; outline: none; padding: 0.5mm 1.2mm;
  font: 9.5pt Arial, Helvetica, sans-serif; color: #0B2A6B; line-height: 4.6mm; overflow: hidden; }
.fh-ta.cheio { box-shadow: inset 3px 0 0 var(--erro); }
.fh-op { display: inline-flex; align-items: center; gap: 1mm; margin-right: 3mm; white-space: nowrap; cursor: pointer; }
.fh-cx { appearance: none; -webkit-appearance: none; width: 3.6mm; height: 3.6mm; margin: 0; border: 1px solid #111; background: #fff; display: inline-grid; place-content: center; cursor: pointer; flex: none; }
.fh-cx:checked::after { content: "X"; font: bold 8pt Arial, sans-serif; color: #0B2A6B; line-height: 1; }
/* grade de caixas (bariátrica) */
.fh-box { border-top: 1px solid #111; border-left: 1px solid #111; }
.fh-r { display: flex; }
.fh-c { border-right: 1px solid #111; border-bottom: 1px solid #111; padding: 0.6mm 1.2mm 0.8mm; min-width: 0; flex: 1 1 0; }
.fh-c.tit { text-align: center; font-weight: bold; padding: 1.2mm; }
.fh-l { font-size: 9pt; text-transform: uppercase; }
.fh-l.n { text-transform: none; font-size: 10pt; }
.fh-cab-pref { display: flex; align-items: center; gap: 4mm; height: 22mm; margin-bottom: 1.5mm; }
.fh-cab-pref img { height: 20mm; }
.fh-cab-pref div { flex: 1; text-align: center; font: bold 11.5pt "Times New Roman", serif; color: #7A7A7A; line-height: 1.35; padding-right: 22mm; }
.fh-tit-anexo { text-align: center; font-weight: bold; font-size: 11pt; margin: 0 0 1mm; }
.fh-tit-anexo small { font-size: 8.5pt; }
.fh-sub { font-weight: bold; font-size: 10.5pt; margin: 2mm 0 0.5mm 8mm; }
.fh-nota { font-size: 8pt; font-weight: bold; text-align: center; margin-top: 1mm; }
.fh-ass { height: 18mm; display: flex; align-items: flex-end; justify-content: center; }
.fh-just { text-align: justify; }
.fh-esp { height: 3.5mm; }
/* laudo de AIH */
.aih { font-family: Arial, Helvetica, sans-serif; font-size: 8pt; }
.aih-topo { display: flex; gap: 2mm; margin-bottom: 1.5mm; }
.aih-logo { width: 52mm; border: 1px solid #111; border-radius: 2mm; display: flex; align-items: center; gap: 1.5mm; padding: 1mm 1.5mm; font-size: 7pt; font-weight: bold; line-height: 1.15; }
.aih-logo img { height: 8mm; }
.aih-tit { flex: 1; border: 1px solid #111; border-radius: 2mm; display: grid; place-content: center; text-align: center; font: italic bold 12pt Arial, sans-serif; line-height: 1.25; }
.aih-sec { border: 1px solid #111; border-radius: 2.5mm; padding: 2.6mm 1.5mm 1.3mm; margin-top: 2.8mm; position: relative; display: flex; flex-direction: column; gap: 1.3mm; }
.aih-sec > .aih-st { position: absolute; top: -2.4mm; left: 0; right: 0; text-align: center; }
.aih-sec > .aih-st span { background: #fff; padding: 0 1.5mm; font-weight: bold; font-size: 9pt; }
.aih-sec > .aih-st.esq { text-align: left; padding-left: 4mm; }
.aih-r { display: flex; gap: 1.3mm; }
.aih-f { border: 1px solid #111; border-radius: 1.3mm; padding: 1.6mm 1mm 0.5mm; position: relative; min-width: 0; flex: 1 1 0; }
.aih-f > .aih-l { position: absolute; top: -1.6mm; left: 1.5mm; background: #fff; padding: 0 0.8mm; font-size: 5.8pt; text-transform: uppercase; white-space: nowrap; }
.aih-f .fh-in { height: 4.6mm; font-size: 8.5pt; }
.aih-f .fh-ta { font-size: 8.5pt; line-height: 4.2mm; }
.aih .fh-op { font-size: 7.5pt; margin-right: 2mm; }
.aih .fh-cx { width: 3.2mm; height: 3.2mm; }
.aih-ass { height: 9mm; }
/* PTS */
.pts { font-family: "Liberation Serif", "Times New Roman", serif; font-size: 11.5pt; padding: 12mm 18mm 10mm; }
.pts-cab { display: flex; align-items: center; justify-content: space-between; margin: 2mm 0 9mm; }
.pts-cab img.a { height: 18mm; }
.pts-cab img.b { height: 9mm; }
.pts h2 { font: bold 12pt "Times New Roman", serif; text-align: center; margin: 0 0 1mm; color: #111; background: none; padding: 0; }
.pts .lin { display: flex; align-items: baseline; gap: 1.5mm; font-weight: bold; font-size: 10.5pt; height: 5.6mm; }
.pts .lin .fh-in { flex: 1; font-size: 10pt; }
.pts .sec { font-weight: bold; margin: 3mm 0 0.8mm; }
.pts .rod { position: absolute; left: 18mm; bottom: 10mm; font-size: 10pt; line-height: 1.3; }
.pts .ass { margin: 10mm 0 0 auto; width: 70mm; border-top: 1px solid #111; text-align: center; padding-top: 1mm; }
.pts .data { display: flex; align-items: baseline; gap: 1.5mm; margin-top: 5mm; }

body.fh-imprimindo > :not(#fh-impressao) { display: none !important; }
@media print {
  #fh-impressao .fh-folha { box-shadow: none; margin: 0; break-after: page; page-break-after: always; }
  #fh-impressao .fh-folha:last-child { break-after: auto; page-break-after: auto; }
  #fh-impressao .fh-in, #fh-impressao .fh-ta { background: transparent !important; border-color: transparent !important; box-shadow: none !important; }
  #fh-impressao .fh-in::placeholder, #fh-impressao .fh-ta::placeholder { color: transparent; }
  #fh-impressao .so-tela { display: none !important; }
}
`;

// ============================================================
// Peças
// ============================================================
function kit(prefixo) {
  let g = 0;
  const ent = (campo, props = {}) => h('input', Object.assign({ type: 'text', class: 'fh-in', autocomplete: 'off', spellcheck: false, 'data-campo': campo || null }, props));
  const area = (linhas, props = {}) => h('textarea', Object.assign({ class: 'fh-ta', spellcheck: true, style: { height: (linhas * 4.6 + 1.2) + 'mm' } }, props));
  const cx = (texto, props = {}) => h('label', { class: 'fh-op' }, h('input', Object.assign({ type: 'checkbox', class: 'fh-cx' }, props)), texto);
  /** caixinhas "escolha uma": [['Sim'], ['Não']] ou ['Sim','Não']; campos opcionais por item */
  const grupo = (opcoes, campos = []) => {
    const id = prefixo + '-g' + (g++);
    return opcoes.map((o, i) => cx(o, { 'data-grupo': id, 'data-campo': campos[i] || null }));
  };
  const C = (flex, ...k) => h('div', { class: 'fh-c', style: { flex: String(flex) } }, ...k);
  const L = (t, n) => h('div', { class: 'fh-l' + (n ? ' n' : '') }, t);
  const R = (...c) => h('div', { class: 'fh-r' }, ...c);
  const B = (...r) => h('div', { class: 'fh-box' }, ...r);
  const F = (flex, rotulo, campo, props) => C(flex, L(rotulo), ent(campo, props));
  const T = (texto) => h('div', { class: 'fh-c tit' }, texto);   // célula de título
  return { ent, area, cx, grupo, C, L, R, B, F, T };
}

const folha = (...k) => h('div', { class: 'fh-folha' }, ...k);

function cabPrefeitura() {
  return h('div', { class: 'fh-cab-pref' },
    h('img', { src: IMG('brasao-nova-mutum.png'), alt: 'Brasão de Nova Mutum' }),
    h('div', null, 'PREFEITURA MUNICIPAL DE NOVA MUTUM - MT', h('br'), 'SECRETARIA MUNICIPAL DE SAÚDE', h('br'),
      'ESTADO DE MATO GROSSO - CNPJ: 24.772.162/0001-06'));
}

/** Identificação do paciente da bariátrica (variações dos anexos I, II e III) */
function identBariatrica(k, { profissao = false, maePai = false } = {}) {
  const { ent, grupo, C, L, R, B, F } = k;
  const linhas = [
    R(F(4.3, 'Nome completo', 'nome'), C(1, L('Data de nascimento'), ent('nascimento', { style: { textAlign: 'center' } }))),
    R(C(0.45, L('Idade'), ent('idade', { style: { textAlign: 'center' } })),
      C(1.5, L('Sexo'), h('div', null, ...grupo(['Masculino', 'Feminino', 'Ignorado'], ['sexo_M', 'sexo_F']))),
      C(2.8, L('Raça/Cor'), h('div', null, ...grupo(['Branca', 'Preta', 'Amarela', 'Parda', 'Indígena', 'Ignorado']))),
      F(1.3, 'Estado civil', '')),
    maePai ? R(F(1, 'Nome da mãe e pai', 'mae_pai')) : R(F(1, 'Nome da mãe', 'mae')),
    R(F(1, 'Nome do cônjuge', '')),
    R(F(1.6, 'CPF', 'cpf'), F(1.4, 'CNS', 'cns'), F(1, 'DDD e telefone', 'telefone')),
    R(F(2.4, 'Endereço', 'endereco'), F(1.4, 'Bairro', 'bairro'), F(0.8, 'CEP', 'cep'))
  ];
  if (profissao) linhas.push(R(F(1, 'Profissão', ''), F(1, 'Grau de instrução', ''), F(1, 'Naturalidade', ''), F(1, 'Nacionalidade', '')));
  return B(...linhas);
}

/** Assinatura do avaliador + declaração do paciente + local/data (fim dos anexos) */
function fimBariatrica(k, conselho) {
  const { ent, C, R, B } = k;
  return h('div', null, B(
    R(C(1, h('div', { class: 'fh-ass' }, 'Assinatura e carimbo com ' + conselho))),
    R(C(1, h('div', { class: 'fh-just' }, 'Declaro, para fins legais que estou ciente que a cirurgia contribuirá para a perda de peso, mas que é fundamental a minha cooperação no sentido de seguir todas as instruções da equipe multidisciplinar para evitar complicações e obter o resultado esperado, bem como da necessidade de acompanhamento pós-operatório por, no mínimo, 06 meses.'))),
    R(C(1, 'Assinatura do paciente:', h('div', { class: 'fh-esp' }))),
    R(C(1, h('div', { style: { display: 'flex', alignItems: 'baseline', gap: '1.5mm' } },
      'Local (Cidade/UF):', ent('cidade_uf_local', { value: 'NOVA MUTUM - MT', style: { flex: '1' } }),
      'Data:', ent('hoje', { style: { flex: '0 0 26mm', textAlign: 'center' } }))))),
  h('div', { class: 'fh-nota' }, 'NOTA: Todos os dados deverão ser preenchidos corretamente, para que o formulário não seja devolvido por falta de dados.'));
}

const simNao = (k, extra = []) => h('div', null, ...k.grupo(['Sim', 'Não', ...extra]));

// ============================================================
// BARIÁTRICA — ANEXO I (médico)
// ============================================================
function bariatrica1() {
  const k = kit('b1');
  const { ent, area, grupo, cx, C, L, R, B, F } = k;
  const p1 = folha(cabPrefeitura(),
    h('div', { class: 'fh-tit-anexo' }, h('small', null, 'Anexo 1 - '), 'Formulário de encaminhamento para avaliação inicial de candidatos à cirurgia bariátrica'),
    h('div', { class: 'fh-sub' }, 'IDENTIFICAÇÃO DO PACIENTE'),
    identBariatrica(k, { profissao: true }),
    h('div', { style: { height: '5mm' } }),
    B(R(F(4, 'Nome do estabelecimento de saúde', 'estab'), F(1, 'CNES', 'cnes')),
      R(F(2.4, 'Endereço', 'estab_endereco'), F(1.2, 'Cidade/UF', 'cidade_uf'), F(1, 'DDD e telefone', 'estab_telefone')),
      R(C(1, L('IMC (Índice de massa corporal) quando o paciente deu entrada no serviço', true),
        h('div', { style: { display: 'flex', gap: '2mm', alignItems: 'baseline', marginTop: '1mm' } },
          'IMC:', ent('imc', { style: { flex: '0 0 22mm' } }), 'PESO:', ent('peso', { style: { flex: '0 0 30mm' } }), 'ALTURA:', ent('altura', { style: { flex: '0 0 24mm' } })))),
      R(C(1, L('Informações clínicas relevantes'), area(26)))));

  const crit = (texto, ...op) => R(C(1, h('div', null, texto), h('div', { style: { marginTop: '0.8mm' } }, ...op)));
  const exc = (texto) => C(1, h('div', { style: { minHeight: '8mm' } }, texto), h('div', null, ...grupo(['Sim', 'Não'])));
  const p2 = folha(cabPrefeitura(),
    h('div', { class: 'fh-sub' }, 'CRITÉRIOS DE INCLUSÃO'),
    B(R(C(1, h('div', null, 'IMC (Índice de massa corporal) APÓS DOIS ANOS DE ACOMPANHAMENTO Índice de massa corporal: igual ou maior do que 40 Kg/m2'),
        h('div', { style: { display: 'flex', gap: '2mm', alignItems: 'baseline', marginTop: '0.8mm' } },
          'IMC:', ent('', { style: { flex: '0 0 26mm' } }), 'PESO:', ent('', { style: { flex: '0 0 30mm' } }), 'ALTURA:', ent('', { style: { flex: '0 0 26mm' } })))),
      R(C(1, h('div', null, 'IMC igual ou maior do que 35 Kg/m2 associado à comorbidades (hipertensão arterial, diabetes, dislipidemia, doenças articulares degenerativas, outras doenças determinadas pela obesidade):'),
        h('div', { style: { display: 'flex', alignItems: 'baseline', gap: '1.5mm', marginTop: '0.8mm' } },
          ...grupo(['Sim - Quais:']), ent('', { class: 'fh-in min', style: { flex: '1' } }), ...grupo(['Não'])))),
      crit('Evidência de insucesso no tratamento clínico realizado por, no mínimo, 02 anos:', simNao(k)),
      crit('Garantia de apoio familiar em todas as etapas do tratamento:', simNao(k, ['Indeterminado'])),
      crit('Compromisso com avaliação pré-operatória rigorosa (psicológica, nutricional, clínica, cardiológica, endocrinológica, pulmonar, gastroenterológica, anestésica, laboratorial e por imagem):', simNao(k, ['Indeterminado'])),
      crit('Compromisso consciente do paciente e parentes em participar de todas as etapas da programação:', simNao(k, ['Indeterminado'])),
      R(C(1, h('div', { style: { fontSize: '9pt' } }, h('b', null, 'NOTA:'), ' Os três primeiros critérios qualificam a inclusão do paciente e os três últimos deverão ser reavaliados posteriormente, a não ser que haja evidência imediata clara de não cumprimento. (', h('b', null, 'Fórmula para cálculo do IMC'), ' = Peso / Altura²)')))),
    h('div', { class: 'fh-sub' }, 'CRITÉRIOS DE EXCLUSÃO'),
    B(R(exc('1. Psicose:'), exc('2. Tentativa prévia de suicídio:'), exc('3. Bulimia:'), exc('4. Dependência de álcool e outras drogas:')),
      R(exc('5. Doenças associadas que aumentam o risco cirúrgico:'), exc('6. Idade menor do que 18 e maior do que 65 anos:'), exc('7. Desajuste familiar impeditivo:')),
      R(C(1, h('b', null, 'NOTA:'), ' A evidência da presença de qualquer dos critérios acima exclui o paciente.'))),
    h('div', { class: 'fh-sub' }, 'ENCAMINHAMENTO'),
    B(R(C(1, ...(() => { const [a, b] = grupo(['Permanência/retorno à origem, para continuidade do tratamento clínico.',
        'Agendar consulta especializada (especificar o estabelecimento e data):']);
      return [h('div', null, a), h('div', { style: { marginTop: '0.8mm' } }, b)]; })(),
      ent('', { class: 'fh-in min', style: { marginTop: '0.8mm' } })))),
    fimBariatrica(k, 'CRM do Médico(a) avaliador(a)'));
  return [p1, p2];
}

// ============================================================
// BARIÁTRICA — ANEXO II (nutricionista)
// ============================================================
function bariatrica2() {
  const k = kit('b2');
  const { ent, area, grupo, C, L, R, B, F, T } = k;
  const vazio = () => C(0.35, ent('', { class: 'fh-in min', style: { textAlign: 'center' } }));
  const p1 = folha(cabPrefeitura(),
    h('div', { class: 'fh-tit-anexo' }, h('small', null, 'Anexo II - '), 'Formulário de encaminhamento para avaliação Nutricional de candidatos à cirurgia bariátrica'),
    h('div', { class: 'fh-sub' }, 'IDENTIFICAÇÃO DO PACIENTE'),
    identBariatrica(k),
    h('div', { style: { height: '3.5mm' } }),
    B(R(T('HÁBITOS DE VIDA')),
      R(vazio(), C(1.6, 'Atividade Física Tipo'), C(1, ent('', { class: 'fh-in min' })), C(2.4, h('div', { style: { display: 'flex', gap: '1.5mm', alignItems: 'baseline' } }, 'Frequência:', ent('', { class: 'fh-in min', style: { flex: '1' } })))),
      R(vazio(), C(1.6, 'Bebidas Alcoólicas'), C(1, h('div', { style: { display: 'flex', gap: '1mm', alignItems: 'baseline' } }, '-Dose/dia', ent('', { class: 'fh-in min', style: { flex: '1' } }))), C(2.4, ent('', { class: 'fh-in min' }))),
      R(vazio(), C(1.6, 'Tabagismo – Cigarros/dia'), C(1, ent('')), C(0.9, 'Tempo (anos)'), C(0.45, ent('')), C(0.7, 'Ex-tabagista (anos)'), C(0.35, ent('')))),
    h('div', { style: { height: '3mm' } }),
    B(R(T('EXAME FÍSICO')),
      R(C(1, 'Peso (Kg)'), C(1.6, ent('peso_num')), C(1, 'Altura (m)'), C(1.3, ent('altura_num'))),
      R(C(1, 'IMC (kg/m²)'), C(1.6, ent('imc')), C(1, 'Circunferência Abdominal (cm)'), C(1.3, ent(''))),
      R(C(1, 'Bioimpedância'), C(3.9, ent('', { class: 'fh-in min' })))),
    h('div', { style: { height: '3mm' } }),
    B(R(T('HISTÓRIA CLÍNICA')),
      R(C(1, h('b', null, 'COMORBIDADES'))),
      R(vazio(), C(1.2, 'Dislipidemias'), C(0.45, 'HDL'), C(0.5, ent('')), C(0.45, 'LDL'), C(0.5, ent('')), C(0.4, 'CT'), C(0.5, ent('')), C(0.95, 'Triglicerídeos'), C(0.55, ent(''))),
      R(C(2.3, 'Diabetes Mellitus (Glicemia)'), C(0.8, ent('')), C(0.4, ent('')), C(1.7, h('div', { style: { display: 'flex', gap: '1mm', alignItems: 'baseline' } }, 'Hipertensão Arterial', ent('', { style: { flex: '1' } })))),
      R(C(0.8, 'Outras?'), C(4, ent('', { class: 'fh-in min' }))),
      R(C(1, 'Apresenta alguma carência de micronutrientes? Quais?', area(2, { style: { height: '10.4mm', marginTop: '0.8mm' } })))));
  const comida = (t, ops) => R(C(1.3, t), C(1.7, h('div', null, ...grupo(ops))));
  const per = (t, l) => R(C(1, t, area(l, { style: { marginTop: '0.6mm' } })));
  const p2 = folha(cabPrefeitura(),
    B(R(T('HÁBITOS ALIMENTARES')),
      comida('Fracionamento', ['Alto', 'Baixo', 'Adequado']),
      comida('Consumo de Carboidratos simples', ['Alto', 'Baixo', 'Adequado']),
      comida('Consumo de Gordura saturada', ['Alto', 'Baixo', 'Adequado']),
      comida('Consumo de Alimentos reguladores', ['Alto', 'Baixo', 'Adequado']),
      comida('Ingestão hídrica', ['Alto', 'Baixo', 'Adequado']),
      comida('Mastigação', ['Rápida', 'Adequada'])),
    h('div', { style: { height: '2.5mm' } }),
    B(R(T('DISTÚRBIOS ALIMENTARES')),
      R(C(1.3, 'Compulsão Alimentar'), C(1.7, h('div', null, k.cx('Compulsão alimentar'), k.cx('Episódio de Binge')))),
      per('Outros:', 1),
      R(T('HISTÓRIA DO PESO')),
      per('Idade do início da obesidade?', 1),
      per('Tentativas de emagrecimento (medicação, atividade física, etc)', 3),
      per('Há quanto tempo em acompanhamento com nutricionista?', 2),
      per('Paciente foi orientado quanto aos riscos inerentes à cirurgia de obesidade severa?', 2),
      per('Paciente foi orientado sobre o acompanhamento multidisciplinar pós-cirúrgico por, no mínimo, 6 meses?', 2),
      per('Conduta Nutricional Justificada:', 9)));
  const p3 = folha(cabPrefeitura(), h('div', { style: { height: '4mm' } }), fimBariatrica(k, 'CRN do Nutricionista avaliador(a)'));
  return [p1, p2, p3];
}

// ============================================================
// BARIÁTRICA — ANEXO III (psicólogo)
// ============================================================
function bariatrica3() {
  const k = kit('b3');
  const { ent, area, grupo, cx, C, R, B, T } = k;
  const L1 = (...x) => h('div', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '0 1mm', margin: '0.9mm 0' } }, ...x);
  const rot = (t, w = '42mm') => h('span', { style: { flex: '0 0 ' + w } }, t);
  const livre = (w) => ent('', { class: 'fh-in min inline', style: { width: w } });
  const p1 = folha(cabPrefeitura(),
    h('div', { class: 'fh-tit-anexo' }, h('small', null, 'Anexo III - '), 'Formulário de encaminhamento para avaliação Psicológica de candidatos à cirurgia bariátrica'),
    h('div', { class: 'fh-sub', style: { marginLeft: 0 } }, 'IDENTIFICAÇÃO DO PACIENTE'),
    identBariatrica(k, { maePai: true }),
    h('div', { style: { height: '4mm' } }),
    B(R(T('HISTÓRIA CLÍNICA')),
      R(C(1,
        h('div', null, 'Hipóteses Diagnósticas – verificar a existência e a intensidade dos seguintes indicadores:'),
        L1(h('span', { style: { width: '20mm' } }), rot('Psicose', '40mm'), ...grupo(['Sim', 'Não'])),
        L1(h('span', { style: { width: '20mm' } }), rot('Outra psicopatologia?', '40mm'), ...grupo(['Sim', 'Não']), 'Qual?', livre('62mm')),
        h('div', { class: 'fh-esp' }),
        L1(rot('Transtornos Alimentares', '55mm'), ...grupo(['Sim', 'Não'])),
        L1(h('span', { style: { width: '4mm' } }), 'Se sim qual(is)?', cx('Bulimia'), cx('Transtorno de Compulsão Alimentar Periódica'), cx('Outros')),
        h('div', { class: 'fh-esp' }),
        L1(rot('Histórico de tentativa de suicídio', '55mm'), ...grupo(['Sim', 'Não'])),
        h('div', { class: 'fh-esp' }),
        L1(rot('Humor Deprimido', '55mm'), ...grupo(['Sim', 'Não']), ...grupo(['Leve', 'Moderado', 'Grave'])),
        h('div', { class: 'fh-esp' }),
        L1(rot('Ansiedade', '55mm'), ...grupo(['Sim', 'Não']), ...grupo(['Leve', 'Moderada', 'Grave']), cx('Presença de sintomas essenciais (Tremores, palpitações, tonturas, etc.)')),
        h('div', { class: 'fh-esp' }),
        L1(rot('Consumo de álcool', '55mm'), ...grupo(['Sim', 'Não']), 'Tipo(s) de bebida usualmente consumida?', livre('40mm')),
        L1(rot('Frequência:', '22mm'), ...grupo(['Uma vez por mês ou menos', '2 a 4 vezes por mês', '2 a 3 vezes por semana', '4 ou mais vezes por semana'])),
        L1(rot('Quantidade', '22mm'), ...grupo(['1 a 2 doses', '3 a 5 doses', 'Mais de 5 doses'])),
        h('div', { class: 'fh-esp' }),
        L1(rot('Uso de drogas psicoativas', '48mm'), ...grupo(['Não usuário (nunca utilizou)', 'Experimentador, não usuário', 'Usuário atualmente abstinente', 'Usuário leve', 'Usuário moderado', 'Uso de risco'])),
        L1('Tempo de abstinência:', livre('40mm'))))));

  const p2 = folha(cabPrefeitura(),
    B(R(C(1,
        L1(rot('Frequência:', '55mm'), ...grupo(['Esporádico', 'Mensal', 'Semanal', 'Diário, ou quase diário'])),
        L1('Tipo(s):', ent('', { class: 'fh-in min', style: { flex: '1' } })),
        h('div', { class: 'fh-esp' }),
        L1(rot('Outras compulsões', '55mm'), ...grupo(['Sim', 'Não']), 'Se sim qual(is)?', livre('55mm')),
        h('div', { class: 'fh-esp' }),
        L1('Possui capacidade intelectual para compreender todos os aspectos do tratamento bem como suas condições pós-cirúrgicas?', ...grupo(['Sim', 'Não'])),
        L1('Possui suporte familiar para todas as etapas do tratamento?', ...grupo(['Sim', 'Não', 'Indeterminado'])))),
      R(T('TRATAMENTOS REALIZADOS')),
      R(C(1,
        L1(cx('Psiquiátrico'), 'Período:', livre('30mm'), 'Uso de medicamentos', ...grupo(['Sim', 'Não']), 'Qual?', livre('40mm')),
        L1('Dose:', livre('40mm'), cx('Psicológico'), 'Período:', livre('40mm')))),
      R(C(1,
        h('div', null, 'Instrumentos psicológicos utilizados para esta avaliação (Entrevistas, testes, questionários):'),
        area(2, { style: { marginTop: '0.6mm' } }),
        L1('Número de atendimento(s) realizado(s) (em grupo/ individual):', livre('45mm')),
        h('div', { style: { marginTop: '1mm' } }, 'Considerações finais:'),
        area(7, { style: { marginTop: '0.6mm' } }))),
      R(C(1,
        L1(rot('Conduta Terapêutica Justificada:', '55mm'), ...grupo(['Cirurgia Bariátrica indicada no momento', 'Cirurgia Bariátrica contra-indicada no momento'])))),
      R(C(1,
        L1('Paciente foi orientado quanto aos riscos inerentes à cirurgia de obesidade severa?', ...grupo(['Sim', 'Não'])),
        L1('Paciente foi orientado sobre o acompanhamento multidisciplinar pós-cirúrgico por, no mínimo, 6 meses?', ...grupo(['Sim', 'Não']))))),
    h('div', { style: { height: '3mm' } }),
    fimBariatrica(k, 'CRP do Psicólogo(a) avaliador(a)'));
  return [p1, p2];
}

// ============================================================
// LAUDO DE AIH
// ============================================================
function aih() {
  const k = kit('aih');
  const { ent, area, grupo, cx } = k;
  const S = (titulo, ...r) => h('div', { class: 'aih-sec' }, h('div', { class: 'aih-st' }, h('span', null, titulo)), ...r);
  const R = (...c) => h('div', { class: 'aih-r' }, ...c);
  const A = (flex, rotulo, filho) => h('div', { class: 'aih-f', style: { flex: String(flex) } }, h('span', { class: 'aih-l' }, rotulo), filho);
  const E = (flex, rotulo, campo, props) => A(flex, rotulo, ent(campo, props));
  const tel = (rotulo, ddd, fone) => A(1.45, rotulo, h('div', { style: { display: 'flex', gap: '1mm' } },
    ent(ddd, { placeholder: 'DDD', style: { flex: '0 0 9mm', textAlign: 'center' } }), ent(fone, { style: { flex: '1' } })));
  const f = folha(
    h('div', { class: 'aih-topo' },
      h('div', { class: 'aih-logo' }, h('img', { src: IMG('aih-sus-ms.png'), alt: 'SUS' }),
        h('span', null, 'Sistema', h('br'), 'Único de', h('br'), 'Saúde'), h('span', null, 'Ministério', h('br'), 'da', h('br'), 'Saúde')),
      h('div', { class: 'aih-tit' }, 'LAUDO PARA SOLICITAÇÃO DE AUTORIZAÇÃO', h('br'), 'DE INTERNAÇÃO HOSPITALAR')),
    S('Identificação do Estabelecimento de Saúde',
      R(E(4, '1 - Nome do estabelecimento solicitante', 'estab'), E(1.2, '2 - CNES', 'cnes')),
      R(E(4, '3 - Nome do estabelecimento executante', ''), E(1.2, '4 - CNES', ''))),
    S('Identificação do Paciente',
      R(E(4, '5 - Nome do paciente', 'nome'), E(1.2, '6 - Nº do prontuário', 'prontuario')),
      R(E(2.6, '7 - Cartão Nacional de Saúde (CNS)', 'cns'), E(1.1, '8 - Data de nascimento', 'nascimento'),
        A(1.1, '9 - Sexo', h('div', null, ...grupo(['Masc.', 'Fem.'], ['sexo_M', 'sexo_F']))), E(0.9, '10 - Raça/cor', '')),
      R(E(3.4, '11 - Nome da mãe', 'mae'), tel('12 - Telefone de contato', 'ddd', 'fone')),
      R(E(3.4, '13 - Nome do responsável', ''), tel('14 - Telefone de contato', '', '')),
      R(E(1, '15 - Endereço (rua, nº, bairro)', 'endereco_completo')),
      R(E(2.4, '16 - Município de residência', 'municipio'), E(1, '17 - Cód. IBGE município', 'ibge'), E(0.45, '18 - UF', 'uf'), E(1, '19 - CEP', 'cep'))),
    S('JUSTIFICATIVA DA INTERNAÇÃO',
      R(A(1, '20 - Principais sinais e sintomas clínicos', area(5))),
      R(A(1, '21 - Condições que justificam a internação', area(3))),
      R(A(1, '22 - Principais resultados de provas diagnósticas (resultados de exames realizados)', area(3))),
      R(E(2.4, '23 - Diagnóstico inicial', ''), E(1, '24 - CID 10 principal', ''), E(1, '25 - CID 10 secundário', ''), E(1.1, '26 - CID 10 causas associadas', ''))),
    S('PROCEDIMENTO SOLICITADO',
      R(E(2.6, '27 - Descrição do procedimento solicitado', ''), E(1.4, '28 - Código do procedimento', '')),
      R(E(0.75, '29 - Clínica', ''), E(1.05, '30 - Caráter da internação', ''), A(0.85, '31 - Documento', h('div', null, ...grupo(['CNS', 'CPF']))),
        E(3.1, '32 - Nº documento (CNS/CPF) do profissional solicitante/assistente', '')),
      R(E(2, '33 - Nome do profissional solicitante/assistente', ''), E(0.85, '34 - Data da solicitação', 'hoje'),
        A(2.45, '35 - Assinatura e carimbo (nº do registro do conselho)', h('div', { class: 'aih-ass' })))),
    h('div', { class: 'aih-sec' }, h('div', { class: 'aih-st' }, h('span', null, 'PREENCHER EM CASO DE CAUSAS EXTERNAS (ACIDENTES OU VIOLÊNCIAS)')),
      R(h('div', { class: 'aih-f', style: { flex: '1.25', display: 'flex', flexDirection: 'column', gap: '0.6mm', paddingTop: '1mm', fontWeight: 'bold' } },
          ...grupo(['36 - Acidente de trânsito', '37 - Acidente trabalho típico', '38 - Acidente trabalho trajeto'])),
        h('div', { style: { flex: '4', display: 'flex', flexDirection: 'column', gap: '1.3mm' } },
          R(E(2.4, '39 - CNPJ da seguradora', ''), E(1.2, '40 - Nº do bilhete', ''), E(0.8, '41 - Série', '')),
          R(E(2.4, '42 - CNPJ empresa', ''), E(1.2, '43 - CNAE da empresa', ''), E(0.8, '44 - CBOR', '')))),
      R(A(1, '45 - Vínculo com a previdência', h('div', { style: { display: 'flex', justifyContent: 'space-between', paddingTop: '0.5mm' } },
        ...grupo(['Empregado', 'Empregador', 'Autônomo', 'Desempregado', 'Aposentado', 'Não segurado']))))),
    S('AUTORIZAÇÃO',
      R(h('div', { style: { flex: '3.3', display: 'flex', flexDirection: 'column', gap: '1.3mm' } },
          R(E(2.4, '46 - Nome do profissional autorizador', ''), E(1, '47 - Cód. órgão emissor', '')),
          R(A(1, '48 - Documento', h('div', null, ...grupo(['CNS', 'CPF']))), E(2.4, '49 - Nº documento (CNS/CPF) do profissional autorizador', '')),
          R(E(1, '50 - Data da autorização', ''), A(2.4, '51 - Assinatura e carimbo (nº do registro do conselho)', h('div', { class: 'aih-ass' })))),
        A(1.7, '52 - Nº da autorização de internação hospitalar', h('div', null, ent(''))))));
  f.classList.add('aih');
  return [f];
}

// ============================================================
// PROJETO TERAPÊUTICO SINGULAR
// ============================================================
function pts() {
  const k = kit('pts');
  const { ent, area } = k;
  const lin = (t, campo) => h('div', { class: 'lin' }, t, ent(campo));
  const sec = (t, linhas) => h('div', null, h('div', { class: 'sec' }, t), area(linhas, { class: 'fh-ta', style: { height: (linhas * 4.6 + 1.2) + 'mm', fontSize: '10.5pt' } }));
  const f = folha(
    h('div', { class: 'pts-cab' }, h('img', { class: 'a', src: IMG('pts-cabecalho.png'), alt: 'Prefeitura de Nova Mutum — Secretaria Municipal de Saúde' }),
      h('img', { class: 'b', src: IMG('pts-sus.png'), alt: 'SUS' })),
    h('h2', null, 'PROJETO TERAPÊUTICO SINGULAR- PTS'),
    h('div', { class: 'sec', style: { marginTop: '1mm' } }, '1)Identificação'),
    lin('Unidade de saúde:', 'unidade'), lin('Nome:', 'nome'), lin('Data de Nascimento:', 'nascimento'),
    lin('Endereço:', 'endereco_completo'), lin('Telefone:', 'telefone'),
    sec('2)Constituição Familiar:', 2), sec('3)Dados Importantes:', 2), sec('4) Diagnóstico/Queixa:', 2),
    sec('5)Medicações em uso:', 3), sec('6) Intervenções já realizadas pela UBS:', 3), sec('7) Avaliação:', 3), sec('8) Plano:', 4),
    h('div', { class: 'ass' }, 'Assinatura do profissional'),
    h('div', { class: 'data' }, 'Nova Mutum,', ent('hoje_dia', { style: { width: '10mm', textAlign: 'center' } }), 'de',
      ent('hoje_mes', { class: 'fh-in min', style: { width: '28mm', textAlign: 'center' } }), 'de', ent('hoje_ano', { style: { width: '14mm', textAlign: 'center' } }), '.'),
    h('div', { class: 'rod' }, 'AV. Mutum, 1250 N – Centro Nova Mutum-MT', h('br'), 'CNPJ: 24772162/0001-06', h('br'),
      'CEP: 78450-000 Tel: (65) 3308-5400', h('br'), 'www.novamutum.mt.gov.br'));
  f.classList.add('pts');
  return [f];
}

// ============================================================
// Lista e preenchimento
// ============================================================
export const FORMS_HTML = [
  { chave: 'bariatrica1', rotulo: 'Bariátrica — Anexo I: avaliação inicial (médico)', curto: 'BARIATRICA_ANEXO1', montar: bariatrica1,
    desc: 'Médico. Identificação, estabelecimento, IMC, critérios de inclusão e exclusão, encaminhamento.' },
  { chave: 'bariatrica2', rotulo: 'Bariátrica — Anexo II: avaliação nutricional', curto: 'BARIATRICA_ANEXO2', montar: bariatrica2,
    desc: 'Nutricionista. Hábitos de vida, exame físico, história clínica e do peso.' },
  { chave: 'bariatrica3', rotulo: 'Bariátrica — Anexo III: avaliação psicológica', curto: 'BARIATRICA_ANEXO3', montar: bariatrica3,
    desc: 'Psicólogo. Pede o nome da mãe e do pai; hipóteses diagnósticas e tratamentos.' },
  { chave: 'aih', rotulo: 'Laudo de AIH (internação)', curto: 'AIH', montar: aih,
    desc: 'Estabelecimento, paciente, justificativa, procedimento, causas externas e autorização.' },
  { chave: 'pts', rotulo: 'Projeto Terapêutico Singular (PTS)', curto: 'PTS', montar: pts,
    desc: 'Identificação e os 8 itens do plano.' }
];

/** Diminui a letra do campo de uma linha até o texto caber. */
export function caberCampo(el) {
  if (!el || el.tagName !== 'INPUT' || el.type !== 'text') return;
  el.style.fontSize = '';
  const base = parseFloat(getComputedStyle(el).fontSize);
  let tam = base;
  while (el.scrollWidth > el.clientWidth + 1 && tam > base * 0.62) { tam -= 0.5; el.style.fontSize = tam + 'px'; }
}

/** Texto longo numa caixa: se passar da altura, a letra diminui um pouco; se ainda assim não couber, marca. */
export function caberArea(el) {
  if (!el || el.tagName !== 'TEXTAREA') return;
  el.style.fontSize = ''; el.style.lineHeight = '';
  const fs = parseFloat(getComputedStyle(el).fontSize);
  const lh = parseFloat(getComputedStyle(el).lineHeight);
  for (const f of [1, 0.9, 0.8]) {
    el.style.fontSize = (fs * f) + 'px'; el.style.lineHeight = (lh * f) + 'px';
    if (el.scrollHeight <= el.clientHeight + 1) break;
  }
  el.classList.toggle('cheio', el.scrollHeight > el.clientHeight + 1);
}

/** Escreve os dados do paciente nos campos marcados com data-campo. */
export function preencherFolhas(raiz, v) {
  raiz.querySelectorAll('[data-campo]').forEach((el) => {
    const c = el.dataset.campo;
    if (!c || !(c in v)) return;
    if (el.type === 'checkbox') el.checked = !!v[c];
    else { el.value = v[c] == null ? '' : String(v[c]); caberCampo(el); }
  });
}

/** Liga os comportamentos da mesa: "escolha uma" nas caixinhas e letra que se ajusta. */
export function ligarMesa(mesa) {
  mesa.addEventListener('change', (ev) => {
    const el = ev.target;
    if (el.classList && el.classList.contains('fh-cx') && el.checked && el.dataset.grupo) {
      mesa.querySelectorAll('.fh-cx[data-grupo="' + el.dataset.grupo + '"]').forEach((o) => { if (o !== el) o.checked = false; });
    }
  });
  mesa.addEventListener('input', (ev) => { caberCampo(ev.target); caberArea(ev.target); });
}

/**
 * Imprime só as folhas (some o resto da página) e devolve tudo ao lugar.
 * nome = nome sugerido para o arquivo ao "Salvar como PDF".
 */
export function imprimirFolhas(folhas, nome) {
  if (!folhas.length) return;
  if (document.activeElement) document.activeElement.blur();
  const lugar = h('div', { id: 'fh-impressao' });
  const voltas = folhas.map((f) => ({ f, pai: f.parentNode, prox: f.nextSibling }));
  folhas.forEach((f) => lugar.appendChild(f));
  document.body.appendChild(lugar);
  document.body.classList.add('fh-imprimindo');
  const pagina = h('style', null, '@page { size: A4; margin: 0; }');
  document.head.appendChild(pagina);
  const titulo = document.title;
  document.title = nome;
  const voltar = () => {
    window.removeEventListener('afterprint', voltar);
    document.title = titulo;
    pagina.remove();
    document.body.classList.remove('fh-imprimindo');
    voltas.forEach(({ f, pai, prox }) => { if (pai) pai.insertBefore(f, prox && prox.parentNode === pai ? prox : null); });
    lugar.remove();
  };
  window.addEventListener('afterprint', voltar);
  setTimeout(() => window.print(), 50);
}
