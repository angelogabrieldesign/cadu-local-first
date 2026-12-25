'use strict';

/**
 * O caso que travava roda num processo à parte, com tempo-limite: o laço era de microtarefas, e
 * nesse caso nem o tempo-limite do próprio `node --test` chega a disparar.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { umaPorVez } = require('../src/core/uma-por-vez');

test('rodada que termina sem await (a base sem espaço do AngeloIA) não prende as seguintes', () => {
  const modulo = JSON.stringify(path.join(__dirname, '..', 'src', 'core', 'uma-por-vez.js'));
  const roteiro = `
    const { umaPorVez } = require(${modulo});
    let rodadas = 0;
    const publicar = umaPorVez(() => { rodadas++; return null; });
    (async () => { await publicar(); await publicar(); await Promise.all([publicar(), publicar()]); console.log('ok ' + rodadas); })();`;
  const r = spawnSync(process.execPath, ['--max-old-space-size=128', '-e', roteiro], { encoding: 'utf8', timeout: 5000 });
  assert.equal(r.stdout.trim(), 'ok 4', `travou ou caiu: ${r.signal || ''} ${r.stderr.slice(-300)}`);
});

test('rodada que lança erro também libera a próxima, e o erro chega a quem chamou', async () => {
  let n = 0;
  const f = umaPorVez(() => { n++; if (n === 1) throw new Error('sem disco'); return n; });
  await assert.rejects(f(), /sem disco/);
  assert.equal(await f(), 2);
});

test('nunca duas ao mesmo tempo, e quem chegou durante uma rodada roda depois dela', async () => {
  let dentro = 0;
  let maximo = 0;
  const ordem = [];
  const f = umaPorVez(async (nome) => {
    dentro++;
    maximo = Math.max(maximo, dentro);
    await new Promise((r) => setTimeout(r, 10));
    ordem.push(nome);
    dentro--;
    return nome;
  });
  const r = await Promise.all([f('a'), f('b'), f('c')]);
  assert.deepEqual(r, ['a', 'b', 'c']);
  assert.equal(maximo, 1);
  assert.equal(ordem.length, 3);
});

test('o main usa a fila e não tem mais o encadeamento que se chamava de volta', () => {
  const main = require('node:fs').readFileSync(path.join(__dirname, '..', 'src', 'ui', 'main.js'), 'utf8');
  assert.match(main, /const publicarNoAngeloIA = umaPorVez\(/);
  assert.doesNotMatch(main, /\.then\(\(\) => publicarNoAngeloIA\(\)\)/);
});
