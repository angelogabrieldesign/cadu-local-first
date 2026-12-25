'use strict';

/**
 * A regra da busca é lida do próprio código da tela e rodada num contexto isolado: o que se
 * testa é o que a tela executa, não uma cópia.
 */

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const TELA = fs.readFileSync(path.join(__dirname, '..', 'src/ui/render/app.js'), 'utf8');

function trecho(inicio, fim) {
  const i = TELA.indexOf(inicio);
  assert.ok(i >= 0, `não achei "${inicio}" na tela`);
  return TELA.slice(i, TELA.indexOf(fim, i) + fim.length);
}

function filtrar() {
  const ctx = {};
  vm.runInNewContext(`${trecho('const semAcento =', ';\n')}\n${trecho('function filtrarComandos(', '\n}\n')}\nthis.f = filtrarComandos;`, ctx);
  return ctx.f;
}

const LISTA = [
  { grupo: 'Ir para', nome: 'Propostas' },
  { grupo: 'Nesta tela', nome: 'Nova proposta' },
  { grupo: 'Projeto', nome: 'Seleção - 2026' },
  { grupo: 'Cliente', nome: 'Davi Exemplo' },
];

test('busca sem acento, palavra por palavra, no nome e no grupo', () => {
  const f = filtrar();
  assert.deepStrictEqual(f(LISTA, 'selecao').map((x) => x.nome), ['Seleção - 2026']);
  assert.deepStrictEqual(f(LISTA, 'davi').map((x) => x.nome), ['Davi Exemplo']);
  assert.deepStrictEqual(f(LISTA, 'nova prop').map((x) => x.nome), ['Nova proposta']);
  assert.deepStrictEqual(f(LISTA, 'cliente').map((x) => x.nome), ['Davi Exemplo'], 'o grupo também conta');
  assert.strictEqual(f(LISTA, '').length, 4, 'vazio mostra tudo');
});

test('⌘K no Mac e Ctrl+K no PC abrem a busca', () => {
  assert.match(TELA, /\(e\.metaKey \|\| e\.ctrlKey\) && e\.key\.toLowerCase\(\) === 'k'/);
  assert.match(TELA, /function abrirBusca\(/);
});

test('a busca acha as telas do menu, os botões à vista, os projetos e os clientes', () => {
  const corpo = trecho('async function comandosAgora(', '\n}\n');
  assert.match(corpo, /nav button\[data-tela\]/, 'telas');
  assert.match(corpo, /#gaveta/, 'botões da ficha aberta');
  assert.match(corpo, /chamar\('projetos'/, 'projetos');
  assert.match(corpo, /chamar\('clientes'/, 'clientes');
});
