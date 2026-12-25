'use strict';

/**
 *  - freio por IP nas rotas que recebem dado (aceite, briefing, aprovação): a tentativa é anotada
 *    ANTES de contar, então a recusada também conta; outro IP segue livre;
 *  - POST de outro site (Origin diferente) é recusado sem gravar nada;
 *  - os cabeçalhos de segurança em toda resposta (HSTS, X-Frame-Options, Permissions-Policy);
 *  - o código do link tem pelo menos 10 bytes de acaso.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const publicacao = require('../src/core/publicacao');

function kvFalso() {
  const dados = new Map();
  return { dados, async get(k, tipo) { const v = dados.get(k); return v === undefined ? null : tipo === 'json' ? JSON.parse(v) : v; }, async put(k, v) { dados.set(k, v); }, async delete(k) { dados.delete(k); } };
}

function d1Falso() {
  const linhas = [];
  const preparar = (sql) => ({
    bind: (...v) => ({
      async run() {
        if (/^INSERT INTO freio/.test(sql)) linhas.push({ ip: v[0], tipo: v[1], em: v[2] });
        else if (/^DELETE FROM freio/.test(sql)) for (let i = linhas.length - 1; i >= 0; i--) if (linhas[i].em < v[0]) linhas.splice(i, 1);
        return { success: true };
      },
      async first() { return { n: linhas.filter((l) => l.ip === v[0] && l.tipo === v[1] && l.em > v[2]).length }; },
    }),
  });
  return { linhas, prepare: preparar, async exec() { return { count: 1 }; } };
}

async function montar() {
  const w = (await import('../worker/index.mjs')).default;
  const env = { PROPOSTAS: kvFalso(), DADOS: d1Falso(), SYNC_TOKEN: 't'.repeat(43) };
  const pedir = (caminho, { metodo = 'GET', corpo, ip = '200.1.1.1', origem } = {}) =>
    w.fetch(new Request(`https://propostas.teste${caminho}`, { method: metodo, body: corpo, headers: { 'cf-connecting-ip': ip, 'content-type': 'application/json', ...(origem ? { origin: origem } : {}) } }), env, { waitUntil() {} });
  return { env, pedir };
}

const ACEITE = '/p/abcdefgh12345/aceite';

test('freio no aceite: 10 por IP em 10 minutos; a 11ª é 429; outro IP segue', async () => {
  const { pedir } = await montar();
  for (let i = 0; i < 10; i++) assert.notEqual((await pedir(ACEITE, { metodo: 'POST', corpo: '{}' })).status, 429, `tentativa ${i + 1}`);
  assert.equal((await pedir(ACEITE, { metodo: 'POST', corpo: '{}' })).status, 429);
  assert.notEqual((await pedir(ACEITE, { metodo: 'POST', corpo: '{}', ip: '200.9.9.9' })).status, 429);
});

test('freio no briefing (5) e na aprovação (10), cada um com a sua conta', async () => {
  const { pedir } = await montar();
  for (let i = 0; i < 5; i++) assert.notEqual((await pedir('/b/abcdefgh12345/respostas', { metodo: 'POST', corpo: '{}' })).status, 429);
  assert.equal((await pedir('/b/abcdefgh12345/respostas', { metodo: 'POST', corpo: '{}' })).status, 429);
  assert.notEqual((await pedir('/a/abcdefgh12345/resposta', { metodo: 'POST', corpo: '{}' })).status, 429, 'a aprovação não herda a conta do briefing');
});

test('o IP não é guardado em claro', async () => {
  const { env, pedir } = await montar();
  await pedir(ACEITE, { metodo: 'POST', corpo: '{}' });
  assert.equal(env.DADOS.linhas.length, 1);
  assert.equal(env.DADOS.linhas[0].ip.includes('200.1.1.1'), false);
});

test('o freio apaga hashes com mais de um dia na próxima resposta', async () => {
  const { env, pedir } = await montar();
  env.DADOS.linhas.push({ ip: 'hash-antigo', tipo: 'aceite', em: Date.now() - 864e5 - 1 });
  await pedir(ACEITE, { metodo: 'POST', corpo: '{}' });
  assert.equal(env.DADOS.linhas.some((linha) => linha.ip === 'hash-antigo'), false);
});

test('POST vindo de outro site é recusado sem gravar; do próprio site passa', async () => {
  const { env, pedir } = await montar();
  env.PROPOSTAS.dados.set('ap:abcdefgh12345', JSON.stringify({ pecas: [{ id: 'd1' }] }));
  const corpo = JSON.stringify({ respostas: { d1: { estado: 'aprovado' } } });
  assert.equal((await pedir('/a/abcdefgh12345/resposta', { metodo: 'POST', corpo, origem: 'https://golpe.exemplo' })).status, 403);
  assert.equal(env.PROPOSTAS.dados.has('ra:abcdefgh12345'), false);
  assert.equal((await pedir('/a/abcdefgh12345/resposta', { metodo: 'POST', corpo, origem: 'https://propostas.teste' })).status, 204);
});

test('cabeçalhos de segurança na página e nos arquivos estáticos', async () => {
  const { pedir } = await montar();
  const r = await pedir('/');
  assert.equal(r.headers.get('x-frame-options'), 'DENY');
  assert.match(r.headers.get('strict-transport-security') || '', /max-age=31536000/);
  assert.match(r.headers.get('permissions-policy') || '', /camera=\(\)/);
  const estaticos = fs.readFileSync(path.join(__dirname, '..', 'site/_headers'), 'utf8');
  for (const c of ['X-Frame-Options: DENY', 'Strict-Transport-Security: max-age=31536000', 'Permissions-Policy:', 'X-Content-Type-Options: nosniff']) assert.ok(estaticos.includes(c), c);
});

test('o código do link tem pelo menos 10 bytes de acaso (57^n ≥ 2^80)', () => {
  const s = publicacao.gerarSlug();
  assert.ok(s.length * Math.log2(57) >= 80, `${s.length} caracteres = ${(s.length * Math.log2(57)).toFixed(1)} bits`);
});
