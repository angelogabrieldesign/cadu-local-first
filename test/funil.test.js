'use strict';

/**
 *  - **aceite esperando confirmação vem primeiro** — é dinheiro na mesa.
 *  - **abriu e não respondeu** só depois de 2 dias da última abertura.
 *  - **nunca abriu** só aparece depois de sincronizar: sem dado, o app não afirma nada.
 *  - **conversão conta só o que teve desfecho.**
 */

const { test } = require('node:test');
const assert = require('node:assert');
const servicos = require('../src/core/servicos');
const propostas = require('../src/core/propostas');
const funil = require('../src/core/funil');

function cenario() {
  const base = {};
  servicos.criar(base, { id: 'gestao', nome: 'Gestão', preco: 1000, prazoDias: 2, mensal: true, inclui: 'x' });
  const nova = (cliente, extra = {}) => propostas.criar(base, { cliente, marcados: [{ id: 'logo' }, { id: 'completa' }], em: '2026-09-10', ...extra });
  const pub = (p, publicadaEm = '2026-09-10T10:00') => { p.publicacao = { slug: 's', url: 'https://x/p/s', publicadaEm, retiradaEm: null }; return p; };
  return { base, nova, pub };
}

test('pendências: aceite primeiro, depois vencimento, depois quem abriu ou nunca abriu', () => {
  const { base, nova, pub } = cenario();
  const aceite = pub(nova('Com aceite'));
  aceite.acompanhamento = { sincronizadoEm: '2026-09-17T09:00', visitas: { total: 2, ultima: '2026-09-16T20:00:00.000Z' }, aceites: [{ em: '2026-09-16T20:05:00.000Z', opcao: 'Identidade Completa' }] };
  const abriu = pub(nova('Abriu e sumiu'));
  abriu.acompanhamento = { sincronizadoEm: '2026-09-17T09:00', visitas: { total: 3, ultima: '2026-09-14T15:00:00.000Z' }, aceites: [] };
  const recente = pub(nova('Abriu ontem'));
  recente.acompanhamento = { sincronizadoEm: '2026-09-17T09:00', visitas: { total: 1, ultima: '2026-09-16T15:00:00.000Z' }, aceites: [] };
  const nunca = pub(nova('Nunca abriu'));
  nunca.acompanhamento = { sincronizadoEm: '2026-09-17T09:00', visitas: null, aceites: [] };
  pub(nova('Sem sincronizar'));
  pub(nova('Vence amanhã', { validadeDias: 8 }));
  nova('Venceu', { validadeDias: 5 });

  const r = funil.pendencias(base, { hoje: '2026-09-17' });
  assert.deepStrictEqual(r.map((x) => [x.cliente, x.tipo]), [
    ['Com aceite', 'aceite'],
    ['Vence amanhã', 'vence'],
    ['Nunca abriu', 'nunca-abriu'],
    ['Abriu e sumiu', 'abriu'],
    ['Venceu', 'venceu'],
  ].sort((a, b) => ({ aceite: 1, vence: 2, abriu: 3, 'nunca-abriu': 3, venceu: 4 })[a[1]] - ({ aceite: 1, vence: 2, abriu: 3, 'nunca-abriu': 3, venceu: 4 })[b[1]]));
  assert.match(r.find((x) => x.tipo === 'abriu').texto, /abriu 3 vezes, a última há 3 dias/);
  assert.match(r[0].texto, /aceite recebido em 16\/09\/2026: Identidade Completa/, 'data do aceite em Salvador, não em UTC');
  assert.ok(!r.some((x) => x.cliente === 'Abriu ontem'), 'menos de 2 dias não é pendência');
  assert.ok(!r.some((x) => x.cliente === 'Sem sincronizar'), 'sem dado, o app não afirma que não abriu');
});

test('abertura às 22h de Salvador conta no dia de Salvador, não no dia seguinte em UTC', () => {
  assert.strictEqual(funil.diaEmSalvador('2026-09-17T01:30:00.000Z'), '2026-09-16');
});

test('números: conversão só do que teve desfecho; fechado pela escolha confirmada', () => {
  const { base, nova, pub } = cenario();
  const a = pub(nova('A'));
  propostas.aprovar(base, a.numero, { em: '2026-09-12', escolha: { opcao: 'Identidade Completa', unico: 1000, mensal: 0 } });
  const b = pub(nova('B'));
  propostas.aprovar(base, b.numero, { em: '2026-09-12' });
  const c = pub(nova('C'));
  propostas.recusar(base, c.numero);
  const m = pub(propostas.criar(base, { cliente: 'M', marcados: [{ id: 'gestao' }], em: '2026-09-15' }));
  m.acompanhamento = { visitas: { total: 1 } };
  nova('Ativa não enviada');
  nova('Vencida', { validadeDias: 1 });

  const n = funil.numeros(base, { hoje: '2026-09-17' });
  assert.strictEqual(n.total, 6);
  assert.strictEqual(n.enviadas, 4);
  assert.strictEqual(n.abertasPeloCliente, 1);
  assert.deepStrictEqual([n.aprovadas, n.recusadas, n.vencidas, n.ativas], [2, 1, 1, 2]);
  assert.strictEqual(n.conversao, 50, '2 aprovadas de 4 com desfecho');
  assert.deepStrictEqual(n.fechado, { unico: 1000 + 500, mensal: 0 }, 'sem escolha, conta a menor opção');
  assert.deepStrictEqual(n.naMesa, { unico: 500, mensal: 1000 });
  assert.strictEqual(n.ticketMedioUnico, 750);
});

test('números sem nenhuma proposta decidida não dividem por zero', () => {
  assert.strictEqual(funil.numeros({}, { hoje: '2026-09-17' }).conversao, null);
});

test('a fase do trabalho de cada cliente, do envio da proposta à entrega', () => {
  const briefing = require('../src/core/briefing');
  const store = require('../src/core/store/base');
  const base = store.baseVazia();
  const p = propostas.criar(base, { cliente: 'Helena Exemplo', empresa: 'Lume', marcados: [{ id: 'completa' }] });
  const fase = () => funil.faseDoCliente(base, p.clienteId).rotulo;

  assert.strictEqual(fase(), 'Proposta enviada');
  propostas.aprovar(base, p.numero, { escolha: { opcao: 'Identidade Completa', adicionais: [], pedidos: [], unico: 1000, mensal: 0 } });
  assert.strictEqual(fase(), 'Fechado · aguardando pagamento');

  propostas.registrarPagamento(base, p.numero, { parte: 'sinal', valor: 500 });
  const b = briefing.daProposta(base, p);
  assert.strictEqual(fase(), 'Pago · falta mandar o briefing');

  b.publicacao = { slug: 'abcdefabcdef', url: 'x', retiradaEm: null };
  assert.strictEqual(fase(), 'No briefing');

  // Respondido em parte continua no briefing: falta informação para desenhar.
  briefing.registrarRespostas(base, b.id, { marca: 'Lume' });
  assert.strictEqual(fase(), 'Briefing respondido em parte');

  const tudo = {};
  for (const q of b.perguntas) if (q.obrigatoria) tudo[q.id] = q.tipo === 'varias' ? [q.opcoes[0]] : 'ok';
  briefing.registrarRespostas(base, b.id, tudo);
  assert.strictEqual(fase(), 'Em produção');

  propostas.registrarPagamento(base, p.numero, { parte: 'final', valor: 500 });
  assert.strictEqual(fase(), 'Pago por inteiro · entrega');

  // Cliente sem proposta nenhuma não tem fase (e não quebra a lista).
  const outro = require('../src/core/clientes').criar(base, { nome: 'Sem proposta' });
  assert.strictEqual(funil.faseDoCliente(base, outro.id), null);
});

const agenda = require('../src/core/agenda');

test('toque marcado na mesma proposta vira a MESMA linha, com o id para baixar depois', () => {
  const { base, nova, pub } = cenario();
  const p = pub(nova('Abriu e sumiu'));
  p.acompanhamento = { sincronizadoEm: '2026-09-17T09:00', visitas: { total: 3, ultima: '2026-09-14T15:00:00.000Z' }, aceites: [] };
  agenda.agendar(base, { clienteId: p.clienteId, propostaNumero: p.numero, tipos: ['proposta-d7'], desde: '2026-09-05' });

  const r = funil.pendencias(base, { hoje: '2026-09-17' });
  const dela = r.filter((x) => x.numero === p.numero);
  assert.strictEqual(dela.length, 1, 'uma conversa, uma linha');
  assert.strictEqual(dela[0].tipo, 'abriu', 'o texto que sabe quantas vezes ela abriu é o melhor dos dois');
  assert.match(dela[0].toqueId, /^t\d+$/);
  assert.strictEqual(dela[0].prioridade, 2, 'toque atrasado sobe na fila');
});

test('toque de pós-venda aparece sozinho, com a mensagem pronta, mesmo sem proposta aberta', () => {
  const { base, nova } = cenario();
  const p = nova('Helena Exemplo');
  agenda.agendar(base, { clienteId: p.clienteId, propostaNumero: p.numero, tipos: ['depoimento'], desde: '2026-09-05' });

  const r = funil.pendencias(base, { hoje: '2026-09-17' });
  const toque = r.find((x) => x.tipo === 'depoimento');
  assert.ok(toque, 'o toque marcado não some por a proposta já estar fechada');
  assert.match(toque.texto, /combinado para 12\/09/);
  assert.match(toque.followup.texto, /depoimento/i);
});

test('toque que ainda não chegou não aparece nas pendências de hoje', () => {
  const { base, nova } = cenario();
  const p = nova('Futuro');
  agenda.agendar(base, { clienteId: p.clienteId, propostaNumero: p.numero, tipos: ['reativar'], desde: '2026-09-17' });
  assert.ok(!funil.pendencias(base, { hoje: '2026-09-17' }).some((x) => x.tipo === 'reativar'));
});
