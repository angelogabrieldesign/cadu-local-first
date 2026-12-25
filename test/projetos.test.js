'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const projetos = require('../src/core/projetos');
const clientes = require('../src/core/clientes');
const propostas = require('../src/core/propostas');

function cenario() {
  const base = {};
  const c = clientes.criar(base, { nome: 'Helena Exemplo', empresa: 'Lume', em: '2026-09-01' });
  return { base, cliente: c };
}

test('o projeto de identidade visual nasce com as demandas do roteiro dele', () => {
  const { base, cliente } = cenario();
  const p = projetos.criar(base, { clienteId: cliente.id, marcaId: 'm1', nome: 'Identidade Visual — Lume', tipo: 'identidade', em: '2026-09-18T09:00' });

  assert.deepStrictEqual(p.demandas.map((d) => d.titulo), projetos.ROTEIROS.identidade.demandas);
  assert.ok(p.demandas.every((d) => d.etapa === 'a-fazer' && d.prioridade === 'normal'));
  assert.strictEqual(p.status, 'aberto');
  assert.strictEqual(projetos.andamento(p, { hoje: '2026-09-18' }).porcento, 0);
});

test('projeto sem roteiro fica vazio, para quem monta a lista à mão', () => {
  const { base, cliente } = cenario();
  const p = projetos.criar(base, { clienteId: cliente.id, nome: 'Peças avulsas', tipo: 'outro' });
  assert.deepStrictEqual(p.demandas, []);
});

test('mover guarda a passagem e o andamento acompanha', () => {
  const { base, cliente } = cenario();
  const p = projetos.criar(base, { clienteId: cliente.id, nome: 'Identidade', tipo: 'identidade', em: '2026-09-18T09:00' });
  const primeira = p.demandas[0];

  projetos.mover(base, p.id, primeira.id, 'fazendo', { em: '2026-09-18T10:00' });
  projetos.mover(base, p.id, primeira.id, 'com-cliente', { em: '2026-09-19T15:00' });

  assert.deepStrictEqual(primeira.historico.map((h) => h.texto), ['criada', 'A fazer → Fazendo', 'Fazendo → Com o cliente']);
  const a = projetos.andamento(p, { hoje: '2026-09-19' });
  assert.deepStrictEqual([a.total, a.prontas, a.comCliente], [8, 0, 1]);
  assert.strictEqual(projetos.mover(base, p.id, primeira.id, 'com-cliente').historico.length, 3, 'mover para a mesma etapa não repete');
});

test('todas prontas anotam o fim, mas quem conclui o projeto é ele', () => {
  const { base, cliente } = cenario();
  const p = projetos.criar(base, { clienteId: cliente.id, nome: 'Cardápio', tipo: 'material', em: '2026-09-18T09:00' });
  for (const d of p.demandas) projetos.mover(base, p.id, d.id, 'pronto', { em: '2026-09-20T10:00' });

  assert.strictEqual(p.status, 'aberto', 'o app não encerra o projeto sozinho');
  assert.ok(p.historico.some((h) => h.texto === 'todas as demandas prontas'));
  assert.strictEqual(projetos.andamento(p, { hoje: '2026-09-20' }).porcento, 100);

  projetos.editar(base, p.id, { status: 'concluido' }, { em: '2026-09-21T09:00' });
  assert.deepStrictEqual([p.status, p.concluidoEm], ['concluido', '2026-09-21']);
});

test('a demanda ganha comentário, arquivo e prazo — e o que falta é recusado', () => {
  const { base, cliente } = cenario();
  const p = projetos.criar(base, { clienteId: cliente.id, nome: 'Identidade', tipo: 'identidade' });
  const d = p.demandas[0];

  projetos.comentar(base, p.id, d.id, 'ela pediu o símbolo mais fechado', { em: '2026-09-18T11:00' });
  projetos.anexar(base, p.id, d.id, { nome: 'logo-v1.png', link: 'https://drive.google.com/x', em: '2026-09-18T11:05' });
  projetos.editarDemanda(base, p.id, d.id, { prazo: '2026-09-25', prioridade: 'alta', responsavel: 'Paula' });

  assert.strictEqual(d.comentarios[0].quem, 'Alex');
  assert.strictEqual(d.arquivos[0].link, 'https://drive.google.com/x');
  assert.deepStrictEqual([d.prazo, d.prioridade, d.responsavel], ['2026-09-25', 'alta', 'Paula']);
  assert.throws(() => projetos.comentar(base, p.id, d.id, '   '), /vazio/);
  assert.throws(() => projetos.anexar(base, p.id, d.id, { nome: '', link: '' }), /nome ou de um link/);
  assert.throws(() => projetos.editarDemanda(base, p.id, d.id, { prioridade: 'depois' }), /prioridade inválida/);
});

test('para hoje: atrasadas primeiro, e o que está pronto não aparece', () => {
  const { base, cliente } = cenario();
  const p = projetos.criar(base, { clienteId: cliente.id, marcaId: 'm1', nome: 'Identidade', tipo: 'identidade' });
  const [logo, secundaria, simbolo] = p.demandas;
  projetos.editarDemanda(base, p.id, logo.id, { prazo: '2026-09-15' });
  projetos.editarDemanda(base, p.id, secundaria.id, { prazo: '2026-09-18' });
  projetos.editarDemanda(base, p.id, simbolo.id, { prazo: '2026-09-30' });
  projetos.mover(base, p.id, logo.id, 'pronto', { em: '2026-09-17T10:00' });

  const hoje = projetos.paraHoje(base, { hoje: '2026-09-18' });
  assert.deepStrictEqual(hoje.map((x) => x.titulo), ['Logo secundária']);
  assert.strictEqual(hoje[0].cliente, 'Helena Exemplo · Lume');

  projetos.mover(base, p.id, secundaria.id, 'fazendo', { em: '2026-09-18T10:00' });
  const depois = projetos.paraHoje(base, { hoje: '2026-09-22' });
  assert.deepStrictEqual(depois.map((x) => [x.titulo, x.atrasada, x.diasDeAtraso]), [['Logo secundária', true, 4]]);
});

test('projeto atrasado é o que passou do prazo com demanda em aberto', () => {
  const { base, cliente } = cenario();
  const p = projetos.criar(base, { clienteId: cliente.id, nome: 'Identidade', tipo: 'material', prazo: '2026-09-15' });
  assert.strictEqual(projetos.andamento(p, { hoje: '2026-09-18' }).atrasado, true);

  for (const d of p.demandas) projetos.mover(base, p.id, d.id, 'pronto', { em: '2026-09-18T10:00' });
  assert.strictEqual(projetos.andamento(p, { hoje: '2026-09-18' }).atrasado, false, 'entregue não é atrasado');
});

test('o projeto nasce da proposta fechada, com o tipo lido do que foi vendido', () => {
  const base = {};
  const p = propostas.criar(base, { cliente: 'Helena Exemplo', empresa: 'Lume', marcados: [{ id: 'logo' }, { id: 'completa' }], em: '2026-09-18' });
  propostas.aprovar(base, p.numero, { escolha: { opcao: 'Identidade Completa', unico: 1000, mensal: 0, em: '2026-09-18' } });

  const projeto = projetos.daProposta(base, p.numero, { em: '2026-09-18T09:00' });
  assert.strictEqual(projeto.tipo, 'identidade');
  assert.strictEqual(projeto.nome, 'Identidade visual — Lume');
  assert.deepStrictEqual([projeto.clienteId, projeto.marcaId, projeto.propostaNumero], [p.clienteId, p.marcaId, p.numero]);
  assert.strictEqual(projetos.daProposta(base, p.numero).id, projeto.id, 'chamar de novo não cria um segundo projeto');
});

test('o mesmo cliente com duas marcas tem dois projetos separados', () => {
  const base = {};
  const a = propostas.criar(base, { cliente: 'Davi Exemplo', empresa: 'Marca Exemplo E', marcados: [{ id: 'logo' }], em: '2026-09-18' });
  const b = propostas.criar(base, { cliente: 'Davi Exemplo', empresa: 'Bistrô do Davi', marcados: [{ id: 'logo' }], em: '2026-09-18' });
  for (const p of [a, b]) propostas.aprovar(base, p.numero, { escolha: { opcao: 'LOGO', unico: 300, mensal: 0, em: '2026-09-18' } });

  const um = projetos.daProposta(base, a.numero);
  const dois = projetos.daProposta(base, b.numero);
  assert.notStrictEqual(um.id, dois.id);
  assert.notStrictEqual(um.marcaId, dois.marcaId);
  assert.deepStrictEqual(projetos.listar(base).map((x) => x.cliente), ['Davi Exemplo · Bistrô do Davi', 'Davi Exemplo · Marca Exemplo E']);
});

test('o que não se aceita: tipo inventado, projeto sem nome, demanda sem título', () => {
  const { base, cliente } = cenario();
  assert.throws(() => projetos.criar(base, { clienteId: cliente.id, nome: 'X', tipo: 'filme' }), /tipo inválido/);
  assert.throws(() => projetos.criar(base, { clienteId: cliente.id, nome: '  ' }), /precisa de um nome/);
  const p = projetos.criar(base, { clienteId: cliente.id, nome: 'X' });
  assert.throws(() => projetos.adicionar(base, p.id, { titulo: '' }), /precisa de um título/);
  assert.throws(() => projetos.mover(base, p.id, 'd9', 'fazendo'), /não é do projeto/);
});

test('o quadro devolve as seis etapas, na ordem do trabalho', () => {
  const { base, cliente } = cenario();
  const p = projetos.criar(base, { clienteId: cliente.id, nome: 'Identidade', tipo: 'identidade' });
  projetos.mover(base, p.id, p.demandas[0].id, 'fazendo');
  const q = projetos.quadro(p);
  assert.deepStrictEqual(q.map((x) => x.etapa), projetos.ETAPAS);
  assert.strictEqual(q.find((x) => x.etapa === 'fazendo').demandas.length, 1);
  assert.strictEqual(q.find((x) => x.etapa === 'a-fazer').demandas.length, 7);
});

/**
 * O encaixe com o resto: fechar a proposta abre o projeto, e o que vence entra na lista do dia.
 */
const acoes = require('../src/core/acoes');
const funil = require('../src/core/funil');
const { MARCA } = require('../src/core/marca');

test('confirmar o fechamento abre o projeto com as demandas prontas', () => {
  const base = {};
  const p = propostas.criar(base, { cliente: 'Helena Exemplo', empresa: 'Lume', marcados: [{ id: 'logo' }, { id: 'completa' }], em: '2026-09-18' });
  const r = acoes.confirmar(base, p.numero, { fechouPorFora: true });

  assert.strictEqual(r.projeto.tipo, 'identidade');
  assert.strictEqual(r.projeto.demandas.length, projetos.ROTEIROS.identidade.demandas.length);
  assert.strictEqual(projetos.garantir(base).length, 1);
});

test('a fase do cliente conta quantas demandas ficaram prontas', () => {
  const base = {};
  const p = propostas.criar(base, { cliente: 'Helena Exemplo', empresa: 'Lume', marcados: [{ id: 'logo' }], em: '2026-09-18' });
  acoes.confirmar(base, p.numero, { fechouPorFora: true });
  propostas.registrarPagamento(base, p.numero, { parte: 'sinal', valor: 150, em: '2026-09-18' });
  const projeto = projetos.garantir(base)[0];
  // Briefing respondido: sem isso a fase para no briefing, que é o passo anterior.
  base.briefings = [{ id: 'b1', propostaNumero: p.numero, perguntas: [], respostas: {}, respondidoEm: '2026-09-18' }];
  projetos.mover(base, projeto.id, projeto.demandas[0].id, 'pronto', { em: '2026-09-18T10:00' });

  const fase = funil.faseDoCliente(base, p.clienteId);
  assert.strictEqual(fase.rotulo, `Em produção · 1 de ${projeto.demandas.length}`);
  assert.strictEqual(fase.projetoId, projeto.id);
});

test('demanda vencida vira linha em "o que fazer hoje", junto das pendências comerciais', () => {
  const base = {};
  const p = propostas.criar(base, { cliente: 'Helena Exemplo', empresa: 'Lume', marcados: [{ id: 'logo' }], em: '2026-09-10' });
  acoes.confirmar(base, p.numero, { fechouPorFora: true });
  const projeto = projetos.garantir(base)[0];
  projetos.editarDemanda(base, projeto.id, projeto.demandas[0].id, { prazo: '2026-09-15' });

  const linha = funil.pendencias(base, { hoje: '2026-09-18', marca: MARCA }).find((x) => x.tipo === 'demanda');
  assert.strictEqual(linha.prioridade, 2);
  assert.match(linha.texto, /venceu 15\/09 \(há 3 dias\)/);
  assert.strictEqual(linha.cliente, 'Helena Exemplo · Lume');
  assert.strictEqual(linha.followup, null, 'demanda de produção não tem mensagem para o cliente');
});

test('o tipo vem da categoria do serviço, não do nome da opção', () => {
  const base = {};
  // "Identidade Completa" não tem "identidade" no nome — quem sabe é a tabela de serviços.
  const p = propostas.criar(base, { cliente: 'Helena Exemplo', empresa: 'Lume', marcados: [{ id: 'completa' }], em: '2026-09-18' });
  propostas.aprovar(base, p.numero, { escolha: { opcao: 'Identidade Completa', unico: 1000, mensal: 0, em: '2026-09-18' } });
  assert.strictEqual(projetos.tipoDaProposta(base, propostas.buscar(base, p.numero)), 'identidade');
  assert.strictEqual(projetos.daProposta(base, p.numero).demandas.length, 8);
});

test('thumbnail é tipo de projeto, e a venda de thumbs nasce nele', () => {
  // projeto de thumbnail não pode cair em "Outro"
  assert.strictEqual(projetos.ROTEIROS.thumbnail.rotulo, 'Thumbnail');
  const base = {};
  const p = propostas.criar(base, { cliente: 'Cliente Teste', empresa: 'Canal Teste', marcados: [{ id: 'thumbnail-mensal' }], em: '2026-11-17' });
  propostas.aprovar(base, p.numero, { escolha: { opcao: p.opcoes[0].nome, unico: 0, mensal: 300, em: '2026-11-17' } });
  assert.strictEqual(projetos.tipoDaProposta(base, propostas.buscar(base, p.numero)), 'thumbnail');
  assert.strictEqual(projetos.daProposta(base, p.numero).tipo, 'thumbnail');
});
