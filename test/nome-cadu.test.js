'use strict';

/**
 * O app passou a se chamar Cadu (31/12/2026). Só muda o que se vê: a pasta de dados, a da
 * janela (tema e rascunhos), o binário e o ID continuam os mesmos, para o app não abrir vazio nem ficar
 * duplicado no Mac.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('instalar no Mac: o nome é Cadu, e o binário e o ID não mudam', () => {
  const s = ler('scripts/empacotar.js');
  assert.match(s, /const NOME = 'Cadu';/);
  assert.match(s, /const NOME_ANTIGO = 'App de Design';/);
  assert.match(s, /const ID = 'app\.design-local-first';/);
  assert.match(s, /const BINARIO = 'design-local-first';/);
});

test('instalar no Mac: outro Cadu.app nunca é apagado, e o nome antigo só sai depois do novo', () => {
  const s = ler('scripts/empacotar.js');
  const onde = (t) => { const i = s.indexOf(t); assert.ok(i > 0, t); return i; };
  const recusa = onde('if (fs.existsSync(destinoFinal) && idDoApp(destinoFinal) !== ID) {');
  const fecha = onde('const estavaAberto =');
  const copia = onde('copiar(alvo, chegando);');
  const troca = onde('fs.renameSync(chegando, destinoFinal);');
  assert.ok(copia < s.indexOf('fs.rmSync(destinoFinal') && s.indexOf('fs.rmSync(destinoFinal') < troca, 'o instalado só sai com o novo inteiro ao lado');
  const tira = onde('if (fs.existsSync(destinoAntigo) && idDoApp(destinoFinal) === ID && idDoApp(destinoAntigo) === ID) {');
  assert.ok(recusa < fecha && fecha < copia && copia < troca && troca < tira);
  assert.equal(s.split('fs.rmSync(destinoAntigo').length - 1, 1);
  assert.ok(s.indexOf('fs.rmSync(destinoAntigo') > tira);
});

test('instalar no Mac: o caminho do aplicativo é passado como argumento ao AppleScript', () => {
  const s = ler('scripts/empacotar.js');
  assert.match(s, /'tell application \(item 1 of argv\) to quit'/);
  assert.match(s, /'end run', app\]/);
});
