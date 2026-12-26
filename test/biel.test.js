'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const biel = require('../src/core/biel');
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
  biel.definirEspaco(base, eu.id, 'm2', 'oficina3d');
  return { base, eu, pj };
}

test('lerCards: um card por marcador, na ordem, com foto e "só texto"', () => {
  const cards = biel.lerCards('Card 2: Parede fina demais\nCard 1: Três erros de modelagem https://drive.google.com/file/d/abc123/view\nCard 3 (só texto): Salve para depois');
  assert.deepStrictEqual(cards, [
    { texto: 'Três erros de modelagem', foto: 'https://drive.google.com/file/d/abc123/view' },
    { texto: 'Parede fina demais' },
    { texto: 'Salve para depois', soTexto: true },
  ]);
  assert.deepStrictEqual(biel.lerCards('sem marcador'), [{ texto: 'sem marcador' }]);
});

test('montar: tipo pelo formato, status pela etapa, links da descrição — e passa no validador do Biel', (t) => {
  const { base, pj } = cenario();
  const car = projetos.adicionar(base, pj.id, { titulo: '3 erros', prazo: '2026-10-28', formatos: ['carrossel', 'storys'], textoArte: 'Card 1: Três erros\nCard 2: Parede fina', descricao: 'ver https://modelos.example/x' });
  const capa = projetos.adicionar(base, pj.id, { titulo: 'Carimbo com IA', formatos: ['capa-reels'], textoArte: 'CARIMBO 3D COM IA' });
  const solto = projetos.adicionar(base, pj.id, { titulo: 'ideia sem formato' });
  projetos.editarDemanda(base, pj.id, capa.id, {});
  capa.etapa = 'pronto';

  const j = biel.montar(base, pj, car, { em: '2026-10-24T12:00:00.000Z' });
  assert.deepStrictEqual([j.contrato, j.versao], ['biel-demanda', 1]);
  assert.strictEqual(j.id, `design-${pj.id}-${car.id}`);
  assert.deepStrictEqual([j.cliente, j.clienteNome, j.tipo, j.data, j.status], ['oficina3d', 'Oficina 3D', 'carrossel', '2026-10-28', 'a fazer']);
  assert.deepStrictEqual(j.cards, [{ texto: 'Três erros' }, { texto: 'Parede fina' }]);
  assert.deepStrictEqual(j.links, [{ url: 'https://modelos.example/x', papel: 'referencia' }]);

  const k = biel.montar(base, pj, capa);
  assert.deepStrictEqual([k.tipo, k.texto, k.status], ['capa', 'CARIMBO 3D COM IA', 'feita']);
  assert.strictEqual(biel.montar(base, pj, solto), null, 'sem formato de post, não é demanda de arte');

  if (!fs.existsSync(VALIDADOR)) return t.skip('o Biel não está nesta máquina');
  const { validar } = require(VALIDADOR);
  for (const x of [j, k]) assert.doesNotThrow(() => validar(JSON.parse(JSON.stringify(x))));
});

test('só a marca com espaço publica — a Agência fica de fora', () => {
  const { base, pj } = cenario();
  projetos.adicionar(base, pj.id, { titulo: 'post', formatos: ['estatico'] });
  const quero = biel.desejados(base);
  assert.deepStrictEqual([...quero.keys()], ['oficina3d']);
  assert.strictEqual(quero.get('oficina3d').size, 1);
});

test('o espaço precisa do formato de slug; vazio desliga', () => {
  const { base, eu } = cenario();
  assert.throws(() => biel.definirEspaco(base, eu.id, 'm1', 'Alex Nunes!'), /inválido/);
  biel.definirEspaco(base, eu.id, 'm2', '');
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
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'design-biel-'));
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
    const r1 = await biel.publicar(base, { diretorioDados: dir });
    assert.deepStrictEqual(r1.erros, []);
    assert.strictEqual(r1.gravados.length, 2);
    assert.ok(base.config.angeloia.pastas['oficina3d'].url, 'o link da pasta fica guardado para ele colar no Biel');
    const gravado = JSON.parse(arquivos.get(`design-${pj.id}-${a.id}.json`).conteudo);
    assert.strictEqual(gravado.texto, 'texto A');

    const r2 = await biel.publicar(base, { diretorioDados: dir });
    assert.deepStrictEqual([r2.gravados.length, r2.iguais], [0, 2], 'nada mudou, nada sobe — nem a hora');

    a.etapa = 'pronto';
    projetos.apagarDemanda(base, pj.id, b.id);
    ops.length = 0;
    const r3 = await biel.publicar(base, { diretorioDados: dir });
    assert.deepStrictEqual(ops, [['troca', `design-${pj.id}-${a.id}.json`], ['lixeira', `design-${pj.id}-${b.id}.json`]]);
    assert.strictEqual(JSON.parse(arquivos.get(`design-${pj.id}-${a.id}.json`).conteudo).status, 'feita');
    assert.ok(arquivos.has('anotacao.json'), 'arquivo que não é daqui fica');
    assert.deepStrictEqual(r3.tirados, [`design-${pj.id}-${b.id}.json`]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/** O Drive de mentira com pastas de verdade: cada arquivo sabe quem é o pai, e a busca respeita nome e pai. */
function driveComPastas(t) {
  const PASTA = 'application/vnd.google-apps.folder';
  const itens = new Map();
  const ops = [];
  let n = 0;
  const por = (nome, pai, extra = {}) => { const f = { id: `x${++n}`, name: nome, pai, ...extra }; itens.set(f.id, f); return f; };
  t.mock.method(globalThis, 'fetch', async (url, opcoes = {}) => {
    const u = new URL(String(url));
    const metodo = opcoes.method || 'GET';
    const ok = (corpo) => ({ ok: true, status: 200, json: async () => corpo });
    const id = decodeURIComponent((/files\/([^/?]+)/.exec(u.pathname) || [])[1] || '');
    if (u.pathname.includes('/upload/')) {
      const texto = opcoes.body.toString();
      const meta = JSON.parse(texto.split('\r\n\r\n')[1].split('\r\n--')[0]);
      const conteudo = texto.split('\r\n\r\n')[2].split('\r\n--')[0];
      const f = metodo === 'PATCH' ? Object.assign(itens.get(id), { conteudo }) : por(meta.name, meta.parents[0], { conteudo });
      ops.push([metodo === 'PATCH' ? 'troca' : 'cria', f.name]);
      return ok({ id: f.id, name: f.name });
    }
    if (metodo === 'PATCH') { ops.push(['lixeira', itens.get(id).name]); itens.delete(id); return ok({ id }); }
    if (metodo === 'POST') {
      const corpo = JSON.parse(opcoes.body);
      ops.push(['pasta', corpo.name]);
      const f = por(corpo.name, corpo.parents[0], { mimeType: PASTA });
      return ok({ id: f.id, name: f.name });
    }
    const q = u.searchParams.get('q');
    const pai = /'([^']+)' in parents/.exec(q)[1];
    const nome = (/name = '([^']+)'/.exec(q) || [])[1];
    return ok({ files: [...itens.values()].filter((f) => f.pai === pai && (!nome || f.name === nome) && (!q.includes('mimeType') || f.mimeType === PASTA)) });
  });
  return { itens, ops, por, PASTA };
}

test('quem já publicou com o nome antigo: os mesmos arquivos são regravados, uma vez só, sem duplicar', async (t) => {
  const dir = conectado();
  const { base, pj } = cenario();
  const a = projetos.adicionar(base, pj.id, { titulo: 'A', formatos: ['estatico'] });
  const b = projetos.adicionar(base, pj.id, { titulo: 'B', formatos: ['storys'] });
  const { itens, ops, por, PASTA } = driveComPastas(t);
  const pasta = por('Oficina 3D', 'raiz-antiga', { mimeType: PASTA });
  base.config = { angeloia: { pastas: { oficina3d: { id: pasta.id, url: 'https://drive.google.com/drive/folders/antiga' } } } };
  // o que a versão anterior deixou: o arquivo no Drive e a impressão digital dele neste computador
  const local = {};
  for (const d of [a, b]) {
    const j = { ...biel.montar(base, pj, d, { em: '2026-10-01T12:00:00.000Z' }), contrato: 'angeloia-demanda' };
    por(`${j.id}.json`, pasta.id, { conteudo: JSON.stringify(j) });
    local[j.id] = require('node:crypto').createHash('sha256').update(JSON.stringify({ ...j, atualizadoEm: null })).digest('hex').slice(0, 16);
  }
  fs.writeFileSync(path.join(dir, 'angeloia-publicados.json'), JSON.stringify(local));
  try {
    const r = await biel.publicar(base, { diretorioDados: dir });
    assert.deepStrictEqual(r.erros, []);
    assert.deepStrictEqual(ops.map(([o]) => o), ['troca', 'troca'], 'nem arquivo novo, nem pasta nova, nem lixeira');
    const naPasta = [...itens.values()].filter((f) => f.pai === pasta.id);
    assert.strictEqual(naPasta.length, 2);
    assert.deepStrictEqual(naPasta.map((f) => JSON.parse(f.conteudo).contrato), ['biel-demanda', 'biel-demanda']);
    assert.strictEqual(base.config.angeloia.pastas.oficina3d.id, pasta.id, 'a pasta guardada continua');
    const r2 = await biel.publicar(base, { diretorioDados: dir });
    assert.deepStrictEqual([r2.gravados.length, r2.iguais, ops.length], [0, 2, 2], 'na segunda vez, nada sobe');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('pasta nova nasce em "Biel · demandas do Cadu"; a que o outro computador criou com o nome antigo é aproveitada', async (t) => {
  const dir = conectado();
  const { ops, por, PASTA } = driveComPastas(t);
  try {
    const { base } = cenario();
    await biel.pastaDoEspaco(base, 'oficina3d', { diretorioDados: dir });
    assert.deepStrictEqual(ops, [['pasta', 'Biel · demandas do Cadu'], ['pasta', 'Oficina 3D']]);

    const raiz = por('AngeloIA · demandas do Design', 'root', { mimeType: PASTA });
    const dele = por('Estúdio Exemplo', raiz.id, { mimeType: PASTA });
    ops.length = 0;
    const p = await biel.pastaDoEspaco(base, 'estudio', { diretorioDados: dir });
    assert.deepStrictEqual([p.id, p.url, ops], [dele.id, `https://drive.google.com/drive/folders/${dele.id}`, []]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('o que está gravado continua com a chave antiga: o outro computador pode estar na versão anterior', () => {
  const { base, eu, pj } = cenario();
  assert.strictEqual(eu.marcas[1].angeloia, 'oficina3d');
  assert.deepStrictEqual(biel.espacoDoProjeto(base, pj), { slug: 'oficina3d', nome: 'oficina3d' });
  // projeto sem marca (o do Instagram de quem usa) vai pelo espaço do cliente
  const ig = projetos.criar(base, { clienteId: eu.id, nome: 'Instagram', tipo: 'social', em: '2026-10-01T09:00' });
  assert.strictEqual(biel.espacoDoProjeto(base, ig), null);
  biel.definirEspaco(base, eu.id, null, 'estudio');
  assert.strictEqual(biel.espacoDoProjeto(base, ig).slug, 'estudio');
});

test('sem Google com escrita, publicar não faz nada e diz por quê', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'design-biel-sem-'));
  const { base, pj } = cenario();
  projetos.adicionar(base, pj.id, { titulo: 'A', formatos: ['estatico'] });
  try {
    const r = await biel.publicar(base, { diretorioDados: dir });
    assert.match(r.pulado, /sem conta do Google/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
