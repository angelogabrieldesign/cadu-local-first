'use strict';

/**
 *  - toda queda (janela, vídeo, erro não pego) vai para `diagnostico/design-<computador>.log`, que a
 *    sincronia leva ao Mac;
 *  - se o processo de vídeo caiu, a próxima abertura liga o modo sem aceleração (e diz isso no log);
 *  - o arranque desliga a aceleração ANTES de o app ficar pronto (depois não adianta).
 */

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const quedas = require('../src/core/quedas');

const pasta = () => fs.mkdtempSync(path.join(os.tmpdir(), 'design-quedas-'));

test('a queda vai para o diário do computador, com a hora e o que era', () => {
  const dir = pasta();
  try {
    quedas.anotar(dir, 'PC-EXEMPLO', 'processo de vídeo caiu', { tipo: 'GPU', reason: 'crashed', exitCode: -1073741819 }, { em: '2026-11-05T12:00:00.000Z' });
    const log = fs.readFileSync(path.join(dir, 'diagnostico', 'design-PC-EXEMPLO.log'), 'utf8');
    assert.match(log, /2026-11-05T12:00:00.000Z processo de vídeo caiu \{"tipo":"GPU","reason":"crashed","exitCode":-1073741819\}/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('o diário não cresce sem fim: passou de 200 KB, fica a metade mais nova', () => {
  const dir = pasta();
  try {
    for (let i = 0; i < 3000; i++) quedas.anotar(dir, 'PC', `linha ${i} ${'x'.repeat(80)}`);
    const tamanho = fs.statSync(path.join(dir, 'diagnostico', 'design-PC.log')).size;
    assert.ok(tamanho <= 200 * 1024, `${tamanho} bytes`);
    assert.match(fs.readFileSync(path.join(dir, 'diagnostico', 'design-PC.log'), 'utf8'), /linha 2999/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('processo de vídeo caiu → a próxima abertura vai sem aceleração; outra queda não liga isso', () => {
  const dir = pasta();
  try {
    assert.strictEqual(quedas.semAceleracao(dir), false);
    quedas.registrarProcesso(dir, 'PC', { type: 'Utility', reason: 'crashed' });
    assert.strictEqual(quedas.semAceleracao(dir), false, 'só a placa de vídeo liga o plano B');
    quedas.registrarProcesso(dir, 'PC', { type: 'GPU', reason: 'crashed' });
    assert.strictEqual(quedas.semAceleracao(dir), true);
    quedas.registrarProcesso(dir, 'PC', { type: 'GPU', reason: 'clean-exit' });
    assert.strictEqual(fs.readFileSync(path.join(dir, 'diagnostico', 'design-PC.log'), 'utf8').match(/clean-exit/g), null, 'saída limpa não é queda');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('o arranque liga o plano B antes de o app ficar pronto e escuta as quedas', () => {
  const main = fs.readFileSync(path.join(__dirname, '..', 'src/ui/main.js'), 'utf8');
  const plano = main.indexOf('app.disableHardwareAcceleration()');
  assert.ok(plano > 0 && plano < main.indexOf('app.whenReady()'), 'antes do whenReady');
  assert.match(main, /quedas\.semAceleracao\(/);
  for (const evento of ["'child-process-gone'", "'render-process-gone'", "'uncaughtException'", "'unhandledRejection'"]) assert.ok(main.includes(evento), evento);
});

test('a atualização roda fora do processo da tela (thread separada)', () => {
  const main = fs.readFileSync(path.join(__dirname, '..', 'src/ui/main.js'), 'utf8');
  assert.strictEqual(/versoes\s*\.\s*atualizar\(/.test(main), false, 'atualizar não roda direto no processo principal');
  assert.match(main, /emOutraThread\('atualizar'/);
  assert.match(main, /'unresponsive'/, 'a janela que para de responder vai para o diário');
});
