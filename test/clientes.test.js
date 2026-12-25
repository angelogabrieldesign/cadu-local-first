'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const clientes = require('../src/core/clientes');
const propostas = require('../src/core/propostas');

const nova = (base, extra = {}) => propostas.criar(base, { cliente: 'Tiago', empresa: 'Empresa Exemplo', marcados: [{ id: 'logo' }], em: '2026-09-17', ...extra });

test('a proposta cadastra o cliente; a segunda proposta reusa o cadastro, sem acento nem maiúscula importar', () => {
  const base = {};
  const p1 = nova(base);
  const p2 = nova(base, { cliente: 'tiago', empresa: 'EMPRESA EXEMPLO' });
  assert.strictEqual(base.clientes.length, 1);
  assert.strictEqual(p1.clienteId, p2.clienteId);
  assert.deepStrictEqual(clientes.listar(base)[0].propostas, ['2026-001', '2026-002']);
  const semEmpresa = nova(base, { empresa: '' });
  assert.strictEqual(semEmpresa.clienteId, p1.clienteId, 'o mesmo nome é a mesma pessoa (18/09/2026)');
  assert.strictEqual(base.clientes[0].origem, 'proposta');
});

test('o mesmo cliente com duas empresas: um cadastro, duas marcas, cada proposta na sua', () => {
  const base = {};
  const a = propostas.criar(base, { cliente: 'Davi Exemplo', empresa: 'Marca Exemplo E', marcados: [{ id: 'logo' }], em: '2026-09-18' });
  const b = propostas.criar(base, { cliente: 'Davi Exemplo', empresa: 'Bistrô do Davi', marcados: [{ id: 'logo' }], em: '2026-09-18' });

  assert.strictEqual(base.clientes.length, 1, 'é a mesma pessoa');
  assert.strictEqual(a.clienteId, b.clienteId);
  assert.deepStrictEqual(base.clientes[0].marcas.map((m) => m.nome), ['Marca Exemplo E', 'Bistrô do Davi']);
  assert.notStrictEqual(a.marcaId, b.marcaId, 'cada proposta é de uma marca');
  assert.strictEqual(b.marcaCriada, 'Bistrô do Davi', 'a marca nova é avisada, não criada em silêncio');
  assert.strictEqual(a.marcaCriada, undefined, 'a primeira marca nasce com o cadastro');
});

test('marca: renomear, arquivar e apagar — a que tem proposta não se apaga', () => {
  const base = {};
  const p = propostas.criar(base, { cliente: 'Davi Exemplo', empresa: 'Marca Exemplo E', marcados: [{ id: 'logo' }], em: '2026-09-18' });
  const c = base.clientes[0];
  const segunda = clientes.garantirMarca(base, c.id, 'Bistrô do Davi');

  clientes.marcaEditar(base, c.id, p.marcaId, { nome: 'Marca Exemplo F', instagram: '@marcaexemplof' });
  assert.strictEqual(c.empresa, 'Marca Exemplo F', 'a ficha mostra a marca principal');

  assert.throws(() => clientes.marcaApagar(base, c.id, p.marcaId), /arquive em vez de apagar/);
  clientes.marcaApagar(base, c.id, segunda.id);
  assert.deepStrictEqual(c.marcas.map((m) => m.nome), ['Marca Exemplo F']);

  clientes.marcaArquivar(base, c.id, p.marcaId);
  assert.strictEqual(c.empresa, '', 'sem marca ativa, a ficha fica só com a pessoa');
  assert.strictEqual(c.marcas.length, 1, 'arquivar não apaga o histórico');
});

test('base antiga: a empresa única do cadastro vira a primeira marca na abertura', () => {
  const base = { clientes: [{ id: 'c1', nome: 'Helena Exemplo', empresa: 'Lume', contato: '', instagram: '@lume', cidade: '', etapa: 'cliente', origem: 'proposta', criadoEm: '2026-09-15', contatos: [], notas: [] }] };
  clientes.garantir(base);
  assert.deepStrictEqual(base.clientes[0].marcas, [{ id: 'm1', nome: 'Lume', instagram: '@lume', observacao: '', ativo: true, criadoEm: '2026-09-15' }]);
});

test('etapas: proposta leva a "proposta enviada", aprovar a "cliente", recusar a "perdido" — só se não fechou antes', () => {
  const base = {};
  const c = clientes.criar(base, { nome: 'Ana', etapa: 'contato' });
  const p = nova(base, { cliente: 'Ana', empresa: '' });
  assert.strictEqual(p.clienteId, c.id);
  assert.strictEqual(c.etapa, 'proposta');
  propostas.aprovar(base, p.numero, { em: '2026-09-18' });
  assert.strictEqual(c.etapa, 'cliente');
  const outra = nova(base, { cliente: 'Ana', empresa: '' });
  assert.strictEqual(c.etapa, 'cliente', 'nova proposta não tira quem já é cliente do lugar');
  propostas.recusar(base, outra.numero);
  assert.strictEqual(c.etapa, 'cliente', 'recusar uma depois de já ter fechado outra não vira perdido');
  const b = clientes.criar(base, { nome: 'Bia' });
  const pb = nova(base, { cliente: 'Bia', empresa: '' });
  propostas.recusar(base, pb.numero);
  assert.strictEqual(b.etapa, 'perdido');
  nova(base, { cliente: 'Bia', empresa: '' });
  assert.strictEqual(b.etapa, 'proposta', 'perdido que recebe nova proposta volta para proposta');
});

test('base antiga: propostas sem cliente ganham cadastro na primeira abertura', () => {
  const base = {};
  const p = nova(base);
  propostas.aprovar(base, p.numero, { em: '2026-09-18' });
  delete base.clientes;
  delete p.clienteId;
  propostas.garantir(base);
  assert.strictEqual(base.clientes.length, 1);
  assert.strictEqual(base.clientes[0].etapa, 'cliente');
  assert.strictEqual(p.clienteId, base.clientes[0].id);
});

test('cadastro manual: sem nome ou repetido não entra; editar não duplica', () => {
  const base = {};
  const a = clientes.criar(base, { nome: 'João', empresa: 'Padaria', contato: '(74) 9999-0000' });
  assert.throws(() => clientes.criar(base, { nome: ' ' }), /precisa de um nome/);
  assert.throws(() => clientes.criar(base, { nome: 'joão', empresa: 'padaria' }), /já existe/);
  const b = clientes.criar(base, { nome: 'João' });
  assert.throws(() => clientes.editar(base, b.id, { empresa: 'Padaria' }), /já existe/);
  assert.throws(() => clientes.editar(base, a.id, { etapa: 'sumiu' }), /etapa inválida/);
  assert.strictEqual(clientes.editar(base, a.id, { instagram: '@padaria' }).instagram, '@padaria');
  assert.deepStrictEqual([a.id, b.id], ['c1', 'c2']);
});

test('contatos: o primeiro toque tira o cliente de "novos"; canal inválido é recusado', () => {
  const base = {};
  const c = clientes.criar(base, { nome: 'Bruno' });
  assert.strictEqual(c.etapa, 'novo', 'cliente cadastrado à mão nasce em Novos');
  clientes.registrarContato(base, c.id, { canal: 'instagram', em: '2026-09-15' });
  assert.strictEqual(c.etapa, 'contato');
  clientes.registrarContato(base, c.id, { canal: 'whatsapp', nota: 'mandou áudio', em: '2026-09-16' });
  assert.strictEqual(c.etapa, 'contato', 'daí para frente quem move é a proposta');
  assert.throws(() => clientes.registrarContato(base, c.id, { canal: 'pombo' }), /canal inválido/);
  assert.throws(() => clientes.registrarContato(base, c.id, { em: '2026-02-31' }), /inexistente/);
});

test('prospecção: 2 por dia útil, contando de segunda até hoje', () => {
  const base = {};
  const a = clientes.criar(base, { nome: 'A' });
  const b = clientes.criar(base, { nome: 'B' });
  clientes.registrarContato(base, a.id, { em: '2026-09-14' });
  clientes.registrarContato(base, b.id, { em: '2026-09-17' });
  clientes.registrarContato(base, a.id, { em: '2026-09-17' });
  clientes.registrarContato(base, b.id, { em: '2026-09-11' });
  assert.deepStrictEqual(clientes.prospeccao(base, { hoje: '2026-09-17' }), { hoje: 2, metaHoje: 2, semana: 3, metaSemana: 8, desde: '2026-09-14' });
  const domingo = clientes.prospeccao(base, { hoje: '2026-09-20' });
  assert.deepStrictEqual([domingo.metaHoje, domingo.metaSemana, domingo.desde], [0, 10, '2026-09-14'], 'domingo: sem meta no dia, semana cheia');
});

test('base antiga: as etapas de cinco viram as de nove, na abertura', () => {
  const base = {
    clientes: [
      { id: 'c1', nome: 'Tiago', etapa: 'conversa', contatos: [], notas: [] },
      { id: 'c2', nome: 'Helena', etapa: 'fechado', contatos: [], notas: [] },
      { id: 'c3', nome: 'Igor', etapa: 'proposta', contatos: [], notas: [] },
      { id: 'c4', nome: 'Quem foi', etapa: 'perdido', contatos: [], notas: [] },
    ],
  };
  const lista = clientes.listar(base);
  assert.deepStrictEqual(
    lista.map((c) => [c.nome, c.etapa]).sort(),
    [['Helena', 'cliente'], ['Tiago', 'contato'], ['Quem foi', 'perdido'], ['Igor', 'proposta']].sort(),
  );
  // Toda etapa gravada existe no quadro novo — ninguém some numa coluna que não há.
  for (const c of lista) assert.ok(clientes.ETAPAS.includes(c.etapa), `${c.nome}: ${c.etapa}`);
});

test('lista com busca e filtros: acha por qualquer campo, e sem acento', () => {
  const base = {};
  const a = clientes.criar(base, { nome: 'Helena Exemplo', empresa: 'Lume', contato: '+55 74 99999-0001', cidade: 'Cidade Exemplo' });
  const b = clientes.criar(base, { nome: 'Tiago', empresa: 'Empresa Exemplo', instagram: '@empresaexemplo' });
  nova(base, { cliente: 'Helena Exemplo', empresa: 'Lume' });

  const so = (opcoes) => clientes.listar(base, opcoes).map((c) => c.nome);
  assert.deepStrictEqual(so({ busca: 'helena' }), ['Helena Exemplo'], 'sem acento acha quem tem acento');
  assert.deepStrictEqual(so({ busca: 'LUME' }), ['Helena Exemplo'], 'maiúscula não atrapalha');
  assert.deepStrictEqual(so({ busca: '@empresa' }), ['Tiago'], 'acha pelo Instagram');
  assert.deepStrictEqual(so({ busca: 'cidade exemplo' }), ['Helena Exemplo'], 'acha pela cidade');
  assert.deepStrictEqual(so({ busca: '2026-001' }), ['Helena Exemplo'], 'acha pelo número da proposta');
  assert.deepStrictEqual(so({ busca: 'ninguém' }), []);

  // Ativo é quem tem proposta aberta ou virou cliente.
  assert.deepStrictEqual(so({ ativo: true }), ['Helena Exemplo']);
  assert.deepStrictEqual(so({ ativo: false }), ['Tiago']);
  const helena = clientes.listar(base).find((c) => c.nome === 'Helena Exemplo');
  assert.strictEqual(helena.ultimaProposta.numero, '2026-001');
  assert.strictEqual(clientes.listar(base).find((c) => c.nome === 'Tiago').ultimaProposta, null);
  assert.strictEqual(b.id, 'c2');
});

test('mover guarda de onde o cliente veio', () => {
  const base = {};
  const c = clientes.criar(base, { nome: 'Ana' });
  clientes.mover(base, c.id, 'negociacao', { em: '2026-09-18T10:00' });
  clientes.mover(base, c.id, 'cliente', { em: '2026-09-19T10:00' });
  assert.strictEqual(c.etapa, 'cliente');
  assert.deepStrictEqual(c.movimentos, [
    { de: 'novo', para: 'negociacao', em: '2026-09-18T10:00' },
    { de: 'negociacao', para: 'cliente', em: '2026-09-19T10:00' },
  ]);
  // Mover para onde já está não vira linha no histórico.
  clientes.mover(base, c.id, 'cliente');
  assert.strictEqual(c.movimentos.length, 2);
  assert.throws(() => clientes.mover(base, c.id, 'inventada'), /etapa inválida/);
});

test('cliente com proposta se arquiva, não se apaga', () => {
  const base = {};
  const comHistorico = clientes.criar(base, { nome: 'Helena' });
  nova(base, { cliente: 'Helena', empresa: '' });
  const errado = clientes.criar(base, { nome: 'Cadastro errado' });

  assert.throws(() => clientes.apagar(base, comHistorico.id), /arquive em vez de apagar/);
  clientes.arquivar(base, comHistorico.id);
  assert.deepStrictEqual(clientes.listar(base).map((c) => c.nome), ['Cadastro errado'], 'arquivado sai da lista');
  assert.deepStrictEqual(clientes.listar(base, { arquivados: true }).map((c) => c.nome), ['Helena']);
  clientes.arquivar(base, comHistorico.id, { arquivado: false });
  assert.strictEqual(clientes.listar(base).length, 2, 'e volta quando ele quiser');

  clientes.apagar(base, errado.id);
  assert.deepStrictEqual(clientes.listar(base).map((c) => c.nome), ['Helena'], 'quem nunca teve nada some de verdade');
});
