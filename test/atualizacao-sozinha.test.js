'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'design-atualiza-sozinho-'));
process.on('exit', () => fs.rmSync(TMP, { recursive: true, force: true }));
process.env.DESIGN_DIR_DADOS = TMP;
const versoes = require('../src/core/versoes.js');
const sincronia = require('../src/core/sincronia.js');

test('ligada por padrão; desligar fica gravado neste computador; religar volta', () => {
  assert.equal(versoes.atualizaSozinho(), true);
  versoes.definirAtualizaSozinho(false);
  assert.equal(versoes.atualizaSozinho(), false);
  versoes.definirAtualizaSozinho(true);
  assert.equal(versoes.atualizaSozinho(), true);
});

test('o ajuste mora fora das pastas que a sincronia leva', () => {
  versoes.definirAtualizaSozinho(false);
  const gravados = fs.readdirSync(TMP, { recursive: true }).map(String).filter((f) => !f.startsWith('versoes'));
  assert.ok(gravados.length >= 1);
  for (const f of gravados) assert.equal(f.includes(path.sep), false, `${f} está numa subpasta`);
  for (const f of gravados) assert.equal(sincronia.PASTAS.includes(f), false, `${f} viajaria`);
  versoes.definirAtualizaSozinho(true);
});

test('desligada, o atualizar não vai à internet (com a sincronia ligada, que é quando iria)', async () => {
  const [conf, pedir] = [sincronia.configuracao, sincronia.pedirApi];
  const pedidos = [];
  sincronia.configuracao = () => ({ ligada: true });
  sincronia.pedirApi = async (...a) => { pedidos.push(a.slice(0, 3).join(' ')); return null; };
  try {
    versoes.definirAtualizaSozinho(false);
    assert.equal(await versoes.atualizar(TMP), null);
    assert.deepEqual(pedidos, []);
    // e ligada, vai (o teste não passa por acaso)
    versoes.definirAtualizaSozinho(true);
    await versoes.atualizar(TMP);
    assert.deepEqual(pedidos, ['GET versao ']);
  } finally {
    Object.assign(sincronia, { configuracao: conf, pedirApi: pedir });
    versoes.definirAtualizaSozinho(true);
  }
});

test('a tela de Configurações mostra a chave no PC, pelo canal atualizacaoSozinha', () => {
  const raiz = path.join(__dirname, '..');
  const ler = (r) => fs.readFileSync(path.join(raiz, r), 'utf8');
  assert.match(ler('src/ui/preload.js'), /'atualizacaoSozinha'/);
  assert.match(ler('src/ui/main.js'), /atualizacaoSozinha\(/);
  assert.match(ler('src/ui/render/app.js'), /Atualizar sozinho pela internet/);
});

