'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const artes = require('../src/core/calendario-artes');
const projetos = require('../src/core/projetos');
const clientes = require('../src/core/clientes');
const pessoal = require('../src/core/pessoal');
const biel = require('../src/core/biel');

function cenario() {
  const base = {};
  const eu = clientes.criar(base, { nome: 'Alex Nunes', em: '2026-09-01' });
  eu.pessoal = true;
  const ig = projetos.criar(base, { clienteId: eu.id, nome: 'Estúdio Exemplo', tipo: 'social', pessoal: true, em: '2026-10-01T09:00' });
  pessoal.marcarPapel(base, ig.id, 'instagram');
  const a = projetos.adicionar(base, ig.id, { titulo: 'Três erros de marca', prazo: '2026-10-28', formatos: ['carrossel'] });
  const b = projetos.adicionar(base, ig.id, { titulo: 'Logo em três passos', prazo: '2026-10-30', formatos: ['estatico'] });
  return { base, ig, a, b };
}

const origem = (id, extra = {}) => ({ contrato: 'angeloia-origem', versao: 1, demanda: id ? { de: 'app-design', id } : null, formato: 'carrossel', data: '2026-10-28', titulo: 'x', cards: [{ n: 1, arquivo: '01 - Card 1.png' }, { n: 2, arquivo: '02 - Card 2.png' }], ...extra });
const arquivos = [{ id: 'f2', name: '02 - Card 2.png' }, { id: 'f1', name: '01 - Card 1.png' }, { id: 'fo', name: 'origem.json' }];

test('casa pelo id do origem.json, com as artes na ordem dos cards', () => {
  const { base, ig, a } = cenario();
  const r = artes.receber(base, { pastas: [{ id: 'P1', name: '2026-10-28 Título qualquer', arquivos, origem: origem(`design-${ig.id}-${a.id}`) }] });
  assert.deepStrictEqual(r.novas, ['P1']);
  const [s] = artes.sugestoes(base);
  assert.deepStrictEqual([s.pastaId, s.demandaId, s.via, s.formato], ['P1', a.id, 'origem', 'carrossel']);
  assert.deepStrictEqual(s.arquivos.map((x) => x.nome), ['01 - Card 1.png', '02 - Card 2.png'], 'a ordem é a dos cards, sem o origem.json');
});

test('sem origem.json (ou versão que não conhece), casa por data + título; sem par, fica para ele escolher', () => {
  const { base, b } = cenario();
  artes.receber(base, { pastas: [
    { id: 'P2', name: '2026-10-30 Logo em tres passos', arquivos: [{ id: 'g1', name: 'Logo em tres passos.png' }], origem: null },
    { id: 'P3', name: '2026-10-30 Logo em três passos', arquivos: [{ id: 'g2', name: 'a.png' }], origem: { contrato: 'angeloia-origem', versao: 2, demanda: { id: 'design-zz-d9' } } },
    { id: 'P4', name: '2026-11-02 Ninguém pediu', arquivos: [{ id: 'g3', name: 'b.png' }], origem: origem(null) },
  ] });
  const por = Object.fromEntries(artes.sugestoes(base).map((s) => [s.pastaId, s]));
  assert.deepStrictEqual([por.P2.demandaId, por.P2.via], [b.id, 'data-titulo'], 'sem acento também casa');
  assert.deepStrictEqual([por.P3.demandaId, por.P3.via], [b.id, 'data-titulo'], 'versão 2: cai na data + título');
  assert.deepStrictEqual([por.P4.demandaId, por.P4.via], [null, null], 'peça feita à mão: ele escolhe');
});

test('lê a arte que o Biel grava, com o contrato dele ("angeloia-origem") e com o nome novo ("biel-origem")', () => {
  const doBiel = require('./fixtures/origem-do-biel.json');
  for (const contrato of [doBiel.contrato, 'biel-origem']) {
    const base = {};
    const eu = clientes.criar(base, { nome: 'Alex Nunes', em: '2026-08-01', pessoal: true });
    // o projeto que o botão "Criar meu Instagram" cria: o id dele tem hífen
    const { projeto } = pessoal.projetoFixo(base, 'instagram', { criar: true, em: '2026-08-01T09:00' });
    projetos.adicionar(base, projeto.id, { titulo: 'Outro post' });
    const d = projetos.adicionar(base, projeto.id, { titulo: 'O título mudou depois', prazo: '2026-08-20', formatos: ['carrossel'] });
    assert.match(projeto.id, /^pj-instagram-/);
    biel.definirEspaco(base, eu.id, null, 'estudio');
    const { id } = biel.montar(base, projeto, d);
    artes.receber(base, { pastas: [{
      id: 'P1',
      name: `${doBiel.data} ${doBiel.titulo}`,
      arquivos: doBiel.cards.map((c, i) => ({ id: `f${i}`, name: c.arquivo })).reverse(),
      origem: { ...doBiel, contrato, demanda: { ...doBiel.demanda, id } },
    }] });
    const [s] = artes.sugestoes(base);
    assert.deepStrictEqual([s.demandaId, s.via, s.arquivos.map((x) => x.nome)], [d.id, 'origem', ['01 - Card 1.png', '02 - Card 2.png']], contrato);
  }
});

test('juntar põe as artes na peça e tira a sugestão; dispensada não volta; ler de novo não duplica', () => {
  const { base, ig, a } = cenario();
  const leitura = { pastas: [{ id: 'P1', name: '2026-10-28 x', arquivos, origem: origem(`design-${ig.id}-${a.id}`) }, { id: 'P9', name: '2026-11-01 y', arquivos: [{ id: 'h', name: 'y.png' }], origem: null }] };
  artes.receber(base, leitura);
  artes.juntar(base, 'P1', null, { em: '2026-10-24T16:00' });
  assert.deepStrictEqual(a.artes.arquivos.map((x) => x.id), ['f1', 'f2']);
  assert.strictEqual(a.artes.pastaId, 'P1');
  artes.dispensar(base, 'P9');
  const de2 = artes.receber(base, leitura);
  assert.deepStrictEqual([de2.novas, artes.sugestoes(base).length], [[], 0], 'juntada e dispensada não voltam');
  assert.throws(() => artes.juntar(base, 'P9'), /não há sugestão/);
});

test('juntar sem par pede a peça, e só aceita peça do projeto Instagram', () => {
  const { base, b } = cenario();
  artes.receber(base, { pastas: [{ id: 'P4', name: '2026-11-02 Ninguém pediu', arquivos: [{ id: 'g3', name: 'b.png' }], origem: null }] });
  assert.throws(() => artes.juntar(base, 'P4'), /diga a peça/);
  artes.juntar(base, 'P4', b.id);
  assert.deepStrictEqual(b.artes.arquivos.map((x) => x.nome), ['b.png']);
});

test('a pasta: o link vira id; sem pasta, buscar diz como ligar', async () => {
  const { base } = cenario();
  artes.definirPasta(base, 'https://drive.google.com/drive/folders/1AbC_dEf-123?usp=sharing');
  assert.strictEqual(base.config.calendario.postsPasta.id, '1AbC_dEf-123');
  assert.throws(() => artes.definirPasta(base, 'https://exemplo.example'), /link de pasta/);
  await assert.rejects(artes.ler({}, { diretorioDados: '/nao/existe' }), /calendario posts-pasta/);
});

test('a "Posts" nasce dentro de "2. Criativos" da marca, e a instrução leva o link de "2. Criativos"', async (t) => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const google = require('../src/core/google');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'design-posts-'));
  fs.writeFileSync(google.arquivo(dir), JSON.stringify({ clientId: 'x', clientSecret: 'y', refreshToken: 'r', accessToken: 'tok', expiraEm: Date.now() + 3600000, escopo: 'https://www.googleapis.com/auth/drive.file' }), { mode: 0o600 });
  const { base, ig } = cenario();
  const eu = base.clientes[0];
  eu.marcas = [{ id: 'm1', nome: 'Estúdio Exemplo', drive: { pastaId: 'MARCA', url: 'u', areas: { '2. Criativos': { id: 'CRI', url: 'u2', filhas: {} } } } }];
  ig.marcaId = 'm1';
  const criadas = [];
  t.mock.method(globalThis, 'fetch', async (url, opcoes = {}) => {
    if ((opcoes.method || 'GET') === 'GET') return { ok: true, status: 200, json: async () => ({ files: [] }) };
    const corpo = JSON.parse(opcoes.body);
    criadas.push([corpo.name, corpo.parents[0]]);
    return { ok: true, status: 200, json: async () => ({ id: 'POSTS', name: corpo.name }) };
  });
  try {
    const cfg = await artes.criarPasta(base, { diretorioDados: dir });
    assert.deepStrictEqual(criadas, [['Posts', 'CRI']], 'ao lado do Conteúdo Feed, sem árvore nova');
    assert.strictEqual(cfg.postsPasta.id, 'POSTS');
    assert.match(artes.instrucaoDoEspaco(cfg), /Editar espaços.*Link da pasta do Drive.*folders\/CRI/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
