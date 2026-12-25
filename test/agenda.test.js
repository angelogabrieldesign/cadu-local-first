'use strict';

/**
 * O que importa aqui:
 *  - **a régua nasce das datas certas** — D+1, D+3, D+7, D+14, D+30 depois de publicar;
 *    D+7, D+45, D+180 depois de quitar.
 *  - **reagendar não duplica** — publicar de novo não pode encher a lista de repetidos.
 *  - **atrasado aparece primeiro**, com quantos dias.
 *  - **fechar ou recusar cancela a régua de venda**, em vez de apagá-la.
 *  - **adiar um atrasado conta a partir de hoje**, não da data que já passou.
 */

const { test } = require('node:test');
const assert = require('node:assert');
const agenda = require('../src/core/agenda');

const cliente = { clienteId: 'c1', propostaNumero: 'P-2026-001' };

test('a régua da proposta cai nos dias combinados e não duplica ao republicar', () => {
  const base = {};
  const criados = agenda.agendar(base, { ...cliente, tipos: agenda.CADENCIA_PROPOSTA, desde: '2026-09-18' });
  assert.deepStrictEqual(criados.map((t) => t.quando), ['2026-09-19', '2026-09-21', '2026-09-25', '2026-10-02', '2026-10-18']);

  const denovo = agenda.agendar(base, { ...cliente, tipos: agenda.CADENCIA_PROPOSTA, desde: '2026-09-20' });
  assert.deepStrictEqual(denovo, [], 'toque pendente do mesmo tipo não vira um segundo toque');
  assert.strictEqual(base.toques.length, 5);
});

test('a régua de pós-venda: depoimento em uma semana, oportunidade em 45 dias, reativação em 180', () => {
  const base = {};
  const criados = agenda.agendar(base, { ...cliente, tipos: agenda.CADENCIA_POS_VENDA, desde: '2026-09-18' });
  assert.deepStrictEqual(
    criados.map((t) => [t.tipo, t.quando]),
    [['depoimento', '2026-09-25'], ['oportunidade', '2026-11-02'], ['reativar', '2027-03-17']],
  );
});

test('pendentes: o atrasado vem antes do de hoje, e diz há quantos dias', () => {
  const base = {};
  agenda.agendar(base, { ...cliente, tipos: agenda.CADENCIA_PROPOSTA, desde: '2026-09-10' });
  const r = agenda.pendentes(base, { hoje: '2026-09-18' });

  assert.deepStrictEqual(r.map((t) => t.tipo), ['proposta-d1', 'proposta-d3', 'proposta-d7']);
  assert.strictEqual(r[0].diasDeAtraso, 7);
  assert.strictEqual(r[0].atrasado, true);
  assert.strictEqual(r[2].quando, '2026-09-17');
  assert.ok(!r.some((t) => t.quando > '2026-09-18'), 'o que ainda não chegou não é pendência');
});

test('próximos mostra o que vem, sem misturar com o que já venceu', () => {
  const base = {};
  agenda.agendar(base, { ...cliente, tipos: agenda.CADENCIA_PROPOSTA, desde: '2026-09-18' });
  const r = agenda.proximos(base, { hoje: '2026-09-25', dias: 14 });
  assert.deepStrictEqual(r.map((t) => t.quando), ['2026-10-02'], 'só o que está entre amanhã e o limite');
});

test('marcar feito tira da lista e guarda o que ficou combinado', () => {
  const base = {};
  const [t] = agenda.agendar(base, { ...cliente, tipos: ['proposta-d1'], desde: '2026-09-17' });
  agenda.marcarFeito(base, t.id, { nota: 'ela pediu para chamar na segunda', em: '2026-09-18' });

  assert.strictEqual(base.toques[0].estado, 'feito');
  assert.strictEqual(base.toques[0].feitoEm, '2026-09-18');
  assert.strictEqual(base.toques[0].nota, 'ela pediu para chamar na segunda');
  assert.deepStrictEqual(agenda.pendentes(base, { hoje: '2026-09-18' }), []);
});

test('adiar um toque atrasado conta a partir de hoje, não da data que já passou', () => {
  const base = {};
  const [t] = agenda.agendar(base, { ...cliente, tipos: ['proposta-d1'], desde: '2026-09-01' });
  process.env.DESIGN_HOJE = '2026-09-18';
  try {
    agenda.adiar(base, t.id, { dias: 3 });
    assert.strictEqual(base.toques[0].quando, '2026-09-21');
  } finally {
    delete process.env.DESIGN_HOJE;
  }
});

test('adiar só vale para pendente — feito não volta para a fila', () => {
  const base = {};
  const [t] = agenda.agendar(base, { ...cliente, tipos: ['proposta-d1'], desde: '2026-09-17' });
  agenda.marcarFeito(base, t.id, { em: '2026-09-18' });
  assert.throws(() => agenda.adiar(base, t.id, { dias: 2 }), /só toque pendente/);
});

test('cancelar guarda o motivo em vez de apagar o histórico', () => {
  const base = {};
  agenda.agendar(base, { ...cliente, tipos: agenda.CADENCIA_PROPOSTA, desde: '2026-09-18' });
  agenda.agendar(base, { clienteId: 'c2', propostaNumero: 'P-2026-002', tipos: ['proposta-d1'], desde: '2026-09-18' });

  const cancelados = agenda.cancelar(base, { propostaNumero: 'P-2026-001', tipos: agenda.CADENCIA_PROPOSTA, motivo: 'fechou' });
  assert.strictEqual(cancelados.length, 5);
  assert.strictEqual(base.toques.length, 6, 'cancelado continua na base');
  assert.ok(base.toques.filter((t) => t.propostaNumero === 'P-2026-001').every((t) => t.estado === 'cancelado' && t.nota === 'fechou'));
  assert.strictEqual(base.toques.find((t) => t.propostaNumero === 'P-2026-002').estado, 'pendente', 'a régua do outro cliente não foi tocada');
});

test('tipo desconhecido falha na hora, com o nome errado na mensagem', () => {
  assert.throws(() => agenda.agendar({}, { ...cliente, tipos: ['d99'] }), /d99/);
});

test('id de toque inexistente ensina onde procurar', () => {
  assert.throws(() => agenda.buscar({}, 't9'), /toque lista|não encontrado/);
});
