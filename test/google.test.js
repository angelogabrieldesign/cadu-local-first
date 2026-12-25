'use strict';

/**
 * A conta pessoal do Google ligada ao app. Nada aqui toca a internet: o que se testa é o
 * endereço montado, o que fica gravado e o que acontece quando o acesso expira.
 */

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const google = require('../src/core/google');

function pasta() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'design-google-'));
}

/** Um "navegador" e um "servidor de retorno" de mentira: o código volta na hora. */
function autorizacaoFalsa(codigo = 'codigo-de-teste') {
  const visitados = [];
  return {
    visitados,
    abrirNavegador: async (url) => visitados.push(url),
    aoReceberCodigo: async () => ({ porta: 45678, aguardar: async () => codigo, fechar: () => {} }),
  };
}

test('conectar: pede leitura do Drive e os arquivos do próprio app, com PKCE, e guarda o token só para o dono', async (t) => {
  const dir = pasta();
  const falsa = autorizacaoFalsa();
  const respostas = [];
  t.mock.method(globalThis, 'fetch', async (url, opcoes) => {
    respostas.push({ url: String(url), corpo: new URLSearchParams(opcoes.body) });
    return { ok: true, json: async () => ({ access_token: 'acesso', refresh_token: 'renovacao', expires_in: 3600 }) };
  });

  try {
    await google.conectar({ diretorioDados: dir, clientId: 'meu-id', clientSecret: 'meu-segredo', ...falsa });

    const endereco = new URL(falsa.visitados[0]);
    assert.strictEqual(endereco.origin + endereco.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
    assert.strictEqual(
      endereco.searchParams.get('scope'),
      'https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/drive.file',
    );
    assert.strictEqual(endereco.searchParams.get('code_challenge_method'), 'S256');
    assert.ok(endereco.searchParams.get('code_challenge'), 'PKCE: o código só serve para quem começou');
    assert.strictEqual(endereco.searchParams.get('access_type'), 'offline', 'sem isto ele reautorizaria a cada hora');
    assert.strictEqual(endereco.searchParams.get('redirect_uri'), 'http://127.0.0.1:45678/retorno');

    // O verificador do PKCE vai na troca, e não no endereço.
    assert.ok(respostas[0].corpo.get('code_verifier'));
    assert.strictEqual(respostas[0].corpo.get('code'), 'codigo-de-teste');

    const salvo = JSON.parse(fs.readFileSync(path.join(dir, 'google.json'), 'utf8'));
    assert.strictEqual(salvo.refreshToken, 'renovacao');
    assert.strictEqual(fs.statSync(path.join(dir, 'google.json')).mode & 0o777, 0o600);
    assert.strictEqual(google.estado(dir).conectado, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('sem conectar, o app diz o que fazer em vez de falhar feio', async () => {
  const dir = pasta();
  try {
    await assert.rejects(google.token(dir), /ainda não está conectada/);
    assert.deepStrictEqual(google.estado(dir), { conectado: false });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('o token renova sozinho quando vence; se o Google recusar, a mensagem diz o caminho', async (t) => {
  const dir = pasta();
  fs.writeFileSync(
    path.join(dir, 'google.json'),
    JSON.stringify({ clientId: 'id', clientSecret: 'segredo', refreshToken: 'renovacao', accessToken: 'velho', expiraEm: Date.now() - 1000 }),
  );
  try {
    t.mock.method(globalThis, 'fetch', async () => ({ ok: true, json: async () => ({ access_token: 'novo', expires_in: 3600 }) }));
    assert.strictEqual(await google.token(dir), 'novo');
    // Guardou o novo: a próxima chamada não bate no Google de novo.
    assert.strictEqual(JSON.parse(fs.readFileSync(path.join(dir, 'google.json'), 'utf8')).accessToken, 'novo');
    assert.strictEqual(await google.token(dir), 'novo');

    // Consentimento em modo de teste expira em 7 dias: o erro tem que ensinar, não assustar.
    fs.writeFileSync(path.join(dir, 'google.json'), JSON.stringify({ clientId: 'id', clientSecret: 'segredo', refreshToken: 'renovacao', expiraEm: 0 }));
    t.mock.method(globalThis, 'fetch', async () => ({ ok: false, status: 400, json: async () => ({ error: 'invalid_grant' }) }));
    await assert.rejects(google.token(dir), /expirou.*google conectar/s);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('busca no Drive: só documento, só transcrição, só o que não está no lixo', async (t) => {
  const dir = pasta();
  fs.writeFileSync(path.join(dir, 'google.json'), JSON.stringify({ clientId: 'id', clientSecret: 's', refreshToken: 'r', accessToken: 'bom', expiraEm: Date.now() + 3600000 }));
  const chamadas = [];
  try {
    t.mock.method(globalThis, 'fetch', async (url, opcoes) => {
      chamadas.push({ url: String(url), auth: opcoes.headers.authorization });
      return { ok: true, json: async () => ({ files: [{ id: 'doc1', name: 'Reunião Lume - 2026/09/15 - Transcript', createdTime: '2026-09-15T18:00:00Z' }] }), text: async () => 'Alex: oi' };
    });

    const lista = await google.transcricoes(dir, { limite: 5 });
    assert.strictEqual(lista[0].id, 'doc1');
    const pedido = new URL(chamadas[0].url);
    const q = pedido.searchParams.get('q');
    assert.match(q, /application\/vnd\.google-apps\.document/);
    assert.match(q, /Transcript/);
    assert.match(q, /Anotações do Gemini/, 'a conta dele grava as anotações do Gemini, não a transcrição');
    assert.match(q, /trashed = false/);
    assert.strictEqual(pedido.searchParams.get('orderBy'), 'createdTime desc');
    assert.strictEqual(chamadas[0].auth, 'Bearer bom');

    assert.strictEqual(await google.textoDaTranscricao(dir, 'doc1'), 'Alex: oi');
    assert.match(chamadas[1].url, /export\?mimeType=text\/plain/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('desconectar tira o token da máquina', () => {
  const dir = pasta();
  try {
    fs.writeFileSync(path.join(dir, 'google.json'), JSON.stringify({ refreshToken: 'r' }));
    google.desconectar(dir);
    assert.strictEqual(fs.existsSync(path.join(dir, 'google.json')), false);
    assert.strictEqual(google.estado(dir).conectado, false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
