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
  assert.match(main, /const publicarNoBiel = umaPorVez\(/);
  assert.match(main, /bielEspaco/);
  assert.match(ler('src/ui/preload.js'), /'bielEspaco'/);
});

test('ninguém lê "AngeloIA" no app: só as chaves gravadas, a pasta e os contratos antigos ficam no código', () => {
  const PERMITIDO = {
    'src/core/biel.js': 6, // o porquê, a pasta antiga, a chave e o arquivo local
    'src/core/calendario-artes.js': 1, // o contrato da volta
    'src/cli/index.js': 2, // o apelido do comando e o porquê
    'src/ui/main.js': 5, // base.config.angeloia
  };
  const achados = {};
  const andar = (dir) => {
    for (const f of fs.readdirSync(path.join(RAIZ, dir), { withFileTypes: true })) {
      const rel = `${dir}/${f.name}`;
      if (f.isDirectory()) andar(rel);
      else if (/\.(js|html|css|md|json)$/.test(f.name)) {
        const n = ler(rel).split('\n').filter((l) => /angelo ?ia/i.test(l)).length;
        if (n) achados[rel] = n;
      }
    }
  };
  andar('src');
  assert.deepStrictEqual(achados, PERMITIDO);
  for (const f of ['README.md', 'GUIA-DA-IA.md', 'CLAUDE.md', 'AGENTS.md', 'marca.exemplo.json']) assert.doesNotMatch(ler(f), /angelo ?ia/i, f);
  const ajuda = require('node:child_process').execFileSync(process.execPath, [path.join(RAIZ, 'src/cli/index.js'), 'ajuda'], { encoding: 'utf8' });
  assert.match(ajuda, /\n  biel espaco /);
  assert.doesNotMatch(ajuda, /angelo ?ia/i);
});

test('o comando antigo "angeloia" continua valendo, igual ao "biel"', () => {
  const rodar = (cmd) => require('node:child_process').execFileSync(process.execPath, [path.join(RAIZ, 'src/cli/index.js'), cmd], { encoding: 'utf8' });
  assert.match(rodar('biel'), /nenhuma marca ligada ao Biel/);
  assert.equal(rodar('angeloia'), rodar('biel'));
});

test('o nome Cadu não muda a pasta da janela (tema e rascunhos) nem a de dados', () => {
  const main = ler('src/ui/main.js');
  assert.match(main, /const NOME_DO_APP = 'Cadu';/);
  assert.match(main, /const PASTA_DA_JANELA = app\.getPath\('userData'\);\napp\.setName\(NOME_DO_APP\);\napp\.setPath\('userData', PASTA_DA_JANELA\);/);
  const pacote = JSON.parse(ler('package.json'));
  assert.deepStrictEqual([pacote.name, pacote.productName], ['design-local-first', 'App de Design']);
});
