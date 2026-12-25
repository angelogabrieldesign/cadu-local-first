'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const aprovacao = require('../src/core/aprovacao');
const projetos = require('../src/core/projetos');
const clientes = require('../src/core/clientes');
const acoes = require('../src/core/acoes');
const google = require('../src/core/google');

function conectado() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'design-aprovada-'));
  fs.writeFileSync(
    google.arquivo(dir),
    JSON.stringify({ clientId: 'x', clientSecret: 'y', refreshToken: 'r', accessToken: 'tok', expiraEm: Date.now() + 3600000, escopo: 'https://www.googleapis.com/auth/drive.file' }),
    { mode: 0o600 },
  );
  return dir;
}

/** Um post de social media aprovado, com as artes gravadas numa raiz de mentira. */
function postAprovado({ prazo = '2026-10-19', titulo = 'Post de exemplo', cards = 1, gravar = true } = {}) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'design-raiz-'));
  const base = {};
  const c = clientes.criar(base, { nome: 'Davi Exemplo', empresa: 'Feira Exemplo', em: '2026-09-01' });
  const projeto = projetos.criar(base, { clienteId: c.id, nome: 'FeiraExemplo', tipo: 'social', em: '2026-10-01T09:00' });
  const peca = projetos.adicionar(base, projeto.id, { titulo, prazo });
  const imagens = Array.from({ length: cards }, (_, i) => `aprovacao/${projeto.id}-${peca.id}-v1-${i + 1}.png`);
  if (gravar) {
    fs.mkdirSync(path.join(raiz, 'site', 'aprovacao'), { recursive: true });
    for (const img of imagens) fs.writeFileSync(path.join(raiz, 'site', img), 'png');
  }
  aprovacao.novaVersao(base, projeto.id, peca.id, { imagens, em: '2026-10-19T10:00' });
  const envio = aprovacao.preparar(base, projeto.id, { demandaIds: [peca.id], em: '2026-10-19T11:00' });
  aprovacao.marcarEnviado(base, envio.id, { slug: 'abcdefabcdef', url: 'https://x/a/abcdefabcdef' }, { em: '2026-10-19T11:00' });
  const nuvem = {
    exigirContaPessoal: async () => {},
    lerAprovacao: async () => ({ em: '2026-10-20T02:44', respostas: { [peca.id]: { estado: 'aprovado' } } }),
  };
  return { raiz, base, projeto, peca, nuvem };
}

/** Um Drive de mentira: pastas por nome, uploads anotados, listagem do que já subiu. */
function driveFalso(t, { jaNaPasta = [] } = {}) {
  const pastas = [];
  const subidos = [];
  t.mock.method(globalThis, 'fetch', async (url, opcoes = {}) => {
    const u = String(url);
    const metodo = opcoes.method || 'GET';
    if (u.includes('/upload/')) {
      const nome = /"name":"([^"]+)"/.exec(opcoes.body.toString())[1];
      subidos.push(nome);
      return { ok: true, status: 200, json: async () => ({ id: `arq-${subidos.length}`, name: nome, webViewLink: `https://drive/arq-${subidos.length}` }) };
    }
    if (metodo === 'GET') {
      // listar (sem filtro de pasta) devolve o que "já estava lá"; achar pasta devolve nada
      const q = new URL(u).searchParams.get('q') || '';
      const files = q.includes('mimeType') ? [] : jaNaPasta.map((name, i) => ({ id: `velho-${i}`, name, webViewLink: `https://drive/velho-${i}` }));
      return { ok: true, status: 200, json: async () => ({ files }) };
    }
    const nome = JSON.parse(opcoes.body).name;
    pastas.push(nome);
    return { ok: true, status: 200, json: async () => ({ id: `pasta-${pastas.length}`, name: nome, webViewLink: 'https://drive/pasta' }) };
  });
  return { pastas, subidos };
}

test('post aprovado: pasta do mês e do dia, arte achada na raiz da tela, mensagem com o link', async (t) => {
  const dir = conectado();
  const { raiz, base, peca, nuvem } = postAprovado();
  const { pastas, subidos } = driveFalso(t);
  try {
    const r = await acoes.sincronizarAprovacoes(base, { nuvem, diretorioDados: dir, raiz });
    const a = r.respondidos[0].aplicadas[0];
    assert.ok(!a.drive.erro, a.drive.erro);
    assert.deepStrictEqual(pastas.slice(-3), ['2026', 'Outubro', '19-10-2026'], 'ano › mês › dia do post');
    assert.deepStrictEqual(subidos, ['19-10-2026.png']);
    const v = peca.versoes[0];
    assert.strictEqual(v.drive.url, 'https://drive/arq-1', 'uma arte: o link é o do arquivo');
    assert.match(a.drive.mensagem.texto, /Aprovado — Davi Exemplo/);
    assert.match(a.drive.mensagem.texto, /Post de 19\/10\/2026: Post de exemplo/);
    assert.match(a.drive.mensagem.texto, /https:\/\/drive\/arq-1/);
    assert.match(a.drive.mensagem.whatsapp, /^https:\/\/wa\.me\/\?text=/, 'sem número: é para ele escolher o contato');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

test('carrossel sobe inteiro, na ordem, e o mês é o do post — não o de hoje', async (t) => {
  const dir = conectado();
  const { raiz, base, peca, nuvem } = postAprovado({ prazo: '2026-11-01', cards: 3 });
  const { pastas, subidos } = driveFalso(t);
  try {
    await acoes.sincronizarAprovacoes(base, { nuvem, diretorioDados: dir, raiz });
    assert.ok(pastas.includes('Novembro'), 'post de 01/11 mora em Novembro');
    assert.deepStrictEqual(subidos, ['01-11-2026-1.png', '01-11-2026-2.png', '01-11-2026-3.png']);
    assert.strictEqual(peca.versoes[0].drive.url, peca.versoes[0].drive.pastaUrl, 'carrossel: o link é o da pasta');
    assert.match(acoes.mensagemDoDrive(base, peca.projetoId || base.projetos[0].id, peca.id).texto, /Carrossel \(3 cards\)/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

test('arte fora do lugar é erro com o caminho, e a aprovação continua valendo', async (t) => {
  const dir = conectado();
  const { raiz, base, peca, nuvem } = postAprovado({ gravar: false });
  const { subidos } = driveFalso(t);
  try {
    const r = await acoes.sincronizarAprovacoes(base, { nuvem, diretorioDados: dir, raiz });
    const a = r.respondidos[0].aplicadas[0];
    assert.match(a.drive.erro, /não está neste computador: .*site\/aprovacao/);
    assert.strictEqual(subidos.length, 0);
    assert.strictEqual(peca.etapa, 'pronto');
    assert.match(peca.versoes[0].driveErro.texto, /não está neste computador/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

test('mandar de novo não sobe o que já está na pasta, e limpa o erro', async (t) => {
  const dir = conectado();
  const { raiz, base, projeto, peca, nuvem } = postAprovado({ cards: 2 });
  // a aprovação chegou sem Drive (como no app do Mac antes do conserto)
  await acoes.sincronizarAprovacoes(base, { nuvem, diretorioDados: null, raiz });
  peca.versoes[0].driveErro = { texto: 'velho', em: 'x' };
  const { subidos } = driveFalso(t, { jaNaPasta: ['19-10-2026-1.png'] });
  try {
    const r = await acoes.arquivarAprovadaDeNovo(base, projeto.id, peca.id, { diretorioDados: dir, raiz });
    assert.deepStrictEqual(subidos, ['19-10-2026-2.png'], 'o card 1 já estava lá');
    assert.strictEqual(r.arquivos, 2);
    assert.ok(r.mensagem);
    assert.strictEqual(peca.versoes[0].driveErro, undefined);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

test('mandar para o Drive o que o cliente não aprovou é recusado', async () => {
  const dir = conectado();
  const { raiz, base, projeto, peca } = postAprovado();
  try {
    await assert.rejects(acoes.arquivarAprovadaDeNovo(base, projeto.id, peca.id, { diretorioDados: dir, raiz }), /ainda não foi aprovada/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

test('sem "Publica em", vale a data escrita no título', async (t) => {
  const dir = conectado();
  const { raiz, base, nuvem } = postAprovado({ prazo: null, titulo: 'Card: 18/09/2026 - Campanha Exemplo' });
  const { pastas, subidos } = driveFalso(t);
  try {
    await acoes.sincronizarAprovacoes(base, { nuvem, diretorioDados: dir, raiz });
    assert.deepStrictEqual(pastas.slice(-3), ['2026', 'Setembro', '18-09-2026']);
    assert.deepStrictEqual(subidos, ['18-09-2026.png']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});
