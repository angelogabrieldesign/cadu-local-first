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
  assert.match(corpo, /\.lateral button\[data-tela\]/, 'telas');
  assert.match(corpo, /OPERACAO/, 'as áreas da Operação');
  assert.match(corpo, /#gaveta/, 'botões da ficha aberta');
  assert.match(corpo, /chamar\('projetos'/, 'projetos');
  assert.match(corpo, /chamar\('clientes'/, 'clientes');
  assert.match(corpo, /chamar\('propostas'/, 'propostas');
});

test('a busca também tem botão no menu', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'src/ui/render/index.html'), 'utf8');
  assert.match(html, /<button id="abrir-busca"[^>]*⌘K ou Ctrl\+K/);
  assert.match(TELA, /getElementById\('abrir-busca'\)\.addEventListener\('click', \(\) => void abrirBusca\(\)\)/);
});

test('numa lista de botões iguais, a busca diz de quem é cada um', () => {
  const ctx = {};
  vm.runInNewContext(`${trecho('const nomeDoBotao =', ';\n')}\nthis.f = nomeDoBotao;`, ctx);
  const b = (textContent, atributos = {}) => ({ textContent, getAttribute: (k) => atributos[k] || null });
  assert.strictEqual(ctx.f(b('Recebi', { 'aria-label': 'Recebi agosto de Lia' })), 'Recebi agosto de Lia');
  assert.strictEqual(ctx.f(b('  Nova\n proposta ')), 'Nova proposta');
  assert.strictEqual(ctx.f(b('', { title: 'Fechar' })), 'Fechar');
});
