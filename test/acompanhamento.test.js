'use strict';

/**
 *  - **o aceite gravado é o mesmo da mensagem do WhatsApp** — montado pelo mesmo código.
 *  - **nada do navegador é confiável**: índice fora da proposta é recusado.
 *  - **sem dado pessoal**: só hora e tipo de aparelho.
 *  - **o Worker grava de verdade**: testado com um KV falso, sem Cloudflare.
 */

const { test } = require('node:test');
const assert = require('node:assert');
const servicos = require('../src/core/servicos');
const propostas = require('../src/core/propostas');
const pagina = require('../src/core/pagina');
const publicacao = require('../src/core/publicacao');
const acompanhamento = require('../src/core/acompanhamento');
const { MARCA } = require('../src/core/marca');

function proposta() {
  const base = {};
  servicos.criar(base, { nome: 'Cartão de Visita', preco: 150, prazoDias: 3, categoria: 'Material gráfico' });
  servicos.criar(base, { nome: 'Banner', preco: 150, prazoDias: 3, categoria: 'Material gráfico' });
  return propostas.criar(base, {
    cliente: 'Igor',
    marcados: [{ id: 'logo' }, { id: 'completa' }],
    extras: [{ nome: 'Cartão extra', valor: 100 }],
    outros: ['Material gráfico'],
    em: '2026-09-16',
  });
}

test('abertura: soma, guarda primeira e última, e separa celular de computador', () => {
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)';
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';
  let r = acompanhamento.registrarVisita(null, { agora: '2026-09-17T12:00:00.000Z', userAgent: iphone });
  r = acompanhamento.registrarVisita(r, { agora: '2026-09-17T15:00:00.000Z', userAgent: mac });
  assert.deepStrictEqual(r, { total: 2, primeira: '2026-09-17T12:00:00.000Z', ultima: '2026-09-17T15:00:00.000Z', celular: 1, computador: 1 });
  assert.ok(!JSON.stringify(r).includes('iPhone'), 'não guarda o navegador');
});

test('aceite gravado = mensagem do WhatsApp, e conta igual ao app', () => {
  const p = proposta();
  const corpo = { opcao: 1, adicionais: [0, 1], subescolhas: { 1: [1] } };
  const r = acompanhamento.montarRegistroAceite(p, { marca: MARCA, corpo, agora: '2026-09-17T12:00:00.000Z' });
  const whats = pagina.montarAceite(pagina.dadosDoAceite(p, MARCA), 1, [0, 1], { 1: [1] });
  assert.strictEqual(r.texto, whats.texto);
  assert.strictEqual(r.opcao, 'Identidade Completa');
  assert.deepStrictEqual(r.adicionais, ['Cartão extra']);
  assert.deepStrictEqual(r.pedidos, ['Material gráfico (Banner)']);
  const app = propostas.totalDaEscolha(p, 1, [0, 1]);
  assert.deepStrictEqual([r.unico, r.mensal], [app.unico, app.mensal]);
});

test('aceite recusa o que não bate com a proposta', () => {
  const p = proposta();
  const tenta = (corpo) => () => acompanhamento.montarRegistroAceite(p, { marca: MARCA, corpo, agora: 'x' });
  assert.throws(tenta({ opcao: 2 }), /opção inválida/);
  assert.throws(tenta({ opcao: -1 }), /opção inválida/);
  assert.throws(tenta({ opcao: '1' }), /opção inválida/);
  assert.throws(tenta({ opcao: 0, adicionais: [9] }), /adicionais inválidos/);
  assert.throws(tenta({ opcao: 0, adicionais: [1], subescolhas: { 1: [7] } }), /sub-opções inválidas/);
  assert.throws(tenta(null), /opção inválida/);
  assert.doesNotThrow(tenta({ opcao: 0 }));
});

test('registros duram 60 dias além da validade; a proposta, até o fim do último dia', () => {
  assert.strictEqual(new Date(acompanhamento.expiracao('2026-09-18') * 1000).toISOString(), '2026-09-19T03:00:00.000Z');
  assert.strictEqual(acompanhamento.expiracaoRegistros('2026-09-18') - acompanhamento.expiracao('2026-09-18'), 60 * 86400);
  assert.strictEqual(publicacao.expiracao, acompanhamento.expiracao, 'uma conta só');
});

test('página do site manda o aceite antes do WhatsApp; a prévia não', () => {
  const p = proposta();
  const site = pagina.html(p, { hoje: '2026-09-16', marca: MARCA, aceiteUrl: '/p/abc12345/aceite' });
  assert.ok(site.includes('var aceiteUrl = "/p/abc12345/aceite";'));
  assert.ok(site.includes('navigator.sendBeacon(aceiteUrl'));
  assert.ok(pagina.html(p, { hoje: '2026-09-16', marca: MARCA }).includes('var aceiteUrl = null;'));
});

// ── o Worker, com um KV falso ──

function kvFalso(inicial = {}) {
  const dados = new Map(Object.entries(inicial));
  const expira = new Map();
  return {
    dados,
    expira,
    async get(k, tipo) { const v = dados.get(k); return v === undefined ? null : tipo === 'json' ? JSON.parse(v) : v; },
    async put(k, v, opcoes = {}) { dados.set(k, v); expira.set(k, opcoes.expiration); },
  };
}

async function worker() {
  return (await import('../worker/index.mjs')).default;
}

function ambiente(p) {
  const kv = kvFalso({ abc12345: JSON.stringify(publicacao.payload(p)) });
  const pendentes = [];
  return { env: { PROPOSTAS: kv }, ctx: { waitUntil: (pr) => pendentes.push(pr) }, kv, esperar: () => Promise.all(pendentes) };
}

function propostaNoPrazo() {
  const p = proposta();
  // Validade longe o bastante para o teste não vencer: o Worker confere contra o relógio real.
  p.validaAte = '2099-12-31';
  return p;
}

test('Worker: abrir a proposta conta a visita; com ?eu não conta', async (t) => {
  const w = await worker();
  const { env, ctx, kv, esperar } = ambiente(propostaNoPrazo());
  const r = await w.fetch(new Request('https://x/p/abc12345', { headers: { 'user-agent': 'iPhone' } }), env, ctx);
  assert.strictEqual(r.status, 200);
  await esperar();
  assert.strictEqual(JSON.parse(kv.dados.get('v:abc12345')).celular, 1);
  assert.strictEqual(kv.expira.get('v:abc12345'), acompanhamento.expiracaoRegistros('2099-12-31'));
  await w.fetch(new Request('https://x/p/abc12345?eu'), env, ctx);
  await esperar();
  assert.strictEqual(JSON.parse(kv.dados.get('v:abc12345')).total, 1, '?eu não conta');
  assert.ok((await r.text()).includes('var aceiteUrl = "/p/abc12345/aceite";'));
});

test('Worker: aceite válido é gravado; inválido, grande ou de proposta inexistente, não', async () => {
  const w = await worker();
  const { env, ctx, kv } = ambiente(propostaNoPrazo());
  const post = (corpo, slug = 'abc12345') => w.fetch(new Request(`https://x/p/${slug}/aceite`, { method: 'POST', body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo) }), env, ctx);
  assert.strictEqual((await post({ opcao: 0, adicionais: [1], subescolhas: { 1: [0] } })).status, 204);
  assert.strictEqual((await post({ opcao: 1 })).status, 204);
  const lista = JSON.parse(kv.dados.get('a:abc12345'));
  assert.deepStrictEqual(lista.map((a) => a.opcao), ['Logo Essencial', 'Identidade Completa'], 'guarda a sequência; a última vale');
  assert.deepStrictEqual(lista[0].pedidos, ['Material gráfico (Cartão de Visita)']);
  assert.strictEqual((await post({ opcao: 7 })).status, 422);
  assert.strictEqual((await post('não é json')).status, 400);
  assert.strictEqual((await post('x'.repeat(5000))).status, 413);
  assert.strictEqual((await post({ opcao: 0 }, 'naoexiste9')).status, 410);
  assert.strictEqual((await w.fetch(new Request('https://x/p/abc12345/aceite'), env, ctx)).status, 405);
  for (let i = 0; i < 6; i++) await post({ opcao: 0 });
  assert.strictEqual(JSON.parse(kv.dados.get('a:abc12345')).length, 5, 'só os últimos 5');
});

test('Worker: proposta vencida não abre nem aceita', async () => {
  const w = await worker();
  const p = proposta();
  p.validaAte = '2020-01-01';
  const { env, ctx, kv } = ambiente(p);
  assert.strictEqual((await w.fetch(new Request('https://x/p/abc12345'), env, ctx)).status, 410);
  assert.strictEqual((await w.fetch(new Request('https://x/p/abc12345/aceite', { method: 'POST', body: '{"opcao":0}' }), env, ctx)).status, 410);
  assert.ok(!kv.dados.has('a:abc12345') && !kv.dados.has('v:abc12345'));
});

test('Worker: corpo grande demais é recusado antes de ser lido, e o tamanho é em bytes', async () => {
  const p = propostaNoPrazo();
  const { env, ctx, kv } = ambiente(p);
  const w = await worker();
  let leituras = 0;
  const original = kv.get.bind(kv);
  kv.get = (...a) => { leituras++; return original(...a); };

  // Tamanho declarado no cabeçalho: nem chega a ler o corpo nem a proposta.
  const declarado = await w.fetch(new Request('https://x/p/abc12345/aceite', { method: 'POST', body: '{"opcao":0}', headers: { 'content-length': '999999' } }), env, ctx);
  assert.strictEqual(declarado.status, 413);
  assert.strictEqual(leituras, 0, 'nem leu a proposta');

  // Sem declarar: 2100 acentos = 4200 bytes, mas só 2100 caracteres — o corte é em bytes.
  const acentos = `{"opcao":0,"x":"${'é'.repeat(2100)}"}`;
  assert.ok(acentos.length < 4096 && new TextEncoder().encode(acentos).length > 4096);
  assert.strictEqual((await w.fetch(new Request('https://x/p/abc12345/aceite', { method: 'POST', body: acentos }), env, ctx)).status, 413);
});

test('Worker: a página do cliente sai sem cache, sem indexação e com CSP fechada', async () => {
  const p = propostaNoPrazo();
  const { env, ctx } = ambiente(p);
  const w = await worker();
  const r = await w.fetch(new Request('https://x/p/abc12345'), env, ctx);
  assert.strictEqual(r.headers.get('cache-control'), 'no-store');
  assert.match(r.headers.get('x-robots-tag'), /noindex/);
  assert.strictEqual(r.headers.get('referrer-policy'), 'no-referrer');
  assert.match(r.headers.get('content-security-policy'), /default-src 'self'/);
  assert.strictEqual((await w.fetch(new Request('https://x/qualquer-outra'), env, ctx)).status, 404);
  assert.strictEqual((await w.fetch(new Request('https://x/p/nao-existe-aqui'), env, ctx)).status, 404);
});
