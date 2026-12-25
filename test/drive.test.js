'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const drive = require('../src/core/drive');
const google = require('../src/core/google');

function pastaDados({ escopo = 'https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/drive.file' } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'design-drive-'));
  fs.writeFileSync(
    google.arquivo(dir),
    JSON.stringify({ clientId: 'x', clientSecret: 'y', refreshToken: 'r', accessToken: 'token-valido', expiraEm: Date.now() + 3600000, escopo }),
    { mode: 0o600 },
  );
  return dir;
}

/** Um Drive de mentira: guarda as pastas criadas e responde às buscas como o de verdade. */
function driveFalso() {
  const arquivos = new Map();
  const pedidos = [];
  let proximo = 1;
  const buscar = async (url, opcoes = {}) => {
    const u = new URL(url);
    pedidos.push({ url: String(url), metodo: opcoes.method || 'GET' });

    if ((opcoes.method || 'GET') === 'GET') {
      const q = u.searchParams.get('q') || '';
      const nome = (q.match(/name = '([^']*)'/) || [])[1];
      const pai = (q.match(/'([^']*)' in parents/) || [])[1];
      const achados = [...arquivos.values()].filter((f) => (!nome || f.name === nome) && (!pai || f.parents.includes(pai)));
      return { ok: true, status: 200, json: async () => ({ files: achados }) };
    }
    const corpo = JSON.parse(opcoes.body);
    const id = `id${proximo++}`;
    const novo = { id, name: corpo.name, mimeType: corpo.mimeType, parents: corpo.parents, webViewLink: `https://drive.google.com/drive/folders/${id}` };
    arquivos.set(id, novo);
    return { ok: true, status: 200, json: async () => novo };
  };
  return { buscar, arquivos, pedidos };
}

test('a árvore do cliente é a que ele ditou: pessoa › marca › as três áreas', async () => {
  const dir = pastaDados();
  const d = driveFalso();
  try {
    const r = await drive.criarDoCliente(dir, { pessoa: 'Davi Exemplo', marca: 'Bistrô do Davi', buscar: d.buscar });

    const criadas = [...d.arquivos.values()].map((f) => f.name);
    assert.deepStrictEqual(criadas, [
      'Davi Exemplo',
      'Bistrô do Davi',
      '1. Material Apoio', 'Fotos', 'Vídeos', 'Identidade Visual',
      '2. Criativos', 'Conteúdo Feed', 'Patrocinados',
      '3. Documentos', 'Contrato',
    ]);

    const pessoa = [...d.arquivos.values()].find((f) => f.name === 'Davi Exemplo');
    const marca = [...d.arquivos.values()].find((f) => f.name === 'Bistrô do Davi');
    assert.deepStrictEqual(marca.parents, [pessoa.id], 'a empresa fica dentro da pessoa');
    assert.strictEqual(r.pastaId, marca.id, 'o endereço do trabalho é o da marca');
    assert.ok(!criadas.includes('Site'), 'Site só nasce quando ele fizer um');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cliente sem empresa não ganha um nível vazio', async () => {
  const dir = pastaDados();
  const d = driveFalso();
  try {
    const r = await drive.criarDoCliente(dir, { pessoa: 'Tiago', buscar: d.buscar });
    assert.strictEqual(r.pastaId, r.pessoaId);
    const areas = [...d.arquivos.values()].filter((f) => f.name.startsWith('1. ') || f.name.startsWith('2. ') || f.name.startsWith('3. '));
    assert.ok(areas.every((f) => f.parents[0] === r.pessoaId));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('o mês dos criativos nasce quando é usado, e o projeto de marca fica dentro de Identidade Visual', async () => {
  const dir = pastaDados();
  const d = driveFalso();
  try {
    const cliente = await drive.criarDoCliente(dir, { pessoa: 'Helena Exemplo', marca: 'Lume', buscar: d.buscar });

    const setembro = await drive.pastaPara(dir, cliente, 'feed', { mes: '2026-09', buscar: d.buscar });
    const outubro = await drive.pastaPara(dir, cliente, 'feed', { mes: '2026-10', buscar: d.buscar });
    const identidade = await drive.pastaPara(dir, cliente, 'identidade', { dentro: 'Identidade visual — Lume', buscar: d.buscar });
    const site = await drive.pastaPara(dir, cliente, 'site', { buscar: d.buscar });

    const nomes = [...d.arquivos.values()].map((f) => f.name);
    assert.ok(nomes.includes('2026') && nomes.includes('Setembro') && nomes.includes('Outubro'));
    assert.ok(!nomes.includes('09'), 'nada de 2026/09 convivendo com 2026/Setembro');
    assert.strictEqual(nomes.filter((n) => n === '2026').length, 1, 'o ano é criado uma vez só');
    assert.ok(nomes.includes('Identidade visual — Lume'));
    assert.ok(nomes.includes('Site'), 'Site nasce sob demanda');
    assert.notStrictEqual(setembro.id, outubro.id);
    assert.ok(identidade.url.startsWith('https://drive.google.com/drive/folders/'));
    assert.strictEqual([...d.arquivos.values()].find((f) => f.name === 'Site').parents[0], [...d.arquivos.values()].find((f) => f.name === '3. Documentos').id);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('mês mal escrito é recusado antes de criar pasta nenhuma', async () => {
  const dir = pastaDados();
  const d = driveFalso();
  try {
    const cliente = await drive.criarDoCliente(dir, { pessoa: 'Ana', buscar: d.buscar });
    const antes = d.arquivos.size;
    await assert.rejects(() => drive.pastaPara(dir, cliente, 'feed', { mes: 'setembro', buscar: d.buscar }), /AAAA-MM/);
    await assert.rejects(() => drive.pastaPara(dir, cliente, 'inventado', { buscar: d.buscar }), /não sei onde fica/);
    assert.strictEqual(d.arquivos.size, antes, 'nada foi criado: os dois erros são pegos antes de falar com o Drive');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('rodar de novo não duplica: acha o que já existe', async () => {
  const dir = pastaDados();
  const d = driveFalso();
  try {
    const um = await drive.criarDoCliente(dir, { pessoa: 'Helena', marca: 'Lume', buscar: d.buscar });
    const dois = await drive.criarDoCliente(dir, { pessoa: 'Helena', marca: 'Lume', buscar: d.buscar });

    assert.strictEqual(um.pastaId, dois.pastaId);
    assert.strictEqual(d.arquivos.size, 11, 'pessoa + marca + três áreas + seis filhas, uma vez só');
    assert.strictEqual(um.criadaAgora, true);
    assert.strictEqual(dois.criadaAgora, false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('conexão só de leitura avisa antes de começar, em vez de falhar no meio', async () => {
  const dir = pastaDados({ escopo: 'https://www.googleapis.com/auth/drive.readonly' });
  const d = driveFalso();
  try {
    assert.strictEqual(google.podeEscrever(dir), false);
    await assert.rejects(
      () => drive.criarDoCliente(dir, { pessoa: 'A', marca: 'B', buscar: d.buscar }),
      /só de leitura.*google conectar/s,
    );
    assert.strictEqual(d.arquivos.size, 0, 'nada foi criado pela metade');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a raiz de clientes é criada uma vez e fica guardada na base', async () => {
  const dir = pastaDados();
  const d = driveFalso();
  const base = {};
  try {
    const r1 = await drive.garantirRaiz(base, dir, { buscar: d.buscar });
    const r2 = await drive.garantirRaiz(base, dir, { buscar: d.buscar });

    assert.strictEqual(base.config.driveRaizId, r1.id);
    assert.strictEqual(r2.id, r1.id);
    assert.strictEqual(d.arquivos.size, 1, 'a segunda vez nem conversa com o Drive');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('nome de pasta com barra, aspas ou quebra de linha não escapa da busca', () => {
  assert.strictEqual(drive.nomeLimpo("Lume's / Identidade\n2026"), 'Lumes Identidade 2026');
  assert.strictEqual(drive.nomeLimpo('  Helena   Exemplo  '), 'Helena Exemplo');
  assert.throws(() => drive.nomeLimpo('   '), /precisa de um nome/);
  assert.strictEqual(drive.nomeLimpo('x'.repeat(200)).length, 120);
});

test('subir arquivo manda o conteúdo junto do nome e da pasta', async () => {
  const dir = pastaDados();
  const arquivo = path.join(dir, 'manual.pdf');
  fs.writeFileSync(arquivo, 'conteudo do manual');
  const pedidos = [];
  try {
    const r = await drive.enviarArquivo(dir, arquivo, {
      pastaId: 'pasta-final',
      buscar: async (url, opcoes) => {
        pedidos.push({ url: String(url), corpo: opcoes.body.toString('utf8'), tipo: opcoes.headers['content-type'] });
        return { ok: true, status: 200, json: async () => ({ id: 'novo', name: 'manual.pdf', webViewLink: 'https://drive/x' }) };
      },
    });

    assert.strictEqual(r.id, 'novo');
    assert.match(pedidos[0].url, /uploadType=multipart/);
    assert.match(pedidos[0].tipo, /^multipart\/related; boundary=/);
    assert.match(pedidos[0].corpo, /"name":"manual\.pdf"/);
    assert.match(pedidos[0].corpo, /"parents":\["pasta-final"\]/);
    assert.match(pedidos[0].corpo, /conteudo do manual/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('arquivo que não existe falha com o caminho na mensagem', async () => {
  const dir = pastaDados();
  try {
    await assert.rejects(() => drive.enviarArquivo(dir, '/tmp/nao-existe-mesmo.png', { pastaId: 'x' }), /não encontrado.*nao-existe-mesmo/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
