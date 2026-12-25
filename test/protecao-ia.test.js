'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ler = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

test('robots.txt: treino de IA fora de tudo; o resto só na inicial e na privacidade', () => {
  const r = ler('site/robots.txt');
  for (const robo of ['GPTBot', 'ClaudeBot', 'Claude-Web', 'anthropic-ai', 'Google-Extended', 'Applebot-Extended', 'CCBot', 'Bytespider', 'Meta-ExternalAgent', 'Amazonbot', 'cohere-ai', 'Diffbot', 'ImagesiftBot', 'Omgilibot']) {
    assert.match(r, new RegExp(`User-agent: ${robo}\\nDisallow: /\\n`), robo);
  }
  const geral = r.slice(r.indexOf('User-agent: *'));
  assert.match(geral, /Allow: \/\$\n/);
  assert.match(geral, /Allow: \/privacidade\n/);
  assert.match(geral, /Disallow: \/\n/);
});

test('toda página gerada leva a meta noai, noimageai', () => {
  const arquivos = fs.readdirSync(path.join(__dirname, '..', 'src/core')).filter((f) => /^pagina.*\.js$/.test(f));
  for (const f of arquivos) {
    const fonte = ler(`src/core/${f}`);
    const paginas = (fonte.match(/<meta name="viewport"/g) || []).length;
    const protegidas = (fonte.match(/<meta name="robots" content="noai, noimageai">/g) || []).length;
    assert.strictEqual(protegidas, paginas, `${f}: ${paginas} página(s), ${protegidas} com a meta`);
  }
});

test('o cabeçalho x-robots-tag também diz noai, noimageai — nas privadas e nas públicas', () => {
  const w = ler('worker/index.mjs');
  assert.match(w, /'x-robots-tag': 'noindex, nofollow, noai, noimageai'/);
  assert.strictEqual(/'x-robots-tag': 'all'/.test(w), false, 'a pública também leva o noai');
});
