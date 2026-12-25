'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const previa = require('../src/core/previa');

async function comServidor(paginaDe, fn) {
  const s = previa.criar({ raiz: path.join(__dirname, '..'), paginaDe });
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  try {
    return await fn(`http://127.0.0.1:${s.address().port}`);
  } finally {
    s.close();
  }
}

test('proposta que não existe responde 404 e o servidor continua de pé', async () => {
  const paginaDe = (c) => {
    if (c === '/proposta/nao-existe') throw new Error('proposta "nao-existe" não encontrada');
    return c === '/ok' ? { corpo: 'ok' } : null;
  };
  await comServidor(paginaDe, async (url) => {
    assert.strictEqual((await fetch(`${url}/proposta/nao-existe`)).status, 404);
    assert.strictEqual(await (await fetch(`${url}/ok`)).text(), 'ok', 'segue respondendo depois do erro');
  });
});

test('nada fora de site/ sai pelo servidor', async () => {
  await comServidor(() => null, async (url) => {
    assert.strictEqual((await fetch(`${url}/img/fundo-grade-claro.png`)).status, 200);
    for (const tentativa of ['/..%2Fpackage.json', '/%2e%2e/%2e%2e/package.json', '/img/..%2F..%2Fpackage.json']) {
      assert.strictEqual((await fetch(`${url}${tentativa}`)).status, 404, tentativa);
    }
  });
});
