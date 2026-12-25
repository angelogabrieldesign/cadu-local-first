'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');

process.env.DESIGN_HOJE = '2026-09-17';

const store = require('../src/core/store/base');
const propostas = require('../src/core/propostas');
const nuvemModulo = require('../src/core/nuvem');
const { MARCA } = require('../src/core/marca');

function wranglerFalso(respostas = {}) {
  const chamadas = [];
  const rodar = async (args) => {
    const chave = args.slice(0, 3).join(' ');
    const i = args.indexOf('--path');
    chamadas.push({ args, payload: i >= 0 ? JSON.parse(fs.readFileSync(args[i + 1], 'utf8')) : null, arquivo: i >= 0 ? args[i + 1] : null });
    const r = respostas[chave];
    if (r instanceof Error) throw r;
    return typeof r === 'function' ? r(args) : r ?? '';
  };
  return { rodar, chamadas };
}

function baseComProposta() {
  const base = store.baseVazia();
  const p = propostas.criar(base, { cliente: 'Helena Exemplo', empresa: 'Lume', marcados: [{ id: 'logo' }, { id: 'completa' }], validadeDias: 4 });
  return { base, p };
}

test('conta de domínio bloqueado é recusada antes de qualquer envio', async () => {
  const { p } = baseComProposta();
  const w = wranglerFalso({ whoami: 'You are logged in with an OAuth Token, associated with the email alex@agencia.example.' });
  const nuvem = nuvemModulo.criar({ rodar: w.rodar, marca: MARCA });
  await assert.rejects(nuvem.exigirContaPessoal(), /conta de agencia\.example/);
  assert.strictEqual(p.publicacao, null);
  await assert.rejects(nuvemModulo.criar({ rodar: wranglerFalso({ whoami: 'You are not authenticated.' }).rodar, marca: MARCA }).exigirContaPessoal(), /não está logado/);
});

test('publicar grava no KV com expiração no fim da validade e apaga o arquivo com os dados do cliente', async () => {
  const { p } = baseComProposta();
  const w = wranglerFalso();
  const nuvem = nuvemModulo.criar({ rodar: w.rodar, marca: MARCA });
  const pub = await nuvem.subirNoKv(p);

  const put = w.chamadas[0];
  assert.deepStrictEqual(put.args.slice(0, 6), ['kv', 'key', 'put', '--binding', 'PROPOSTAS', '--remote']);
  assert.strictEqual(put.args[put.args.indexOf('--expiration') + 1], String(Date.UTC(2026, 8, 22, 3) / 1000));
  assert.strictEqual(put.payload.cliente.nome, 'Helena Exemplo');
  assert.strictEqual(fs.existsSync(put.arquivo), false, 'o payload não fica no /tmp');
  assert.match(pub.url, /^https:\/\/propostas\.estudio\.example\/p\/[A-Za-z0-9]{14}$/);

  await nuvem.subirNoKv(p);
  assert.strictEqual(w.chamadas[1].args[w.chamadas[1].args.length - 3], pub.slug);
});

test('wrangler que falha no envio não marca a proposta como publicada', async () => {
  const { p } = baseComProposta();
  const nuvem = nuvemModulo.criar({ rodar: wranglerFalso({ 'kv key put': new Error('rede caiu') }).rodar, marca: MARCA });
  await assert.rejects(nuvem.subirNoKv(p), /rede caiu/);
  assert.strictEqual(p.publicacao, null);
});

test('sincronizar traz visitas e aceites; chave inexistente é "ninguém abriu", não erro', async () => {
  const { base, p } = baseComProposta();
  p.publicacao = { slug: 'abc123abc123', url: 'x', retiradaEm: null };
  const w = wranglerFalso({
    'kv key get': (args) => {
      const chave = args[args.length - 1];
      if (chave === 'v:abc123abc123') return JSON.stringify({ total: 3, celular: 2, ultima: '2026-09-17T12:00:00Z' });
      // Como o wrangler real devolve: a mensagem curta não diz "not found", a saída inteira diz.
      const erro = new Error('o wrangler falhou (kv key get): Logs were written to wrangler.log');
      erro.saida = 'Failed to fetch .../values/a%3Aabc123abc123 - 404: Not Found';
      throw erro;
    },
  });
  const feitas = await nuvemModulo.criar({ rodar: w.rodar, marca: MARCA }).sincronizar(base);
  assert.strictEqual(feitas.length, 1);
  assert.strictEqual(p.acompanhamento.visitas.total, 3);
  assert.deepStrictEqual(p.acompanhamento.aceites, []);
});

test('retirar apaga a chave e marca a data; proposta fora do ar não chama o wrangler', async () => {
  const { p } = baseComProposta();
  const w = wranglerFalso();
  const nuvem = nuvemModulo.criar({ rodar: w.rodar, marca: MARCA });
  assert.strictEqual(await nuvem.tirarDoKv(p), false);
  assert.strictEqual(w.chamadas.length, 0);
  p.publicacao = { slug: 'abc123abc123', url: 'x', retiradaEm: null };
  assert.strictEqual(await nuvem.tirarDoKv(p), true);
  assert.deepStrictEqual(w.chamadas[0].args, ['kv', 'key', 'delete', '--binding', 'PROPOSTAS', '--remote', 'abc123abc123']);
  assert.ok(p.publicacao.retiradaEm);
});

test('o wrangler de fora do iCloud vence o do projeto; DESIGN_WRANGLER vence os dois', () => {
  const raiz = '/projeto';
  const fora = '/dados/ferramentas/node_modules/wrangler/wrangler-dist/cli.js';
  const doProjeto = '/projeto/node_modules/wrangler/wrangler-dist/cli.js';
  assert.strictEqual(nuvemModulo.acharWrangler(raiz, { bin: '', ferramentas: '/dados/ferramentas', existe: (f) => f === fora }), fora);
  assert.strictEqual(nuvemModulo.acharWrangler(raiz, { bin: '', ferramentas: '/dados/ferramentas', existe: () => false }), doProjeto);
  assert.strictEqual(nuvemModulo.acharWrangler(raiz, { bin: '/outro/cli.js', ferramentas: '/dados/ferramentas', existe: () => true }), '/outro/cli.js');
  // A pasta das ferramentas é a da máquina, mesmo com a base de teste apontada.
  const antes = process.env.DESIGN_DIR_DADOS;
  process.env.DESIGN_DIR_DADOS = '/tmp/base-de-teste';
  try {
    assert.ok(!nuvemModulo.pastaFerramentas().startsWith('/tmp/base-de-teste'));
    assert.strictEqual(process.env.DESIGN_DIR_DADOS, '/tmp/base-de-teste', 'a variável volta como estava');
  } finally {
    if (antes === undefined) delete process.env.DESIGN_DIR_DADOS;
    else process.env.DESIGN_DIR_DADOS = antes;
  }
});
