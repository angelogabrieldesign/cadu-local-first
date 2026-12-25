'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const angeloia = require('../src/core/angeloia');
const projetos = require('../src/core/projetos');
const clientes = require('../src/core/clientes');
const google = require('../src/core/google');

const VALIDADOR = path.join(os.homedir(), 'Projetos/gerador-de-artes/src/core/demandas-do-design.js');

function cenario() {
  const base = {};
  const eu = clientes.criar(base, { nome: 'Alex Nunes', empresa: 'Estúdio Exemplo', em: '2026-09-01' });
  eu.marcas = [{ id: 'm1', nome: 'Estúdio Exemplo' }, { id: 'm2', nome: 'oficina3d' }];
  const agencia = clientes.criar(base, { nome: 'Otávio Reis', empresa: 'Agência Exemplo', em: '2026-09-01' });
  const pj = projetos.criar(base, { clienteId: eu.id, marcaId: 'm2', nome: 'oficina3d', tipo: 'social', em: '2026-10-01T09:00' });
  const daAgencia = projetos.criar(base, { clienteId: agencia.id, nome: 'Agência', tipo: 'social', em: '2026-10-01T09:00' });
  projetos.adicionar(base, daAgencia.id, { titulo: 'post da Agência', formatos: ['estatico'] });
  angeloia.definirEspaco(base, eu.id, 'm2', 'oficina3d');
  return { base, eu, pj };
}

test('lerCards: um card por marcador, na ordem, com foto e "só texto"', () => {
  const cards = angeloia.lerCards('Card 2: Parede fina demais\nCard 1: Três erros de modelagem https://drive.google.com/file/d/abc123/view\nCard 3 (só texto): Salve para depois');
  assert.deepStrictEqual(cards, [
    { texto: 'Três erros de modelagem', foto: 'https://drive.google.com/file/d/abc123/view' },
    { texto: 'Parede fina demais' },
    { texto: 'Salve para depois', soTexto: true },
  ]);
  assert.deepStrictEqual(angeloia.lerCards('sem marcador'), [{ texto: 'sem marcador' }]);
});

test('montar: tipo pelo formato, status pela etapa, links da descrição — e passa no validador do AngeloIA', (t) => {
  const { base, pj } = cenario();
  const car = projetos.adicionar(base, pj.id, { titulo: '3 erros', prazo: '2026-10-28', formatos: ['carrossel', 'storys'], textoArte: 'Card 1: Três erros\nCard 2: Parede fina', descricao: 'ver https://makerworld.com/x' });
  const capa = projetos.adicionar(base, pj.id, { titulo: 'Carimbo com IA', formatos: ['capa-reels'], textoArte: 'CARIMBO 3D COM IA' });
  const solto = projetos.adicionar(base, pj.id, { titulo: 'ideia sem formato' });
  projetos.editarDemanda(base, pj.id, capa.id, {});
  capa.etapa = 'pronto';

  const j = angeloia.montar(base, pj, car, { em: '2026-10-24T12:00:00.000Z' });
  assert.strictEqual(j.id, `design-${pj.id}-${car.id}`);
  assert.deepStrictEqual([j.cliente, j.clienteNome, j.tipo, j.data, j.status], ['oficina3d', 'Oficina 3D', 'carrossel', '2026-10-28', 'a fazer']);
  assert.deepStrictEqual(j.cards, [{ texto: 'Três erros' }, { texto: 'Parede fina' }]);
  assert.deepStrictEqual(j.links, [{ url: 'https://makerworld.com/x', papel: 'referencia' }]);

  const k = angeloia.montar(base, pj, capa);
  assert.deepStrictEqual([k.tipo, k.texto, k.status], ['capa', 'CARIMBO 3D COM IA', 'feita']);
  assert.strictEqual(angeloia.montar(base, pj, solto), null, 'sem formato de post, não é demanda de arte');

  if (!fs.existsSync(VALIDADOR)) return t.skip('o AngeloIA não está nesta máquina');
  const { validar } = require(VALIDADOR);
  for (const x of [j, k]) assert.doesNotThrow(() => validar(JSON.parse(JSON.stringify(x))));
});

test('só a marca com espaço publica — a Agência fica de fora', () => {
  const { base, pj } = cenario();
  projetos.adicionar(base, pj.id, { titulo: 'post', formatos: ['estatico'] });
  const quero = angeloia.desejados(base);
  assert.deepStrictEqual([...quero.keys()], ['oficina3d']);
  assert.strictEqual(quero.get('oficina3d').size, 1);
});

test('o espaço precisa do formato de slug; vazio desliga', () => {
  const { base, eu } = cenario();
  assert.throws(() => angeloia.definirEspaco(base, eu.id, 'm1', 'Alex Nunes!'), /inválido/);
  angeloia.definirEspaco(base, eu.id, 'm2', '');
  assert.strictEqual(eu.marcas[1].angeloia, undefined);
});

/** Um Drive de mentira com pastas, arquivos por nome, gravações e lixeira anotadas. */
function driveFalso(t) {
  const arquivos = new Map(); // nome → { id, nome, conteudo }
  const ops = [];
  let n = 0;
  t.mock.method(globalThis, 'fetch', async (url, opcoes = {}) => {
    const u = String(url);
    const metodo = opcoes.method || 'GET';
    const ok = (corpo) => ({ ok: true, status: 200, json: async () => corpo });
    if (u.includes('/upload/')) {
      const texto = opcoes.body.toString();
      const nome = /"name":"([^"]+)"/.exec(texto)[1];
      const conteudo = texto.split('\r\n\r\n')[2].split('\r\n--')[0];
      const id = metodo === 'PATCH' ? decodeURIComponent(/files\/([^?]+)/.exec(u)[1]) : `f${++n}`;
      arquivos.set(nome, { id, name: nome, conteudo });
      ops.push([metodo === 'PATCH' ? 'troca' : 'cria', nome]);
      return ok({ id, name: nome });
    }
    if (metodo === 'PATCH') {
      const id = decodeURIComponent(/files\/([^?]+)/.exec(u)[1]);
      for (const [nome, f] of arquivos) if (f.id === id) { arquivos.delete(nome); ops.push(['lixeira', nome]); }
      return ok({ id });
    }
    if (metodo === 'GET') {
      const q = new URL(u).searchParams.get('q') || '';
      if (q.includes('mimeType')) return ok({ files: [] });
      return ok({ files: [...arquivos.values()].map((f) => ({ id: f.id, name: f.name })) });
    }
    return ok({ id: `pasta${++n}`, name: JSON.parse(opcoes.body).name });
  });
  return { arquivos, ops };
}

function conectado() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'design-angeloia-'));
  fs.writeFileSync(google.arquivo(dir), JSON.stringify({ clientId: 'x', clientSecret: 'y', refreshToken: 'r', accessToken: 'tok', expiraEm: Date.now() + 3600000, escopo: 'https://www.googleapis.com/auth/drive.file' }), { mode: 0o600 });
  return dir;
}

test('publicar: grava, não regrava o igual, troca o mudado, tira o apagado e não toca no que não é daqui', async (t) => {
  const dir = conectado();
  const { base, pj } = cenario();
  const a = projetos.adicionar(base, pj.id, { titulo: 'A', formatos: ['estatico'], textoArte: 'texto A' });
  const b = projetos.adicionar(base, pj.id, { titulo: 'B', formatos: ['carrossel'], textoArte: 'Card 1: um' });
  const { arquivos, ops } = driveFalso(t);
  arquivos.set('anotacao.json', { id: 'dele', name: 'anotacao.json', conteudo: '{}' });
  try {
    const r1 = await angeloia.publicar(base, { diretorioDados: dir });
    assert.deepStrictEqual(r1.erros, []);
    assert.strictEqual(r1.gravados.length, 2);
    assert.ok(base.config.angeloia.pastas['oficina3d'].url, 'o link da pasta fica guardado para ele colar no AngeloIA');
    const gravado = JSON.parse(arquivos.get(`design-${pj.id}-${a.id}.json`).conteudo);
    assert.strictEqual(gravado.texto, 'texto A');

    const r2 = await angeloia.publicar(base, { diretorioDados: dir });
    assert.deepStrictEqual([r2.gravados.length, r2.iguais], [0, 2], 'nada mudou, nada sobe — nem a hora');

    a.etapa = 'pronto';
    projetos.apagarDemanda(base, pj.id, b.id);
    ops.length = 0;
    const r3 = await angeloia.publicar(base, { diretorioDados: dir });
    assert.deepStrictEqual(ops, [['troca', `design-${pj.id}-${a.id}.json`], ['lixeira', `design-${pj.id}-${b.id}.json`]]);
    assert.strictEqual(JSON.parse(arquivos.get(`design-${pj.id}-${a.id}.json`).conteudo).status, 'feita');
    assert.ok(arquivos.has('anotacao.json'), 'arquivo que não é daqui fica');
    assert.deepStrictEqual(r3.tirados, [`design-${pj.id}-${b.id}.json`]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('sem Google com escrita, publicar não faz nada e diz por quê', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'design-angeloia-sem-'));
  const { base, pj } = cenario();
  projetos.adicionar(base, pj.id, { titulo: 'A', formatos: ['estatico'] });
  try {
    const r = await angeloia.publicar(base, { diretorioDados: dir });
    assert.match(r.pulado, /sem conta do Google/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
