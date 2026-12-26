'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

/**
 * `app.js` roda na janela, sem `require`: o teste recorta as funções REAIS da gaveta
 * (`fecharGaveta`, `abrirGaveta`) e roda com um DOM mínimo. Se o recorte sumir, o teste falha
 * dizendo.
 */
function funcao(fonte, nome) {
  const ini = fonte.indexOf(`function ${nome}(`);
  const fim = fonte.indexOf('\n}\n', ini);
  assert.ok(ini >= 0 && fim > ini, `${nome} existe em app.js`);
  return fonte.slice(ini, fim + 3);
}

function montarGaveta() {
  const fonte = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'render', 'app.js'), 'utf8');
  const codigo = ['let aoFecharGaveta = null; let fichasPorBaixo = []; let quemAbriuFicha = null;', funcao(fonte, 'pararFundo'), funcao(fonte, 'devolverFoco'), funcao(fonte, 'fecharGaveta'), funcao(fonte, 'voltarGaveta'), funcao(fonte, 'abrirGaveta'), 'return { abrirGaveta, fecharGaveta, voltarGaveta };'].join('\n');
  const elementos = {};
  const atras = [{ inert: false }, { inert: false }];
  const el = () => ({ hidden: true, className: '', filhos: [], dataset: {}, get childNodes() { return this.filhos; }, querySelector() { return this.filhos.find((f) => f && f.attrs && f.attrs.class === 'miolo') || null; }, setAttribute() {}, replaceChildren(...f) { this.filhos = f; }, addEventListener(t, fn) { this[`on${t}`] = fn; }, click() { this.onclick && this.onclick(); },
    isConnected: true, focus() { document.activeElement = this; }, contains(x) { return x === this || this.filhos.some((f) => f && f.contains && f.contains(x)); }, querySelectorAll: () => [] });
  const document = { getElementById: (id) => (elementos[id] = elementos[id] || el()), querySelectorAll: () => atras, body: el(), activeElement: null };
  document.activeElement = document.body;
  const h = (tag, attrs = {}, ...filhos) => Object.assign(el(), { tag, attrs, filhos, onclick: attrs.onclick });
  const api = new Function('document', 'h', 'icone', 'conteudo', codigo)(document, h, () => null, document.getElementById('conteudo'));
  return { ...api, el, document, atras, gaveta: () => elementos.gaveta };
}

test('Q2-2: a gaveta de cima responde a de baixo como fechada, uma vez só; a de cima segue aberta', () => {
  const g = montarGaveta();
  const fechadas = [];
  g.abrirGaveta({ titulo: 'Primeira', miolo: [], aoFechar: () => fechadas.push('primeira') });
  g.abrirGaveta({ titulo: 'Segunda', miolo: [], aoFechar: () => fechadas.push('segunda') });
  assert.deepEqual(fechadas, ['primeira'], 'a de baixo não fica pendurada');
  assert.strictEqual(g.gaveta().hidden, false, 'a de cima continua na tela');

  g.fecharGaveta();
  g.fecharGaveta();
  assert.deepEqual(fechadas, ['primeira', 'segunda'], 'fechar avisa a de cima uma vez só');
  assert.strictEqual(g.gaveta().hidden, true);
});

const titulos = (g) => g.gaveta().filhos[0].filhos;
const temVoltar = (g) => titulos(g).some((b) => b && b.attrs && b.attrs.title === 'Voltar');

test('uma ficha por cima de outra ganha o Voltar, que devolve a de baixo do jeito que estava', () => {
  const g = montarGaveta();
  const avisos = [];
  g.abrirGaveta({ rotulo: 'Proposta 1', titulo: 'Helena', miolo: ['texto que eu escrevia'] });
  assert.equal(temVoltar(g), false, 'sozinha, não tem para onde voltar');
  const deBaixo = [...g.gaveta().filhos];
  deBaixo[1].scrollTop = 140;
  g.abrirGaveta({ rotulo: 'Pix', titulo: 'Cobrar no Pix', miolo: [], aoFechar: () => avisos.push('pix') });
  assert.equal(temVoltar(g), true);
  g.voltarGaveta();
  assert.deepEqual(avisos, ['pix'], 'a de cima soube que fechou');
  assert.deepEqual(g.gaveta().filhos, deBaixo, 'os mesmos elementos, com o que estava escrito');
  assert.equal(g.gaveta().filhos[1].scrollTop, 140);
  g.voltarGaveta();
  assert.equal(g.gaveta().hidden, true, 'sem nenhuma por baixo, voltar fecha');
});

test('reabrir a ficha que está por baixo volta até ela com o conteúdo novo, sem deixar a de cima na pilha', () => {
  const g = montarGaveta();
  g.abrirGaveta({ rotulo: 'Proposta 1', titulo: 'Helena', miolo: ['antes'] });
  g.abrirGaveta({ rotulo: 'Pagamento', titulo: 'Registrado', miolo: [] });
  g.abrirGaveta({ rotulo: 'Proposta 1', titulo: 'Helena', miolo: ['depois'] });
  assert.equal(temVoltar(g), false);
  assert.deepEqual(g.gaveta().filhos[1].filhos, [['depois']]);
  g.abrirGaveta({ rotulo: 'Proposta 1', titulo: 'Helena', miolo: ['de novo'] });
  assert.equal(temVoltar(g), false, 'a mesma ficha atualizada não empilha sobre si');
  g.abrirGaveta({ rotulo: 'Pix', titulo: 'Cobrar', miolo: [] });
  g.fecharGaveta();
  g.abrirGaveta({ titulo: 'Outra', miolo: [] });
  assert.equal(temVoltar(g), false, 'fechar esvazia a pilha');
});

test('com `chave`, trocar o título da ficha não a empilha sobre si, e duas de mesmo nome não se confundem', () => {
  const g = montarGaveta();
  g.abrirGaveta({ chave: 'tarefa|1', rotulo: 'Projeto', titulo: 'Logo', miolo: [] });
  g.abrirGaveta({ chave: 'tarefa|1', rotulo: 'Projeto', titulo: 'Logo final', miolo: [] });
  assert.equal(temVoltar(g), false);
  g.abrirGaveta({ chave: 'tarefa|2', rotulo: 'Projeto', titulo: 'Logo final', miolo: [] });
  assert.equal(temVoltar(g), true, 'é outra tarefa, com o mesmo nome');
});

test('só com o teclado: a ficha recebe o foco, o que está atrás para, e fechar devolve o foco a quem abriu', () => {
  const g = montarGaveta();
  const botao = g.el();
  botao.focus();
  g.abrirGaveta({ titulo: 'Primeira', miolo: [] });
  assert.equal(g.document.activeElement, g.gaveta());
  assert.deepEqual(g.atras.map((x) => x.inert), [true, true]);
  g.abrirGaveta({ titulo: 'Segunda', miolo: [] });
  g.voltarGaveta();
  assert.equal(g.document.activeElement, g.gaveta(), 'voltar continua na ficha');
  assert.deepEqual(g.atras.map((x) => x.inert), [true, true]);
  g.fecharGaveta();
  assert.equal(g.document.activeElement, botao, 'quem abriu a primeira, não a segunda');
  assert.deepEqual(g.atras.map((x) => x.inert), [false, false]);

  g.abrirGaveta({ titulo: 'Primeira', miolo: [] });
  botao.isConnected = false;
  g.document.activeElement = g.document.body;
  g.fecharGaveta();
  assert.equal(g.document.activeElement, g.document.getElementById('conteudo'), 'o botão sumiu: começo da tela, e não lugar nenhum');
});
