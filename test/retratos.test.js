'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const retratos = require('../src/core/retratos');

// ── nomes ───────────────────────────────────────────────────────────────────

test('nomeArquivo: url-<id>.png; o id não sai de retratos/', () => {
  assert.equal(retratos.nomeArquivo('feira-exemplo'), 'url-feira-exemplo.png');
  for (const ruim of ['', '../fora', 'a/b', 'a\\b', '.escondido', 'x..y', 'a\u0000b']) {
    assert.throws(() => retratos.nomeArquivo(ruim), /retrato/, JSON.stringify(ruim));
  }
});

test('ehDoMotor: só os nomes que o motor monta; a imagem posta à mão fica de fora', () => {
  assert.ok(retratos.ehDoMotor('url-feira.png'));
  for (const alheio of ['vitrine-feira-manual.png', 'feira.png', 'url-feira.jpg', 'lp-lp1.png', 'index.json', '../url-a.png', 'url-../x.png', null]) {
    assert.equal(retratos.ehDoMotor(alheio), false, String(alheio));
  }
});

test('pedidoDe: só https, e o id vira o nome do arquivo', () => {
  assert.deepEqual(retratos.pedidoDe({ id: 'feira', url: 'https://feiraexemplo.example' }), { url: 'https://feiraexemplo.example/', nome: 'url-feira.png' });
  assert.throws(() => retratos.pedidoDe({ id: 'feira', url: 'http://feiraexemplo.example' }), /só aceita https/);
  assert.throws(() => retratos.pedidoDe({ id: 'feira', url: 'nada' }), /não é um endereço/);
  assert.throws(() => retratos.pedidoDe({ id: '../fora', url: 'https://x.example' }), /não serve como id/);
});

test('comPrazo: resolve antes do prazo e estoura depois dele, com erro próprio', { timeout: 2000 }, async () => {
  assert.equal(await retratos.comPrazo(Promise.resolve('ok'), 50), 'ok');
  const nunca = new Promise(() => {});
  await assert.rejects(retratos.comPrazo(nunca, 20, 'carregar'), (e) => e instanceof retratos.PrazoEsgotado && /carregar passou de 20ms/.test(e.message));
  await assert.rejects(retratos.comPrazo(Promise.reject(new Error('caiu')), 50), /caiu/);
});

// ── a janela, falsa ─────────────────────────────────────────────────────────

/** Uma janela que anota tudo. `falhas` escolhe onde ela quebra. */
function janelaFalsa({ falhas = {} } = {}) {
  const passos = [];
  const j = {
    passos,
    opcoes: null,
    destruida: false,
    isDestroyed: () => j.destruida,
    destroy() {
      passos.push('destroy');
      j.destruida = true;
    },
    loadURL(url) {
      passos.push(`load ${url}`);
      if (falhas.load === 'nunca') return new Promise(() => {});
      if (falhas.load) return Promise.reject(new Error('ERR_NAME_NOT_RESOLVED'));
      return Promise.resolve();
    },
    setContentSize(w, h) {
      passos.push(`crescer ${w}x${h}`);
    },
    webContents: {
      setWindowOpenHandler(fn) {
        passos.push(`window.open → ${fn({ url: 'https://x' }).action}`);
      },
      capturePage() {
        passos.push('print tela');
        return Promise.resolve({ isEmpty: () => Boolean(falhas.vazia), toPNG: () => Buffer.from('tela') });
      },
      executeJavaScript() {
        passos.push('js');
        return Promise.resolve(0);
      },
    },
  };
  return j;
}

function rodar(janela, extra = {}) {
  const gravados = {};
  return retratos
    .retratar({
      url: 'https://feiraexemplo.example/',
      nome: 'url-feira.png',
      criarJanela: (opcoes) => {
        janela.opcoes = opcoes;
        return janela;
      },
      gravar: (nome, png) => {
        gravados[nome] = png.toString();
      },
      dormir: async () => {},
      ...extra,
    })
    .then((r) => ({ r, gravados }));
}

test('retratar: só a primeira tela — carrega, fotografa, destrói; nada de crescer nem medir', async () => {
  const j = janelaFalsa();
  const { r, gravados } = await rodar(j);
  assert.deepEqual(j.passos, ['window.open → deny', 'load https://feiraexemplo.example/', 'print tela', 'destroy']);
  assert.equal(r.pagina, 'url-feira.png');
  assert.deepEqual(gravados, { 'url-feira.png': 'tela' });
});

test('retratar: a janela é isolada — sandbox, sessão própria, sem Node, sem preload, invisível, 1280×800', async () => {
  const j = janelaFalsa();
  await rodar(j);
  const w = j.opcoes.webPreferences;
  assert.equal(j.opcoes.show, false);
  assert.equal(w.offscreen, true);
  assert.equal(w.sandbox, true);
  assert.equal(w.nodeIntegration, false);
  assert.equal(w.contextIsolation, true);
  assert.equal(w.partition, 'retratos');
  assert.equal('preload' in w, false);
  assert.equal(j.opcoes.width, 1280);
  assert.equal(j.opcoes.height, 800);
});

test('retratar: URL que não carrega ou print vazio voltam sem imagem, sem lançar, e a janela é destruída', async () => {
  for (const falhas of [{ load: true }, { vazia: true }]) {
    const j = janelaFalsa({ falhas });
    const { r, gravados } = await rodar(j);
    assert.equal(r.pagina, null);
    assert.deepEqual(gravados, {});
    assert.equal(r.falhas.length, 1);
    assert.equal(j.passos.at(-1), 'destroy');
  }
});

test('retratar: prazo esgotado também destrói a janela', { timeout: 2000 }, async () => {
  const j = janelaFalsa({ falhas: { load: 'nunca' } });
  const { r } = await rodar(j, { prazo: 20 });
  assert.equal(r.pagina, null);
  assert.match(r.falhas[0].erro, /passou de 20ms/);
  assert.equal(j.destruida, true);
});

test('retratar: nome que não é do motor não é gravado — e nem abre janela', async () => {
  const j = janelaFalsa();
  const { r, gravados } = await rodar(j, { nome: 'vitrine-feira-manual.png' });
  assert.equal(r.pagina, null);
  assert.deepEqual(gravados, {});
  assert.match(r.falhas[0].erro, /não é um nome do motor/);
  assert.equal(j.opcoes, null);
});

// ── o registro ──────────────────────────────────────────────────────────────

function pasta() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'design-retratos-'));
}

/** Um `retratar` falso que grava arquivo de verdade, como o do main.js. */
function tirador(dir, { falha = false } = {}) {
  const chamadas = [];
  const fn = async ({ url, nome }) => {
    chamadas.push(url);
    if (falha) return { pagina: null, falhas: [{ item: 'pagina', erro: 'caiu' }] };
    fs.writeFileSync(path.join(dir, nome), `png de ${url}`);
    return { pagina: nome, falhas: [] };
  };
  fn.chamadas = chamadas;
  return fn;
}

test('obter: tira na primeira vez, não refaz à toa; refaz a pedido, se o arquivo sumiu ou se o endereço mudou', async () => {
  const dir = pasta();
  try {
    const t = tirador(dir);
    const chamar = (extra = {}) => retratos.obter({ pedido: { id: 'feira', url: 'https://feiraexemplo.example', ...extra.pedido }, pasta: dir, retratar: t, agora: () => '2026-09-27T10:00', refazer: extra.refazer });
    const r1 = await chamar();
    assert.equal(r1.refeito, true);
    assert.equal(r1.pagina, path.join(dir, 'url-feira.png'), 'caminho absoluto');
    assert.deepEqual(retratos.lerIndice(dir)['url-feira.png'], { geradoEm: '2026-09-27T10:00', url: 'https://feiraexemplo.example/' });

    assert.equal((await chamar()).refeito, false);
    assert.equal(t.chamadas.length, 1, 'nada mudou: não abre janela');
    assert.equal((await chamar({ refazer: true })).refeito, true);

    fs.rmSync(path.join(dir, 'url-feira.png'));
    assert.equal((await chamar()).refeito, true, 'o arquivo sumiu');

    assert.equal((await chamar({ pedido: { url: 'https://outro.example' } })).refeito, true);
    assert.equal(t.chamadas.at(-1), 'https://outro.example/');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('obter: captura que falha não mexe no registro nem apaga o print antigo', async () => {
  const dir = pasta();
  try {
    const pedido = { id: 'feira', url: 'https://feiraexemplo.example' };
    await retratos.obter({ pedido, pasta: dir, retratar: tirador(dir), agora: () => '2026-09-27T10:00' });
    const indice = JSON.stringify(retratos.lerIndice(dir));
    const r = await retratos.obter({ pedido, pasta: dir, retratar: tirador(dir, { falha: true }), agora: () => '2026-09-27T11:00', refazer: true });
    assert.equal(r.pagina, null);
    assert.equal(r.falhas[0].erro, 'caiu');
    assert.equal(JSON.stringify(retratos.lerIndice(dir)), indice, 'registro intacto');
    assert.equal(fs.existsSync(path.join(dir, 'url-feira.png')), true, 'o print antigo fica');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('obter: o registro que a vitrine deixou (com `secoes`, 3.2) serve — o print migrado não é refeito à toa', async () => {
  const dir = pasta();
  try {
    fs.writeFileSync(path.join(dir, 'url-feira.png'), 'print da vitrine');
    retratos.gravarIndice(dir, { 'url-feira.png': { geradoEm: '2026-09-27T14:55', secoes: {}, url: 'https://feiraexemplo.example/' } });
    const t = tirador(dir);
    const r = await retratos.obter({ pedido: { id: 'feira', url: 'https://feiraexemplo.example/' }, pasta: dir, retratar: t, agora: () => '2026-09-27T15:00' });
    assert.equal(r.refeito, false);
    assert.equal(t.chamadas.length, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
