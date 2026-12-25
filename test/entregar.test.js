'use strict';

const { test } = require('node:test');
const assert = require('node:assert');

const { scripts } = require('../package.json');

test('entregar: testes, depois empacotar', () => {
  assert.strictEqual(scripts.entregar, 'npm test && npm run empacotar');
  const passos = scripts.entregar.split('&&').map((p) => p.trim());
  assert.strictEqual(passos[0], 'npm test', 'o teste vem primeiro');
});
