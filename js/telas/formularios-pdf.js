/**
 * 🖨️ FORMULÁRIOS EM PDF (Ferramentas ▸ Formulários ▸ Formulários em PDF)
 *
 * Os modelos oficiais em branco (protocolos/sms/*.pdf), para imprimir e
 * preencher à caneta. Para digitar no computador, cada formulário tem o seu
 * item no bloco "Formulários" do menu Ferramentas.
 */
import { h } from '../ui.js';

const PASTA = new URL('../../protocolos/sms/', import.meta.url);

const MODELOS = [
  { arquivo: 'laudo-aih-em-branco.pdf', icone: '🏥', rotulo: 'Laudo de AIH (internação)', paginas: 1, digitar: 'formulario/aih' },
  { arquivo: 'bariatrica-anexo1-avaliacao-inicial.pdf', icone: '⚖️', rotulo: 'Bariátrica — Anexo I: avaliação inicial (médico)', paginas: 2, digitar: 'formulario/bariatrica1' },
  { arquivo: 'bariatrica-anexo2-nutricional.pdf', icone: '🥗', rotulo: 'Bariátrica — Anexo II: avaliação nutricional', paginas: 3, digitar: 'formulario/bariatrica2' },
  { arquivo: 'bariatrica-anexo3-psicologica.pdf', icone: '🧠', rotulo: 'Bariátrica — Anexo III: avaliação psicológica', paginas: 2, digitar: 'formulario/bariatrica3' },
  { arquivo: 'formulario-eletroneuromiografia.pdf', icone: '⚡', rotulo: 'Eletroneuromiografia (formulário do Estado)', paginas: 2, digitar: 'enmg' },
  { arquivo: 'projeto-terapeutico-singular.pdf', icone: '🧩', rotulo: 'Projeto Terapêutico Singular (PTS)', paginas: 1, digitar: 'formulario/pts' }
];

const ESTILO = `
.fpdf-lista { display: flex; flex-direction: column; gap: 8px; max-width: 860px; }
.fpdf-item { display: flex; align-items: center; gap: 12px; background: #fff; border: 1px solid var(--borda-card); border-radius: 8px; padding: 10px 12px; }
.fpdf-item .ico { font-size: 24px; width: 32px; text-align: center; }
.fpdf-item .txt { flex: 1; min-width: 0; }
.fpdf-item .txt b { display: block; color: var(--primaria); }
.fpdf-item .txt small { color: var(--rotulo); }
.fpdf-item .acoes { display: flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
@media (max-width: 700px) { .fpdf-item { flex-wrap: wrap; } .fpdf-item .acoes { width: 100%; justify-content: flex-start; } }
`;

export async function montar(area) {
  if (!document.getElementById('estilo-fpdf')) document.head.appendChild(h('style', { id: 'estilo-fpdf' }, ESTILO));
  const link = (m) => new URL(m.arquivo, PASTA).href;
  area.append(
    h('div', { class: 'titulo-tela' }, h('div', null,
      h('h1', null, '🖨️ Formulários em PDF'),
      h('p', null, 'Os modelos oficiais em branco, para imprimir e preencher à caneta. Para digitar no computador, use o botão "Digitar" (ou o bloco Formulários do menu Ferramentas).'))),
    h('div', { class: 'fpdf-lista' }, ...MODELOS.map((m) => h('div', { class: 'fpdf-item' },
      h('span', { class: 'ico' }, m.icone),
      h('div', { class: 'txt' }, h('b', null, m.rotulo), h('small', null, m.paginas + (m.paginas > 1 ? ' folhas' : ' folha') + ' · PDF em branco')),
      h('div', { class: 'acoes' },
        h('a', { class: 'btn', href: link(m), target: '_blank', rel: 'noopener' }, '🖨️ Abrir para imprimir'),
        h('a', { class: 'btn', href: link(m), download: m.arquivo }, '⬇️ Baixar'),
        h('a', { class: 'btn', href: '#/' + m.digitar }, '⌨️ Digitar'))))));
}
