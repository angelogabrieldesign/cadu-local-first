'use strict';

/**
 * A moldura do app: o crédito que a LICENSE exige, a fonte com a licença ao lado e as imagens do
 * menu, que são arquivos daqui (a política da página não deixa carregar nada de fora).
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const RENDER = path.join(__dirname, '..', 'src', 'ui', 'render');
const ler = (...p) => fs.readFileSync(path.join(RENDER, ...p), 'utf8');
const APP = ler('app.js');
const HTML = ler('index.html');
const CSS = ler('estilo.css');

test('o crédito do autor fica no app, em Ajustes, e abre o Instagram dele', () => {
  const ajustes = APP.slice(APP.indexOf('async function telaConfiguracoes('), APP.indexOf('async function cartaoAtualizacao('));
  assert.match(ajustes, /chamar\('abrirLink', \{ url: 'https:\/\/www\.instagram\.com\/angelogabrieldesigner\/' \}\)[^\n]*'Desenvolvido por Ângelo Gabriel Designer'/);
  assert.match(HTML, /data-tela="configuracoes"/, 'e a tela tem caminho no menu');
});

test('tudo que a moldura carrega existe aqui, e o script é só o do app', () => {
  const imagens = [...HTML.matchAll(/<img[^>]*src="([^"]+)"/g)].map((m) => m[1]);
  const pets = [...new Set([...APP.matchAll(/nada\('(\w+)'/g)].map((m) => `pets/${m[1]}.svg`))];
  assert.ok(imagens.length === 2 && pets.length === 3);
  const fontes = [...CSS.matchAll(/url\('([^']+)'\)/g)].map((m) => m[1]);
  assert.equal(fontes.length, 2);
  for (const f of [...imagens, ...pets, ...fontes]) assert.ok(fs.existsSync(path.join(RENDER, f)), f);
  assert.match(ler('fontes', 'Figtree-OFL.txt'), /The Figtree Project Authors[\s\S]*SIL OPEN FONT LICENSE Version 1\.1/);
  assert.match(HTML, /script-src 'self';/);
});

test('texto de tela nunca abaixo de 14 px (a letra dentro do selo de rede é desenho)', () => {
  const pequenas = [...CSS.matchAll(/([^{}]+)\{[^{}]*font(?:-size)?:[^;{}]*?\b(\d+(?:\.\d+)?)px/g)].filter((m) => Number(m[2]) < 14).map((m) => m[1].trim());
  assert.deepEqual(pequenas, ['.rede i']);
});
