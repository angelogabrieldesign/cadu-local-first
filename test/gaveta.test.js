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
  const codigo = ['let aoFecharGaveta = null;', funcao(fonte, 'fecharGaveta'), funcao(fonte, 'abrirGaveta'), 'return { abrirGaveta, fecharGaveta };'].join('\n');
  const elementos = {};
  const el = () => ({ hidden: true, className: '', filhos: [], replaceChildren(...f) { this.filhos = f; }, addEventListener(t, fn) { this[`on${t}`] = fn; }, click() { this.onclick && this.onclick(); } });
  const document = { getElementById: (id) => (elementos[id] = elementos[id] || el()) };
  const h = (tag, attrs = {}, ...filhos) => Object.assign(el(), { tag, attrs, filhos, onclick: attrs.onclick });
  const api = new Function('document', 'h', 'icone', 'animarRelevo', codigo)(document, h, () => null, () => {});
  return { ...api, gaveta: () => elementos.gaveta };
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
