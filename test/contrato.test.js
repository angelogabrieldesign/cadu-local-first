'use strict';

/**
 *  - **o que é fato vem da proposta**: opção escolhida, itens, prazo, valor, sinal, contrato mínimo.
 *  - **o que ficou a consultar está fora do contrato**, escrito com todas as letras.
 *  - **nada inventado**: documento e endereço em branco; cláusulas jurídicas marcadas para revisão.
 */

const { test } = require('node:test');
const assert = require('node:assert');
const servicos = require('../src/core/servicos');
const propostas = require('../src/core/propostas');
const contrato = require('../src/core/contrato');
const { MARCA } = require('../src/core/marca');

function aprovada(escolha, extra = {}) {
  const base = {};
  servicos.criar(base, { nome: 'Cartão de Visita', preco: 150, prazoDias: 3, categoria: 'Material gráfico' });
  const p = propostas.criar(base, { cliente: 'Júlia', empresa: 'Clínica <Sorriso>', marcados: [{ id: 'logo' }, { id: 'completa' }], extras: [{ nome: 'Papelaria', valor: 200 }], outros: ['Material gráfico'], em: '2026-09-17', ...extra });
  propostas.aprovar(base, p.numero, { em: '2026-09-18', escolha });
  return p;
}

test('contrato a partir do aceite confirmado: opção, extras, sinal, prazo e o que ficou fora', () => {
  const p = aprovada({ opcao: 'Identidade Completa', adicionais: ['Papelaria'], pedidos: ['Material gráfico (Cartão de Visita)'], unico: 1200, mensal: 0 });
  const d = contrato.dados(p, { marca: MARCA, hoje: '2026-09-18' });
  assert.strictEqual(d.objeto.nome, 'Identidade Completa');
  assert.deepStrictEqual(d.objeto.adicionais, [{ nome: 'Papelaria', valor: 200 }]);
  assert.deepStrictEqual([d.valorUnico, d.sinal, d.prazoDias], [1200, 600, 10]);
  const h = contrato.html(d);
  assert.ok(h.includes('Valor total de <strong>R$ 1.200,00</strong>, pago 50% (<strong>R$ 600,00</strong>)'));
  assert.ok(h.includes('Pagamento à vista no Pix tem 10% de desconto.') && !h.includes('fila de produção'));
  assert.ok(h.includes('Material gráfico (Cartão de Visita) — <strong>não fazem parte deste contrato</strong>'));
  assert.ok(h.includes('Entrega em até <strong>10 dias úteis</strong>'));
  assert.ok(h.includes('Clínica &lt;Sorriso&gt;'), 'texto do cliente escapado');
  assert.ok(h.includes('ALEX NUNES DE EXEMPLO'));
  assert.strictEqual((h.match(/CPF\/CNPJ ____/g) || []).length, 1, 'documento do cliente em branco, não inventado');
  assert.ok(h.includes('CPF/CNPJ 00.000.000/0001-91'));
  assert.strictEqual((h.match(/endereço ____/g) || []).length, 2, 'endereços em branco');
  assert.strictEqual((h.match(/class="revisar-clausula"/g) || []).length, 4, 'cláusulas jurídicas marcadas');
  assert.ok(h.includes('Cidade Exemplo, 18 de setembro de 2026.'));
});

test('fechou por fora do botão: com uma opção só, usa ela; com várias, exige --opcao', () => {
  const p = aprovada(null);
  assert.throws(() => contrato.dados(p, { marca: MARCA, hoje: '2026-09-18' }), /--opcao \(1 a 2\)/);
  const d = contrato.dados(p, { marca: MARCA, indiceOpcao: 0, hoje: '2026-09-18' });
  assert.deepStrictEqual([d.objeto.nome, d.valorUnico, d.sinal], ['Logo Essencial', 500, 250]);
  const uma = aprovada(null, { marcados: [{ id: 'completa' }] });
  assert.strictEqual(contrato.dados(uma, { marca: MARCA, hoje: '2026-09-18' }).objeto.nome, 'Identidade Completa');
});

test('mensalidade: início, vencimento em branco e contrato mínimo; sem sinal de projeto', () => {
  const base = {};
  servicos.criar(base, { id: 'gestao', nome: 'Gestão', preco: 1000, prazoDias: 2, mensal: true, inclui: 'Instagram' });
  const p = propostas.criar(base, { cliente: 'Tiago', marcados: [{ id: 'gestao' }], contratoMinimoMeses: 3, em: '2026-09-17' });
  propostas.aprovar(base, p.numero, { em: '2026-09-18' });
  const d = contrato.dados(p, { marca: MARCA, hoje: '2026-09-18' });
  const h = contrato.html(d);
  assert.deepStrictEqual([d.valorUnico, d.valorMensal, d.sinal], [0, 1000, 0]);
  assert.ok(h.includes('Mensalidade de <strong>R$ 1.000,00</strong>'));
  assert.ok(h.includes('<strong>contrato mínimo de 3 meses</strong>'));
  assert.ok(h.includes('Início dos serviços em até <strong>2 dias úteis</strong>'));
  assert.ok(!h.includes('Valor total de'), 'sem sinal de 50% numa mensalidade');
});

test('só proposta aprovada vira contrato', () => {
  const base = {};
  const p = propostas.criar(base, { cliente: 'X', marcados: [{ id: 'logo' }], em: '2026-09-17' });
  assert.throws(() => contrato.dados(p, { marca: MARCA, hoje: '2026-09-18' }), /não está aprovada/);
});
