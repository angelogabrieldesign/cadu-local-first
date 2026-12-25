'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const contratos = require('../src/core/contratos');
const clientes = require('../src/core/clientes');
const propostas = require('../src/core/propostas');
const servicos = require('../src/core/servicos');

function cenario() {
  const base = {};
  const c = clientes.criar(base, { nome: 'Davi Exemplo', empresa: 'Bistrô do Davi', em: '2026-09-01' });
  return { base, cliente: c };
}

const novo = (base, cliente, extra = {}) =>
  contratos.criar(base, { clienteId: cliente.id, servico: 'Social media', valor: 1200, entregasPorCiclo: 12, diaCobranca: 5, inicio: '2026-09-20', meses: 6, ...extra });

test('os ciclos nascem do calendário: o primeiro nunca vence antes do contrato começar', () => {
  const { base, cliente } = cenario();
  const ct = novo(base, cliente);
  const lista = contratos.ciclos(ct, { hoje: '2026-11-10', mesesAFrente: 1 });

  assert.deepStrictEqual(lista.map((x) => [x.mes, x.vence, x.estado]), [
    ['2026-09', '2026-09-20', 'atrasado'],
    ['2026-10', '2026-10-05', 'atrasado'],
    ['2026-11', '2026-11-05', 'atrasado'],
  ]);
});

test('dia 31 cai no último dia do mês curto', () => {
  const { base, cliente } = cenario();
  const ct = novo(base, cliente, { diaCobranca: 31, inicio: '2027-01-10', meses: 3 });
  assert.deepStrictEqual(
    contratos.ciclos(ct, { hoje: '2027-03-15', mesesAFrente: 1 }).map((x) => x.vence),
    ['2027-01-31', '2027-02-28', '2027-03-31'],
  );
});

test('o contrato termina na duração combinada, e não segue cobrando', () => {
  const { base, cliente } = cenario();
  const ct = novo(base, cliente, { inicio: '2026-09-01', meses: 3 });
  const lista = contratos.ciclos(ct, { hoje: '2027-01-15', mesesAFrente: 3 });
  assert.deepStrictEqual(lista.map((x) => x.mes), ['2026-09', '2026-10', '2026-11']);
});

test('sem duração combinada, projeta o horizonte curto — e renovar estende', () => {
  const { base, cliente } = cenario();
  const ct = novo(base, cliente, { inicio: '2026-09-01', meses: null });
  assert.deepStrictEqual(contratos.ciclos(ct, { hoje: '2026-09-20' }).map((x) => x.mes), ['2026-09', '2026-10', '2026-11']);

  contratos.renovar(base, ct.id, { meses: 6, em: '2026-09-20' });
  assert.strictEqual(ct.meses, 7, 'o mês que já corria mais os seis renovados');
  assert.match(ct.historico[0].texto, /renovado por 6 meses/);
});

test('pagamento: some da cobrança, entra na receita do mês e não se registra duas vezes', () => {
  const { base, cliente } = cenario();
  const ct = novo(base, cliente, { inicio: '2026-09-01' });
  contratos.registrarPagamento(base, ct.id, { mes: '2026-09', em: '2026-09-05' });

  const ciclo = contratos.cicloDo(ct, '2026-09', { hoje: '2026-09-18' });
  assert.strictEqual(ciclo.estado, 'pago');
  assert.strictEqual(ciclo.valorPago, 1200);
  assert.throws(() => contratos.registrarPagamento(base, ct.id, { mes: '2026-09' }), /já está registrada/);

  const r = contratos.receita(base, { hoje: '2026-09-18' });
  assert.deepStrictEqual([r.ativo, r.previstoNoMes, r.recebidoNoMes, r.faltaNoMes, r.emAtraso], [1200, 1200, 1200, 0, 0]);
});

test('receita: o atrasado é contado à parte do que se repete', () => {
  const { base, cliente } = cenario();
  novo(base, cliente, { inicio: '2026-08-01', diaCobranca: 5 });
  const outro = clientes.criar(base, { nome: 'Ana', em: '2026-09-01' });
  novo(base, outro, { valor: 500, inicio: '2026-09-01', diaCobranca: 5 });

  const r = contratos.receita(base, { hoje: '2026-09-18' });
  assert.strictEqual(r.ativo, 1700, 'o que se repete todo mês');
  assert.strictEqual(r.contratos, 2);
  assert.strictEqual(r.clientes, 2);
  assert.strictEqual(r.emAtraso, 2900, 'agosto e setembro do primeiro, setembro do segundo');
  assert.strictEqual(r.atrasados, 3);
});

test('pausar congela o que ainda não venceu; encerrar para de cobrar dali em diante', () => {
  const { base, cliente } = cenario();
  const ct = novo(base, cliente, { inicio: '2026-08-01', diaCobranca: 5, meses: 12 });
  contratos.pausar(base, ct.id, { em: '2026-09-18', motivo: 'cliente viajou' });

  const lista = contratos.ciclos(ct, { hoje: '2026-09-18', mesesAFrente: 2 });
  assert.strictEqual(lista.find((x) => x.mes === '2026-08').estado, 'atrasado', 'o que já venceu continua devendo');
  assert.strictEqual(lista.find((x) => x.mes === '2026-10').estado, 'pausado');

  contratos.encerrar(base, ct.id, { em: '2026-10-10', motivo: 'fim do contrato' });
  assert.deepStrictEqual(contratos.ciclos(ct, { hoje: '2026-12-01', mesesAFrente: 3 }).map((x) => x.mes), ['2026-08', '2026-09', '2026-10']);
  assert.strictEqual(contratos.receita(base, { hoje: '2026-12-01' }).ativo, 0, 'encerrado não é receita recorrente');
});

test('entregas: contadas no ciclo do mês, com o combinado do contrato ao lado', () => {
  const { base, cliente } = cenario();
  const ct = novo(base, cliente, { inicio: '2026-09-01', entregasPorCiclo: 12 });
  contratos.registrarEntrega(base, ct.id, { titulo: 'Post carrossel — lançamento', em: '2026-09-10' });
  contratos.registrarEntrega(base, ct.id, { titulo: 'Reels bastidores', em: '2026-09-12', tipo: 'reels' });
  contratos.registrarEntrega(base, ct.id, { titulo: 'Post de outubro', em: '2026-10-02' });

  const setembro = contratos.cicloDo(ct, '2026-09', { hoje: '2026-10-05' });
  assert.deepStrictEqual([setembro.entregues, setembro.entregasPorCiclo], [2, 12]);
  assert.strictEqual(contratos.cicloDo(ct, '2026-10', { hoje: '2026-10-05' }).entregues, 1);
  assert.throws(() => contratos.registrarEntrega(base, ct.id, { titulo: '  ' }), /precisa de um título/);
});

test('contrato a partir da proposta mensal fechada: mesmo valor, mesma duração, mesma marca', () => {
  const base = {};
  servicos.criar(base, { id: 'gestao', nome: 'Gestão de redes', preco: 1200, prazoDias: 2, mensal: true, inclui: '12 posts' });
  const p = propostas.criar(base, { cliente: 'Davi Exemplo', empresa: 'Bistrô do Davi', marcados: [{ id: 'gestao' }], contratoMinimoMeses: 6, em: '2026-09-18' });
  propostas.aprovar(base, p.numero, { escolha: { opcao: 'Gestão de redes', unico: 0, mensal: 1200, em: '2026-09-18' } });

  const ct = contratos.daProposta(base, p.numero, { diaCobranca: 10, inicio: '2026-10-01', entregasPorCiclo: 12 });
  assert.deepStrictEqual([ct.valor, ct.meses, ct.clienteId, ct.marcaId, ct.propostaNumero], [1200, 6, p.clienteId, p.marcaId, p.numero]);
  assert.strictEqual(contratos.daProposta(base, p.numero).id, ct.id, 'chamar de novo não cria um segundo contrato');
});

test('proposta sem opção mensal não vira contrato recorrente', () => {
  const base = {};
  const p = propostas.criar(base, { cliente: 'Ana', marcados: [{ id: 'logo' }], em: '2026-09-18' });
  propostas.aprovar(base, p.numero, { escolha: { opcao: 'LOGO', unico: 300, mensal: 0, em: '2026-09-18' } });
  assert.throws(() => contratos.daProposta(base, p.numero), /não tem opção mensal/);
});

test('o que não se aceita: valor zerado, dia de cobrança fora do mês, mês mal escrito', () => {
  const { base, cliente } = cenario();
  assert.throws(() => contratos.criar(base, { clienteId: cliente.id, valor: 0 }), /maior que zero/);
  assert.throws(() => contratos.criar(base, { clienteId: cliente.id, valor: 1200, diaCobranca: 32 }), /dia de cobrança/);
  const ct = novo(base, cliente);
  assert.throws(() => contratos.registrarPagamento(base, ct.id, { mes: 'setembro' }), /AAAA-MM/);
});

test('a lista traz o ciclo do mês resolvido e o que está atrasado', () => {
  const { base, cliente } = cenario();
  novo(base, cliente, { inicio: '2026-08-01', diaCobranca: 5 });
  const [linha] = contratos.listar(base, { hoje: '2026-09-18' });

  assert.strictEqual(linha.cliente, 'Davi Exemplo · Bistrô do Davi');
  assert.strictEqual(linha.cicloDoMes.mes, '2026-09');
  assert.strictEqual(linha.atrasados, 2, 'agosto e setembro venceram sem pagamento');
  assert.strictEqual(linha.terminaEm, '2027-01');
});

/**
 * O encaixe com o resto do app: a cobrança do mês vira toque da régua, a mensagem sai pronta
 * e a previsão do app de finanças conta a mensalidade UMA vez.
 */
const agenda = require('../src/core/agenda');
const funil = require('../src/core/funil');
const aReceber = require('../src/core/a-receber');
const { MARCA } = require('../src/core/marca');

test('a cobrança do mês vira toque no dia do vencimento — e some quando o pagamento entra', () => {
  const { base, cliente } = cenario();
  const ct = novo(base, cliente, { inicio: '2026-09-01', diaCobranca: 5, meses: 6 });

  contratos.marcarCobrancas(base, { hoje: '2026-09-04' });
  assert.deepStrictEqual(agenda.listar(base, { estado: 'pendente' }), [], 'antes do vencimento não se cobra');

  contratos.marcarCobrancas(base, { hoje: '2026-09-05' });
  const [toque] = agenda.listar(base, { estado: 'pendente' });
  assert.deepStrictEqual([toque.tipo, toque.quando, toque.referencia, toque.contratoId], ['mensalidade', '2026-09-05', '2026-09', ct.id]);

  contratos.marcarCobrancas(base, { hoje: '2026-09-06' });
  assert.strictEqual(agenda.listar(base, { estado: 'pendente' }).length, 1, 'abrir a base todo dia não empilha cobrança');

  contratos.registrarPagamento(base, ct.id, { mes: '2026-09', em: '2026-09-06' });
  contratos.marcarCobrancas(base, { hoje: '2026-09-06' });
  assert.deepStrictEqual(agenda.listar(base, { estado: 'pendente' }), [], 'pagou, para de cobrar');
});

test('a cobrança aparece em "o que fazer hoje" com a mensagem do mês e o que já foi entregue', () => {
  const { base, cliente } = cenario();
  const ct = novo(base, cliente, { inicio: '2026-09-01', diaCobranca: 5, entregasPorCiclo: 12 });
  cliente.contato = '+55 74 99999-0000';
  contratos.registrarEntrega(base, ct.id, { titulo: 'Post 1', em: '2026-09-03' });
  contratos.marcarCobrancas(base, { hoje: '2026-09-05' });

  const linha = funil.pendencias(base, { hoje: '2026-09-05', marca: MARCA }).find((x) => x.tipo === 'mensalidade');
  assert.strictEqual(linha.cliente, 'Davi Exemplo · Bistrô do Davi');
  assert.strictEqual(linha.numero, null, 'cobrança de contrato não é de proposta nenhuma');
  assert.strictEqual(linha.numero, null, 'cobrança de contrato não é de proposta nenhuma');
  assert.match(linha.followup.texto, /mensalidade de set\/26 — Social media: R\$ 1.200,00/);
  assert.match(linha.followup.texto, /já saíram 1 de 12 peças/);
  assert.ok(linha.followup.whatsapp, 'o link do WhatsApp sai pronto');
});

test('a-receber: a mensalidade do contrato entra uma vez só, mesmo vindo de proposta mensal', () => {
  const base = {};
  servicos.criar(base, { id: 'gestao', nome: 'Gestão de redes', preco: 1200, prazoDias: 2, mensal: true, inclui: '12 posts' });
  const p = propostas.criar(base, { cliente: 'Davi Exemplo', empresa: 'Bistrô do Davi', marcados: [{ id: 'gestao' }], contratoMinimoMeses: 6, em: '2026-09-18' });
  propostas.aprovar(base, p.numero, { escolha: { opcao: 'Gestão de redes', unico: 0, mensal: 1200, em: '2026-09-18' } });

  const semContrato = aReceber.previsoes(base, { hoje: '2026-09-18' });
  assert.strictEqual(semContrato.meses['2026-09'].total, 1200, 'sem contrato, a proposta ainda projeta');

  const ct = contratos.daProposta(base, p.numero, { diaCobranca: 5, inicio: '2026-09-18' });
  const comContrato = aReceber.previsoes(base, { hoje: '2026-09-18' });
  const itens = Object.values(comContrato.meses).flatMap((m) => m.itens).filter((i) => i.parte === 'mensalidade');
  assert.deepStrictEqual(itens.map((i) => i.mes), ['2026-09', '2026-10', '2026-11']);
  assert.strictEqual(comContrato.meses['2026-09'].total, 1200, 'uma mensalidade por mês, não duas');

  contratos.registrarPagamento(base, ct.id, { mes: '2026-09', em: '2026-09-18' });
  const depois = aReceber.previsoes(base, { hoje: '2026-09-18' });
  assert.ok(!depois.meses['2026-09'], 'o que já entrou sai da previsão');
});

test('depois de cobrar, a mensalidade em aberto só volta a lembrar uma semana depois', () => {
  const { base, cliente } = cenario();
  const ct = novo(base, cliente, { inicio: '2026-09-01', diaCobranca: 5 });
  contratos.marcarCobrancas(base, { hoje: '2026-09-05' });
  const [toque] = agenda.listar(base, { estado: 'pendente' });
  agenda.marcarFeito(base, toque.id, { em: '2026-09-05' });

  contratos.marcarCobrancas(base, { hoje: '2026-09-06' });
  assert.deepStrictEqual(agenda.listar(base, { estado: 'pendente' }), [], 'cobrou ontem, não cobra de novo hoje');

  contratos.marcarCobrancas(base, { hoje: '2026-09-12' });
  assert.strictEqual(agenda.listar(base, { estado: 'pendente' }).length, 1, 'uma semana depois, lembra de novo');
});

test('apagar o contrato leva junto a cobrança pendente dele', () => {
  const { base, cliente } = cenario();
  const ct = novo(base, cliente, { inicio: '2026-09-01' });
  contratos.marcarCobrancas(base, { hoje: '2026-09-28' });
  const agenda = require('../src/core/agenda');
  assert.strictEqual(agenda.listar(base, { estado: 'pendente' }).filter((t) => t.contratoId === ct.id).length, 1);
  contratos.apagar(base, ct.id);
  assert.strictEqual(agenda.listar(base, { estado: 'pendente' }).filter((t) => t.contratoId === ct.id).length, 0);
});

test('cobrança órfã de contrato apagado (a base dele) é cancelada na abertura, e o funil abre', () => {
  const { base, cliente } = cenario();
  const ct1 = novo(base, cliente, { inicio: '2026-09-01' });
  const ct2 = novo(base, cliente, { inicio: '2026-09-01' });
  contratos.marcarCobrancas(base, { hoje: '2026-09-28' });
  base.contratos = base.contratos.filter((c) => c !== ct2); // apagado pela versão antiga
  contratos.marcarCobrancas(base, { hoje: '2026-09-28' });
  const agenda = require('../src/core/agenda');
  assert.deepStrictEqual(agenda.listar(base, { estado: 'pendente' }).map((t) => t.contratoId), [ct1.id]);
  const orfa = base.toques.find((t) => t.contratoId === ct2.id);
  assert.doesNotThrow(() => require('../src/core/funil').alvoDoToque(base, orfa, { hoje: '2026-09-28' }));
});

test('o id de um contrato apagado não é reusado (o novo herdaria a história do antigo)', () => {
  const { base, cliente } = cenario();
  novo(base, cliente);
  const ct2 = novo(base, cliente);
  contratos.marcarCobrancas(base, { hoje: '2026-09-28' });
  base.contratos = base.contratos.filter((c) => c !== ct2);
  assert.notStrictEqual(novo(base, cliente).id, ct2.id);
});
