'use strict';

/**
 * O portfólio personalizável.
 */

const { test } = require('node:test');
const assert = require('node:assert');
const portfolio = require('../src/core/portfolio');
const propostas = require('../src/core/propostas');

const nova = (base, extra = {}) => propostas.criar(base, { cliente: 'Igor', marcados: [{ id: 'logo' }], em: '2026-09-16', ...extra });

test('a lista inicial da marca entra uma vez, na ordem', () => {
  assert.deepStrictEqual(portfolio.listar({}).map((x) => x.id), ['marca-a', 'marca-b', 'marca-c', 'marca-d', 'dr-exemplo']);
});

test('não volta sozinho depois de esvaziado', () => {
  const base = {};
  portfolio.garantir(base);
  base.portfolio = [];
  assert.strictEqual(portfolio.listar(base).length, 0);
});

test('sem escolha, a proposta leva todos os ativos; com escolha, só esses e na ordem pedida', () => {
  const base = {};
  portfolio.desativar(base, 'dr-exemplo');
  assert.deepStrictEqual(nova(base).portfolio.map((x) => x.id), ['marca-a', 'marca-b', 'marca-c', 'marca-d']);
  assert.deepStrictEqual(nova(base, { portfolioIds: ['marca-c', 'marca-a'] }).portfolio.map((x) => x.id), ['marca-c', 'marca-a']);
  assert.deepStrictEqual(nova(base, { portfolioIds: [] }).portfolio, []);
  assert.throws(() => nova(base, { portfolioIds: ['dr-exemplo'] }), /tirado do portfólio/);
  assert.throws(() => nova(base, { portfolioIds: ['marca-a', 'marca-a'] }), /duas vezes/);
  assert.throws(() => nova(base, { portfolioIds: ['nao-existe'] }), /não está no portfólio/);
});

test('a proposta copia os projetos: mexer no portfólio depois não muda o que foi enviado', () => {
  const base = {};
  const p = nova(base);
  const aurora = portfolio.buscar(base, 'marca-a');
  aurora.texto.push('parágrafo novo');
  aurora.imagens[0] = 'img/outra.png';
  aurora.nome = 'Outro nome';
  portfolio.desativar(base, 'marca-b');
  assert.strictEqual(p.portfolio[0].nome, 'Marca Exemplo A');
  assert.strictEqual(p.portfolio[0].texto.length, 4);
  assert.strictEqual(p.portfolio[0].imagens[0], 'img/fundo-grade-claro.png');
  assert.strictEqual(p.portfolio.length, 5);
  assert.ok(!('ativo' in p.portfolio[0]), 'o controle interno não vai para a proposta');
});

test('cadastrar projeto: imagem leva uma arte; ficha leva fotos e texto', () => {
  const base = {};
  const img = portfolio.criar(base, { nome: 'Café Bom', tipo: 'imagem', imagens: ['img/portfolio/cafe-bom.jpg'] });
  assert.strictEqual(img.id, 'cafe-bom');
  assert.throws(() => portfolio.criar(base, { nome: 'X', tipo: 'imagem', imagens: [] }), /exatamente uma/);
  assert.throws(() => portfolio.criar(base, { nome: 'Y', tipo: 'ficha', imagens: ['a.png'], texto: [] }), /precisa de texto/);
  assert.throws(() => portfolio.criar(base, { nome: 'Z', tipo: 'ficha', imagens: ['a', 'b', 'c', 'd'], texto: ['t'] }), /1 a 3/);
  assert.throws(() => portfolio.criar(base, { nome: 'Café Bom', tipo: 'imagem', imagens: ['x.jpg'] }), /já existe/);
  assert.throws(() => portfolio.criar(base, { nome: 'W', tipo: 'video', imagens: ['x'] }), /tipo de projeto inválido/);
});

test('mover muda a ordem entre os ativos e mantém os de fora no fim', () => {
  const base = {};
  portfolio.desativar(base, 'marca-c');
  assert.deepStrictEqual(portfolio.mover(base, 'dr-exemplo', 1).map((x) => x.id), ['dr-exemplo', 'marca-a', 'marca-b', 'marca-d']);
  assert.deepStrictEqual(portfolio.mover(base, 'dr-exemplo', 4).map((x) => x.id), ['marca-a', 'marca-b', 'marca-d', 'dr-exemplo']);
  assert.strictEqual(base.portfolio.at(-1).id, 'marca-c');
  assert.throws(() => portfolio.mover(base, 'marca-a', 9), /posição inválida/);
  assert.throws(() => portfolio.mover(base, 'marca-c', 1), /reative/);
  portfolio.reativar(base, 'marca-c');
  assert.strictEqual(portfolio.listar(base).length, 5);
});

test('arquivos lista cabeçalho e imagens de todos os projetos', () => {
  assert.deepStrictEqual(portfolio.arquivos(portfolio.INICIAIS.slice(0, 2)), ['img/linha-vertical.png', 'img/fundo-grade-claro.png', 'img/fundo-topografico.png', 'img/topo-recorte.png', 'img/fundo-grade-claro.png']);
});
