'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const TOKEN = 't'.repeat(43);

function r2Falso() {
  const objetos = new Map();
  return {
    objetos,
    async put(k, corpo, opcoes = {}) {
      const bytes = corpo instanceof ReadableStream ? Buffer.from(await new Response(corpo).arrayBuffer()) : Buffer.from(corpo ?? '');
      objetos.set(k, { bytes, httpMetadata: opcoes.httpMetadata || {}, customMetadata: opcoes.customMetadata || {} });
    },
    async get(k) {
      const o = objetos.get(k);
      return o ? { body: o.bytes, httpMetadata: o.httpMetadata, customMetadata: o.customMetadata, httpEtag: '"e"', size: o.bytes.length } : null;
    },
    async delete(k) { objetos.delete(k); },
    async list({ prefix = '' } = {}) {
      return { objects: [...objetos].filter(([k]) => k.startsWith(prefix)).map(([key, o]) => ({ key, size: o.bytes.length, customMetadata: o.customMetadata })), truncated: false };
    },
  };
}
function kvFalso() {
  const dados = new Map();
  const expira = new Map();
  return {
    dados, expira,
    async get(k, tipo) { const v = dados.get(k); return v === undefined ? null : tipo === 'json' ? JSON.parse(v) : v; },
    async put(k, v, o = {}) { dados.set(k, v); expira.set(k, o.expiration); },
    async delete(k) { dados.delete(k); },
  };
}

async function montar() {
  const w = (await import('../worker/index.mjs')).default;
  const env = { PROPOSTAS: kvFalso(), ARQUIVOS: r2Falso(), SYNC_TOKEN: TOKEN };
  const pedir = (caminho, { metodo = 'GET', corpo, token = TOKEN, cabecalhos = {} } = {}) =>
    w.fetch(new Request(`https://propostas.teste${caminho}`, { method: metodo, body: corpo, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...cabecalhos } }), env, { waitUntil() {} });
  return { env, pedir };
}

test('KV pela API: grava com expiração, lê, apaga — e sem a chave não abre', async () => {
  const { env, pedir } = await montar();
  assert.equal((await pedir('/api/kv/abc12345?expiracao=1900000000', { metodo: 'PUT', corpo: '{"a":1}' })).status, 200);
  assert.equal(env.PROPOSTAS.expira.get('abc12345'), 1900000000);
  assert.equal(await (await pedir('/api/kv/abc12345')).text(), '{"a":1}');
  assert.equal((await pedir('/api/kv/a%3Aabc12345')).status, 404, 'aceite que ainda não houve é 404, não erro');
  assert.equal((await pedir('/api/kv/abc12345', { metodo: 'DELETE' })).status, 200);
  assert.equal(env.PROPOSTAS.dados.has('abc12345'), false);
  assert.equal((await pedir('/api/kv/abc12345', { metodo: 'PUT', corpo: 'x', token: 'errada' })).status, 401);
  assert.equal((await pedir('/api/kv/abc12345', { token: null })).status, 401);
  assert.equal((await pedir('/api/kv/..%2Fx', { metodo: 'PUT', corpo: 'x' })).status, 400);
});

test('imagem do site pela API: sobe, lista com o sha1, e aparece no endereço PÚBLICO sem deploy', async () => {
  const { pedir } = await montar();
  const r = await pedir('/api/site/img/portfolio/nova.jpg', { metodo: 'PUT', corpo: 'jpeg-bytes', cabecalhos: { 'content-type': 'image/jpeg', 'x-sha1': 'abc' } });
  assert.equal(r.status, 200);
  const lista = await (await pedir('/api/site')).json();
  assert.deepEqual(lista.arquivos, [{ nome: 'img/portfolio/nova.jpg', tamanho: 10, sha1: 'abc' }]);
  const publica = await pedir('/img/portfolio/nova.jpg', { token: null });
  assert.equal(publica.status, 200);
  assert.equal(publica.headers.get('content-type'), 'image/jpeg');
  assert.equal(await publica.text(), 'jpeg-bytes');
  assert.equal((await pedir('/api/site/img%2F..%2F..%2Fdados%2Fx', { metodo: 'PUT', corpo: 'x' })).status, 400);
  assert.equal((await pedir('/api/site/segredo.txt', { metodo: 'PUT', corpo: 'x' })).status, 400, 'só as pastas do site');
  assert.equal((await pedir('/api/site/img/x.jpg', { metodo: 'PUT', corpo: 'x', token: 'errada' })).status, 401);
});

test('o endereço público nunca serve o que é selado nem as versões', async () => {
  const { env, pedir } = await montar();
  await env.ARQUIVOS.put('dados/abc', 'selado');
  await env.ARQUIVOS.put('versoes/meta.json', '{}');
  assert.notEqual(await (await pedir('/dados/abc', { token: null })).text(), 'selado');
  assert.notEqual(await (await pedir('/versoes/meta.json', { token: null })).text(), '{}');
});
