'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..');
const ler = (rel) => fs.readFileSync(path.join(RAIZ, rel), 'utf8');

test('sem o botão "Gerador de Artes" nem o canal que abria o AngeloIA', () => {
  assert.doesNotMatch(ler('src/ui/render/index.html'), /id="abrir-gerador"/);
  assert.doesNotMatch(ler('src/ui/render/app.js'), /abrir-gerador|chamar\('abrirGerador'\)/);
  assert.doesNotMatch(ler('src/ui/preload.js'), /'abrirGerador'/);
  assert.doesNotMatch(ler('src/ui/main.js'), /abrirGerador|comandoDoGerador/);
  assert.doesNotMatch(ler('src/cli/index.js'), /cmdGerador|core\/gerador/);
  assert.strictEqual(fs.existsSync(path.join(RAIZ, 'src/core/gerador.js')), false);
});

test('o .exe abre só o app de Design: sem o ramo --angeloia nem a cópia do AngeloIA embutido', () => {
  assert.doesNotMatch(ler('src/ui/inicio.js'), /argv\.includes\('--angeloia'\)|'app', 'angeloia'/);
  assert.doesNotMatch(ler('src/ui/main.js'), /instalarGeradorDentro|GeradorDeArtes/);
  assert.strictEqual('instalarGeradorDentro' in require('../src/core/versoes'), false);
});

test('a thread de trabalho não aceita mais a cópia do AngeloIA', async () => {
  const { emOutraThread } = require('../src/core/versoes-trabalho');
  await assert.rejects(emOutraThread('instalarGeradorDentro', [{}]), /ação desconhecida/);
});

test('o zip do Windows e a versão publicada não levam mais o AngeloIA', () => {
  const emp = ler('scripts/empacotar-windows.js');
  assert.doesNotMatch(emp, /gerador-de-artes|angeloia\//i);
  assert.doesNotMatch(emp, /\{ extra \}/, 'a versão publicada vai sem o "extra" do AngeloIA');
});

test('a entrega das peças de post pelo Drive continua', () => {
  const main = ler('src/ui/main.js');
  assert.match(main, /const publicarNoAngeloIA = umaPorVez\(/);
  assert.match(main, /angeloiaEspaco/);
  assert.match(ler('src/ui/preload.js'), /'angeloiaEspaco'/);
});
