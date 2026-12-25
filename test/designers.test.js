'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const designers = require('../src/core/designers');
const projetos = require('../src/core/projetos');
const clientes = require('../src/core/clientes');
const propostas = require('../src/core/propostas');

function cenario() {
  const base = {};
  const c = clientes.criar(base, { nome: 'Helena Exemplo', empresa: 'Lume', em: '2026-09-01' });
  const projeto = projetos.criar(base, { clienteId: c.id, nome: 'Identidade — Lume', tipo: 'identidade', em: '2026-09-18T09:00' });
  const joao = designers.criar(base, { nome: 'João', contato: '+55 74 90000-0000', especialidades: ['identidade', 'social'], capacidade: 2, valorPadrao: 150, em: '2026-09-18' });
  return { base, cliente: c, projeto, joao };
}

test('cadastro enxuto: nome obrigatório, sem repetido, e inativo sai das escolhas', () => {
  const { base, joao } = cenario();
  assert.throws(() => designers.criar(base, { nome: '  ' }), /precisa de um nome/);
  assert.throws(() => designers.criar(base, { nome: 'joão' }), /já existe João/);

  designers.inativar(base, joao.id);
  assert.deepStrictEqual(designers.listar(base, { ativos: true }), []);
  assert.strictEqual(designers.listar(base).length, 1, 'inativo continua na lista completa');
});

test('atribuir traz o valor padrão do designer e NÃO move a demanda de etapa', () => {
  const { base, projeto, joao } = cenario();
  const d = projeto.demandas[0];
  projetos.atribuir(base, projeto.id, d.id, joao.id, { em: '2026-09-18T10:00' });

  assert.deepStrictEqual([d.designerId, d.responsavel, d.custo, d.etapa], [joao.id, 'João', 150, 'a-fazer']);
  assert.ok(d.historico.some((h) => h.texto === 'atribuída a João'));

  projetos.atribuir(base, projeto.id, d.id, null, { em: '2026-09-18T11:00' });
  assert.deepStrictEqual([d.designerId, d.responsavel], [null, '']);
  assert.ok(d.historico.some((h) => h.texto === 'voltou para você'));
});

test('designer → revisão interna → cliente: aprovar só vale em revisão', () => {
  const { base, projeto, joao } = cenario();
  const d = projeto.demandas[0];
  projetos.atribuir(base, projeto.id, d.id, joao.id);

  assert.throws(() => projetos.aprovarInterno(base, projeto.id, d.id), /não está em revisão/);
  projetos.mover(base, projeto.id, d.id, 'revisao', { em: '2026-09-19T09:00' });
  projetos.aprovarInterno(base, projeto.id, d.id, { nota: 'ficou bom, pode mandar', em: '2026-09-19T10:00' });

  assert.strictEqual(d.etapa, 'com-cliente');
  assert.strictEqual(d.comentarios[0].texto, 'ficou bom, pode mandar');
  assert.ok(d.historico.some((h) => h.texto === 'aprovada na revisão interna'));
});

test('devolver exige motivo, volta para fazendo e pode remarcar o prazo', () => {
  const { base, projeto, joao } = cenario();
  const d = projeto.demandas[0];
  projetos.atribuir(base, projeto.id, d.id, joao.id);
  projetos.mover(base, projeto.id, d.id, 'revisao', { em: '2026-09-19T09:00' });

  assert.throws(() => projetos.devolver(base, projeto.id, d.id, { motivo: '   ' }), /diga o que precisa mudar/);
  projetos.devolver(base, projeto.id, d.id, { motivo: 'o símbolo ficou pesado', prazo: '2026-09-22', em: '2026-09-19T11:00' });

  assert.strictEqual(d.etapa, 'fazendo');
  assert.strictEqual(d.prazo, '2026-09-22');
  assert.strictEqual(d.comentarios[0].texto, 'o símbolo ficou pesado');
});

test('a carga do designer conta o que está em aberto, e capacidade cheia só avisa', () => {
  const { base, projeto, joao } = cenario();
  const [a, b, c] = projeto.demandas;
  for (const d of [a, b]) projetos.atribuir(base, projeto.id, d.id, joao.id);
  projetos.editarDemanda(base, projeto.id, a.id, { prazo: '2026-09-15' });

  const [linha] = designers.listar(base, { hoje: '2026-09-18' });
  assert.deepStrictEqual([linha.carga.emAberto, linha.carga.atrasadas, linha.carga.custoEmAberto], [2, 1, 300]);
  assert.strictEqual(linha.lotado, true, 'capacidade 2 com 2 em aberto');

  projetos.atribuir(base, projeto.id, c.id, joao.id);
  assert.strictEqual(designers.listar(base)[0].carga.emAberto, 3, 'passar da capacidade é permitido — o app avisa, não impede');

  projetos.mover(base, projeto.id, a.id, 'pronto', { em: '2026-09-19T10:00' });
  const depois = designers.carga(base, joao.id, { hoje: '2026-09-19' });
  assert.deepStrictEqual([depois.concluidas, depois.emAberto, depois.custoPago], [1, 2, 150]);
});

test('os números da operação separam o que é dele do que está com designer', () => {
  const { base, projeto, joao } = cenario();
  const [a, b, c] = projeto.demandas;
  projetos.atribuir(base, projeto.id, a.id, joao.id);
  projetos.atribuir(base, projeto.id, b.id, joao.id);
  projetos.mover(base, projeto.id, a.id, 'revisao', { em: '2026-09-18T10:00' });
  projetos.mover(base, projeto.id, c.id, 'com-cliente', { em: '2026-09-18T10:00' });
  projetos.editarDemanda(base, projeto.id, b.id, { prazo: '2026-09-15' });

  const o = projetos.operacao(base, { hoje: '2026-09-18' });
  assert.deepStrictEqual(
    [o.projetosAtivos, o.demandasAbertas, o.comigo, o.comDesigners, o.emRevisao, o.atrasadas, o.aguardandoCliente],
    [1, 8, 6, 2, 1, 1, 1],
  );
});

test('os filtros abrem exatamente o que o número prometeu', () => {
  const { base, projeto, joao } = cenario();
  const [a, b] = projeto.demandas;
  projetos.atribuir(base, projeto.id, a.id, joao.id);
  projetos.editarDemanda(base, projeto.id, a.id, { prazo: '2026-09-15' });
  projetos.editarDemanda(base, projeto.id, b.id, { prazo: '2026-09-18' });

  assert.deepStrictEqual(projetos.demandas(base, { atrasadas: true, hoje: '2026-09-18' }).map((x) => x.titulo), [a.titulo]);
  assert.deepStrictEqual(projetos.demandas(base, { designerId: joao.id }).map((x) => x.titulo), [a.titulo]);
  assert.strictEqual(projetos.demandas(base, { designerId: null }).length, 7, 'null = as que são dele');
  assert.strictEqual(projetos.demandas(base, { ate: '2026-09-18', hoje: '2026-09-18' }).length, 2, 'até hoje: as duas com prazo');
});

test('a margem do projeto desconta o que sai para terceiros', () => {
  const base = {};
  const p = propostas.criar(base, { cliente: 'Helena Exemplo', empresa: 'Lume', marcados: [{ id: 'completa' }], em: '2026-09-18' });
  propostas.aprovar(base, p.numero, { escolha: { opcao: 'Identidade Completa', unico: 1500, mensal: 0, em: '2026-09-18' } });
  const projeto = projetos.daProposta(base, p.numero);
  const joao = designers.criar(base, { nome: 'João', valorPadrao: 150, em: '2026-09-18' });

  projetos.atribuir(base, projeto.id, projeto.demandas[0].id, joao.id);
  projetos.atribuir(base, projeto.id, projeto.demandas[5].id, joao.id, { custo: 100 });
  projetos.definirCusto(base, projeto.id, projeto.demandas[7].id, 50);

  assert.deepStrictEqual(projetos.margem(base, projeto.id), { vendido: 1500, custo: 300, margem: 1200, porcento: 80, delegadas: 2 });
});

test('designer que já recebeu demanda não se apaga', () => {
  const { base, projeto, joao } = cenario();
  projetos.atribuir(base, projeto.id, projeto.demandas[0].id, joao.id);
  assert.throws(() => designers.apagar(base, joao.id), /inative em vez de apagar/);

  const outro = designers.criar(base, { nome: 'Maria', em: '2026-09-18' });
  designers.apagar(base, outro.id);
  assert.deepStrictEqual(designers.listar(base).map((d) => d.nome), ['João']);
});

test('sem escolha registrada, a margem usa a menor opção da proposta', () => {
  const base = {};
  const p = propostas.criar(base, { cliente: 'Helena Exemplo', empresa: 'Lume', marcados: [{ id: 'logo' }, { id: 'completa' }], em: '2026-09-18' });
  // "Fechou por fora": o cliente disse sim por conversa, sem apertar o botão da proposta.
  propostas.aprovar(base, p.numero, { escolha: null });
  const projeto = projetos.daProposta(base, p.numero);
  const joao = designers.criar(base, { nome: 'João', valorPadrao: 150, em: '2026-09-18' });
  projetos.atribuir(base, projeto.id, projeto.demandas[0].id, joao.id);

  const m = projetos.margem(base, projeto.id);
  assert.strictEqual(m.vendido, 500, 'a menor opção com preço (Logo Essencial)');
  assert.strictEqual(m.margem, 350);
});
