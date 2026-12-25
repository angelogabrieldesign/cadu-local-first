'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const lancamento = require('../src/core/lancamento.js');

test('as notas agrupam as novidades, as correções e o desempenho; o resto não entra', () => {
  const notas = lancamento.notas([
    { hash: '1111111', assunto: 'perf: a lista de projetos abre sem esperar o Drive' },
    { hash: '2222222', assunto: 'fix(aprovacao): a arte aprovada sobe para o Drive' },
    { hash: '3333333', assunto: 'feat: o AngeloIA sai de dentro do app de Design' },
    { hash: 'aaaaaaa', assunto: 'test: bateria de telas' },
    { hash: 'bbbbbbb', assunto: 'docs: decisão' },
  ]);
  const novidades = notas.indexOf('## Novidades');
  const correcoes = notas.indexOf('## Correções');
  const rapidez = notas.indexOf('## Mais rápido');
  assert.ok(novidades >= 0 && correcoes > novidades && rapidez > correcoes, notas);
  assert.match(notas, /- o AngeloIA sai de dentro do app de Design \(3333333\)/);
  assert.match(notas, /- a arte aprovada sobe para o Drive \(2222222\)/);
  assert.doesNotMatch(notas, /bateria de telas|decisão/);
});

test('sem nada que o usuário veja: diz isso, não sai vazia', () => {
  assert.match(lancamento.notas([{ hash: 'aaaaaaa', assunto: 'test: x' }]), /Ajustes internos/);
  assert.match(lancamento.notas([]), /Ajustes internos/);
});

test('as notas trazem como atualizar o PC, com o nome deste app', () => {
  const n = lancamento.notas([]);
  assert.match(n, /## Como atualizar o PC/);
  assert.match(n, /substitua a pasta/i);
  assert.match(n, /design-local-first\.exe/);
  assert.doesNotMatch(n, /AngeloIA/);
});

test('o número sobe 0.1 a partir da última release', () => {
  assert.equal(lancamento.proximoNumero(['design-local-first versão 1.0']), '1.1');
  assert.equal(lancamento.proximoNumero(['design-local-first versão 1.9']), '1.10');
  assert.equal(lancamento.proximoNumero(['design-local-first versão 1.10', 'design-local-first versão 1.9']), '1.11');
});

test('sem release com número (ou nenhuma): 1.0', () => {
  assert.equal(lancamento.proximoNumero([]), '1.0');
  assert.equal(lancamento.proximoNumero(['rascunho 20261109']), '1.0');
});

test('o número pedido à mão vale, e tem que ser maior que o último', () => {
  assert.equal(lancamento.proximoNumero(['design-local-first versão 1.4'], '2.0'), '2.0');
  assert.throws(() => lancamento.proximoNumero(['design-local-first versão 1.4'], '1.2'), /maior/);
  assert.throws(() => lancamento.proximoNumero([], 'dois'), /número/);
});

test('o título, a tag e o nome do zip da release', () => {
  assert.equal(lancamento.titulo('1.1'), 'design-local-first versão 1.1');
  assert.equal(lancamento.tagDoNumero('1.1'), 'v1.1');
  assert.equal(lancamento.nomeDoZip('1.1'), 'design-local-first-Windows-1.1.zip');
});

test('o número da release vira a versão do package.json, e volta', () => {
  assert.equal(lancamento.versaoDoPacote('1.1'), '1.1.0');
  assert.equal(lancamento.numeroDoPacote('1.10.0'), '1.10');
  assert.equal(lancamento.numeroDoPacote('0.1.0'), '0.1');
});

test('a varredura acha chave de verdade e deixa passar o texto comum', () => {
  // em pedaços, como no módulo: senão este arquivo cairia na própria varredura
  const falsas = [
    `chave = "AI${'za'}${'A'.repeat(35)}"`,
    `token: gh${'p_'}${'x'.repeat(36)}`,
    `-----BEGIN RSA PRIVATE${' KEY'}-----`,
    `segredo GOC${'SPX-'}${'a'.repeat(28)}`,
    `postgres${'://'}usuario:senha@host/base`,
    `sk${'-'}${'b'.repeat(40)}`,
  ];
  for (const f of falsas) assert.equal(lancamento.segredosNoTexto(f), 1, f);
  assert.equal(lancamento.segredosNoTexto(falsas.join('\n')), falsas.length);
  assert.equal(lancamento.segredosNoTexto('const sk = "pequeno"; a ghp sem nada; AIza curta'), 0);
});

test('os próprios arquivos do lançamento não disparam a varredura', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  for (const rel of ['src/core/lancamento.js', 'test/lancamento.test.js']) {
    assert.equal(lancamento.segredosNoTexto(fs.readFileSync(path.join(__dirname, '..', rel), 'utf8')), 0, rel);
  }
});
