'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const TELA = fs.readFileSync(path.join(__dirname, '..', 'src/ui/render/app.js'), 'utf8');

/** O código sem comentários — os comentários explicam o defeito e citam `confirm()`. */
const semComentarios = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

test('a tela não usa nenhuma caixa nativa (confirm, alert, prompt)', () => {
  const achados = semComentarios(TELA).match(/(^|[^.\w])(confirm|alert|prompt)\(/gm) || [];
  assert.deepStrictEqual(achados, []);
});

test('o confirmarNaTela() existe e devolve uma Promise', () => {
  assert.match(TELA, /function confirmarNaTela\(texto[^)]*\)\s*\{\s*return new Promise/);
});
