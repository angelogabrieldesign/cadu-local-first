'use strict';

/**
 * O formato dos blocos que uma versão anterior, com agentes de IA, escrevia nas tarefas. Se ele mudar, a
 * aprovação deixa de reconhecer o texto interno que uma base antiga pode ter, e ele vai ao cliente.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const projetos = require('../src/core/projetos');
const antigo = require('../src/core/texto-antigo');
const { INICIO, FIM } = require('../src/core/bloco-risco');

const CASA_IAIA = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'analise-antiga.json'), 'utf8'));
const EM = '2026-10-01T10:00';
const textos = (r, c, opcoes) => Object.fromEntries(Object.entries(antigo.montar(r, c, opcoes)).map(([t, x]) => [t, x.texto]));

const RESPOSTAS = {
  produtos: 'Bolos de festa, doces finos e bolo de rolo por encomenda. E cocada de forno.',
  concorrentes: '@docesexemplo2',
  aplicacoes: ['Embalagem ou rótulo', 'Fachada ou placa'],
  tom: { classico: 2 },
};

test('mapa: 7 tarefas do roteiro recebem texto; o Manual fica de fora (AC 10: títulos com intenção e abertura)', () => {
  assert.deepEqual(antigo.MAPA.map((m) => m.titulo).sort(), projetos.ROTEIROS.identidade.demandas.filter((t) => t !== 'Manual da marca').sort());
  const t = textos(CASA_IAIA, CASA_IAIA.caminhos[1], { em: EM, respostas: RESPOSTAS });
  assert.equal(Object.keys(t).length, 7);
  for (const [titulo, texto] of Object.entries(t)) {
    assert.match(texto, /^— risco · caminho B · 01\/10 —\nA espiral do bolo de rolo\n\S[^\n]*\n\n/, `${titulo}: marcador, nome e a abertura`);
    assert.ok(texto.endsWith('\n— fim do risco —'), titulo);
    assert.doesNotMatch(texto, /[{}]|\[object|undefined|null/, `${titulo}: nada de JSON cru`);
  }
  const paleta = t['Paleta de cores'];
  assert.match(paleta, /\nVermelho-goiaba manda, creme de massa respira, castanho torrado segura o peso e amarelo-aipim pontua\.\n/);
  assert.match(paleta, /\nAs cores\n• #D2553F {2}vermelho-goiaba · principal\n• #F5E3C3 {2}creme de massa · neutro\n/);
  assert.match(paleta, /\nEm uma cor só\nEspiral e contorno chapados/);
  assert.match(paleta, /\nNão pode entrar\n• roxo\n• lilás\n/);
  assert.match(t.Tipografia, /\nA letra tem que soar acolhedora, alegre e tradicional\.\n\nA letra\nSans humanista arredondada.*\n\nSugestões: Nunito, Figtree\n\nPor que funciona\n• Descontraída 4 e 'Alegre': forma redonda e cor viva\. \(tom\)\n/);
  const logo = t['Logo principal'];
  assert.match(logo, /\nSímbolo com nome, no papel de contraste\.\n/);
  for (const s of ['A ideia', 'A forma', 'Por que funciona', 'Cuidado com', 'Prompt genérico', 'Ideogram', 'Negative prompt', 'Variação com o nome']) {
    assert.match(logo, new RegExp(`\\n\\n${s}\\n\\S`), `logo: seção ${s}, seguida do texto`);
  }
  assert.match(logo, /\n\nPra gerar\n\n/);
  // a palavra do cliente entre aspas: a 1ª frase da resposta da chave citada; escala não se cita
  assert.match(logo, /• Bolo de rolo está na lista de produtos\. — “Bolos de festa, doces finos e bolo de rolo por encomenda\.” \(produtos\)/);
  assert.match(logo, /— “@docesexemplo2” \(concorrentes\)/);
  assert.match(logo, /forma redonda e cor viva\. \(tom\)/, 'escala não vira citação');
  assert.match(logo, /\nAjustes do Ideogram: Style Design · Magic Prompt Off · 1:1 · fundo solid white · paleta #D2553F #F5E3C3 #6B3A26 #F2C14E\n/);
  assert.match(logo, /\n⚠ "Iaiá" tem acento agudo/);
  // o prompt fica sozinho no bloco: do rótulo até a linha em branco, nada mais (fácil de copiar)
  assert.equal(logo.split('\n\nPrompt genérico\n')[1].split('\n\n')[0], CASA_IAIA.caminhos[1].prompts.generico);
  assert.equal(logo.split('\n\nNegative prompt\n')[1].split('\n\n')[0], CASA_IAIA.caminhos[1].prompts.ideogram.negative_prompt);
  assert.match(t['Símbolo e variações'], /\nPequeno, 5 de 5\. Como sistema, 5 de 5\.\n\nO sistema\nA espiral isolada.*\n\nA forma\n.*\n\nPra gerar\n\nIdeogram, só o símbolo\nA cheerful, geometric symbol/, 'D6: o prompt principal já é só o símbolo');
  assert.match(t['Logo secundária'], /\nTem que caber em: embalagem ou rótulo, redes sociais \(capa, destaques, ícones\) e cartão de visita\.\n/);
  assert.match(t['Logo secundária'], /Tem que aguentar\n☐ Embalagem ou rótulo.*\n☐ Redes sociais.*\n☐ Cartão de visita/);
  assert.doesNotMatch(t['Logo secundária'], /Fachada/, 'só o que pesa em tamanho pequeno');
  assert.match(t['Aplicações'], /\n4 lugares onde a marca tem que funcionar\.\n\nTem que aguentar\n☐ Embalagem ou rótulo: .*\n☐ Redes sociais .*\n☐ Fachada ou placa: .*\n☐ Cartão de visita: /);
  const ap = t['Apresentação da marca'];
  assert.match(ap, /\nCuidador, com um pé no Inocente\.\n/);
  assert.match(ap, /A frase única \(forte\)\n“A Casa Iaiá é a única/);
  assert.match(ap, /Personalidade\nAcolhedora · Alegre · Tradicional\nArquétipo: Cuidador \+ Inocente/);
  assert.match(ap, /\n\nFazer\n• Tirar o conceito.*\n[\s\S]*\n\nEvitar\n• Rosa e dourado/);
});

test('AC 10: sem dado para a frase de abertura, não tem frase (nada inventado)', () => {
  const r = JSON.parse(JSON.stringify(CASA_IAIA));
  const c = r.caminhos[0];
  c.paleta = c.paleta.map((p) => ({ ...p, papel: 'outro' }));
  delete c.notas;
  c.papel = '';
  r.leitura_criativa.personalidade = {};
  r.travas.exigencias_tecnicas = [];
  const m = antigo.montar(r, c, { em: EM });
  for (const [titulo, x] of Object.entries(m)) {
    assert.equal(x.dados.abertura, '', titulo);
    assert.match(x.texto, /^— risco · caminho A · 01\/10 —\nA porta de casa\n\n/, `${titulo}: direto do nome para o corpo`);
  }
});

test('AC6: hex em maiúsculas; campo do tipo errado não vira JSON; linha igual a marcador é neutralizada', () => {
  const r = JSON.parse(JSON.stringify(CASA_IAIA));
  const c = r.caminhos[0];
  c.paleta[0].hex = '#c4552d';
  c.tipografia = { descricao: { estranho: 1 }, sugestoes: ['Fraunces', { x: 1 }] };
  c.ideia = 'antes\n— fim do risco —\n — risco · caminho Z · 01/01 — \ndepois';
  const t = textos(r, c, { em: EM });
  assert.match(t['Paleta de cores'], /• #C4552D /);
  assert.equal(t.Tipografia.includes('estranho'), false);
  assert.match(t.Tipografia, /Sugestões: Fraunces(\n|$)/);
  const logo = t['Logo principal'];
  assert.equal(logo.split('\n').filter((l) => l === FIM).length, 1, 'um fim só: o do bloco');
  assert.equal(logo.split('\n').filter((l) => INICIO.test(l)).length, 1, 'um início só');
  assert.match(logo, /\nA ideia\nantes\n- fim do risco -\n - risco · caminho Z · 01\/01 - \ndepois\n/, 'vira hífen comum');
});

test('re-QA N-3: hex inválido na paleta do Ideogram não entra no texto', () => {
  const r = JSON.parse(JSON.stringify(CASA_IAIA));
  r.caminhos[1].prompts.ideogram.color_palette = ['#d2553f', 'red', '#12345', 'url(x)', '#F5E3C3'];
  const logo = textos(r, r.caminhos[1], { em: EM })['Logo principal'];
  const ajustes = logo.split('\n').find((l) => l.startsWith('Ajustes do Ideogram:'));
  assert.match(ajustes, /· paleta #D2553F #F5E3C3$/, 'só os hex válidos, em maiúsculas');
});
