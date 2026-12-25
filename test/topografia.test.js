'use strict';

/**
 * O relevo topográfico animado das telas escuras.
 *
 * O núcleo roda numa VM com um contexto de canvas falso que anota cada traço — é o mesmo
 * texto que vai para o navegador, sem DOM.
 *
 *  - **desenha curvas de verdade**, dentro da tela e sem NaN (um NaN some calado no canvas).
 *  - **se move:** o relevo em t diferente é outro desenho.
 *  - **as curvas fecham:** cada ponta de traço encontra outra (marching squares certo não
 *    deixa linha solta no meio da tela).
 *  - **o relevo é sempre o mesmo** para o mesmo instante — sem Math.random.
 */

const { test } = require('node:test');
const assert = require('node:assert');
const vm = require('node:vm');
const { TOPO_NUCLEO } = require('../src/core/pagina');

function nucleo() {
  const ctx = vm.createContext({ Uint8Array, Float32Array, Math });
  vm.runInContext(`${TOPO_NUCLEO}; this.TOPO = TOPO;`, ctx);
  return ctx.TOPO;
}

function canvasFalso() {
  const tracos = [];
  let de = null;
  return {
    tracos,
    clearRect() {},
    beginPath() {},
    moveTo(x, y) { de = [x, y]; },
    lineTo(x, y) { tracos.push([de, [x, y]]); },
    stroke() { this.pintou = true; },
  };
}

test('desenha curvas dentro da tela, sem NaN, com o traço do PNG', () => {
  const TOPO = nucleo();
  const ctx = canvasFalso();
  const n = TOPO.desenhar(ctx, 1440, 810, 40, 0.75);
  assert.ok(n > 300, `poucos traços: ${n}`);
  assert.strictEqual(ctx.tracos.length, n);
  assert.ok(ctx.pintou);
  for (const [a, b] of ctx.tracos) {
    for (const [x, y] of [a, b]) {
      assert.ok(Number.isFinite(x) && Number.isFinite(y), 'coordenada inválida');
      assert.ok(x >= -1 && x <= 1440 + 12 && y >= -1 && y <= 810 + 12, `fora da tela: ${x},${y}`);
    }
  }
  assert.strictEqual(ctx.strokeStyle, 'rgba(255, 255, 255, 0.05)');
  assert.ok(ctx.lineWidth >= 1.1);
});

test('se move: outro instante é outro desenho, o mesmo instante é o mesmo desenho', () => {
  // Duas cargas do núcleo = duas aberturas da página. Precisam dar o mesmo relevo.
  const desenho = (t, TOPO = nucleo()) => { const c = canvasFalso(); TOPO.desenhar(c, 390, 844, t, 0.78); return JSON.stringify(c.tracos); };
  assert.strictEqual(desenho(40), desenho(40));
  assert.notStrictEqual(desenho(40), desenho(42));
  // E o movimento é suave: um quadro (33 ms) depois, o relevo quase não mudou.
  const TOPO = nucleo();
  assert.ok(Math.abs(TOPO.relevo(0.3, 0.7, 40) - TOPO.relevo(0.3, 0.7, 40.033)) < 0.01);
});

test('as curvas se fecham: toda ponta de traço no meio da tela encontra outra ponta', () => {
  const TOPO = nucleo();
  const ctx = canvasFalso();
  const w = 600;
  const h = 400;
  TOPO.desenhar(ctx, w, h, 40, 0.5);
  const chave = ([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`;
  const pontas = new Map();
  for (const [a, b] of ctx.tracos) for (const p of [a, b]) pontas.set(chave(p), (pontas.get(chave(p)) || 0) + 1);
  const passo = Math.max(8, Math.round(w / 150));
  const soltas = [...pontas.entries()].filter(([k, n]) => {
    const [x, y] = k.split(',').map(Number);
    const naBorda = x < 0.01 || y < 0.01 || x > w - passo - 0.01 || y > h - passo - 0.01;
    return n % 2 === 1 && !naBorda;
  });
  assert.deepStrictEqual(soltas, []);
});

test('o ruído fica na faixa esperada, que é onde os níveis das curvas estão', () => {
  const TOPO = nucleo();
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < 4000; i++) {
    const v = TOPO.relevo(i * 0.037, i * 0.053, i * 0.01);
    min = Math.min(min, v);
    max = Math.max(max, v);
  }
  assert.ok(min > -1.6 && max < 1.6, `fora da faixa: ${min}..${max}`);
  assert.ok(max - min > 1, 'relevo achatado demais para ter curvas');
});

// Um nível só, no zero. Por regex: os números reais do núcleo mudam com o ajuste visual.
function trocarNiveis(codigo) {
  const novo = codigo.replace(/var NIVEIS = [\d.]+, MIN = -?[\d.]+, MAX = -?[\d.]+;/, 'var NIVEIS = 1, MIN = -1, MAX = 1;');
  assert.notStrictEqual(novo, codigo, 'não achei a linha dos níveis no núcleo');
  return novo;
}

test('células em sela viram dois traços, cada um contornando o canto certo', () => {
  const TOPO = nucleo();
  // Uma célula 2×2 só. Com um nível só no meio (0), a sela fica inequívoca.
  const umNivel = (v) => {
    const ctx = canvasFalso();
    const vm2 = vm.createContext({ Uint8Array, Float32Array, Math });
    vm.runInContext(trocarNiveis(TOPO_NUCLEO) + '; this.TOPO = TOPO;', vm2);
    vm2.TOPO.tracar(ctx, new Float32Array(v), 2, 2, 10);
    return ctx.tracos.map(([a, b]) => [a.map((n) => Math.round(n)), b.map((n) => Math.round(n))]);
  };
  // Caso 10: sup-esq e inf-dir altos. Traços: cima→direita e esquerda→baixo.
  assert.deepStrictEqual(umNivel([1, -1, -1, 1]), [[[5, 0], [10, 5]], [[0, 5], [5, 10]]]);
  // Caso 5: sup-dir e inf-esq altos. Traços: esquerda→cima e baixo→direita.
  assert.deepStrictEqual(umNivel([-1, 1, 1, -1]), [[[0, 5], [5, 0]], [[5, 10], [10, 5]]]);
  assert.ok(TOPO.tracar, 'tracar precisa estar exposto');
});
