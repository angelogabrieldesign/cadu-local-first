'use strict';

const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'nuvem-api-'));
process.on('exit', () => fs.rmSync(TMP, { recursive: true, force: true }));
process.env.DESIGN_DIR_DADOS = TMP;

const sincronia = require('../src/core/sincronia');
const nuvemModulo = require('../src/core/nuvem');
const marca = require('../src/core/marca');

const CHAVE = 'n'.repeat(43);
const kv = new Map();
const expira = new Map();
const env = {
  SYNC_TOKEN: sincronia.tokenDeAcesso(CHAVE),
  PROPOSTAS: {
    async get(k, t) { const v = kv.get(k); return v === undefined ? null : t === 'json' ? JSON.parse(v) : v; },
    async put(k, v, o = {}) { kv.set(k, v); expira.set(k, o.expiration); },
    async delete(k) { kv.delete(k); },
  },
  ARQUIVOS: { async get() { return null; }, async list() { return { objects: [], truncated: false }; }, async put() {}, async delete() {} },
};
let nuvem;
before(async () => {
  const w = (await import('../worker/index.mjs')).default;
  global.fetch = async (url, init = {}) => w.fetch(new Request(url, { ...init, duplex: 'half' }), env, { waitUntil() {} });
  sincronia.configurar({ chave: CHAVE, servidor: 'https://propostas.teste' });
  nuvem = nuvemModulo.criar({ rodar: nuvemModulo.rodarPelaApi({ pastaDoSite: path.join(TMP, 'site') }), marca: marca.MARCA });
});

test('briefing no ar pela API: mesma chave, mesma expiração, e o conteúdo inteiro', async () => {
  const b = {};
  await nuvem.subirBriefing(b, { payload: { perguntas: ['Qual o público?'] }, expiracao: 1900000000, slug: 'brf12345' });
  assert.deepEqual(JSON.parse(kv.get('brf12345')), { perguntas: ['Qual o público?'] });
  assert.equal(expira.get('brf12345'), 1900000000);
  assert.match(b.publicacao.url, /\/b\/brf12345$/);
});

test('resposta que ainda não veio é null (não erro); a que veio é lida', async () => {
  assert.equal(await nuvem.lerRespostas('brf12345'), null);
  kv.set('r:brf12345', JSON.stringify({ publico: 'mulheres 30+' }));
  assert.deepEqual(await nuvem.lerRespostas('brf12345'), { publico: 'mulheres 30+' });
});

test('a trava de conta passa (o Worker é o pessoal por construção) e comando desconhecido é erro', async () => {
  await nuvem.exigirContaPessoal();
  await assert.rejects(nuvemModulo.rodarPelaApi()(['d1', 'execute']), /não conhece/);
});
