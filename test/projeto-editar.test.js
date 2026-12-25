'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const clientes = require('../src/core/clientes');
const projetos = require('../src/core/projetos');
const contratos = require('../src/core/contratos');

/**
 * O que estes testes protegem: o projeto que nasceu errado se conserta inteiro, sem apagar e
 * refazer. E o conserto não deixa lixo para trás — o caso que dói é a troca de cliente com a
 * marca do dono antigo pendurada, que faria o projeto apontar para uma marca que não é de
 * ninguém e some da tela sem ninguém entender por quê.
 */

function comDoisClientes() {
  const base = {};
  const davi = clientes.criar(base, { nome: 'Davi Exemplo', empresa: 'Marca Exemplo G', telefone: '74999990003', em: '2026-09-01' });
  const ana = clientes.criar(base, { nome: 'Ana Lume', empresa: 'Lume', telefone: '74999990004', em: '2026-09-01' });
  return { base, davi, ana };
}

test('o nome do projeto se conserta depois de criado, e não pode ficar vazio', () => {
  const { base, davi } = comDoisClientes();
  const p = projetos.criar(base, { clienteId: davi.id, nome: 'Identidade', em: '2026-09-02' });

  assert.equal(projetos.editar(base, p.id, { nome: '  Identidade — Marca Exemplo G ' }, { em: '2026-09-21T09:00' }).nome, 'Identidade — Marca Exemplo G');
  assert.throws(() => projetos.editar(base, p.id, { nome: '   ' }), /precisa de um nome/);
  assert.equal(projetos.buscar(base, p.id).nome, 'Identidade — Marca Exemplo G', 'a recusa não pode deixar o nome pela metade');
});

test('o tipo muda sem levar as demandas junto; tipo inventado é recusado com a lista', () => {
  const { base, davi } = comDoisClientes();
  const p = projetos.criar(base, { clienteId: davi.id, nome: 'Trabalho do Davi', tipo: 'outro', em: '2026-09-02' });
  projetos.adicionar(base, p.id, { titulo: 'Logo', em: '2026-09-03' });

  projetos.editar(base, p.id, { tipo: 'identidade' }, { em: '2026-09-21T09:00' });
  assert.equal(projetos.buscar(base, p.id).tipo, 'identidade');
  assert.equal(projetos.buscar(base, p.id).demandas.length, 1, 'trocar a etiqueta não refaz o roteiro nem duplica peça');
  assert.ok(projetos.buscar(base, p.id).historico.some((h) => h.texto === 'tipo: Identidade visual'));

  assert.throws(() => projetos.editar(base, p.id, { tipo: 'panfleto' }), /tipo inválido: "panfleto".*identidade/);
  assert.equal(projetos.buscar(base, p.id).tipo, 'identidade');
});

test('projeto que muda de cliente não leva a marca do dono antigo', () => {
  const { base, davi, ana } = comDoisClientes();
  const p = projetos.criar(base, { clienteId: davi.id, marcaId: 'm1', nome: 'Identidade', em: '2026-09-02' });

  projetos.editar(base, p.id, { clienteId: ana.id }, { em: '2026-09-21T09:00' });
  assert.equal(projetos.buscar(base, p.id).clienteId, ana.id);
  assert.equal(projetos.buscar(base, p.id).marcaId, null, 'a marca m1 é do Davi — ficar pendurada apontaria para o nada');
  assert.ok(projetos.buscar(base, p.id).historico.some((h) => h.texto === 'cliente: Ana Lume'));

  projetos.editar(base, p.id, { clienteId: davi.id, marcaId: 'm1' }, { em: '2026-09-21T09:10' });
  assert.equal(projetos.buscar(base, p.id).marcaId, 'm1');
  assert.ok(projetos.buscar(base, p.id).historico.some((h) => h.texto === 'cliente: Davi Exemplo · Marca Exemplo G'));

  const bistro = clientes.garantirMarca(base, davi.id, 'Bistrô do Davi');
  assert.throws(() => projetos.editar(base, p.id, { clienteId: ana.id, marcaId: bistro.id }), /marca "m2" não é de Ana Lume/);
  assert.throws(() => projetos.editar(base, p.id, { clienteId: 'c99' }), /cliente "c99" não encontrado/);
  assert.equal(projetos.buscar(base, p.id).clienteId, davi.id, 'nenhuma recusa pode deixar o projeto no meio do caminho');
});

test('a marca troca sozinha, dentro do mesmo cliente, e some quando ele manda', () => {
  const { base, davi } = comDoisClientes();
  const bistro = clientes.garantirMarca(base, davi.id, 'Bistrô do Davi');
  const p = projetos.criar(base, { clienteId: davi.id, marcaId: 'm1', nome: 'Social media', tipo: 'social', em: '2026-09-02' });

  projetos.editar(base, p.id, { marcaId: bistro.id }, { em: '2026-09-21T09:00' });
  assert.equal(projetos.buscar(base, p.id).clienteId, davi.id, 'mexer só na marca não pode mexer no cliente');
  assert.equal(projetos.buscar(base, p.id).marcaId, bistro.id);
  assert.ok(projetos.buscar(base, p.id).historico.some((h) => h.texto === 'marca: Bistrô do Davi'));

  projetos.editar(base, p.id, { marcaId: null }, { em: '2026-09-21T09:10' });
  assert.equal(projetos.buscar(base, p.id).marcaId, null);
  assert.ok(projetos.buscar(base, p.id).historico.some((h) => h.texto === 'sem marca'));
});

test('a etiqueta de projeto pessoal liga e desliga', () => {
  const { base, ana } = comDoisClientes();
  const p = projetos.criar(base, { clienteId: ana.id, nome: 'Portfólio', em: '2026-09-02' });
  assert.equal(projetos.buscar(base, p.id).pessoal, false);

  projetos.editar(base, p.id, { pessoal: true }, { em: '2026-09-21T09:00' });
  assert.equal(projetos.listar(base, { clienteId: ana.id })[0].pessoal, true);

  projetos.editar(base, p.id, { pessoal: false }, { em: '2026-09-21T09:10' });
  assert.equal(projetos.listar(base, { clienteId: ana.id })[0].pessoal, false, 'cliente comum: desligar tem que valer na lista também');
});

test('prazo em branco tira o prazo do projeto', () => {
  const { base, davi } = comDoisClientes();
  const p = projetos.criar(base, { clienteId: davi.id, nome: 'Site', tipo: 'site', prazo: '2026-10-05', em: '2026-09-02' });

  projetos.editar(base, p.id, { prazo: '2026-10-20' }, { em: '2026-09-21T09:00' });
  assert.equal(projetos.buscar(base, p.id).prazo, '2026-10-20');

  projetos.editar(base, p.id, { prazo: '' }, { em: '2026-09-21T09:10' });
  assert.equal(projetos.buscar(base, p.id).prazo, null, 'prazo em branco é "combinamos outra coisa", não 1970');
});

test('o contrato ligado ao projeto é do mesmo cliente, ou não é de ninguém', () => {
  const { base, davi, ana } = comDoisClientes();
  const p = projetos.criar(base, { clienteId: davi.id, nome: 'Social media', tipo: 'social', em: '2026-09-02' });
  const doDavi = contratos.criar(base, { clienteId: davi.id, servico: 'Social media', valor: 1500, inicio: '2026-09-05' });
  const daAna = contratos.criar(base, { clienteId: ana.id, servico: 'Social media', valor: 1200, inicio: '2026-09-05' });

  projetos.editar(base, p.id, { contratoId: doDavi.id }, { em: '2026-09-21T09:00' });
  assert.equal(projetos.buscar(base, p.id).contratoId, doDavi.id);

  assert.throws(() => projetos.editar(base, p.id, { contratoId: daAna.id }), /é de outro cliente/);
  assert.equal(projetos.buscar(base, p.id).contratoId, doDavi.id);

  projetos.editar(base, p.id, { contratoId: null }, { em: '2026-09-21T09:10' });
  assert.equal(projetos.buscar(base, p.id).contratoId, null);
});
