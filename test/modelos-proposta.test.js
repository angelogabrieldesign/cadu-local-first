'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const servicos = require('../src/core/servicos');
const propostas = require('../src/core/propostas');
const modelos = require('../src/core/modelos-proposta');

function base() {
  const b = {};
  servicos.criar(b, { id: 'insta', nome: 'Instagram', preco: 700, prazoDias: 2, mensal: true, inclui: 'Posts' });
  servicos.criar(b, { id: 'market', nome: 'Marketplace', preco: 500, prazoDias: 5, mensal: true, inclui: 'Anúncios' });
  servicos.criar(b, { nome: 'Cartão de Visita', preco: 150, prazoDias: 3, categoria: 'Material gráfico' });
  return b;
}

const semCliente = (p) => {
  const { numero, id, cliente, clienteId, marcaId, marcaCriada, enviadaEm, validaAte, publicacao, ...resto } = p;
  return resto;
};

test('modelo tirado de uma proposta gera a mesma proposta para outro cliente', () => {
  const b = base();
  const original = propostas.criar(b, {
    cliente: 'Tiago', empresa: 'Empresa Exemplo', tipo: 'personalizada',
    pacotes: [{ nome: 'Gestão', ids: ['insta', 'market'], valor: 1000 }],
    marcados: [{ id: 'logo', valor: 350 }],
    extras: [{ nome: 'Produtos em 3D', valor: 'consultar', por: 'Oficina 3D' }, { nome: 'Cartão', valor: 90 }],
    outros: ['Material gráfico'],
    contratoMinimoMeses: 3, validadeDias: 7, observacao: 'Obs.',
    ocultar: ['etapas'], secoesPersonalizadas: [{ titulo: 'Oi', texto: ['texto'] }],
    portfolioIds: ['marca-b', 'marca-a'],
    em: '2026-09-17',
  });
  modelos.salvar(b, 'Gestão Mensal', modelos.deProposta(original));
  const outra = propostas.criar(b, { ...modelos.aplicar(b, 'gestao mensal'), cliente: 'Júlia', em: '2026-09-17' });
  assert.deepStrictEqual(semCliente(outra), semCliente(original));
});

test('o que é passado na hora vence o modelo; cliente nunca vem do modelo', () => {
  const b = base();
  modelos.salvar(b, 'id visual', { marcados: [{ id: 'logo' }, { id: 'completa' }], validadeDias: 15, outros: ['Material gráfico'] });
  const params = modelos.aplicar(b, 'ID VISUAL', { validadeDias: 5, cliente: 'X' });
  assert.strictEqual(params.validadeDias, 5);
  assert.ok(!('cliente' in params), 'cliente não é campo de modelo');
  assert.deepStrictEqual(params.outros, ['Material gráfico']);
  params.marcados.push({ id: 'x' });
  assert.strictEqual(modelos.buscar(b, 'id-visual').params.marcados.length, 2, 'aplicar devolve cópia');
});

test('modelo quebrado não é salvo; nome repetido só com substituir', () => {
  const b = base();
  assert.throws(() => modelos.salvar(b, 'vazio', { validadeDias: 5 }), /pelo menos um serviço/);
  assert.throws(() => modelos.salvar(b, 'fantasma', { marcados: [{ id: 'nao-existe' }] }), /não existe/);
  assert.throws(() => modelos.salvar(b, 'misto', { pacotes: [{ nome: 'M', ids: ['insta', 'logo'] }] }), /mistura/);
  assert.strictEqual(modelos.garantir(b).length, 0);
  assert.strictEqual((b.propostas || []).length, 0, 'o teste do modelo não gera proposta na base de verdade');
  modelos.salvar(b, 'a', { marcados: [{ id: 'logo' }] });
  assert.throws(() => modelos.salvar(b, 'A', { marcados: [{ id: 'completa' }] }), /já existe/);
  modelos.salvar(b, 'A', { marcados: [{ id: 'completa' }] }, { substituir: true });
  assert.deepStrictEqual(modelos.buscar(b, 'a').params.marcados, [{ id: 'completa' }]);
  modelos.remover(b, 'a');
  assert.throws(() => modelos.buscar(b, 'a'), /não existe/);
});
