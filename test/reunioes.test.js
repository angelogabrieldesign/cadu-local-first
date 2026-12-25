'use strict';

const { test } = require('node:test');
const assert = require('node:assert');

process.env.DESIGN_HOJE = '2026-09-17';

const store = require('../src/core/store/base');
const clientes = require('../src/core/clientes');
const reunioes = require('../src/core/reunioes');

const TRANSCRICAO = `Transcrição
Participantes: Alex Nunes, Helena Exemplo
00:00:05 Alex: Oi Helena, tudo bem?
00:00:09 Helena: Tudo! Queria uma marca mais sofisticada.
00:01:20 Helena: Não gosto de rosa bebê.
00:02:00 Alex: Anotado, vou trazer duas direções.`;

function comCliente() {
  const base = store.baseVazia();
  const c = clientes.criar(base, { nome: 'Helena Exemplo', empresa: 'Lume' });
  return { base, c };
}

test('a transcrição do Meet entra limpa: sem hora, sem cabeçalho, com quem falou', () => {
  const { base, c } = comCliente();
  const r = reunioes.registrar(base, { clienteId: c.id, transcricao: TRANSCRICAO, quando: '2026-09-15' });
  assert.deepStrictEqual(r.transcricao.split('\n'), [
    'Alex: Oi Helena, tudo bem?',
    'Helena: Tudo! Queria uma marca mais sofisticada.',
    'Helena: Não gosto de rosa bebê.',
    'Alex: Anotado, vou trazer duas direções.',
  ]);
  assert.deepStrictEqual(r.participantes, [{ nome: 'Alex', falas: 2 }, { nome: 'Helena', falas: 2 }]);
  assert.match(clientes.buscar(base, c.id).notas.slice(-1)[0].texto, /Google Meet com Helena/);
});

test('reunião presencial vale sem transcrição, mas não vale vazia', () => {
  const { base, c } = comCliente();
  const r = reunioes.registrar(base, { clienteId: c.id, tipo: 'presencial', anotacao: 'Passou na loja, quer algo mais forte.' });
  assert.strictEqual(r.transcricao, '');
  assert.strictEqual(r.titulo, 'Presencial com Helena Exemplo');
  assert.throws(() => reunioes.registrar(base, { clienteId: c.id, tipo: 'presencial' }), /transcrição ou de uma anotação/);
  assert.throws(() => reunioes.registrar(base, { clienteId: c.id, tipo: 'telepatia', anotacao: 'x' }), /tipo de reunião inválido/);
});

test('a reunião se prende ao cliente, e a proposta é opcional — ela pode vir antes do orçamento', () => {
  const { base, c } = comCliente();
  const antes = reunioes.registrar(base, { clienteId: c.id, anotacao: 'Primeira conversa, antes da proposta.', quando: '2026-09-10' });
  const depois = reunioes.registrar(base, { clienteId: c.id, propostaNumero: '2026-002', anotacao: 'Alinhamento depois de fechar.', quando: '2026-09-17' });
  assert.strictEqual(antes.propostaNumero, null);
  assert.strictEqual(depois.propostaNumero, '2026-002');
  // A lista vem da mais recente para a mais antiga.
  assert.deepStrictEqual(reunioes.listar(base, { clienteId: c.id }).map((r) => r.quando), ['2026-09-17', '2026-09-10']);
});

test('o contexto junta briefing e reuniões num texto só, com a transcrição cortada no limite', () => {
  const { base, c } = comCliente();
  reunioes.registrar(base, { clienteId: c.id, transcricao: TRANSCRICAO, quando: '2026-09-15' });
  const briefing = {
    servicoNome: 'Identidade Completa',
    perguntas: [{ id: 'marca', titulo: 'Nome da marca' }, { id: 'aplicacoes', titulo: 'Onde vai aparecer' }, { id: 'vazia', titulo: 'Não respondida' }],
    respostas: { marca: 'Lume', aplicacoes: ['Cartão de visita', 'Uniforme'] },
  };
  const texto = reunioes.contexto(base, c.id, { briefing });
  assert.match(texto, /# Helena Exemplo · Lume/);
  assert.match(texto, /## Briefing — Identidade Completa/);
  assert.match(texto, /\*\*Nome da marca\*\*\nLume/);
  assert.match(texto, /Cartão de visita, Uniforme/);
  assert.ok(!texto.includes('Não respondida'), 'pergunta sem resposta não entra');
  assert.match(texto, /Não gosto de rosa bebê/);

  const longa = Array.from({ length: 500 }, (_, i) => `Helena: linha ${i}`).join('\n');
  reunioes.registrar(base, { clienteId: c.id, transcricao: longa, quando: '2026-09-16' });
  assert.match(reunioes.contexto(base, c.id, { limiteTranscricao: 200 }), /transcrição cortada/);
});

test('o título sai do nome do documento do Drive, sem o sufixo do Google', () => {
  assert.strictEqual(
    reunioes.tituloDoDocumento('Reunião iniciada às 2026/09/17 20:14 GMT-03:00 - Anotações do Gemini', 'Helena Exemplo'),
    'Reunião com Helena Exemplo',
    'nome só com data e sufixo não vira título — a data já é coluna',
  );
  assert.strictEqual(reunioes.tituloDoDocumento('Alinhamento Lume - 2026/09/15 - Transcript', 'Helena'), 'Alinhamento Lume - 2026/09/15');
  assert.strictEqual(reunioes.tituloDoDocumento('', 'Tiago'), 'Reunião com Tiago');
});
