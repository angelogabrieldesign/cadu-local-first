'use strict';

/**
 * Campo `type="number"` no Mac (em inglês) não aceita a vírgula: "80,50" chega VAZIO, e o Pix
 * pedia "diga o valor". Campo de dinheiro é texto com `inputmode="decimal"`, e quem lê é o
 * núcleo — `numeroBR` ou `servicos.lerValor` —, nunca um `Number()` na tela.
 * Inteiros puros (dias, peças, dia do mês) podem continuar `number`.
 */

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const designers = require('../src/core/designers');
const projetos = require('../src/core/projetos');
const clientes = require('../src/core/clientes');
const contratos = require('../src/core/contratos');

const TELA = fs.readFileSync(path.join(__dirname, '..', 'src/ui/render/app.js'), 'utf8');

test('nenhum campo de dinheiro da tela é type="number"', () => {
  const achados = TELA.match(/(const (valor|custo|preco)|\b(valor|custo|preco)):? ?=? ?h\('input', \{ type: 'number'/g) || [];
  assert.deepStrictEqual(achados, []);
  assert.strictEqual(/type: 'number'[^}]*step: '0\.01'/.test(TELA), false, 'step de centavos é sinal de dinheiro');
});

test('a tela não converte dinheiro com Number(): manda o texto para o núcleo', () => {
  assert.strictEqual(/custo: custo\.value === '' \? null : Number\(custo\.value\)/.test(TELA), false);
  assert.strictEqual(/valorPadrao: valor\.value \? Number\(valor\.value\)/.test(TELA), false);
});

test('o núcleo lê o valor do designer, o custo da demanda e o contrato com vírgula e milhar', () => {
  const base = {};
  const d = designers.criar(base, { nome: 'Max', valorPadrao: '80,50' });
  assert.strictEqual(d.valorPadrao, 80.5);

  const c = clientes.criar(base, { nome: 'Davi Exemplo', em: '2026-09-01' });
  const pj = projetos.criar(base, { clienteId: c.id, nome: 'Feed', tipo: 'social', em: '2026-10-01T09:00' });
  const peca = projetos.adicionar(base, pj.id, { titulo: 'Post' });
  projetos.atribuir(base, pj.id, peca.id, d.id, { custo: '1.200' });
  assert.strictEqual(projetos.buscarDemanda(base, pj.id, peca.id).demanda.custo, 1200);

  const k = contratos.criar(base, { clienteId: c.id, servico: 'Social media', valor: '1.200,50', inicio: '2026-10-01' });
  assert.strictEqual(k.valor, 1200.5);
});
