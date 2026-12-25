'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const memoria = require('../src/core/memoria');

const ler = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

test('sem a aba Memória no menu, na tela e na ponte', () => {
  assert.strictEqual(/data-tela="memoria"/.test(ler('src/ui/render/index.html')), false, 'menu');
  const tela = ler('src/ui/render/app.js');
  assert.strictEqual(/function telaMemoria\b/.test(tela), false, 'tela');
  assert.strictEqual(/\bmemoria: telaMemoria\b/.test(tela), false, 'rota');
  assert.strictEqual(/'memoria(Guardar|GuardarSugestoes|Esquecer)?'/.test(ler('src/ui/preload.js')), false, 'canais');
});

test('o que já foi guardado continua lá e continua sendo lido', () => {
  const base = {};
  memoria.guardar(base, { assunto: 'apresentacao', titulo: 'Padrão', conteudo: 'Uma ideia por tela.', em: '2026-09-01T10:00' });
  assert.strictEqual(memoria.listar(base).length, 1);
});
