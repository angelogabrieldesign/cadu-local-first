'use strict';

const { test } = require('node:test');
const assert = require('node:assert');

process.env.DESIGN_HOJE = '2026-09-19';

const perguntas = require('../src/core/perguntas');
const memoria = require('../src/core/memoria');
const propostas = require('../src/core/propostas');
const projetos = require('../src/core/projetos');
const briefing = require('../src/core/briefing');
const acoes = require('../src/core/acoes');
const designers = require('../src/core/designers');

function operacaoReal() {
  const base = {};
  const p = propostas.criar(base, { cliente: 'Helena Exemplo', empresa: 'Lume', marcados: [{ id: 'completa' }], em: '2026-09-10' });
  acoes.confirmar(base, p.numero, { fechouPorFora: true });
  const b = briefing.daProposta(base, propostas.buscar(base, p.numero), { em: '2026-09-11' });
  const obrigatorias = Object.fromEntries(b.perguntas.filter((x) => x.obrigatoria).map((x) => [x.id, x.tipo === 'varias' ? ['Delicada', 'Elegante'] : 'respondido']));
  briefing.registrarRespostas(base, b.id, {
    ...obrigatorias,
    marca: 'Lume',
    significado: 'O nome da avó dela, que costurava para o bairro inteiro.',
    quem: 'Mulheres de 30 a 50 anos que querem roupa feita sob medida.',
    cores_nao: 'nada de laranja',
  }, { em: '2026-09-12T09:00' });

  const projeto = projetos.garantir(base)[0];
  projetos.editarDemanda(base, projeto.id, projeto.demandas[0].id, { prazo: '2026-09-15' });
  const joao = designers.criar(base, { nome: 'João', capacidade: 2, em: '2026-09-01' });
  projetos.atribuir(base, projeto.id, projeto.demandas[0].id, joao.id);
  return { base, projeto, proposta: p };
}

test('a pergunta do briefing leva o que a cliente respondeu e o que falta', () => {
  const { base, proposta } = operacaoReal();
  const r = perguntas.montar(base, 'briefing-falta', { clienteId: proposta.clienteId });

  assert.match(r.texto, /Helena Exemplo · Lume/);
  assert.match(r.texto, /O nome da avó dela/, 'o briefing respondido entra inteiro');
  assert.match(r.texto, /nada de laranja/);
  assert.match(r.texto, /Perguntas do briefing sem resposta/, 'e o que ficou em branco é listado');
  assert.match(r.texto, /o que ficou faltando ou respondido de forma vaga/, 'a pergunta vem por último');
});

test('a pergunta de carga leva a operação, e não o briefing de ninguém', () => {
  const { base } = operacaoReal();
  const r = perguntas.montar(base, 'carga', {});

  assert.match(r.texto, /Minha operação em 19\/09\/2026/);
  assert.match(r.texto, /O que está atrasado/);
  assert.match(r.texto, /com João/, 'diz quem está com a demanda atrasada');
  assert.ok(!/O nome da avó dela/.test(r.texto), 'contexto grande demais dá resposta genérica');
});

test('a pergunta de entregáveis leva o projeto e o que já foi vendido', () => {
  const { base, projeto } = operacaoReal();
  const r = perguntas.montar(base, 'entregaveis', { projetoId: projeto.id });

  assert.match(r.texto, /Identidade visual — Lume/);
  assert.match(r.texto, /Logo principal/);
  assert.match(r.texto, /O que foi vendido/);
});

test('cada pergunta exige o que precisa, e nada mais', () => {
  const { base, proposta } = operacaoReal();
  assert.throws(() => perguntas.montar(base, 'briefing-falta', {}), /é sobre um cliente/);
  assert.throws(() => perguntas.montar(base, 'entregaveis', {}), /é sobre um projeto/);
  assert.throws(() => perguntas.montar(base, 'inventada', { clienteId: proposta.clienteId }), /não conheço o assunto/);

  const paraCliente = perguntas.disponiveis({ temCliente: true }).map((x) => x.id);
  assert.ok(paraCliente.includes('briefing-falta') && paraCliente.includes('carga'));
  assert.ok(!paraCliente.includes('entregaveis'), 'sem projeto na tela, a pergunta de entregáveis não aparece');
});

test('a memória entra pelo momento: o que vale na proposta não aparece na produção', () => {
  const { base, proposta } = operacaoReal();
  memoria.guardar(base, { assunto: 'precos', titulo: 'Desconto', conteudo: 'Só dou desconto à vista, e no máximo 10%.', quando: ['proposta'] });
  memoria.guardar(base, { assunto: 'decisoes', titulo: 'Revisão interna', conteudo: 'Nada vai ao cliente sem passar por mim.', quando: ['producao', 'aprovacao'] });
  memoria.guardar(base, { assunto: 'linguagem', titulo: 'Como eu escrevo', conteudo: 'Direto, sem jargão de agência.', quando: ['sempre'] });

  const naProducao = perguntas.montar(base, 'entregaveis', { projetoId: projetos.garantir(base)[0].id });
  assert.match(naProducao.texto, /Nada vai ao cliente sem passar por mim/);
  assert.match(naProducao.texto, /sem jargão de agência/, '"sempre" entra em tudo');
  assert.ok(!/Só dou desconto à vista/.test(naProducao.texto), 'a regra de desconto não interessa na produção');

  const noBriefing = perguntas.montar(base, 'briefing-falta', { clienteId: proposta.clienteId });
  assert.ok(!/Só dou desconto/.test(noBriefing.texto));
});

test('a memória recusa o que não dá para usar depois', () => {
  const base = {};
  assert.throws(() => memoria.guardar(base, { assunto: 'inventado', titulo: 'x', conteudo: 'y' }), /assunto inválido/);
  assert.throws(() => memoria.guardar(base, { assunto: 'precos', titulo: '  ', conteudo: 'y' }), /precisa de um título/);
  assert.throws(() => memoria.guardar(base, { assunto: 'precos', titulo: 'x', conteudo: '' }), /está vazia/);
  assert.throws(() => memoria.guardar(base, { assunto: 'precos', titulo: 'x', conteudo: 'y', quando: ['nunca'] }), /momento inválido/);
});

test('as sugestões nascem do que o app já sabe, e não se repetem', () => {
  const base = {};
  propostas.criar(base, { cliente: 'A', marcados: [{ id: 'logo' }], em: '2026-09-10' });
  const ideias = memoria.sugestoes(base);
  assert.ok(ideias.some((i) => i.assunto === 'precos' && /Logo Essencial/.test(i.conteudo)), 'a tabela de serviços vira lembrança');

  memoria.guardar(base, ideias[0]);
  assert.ok(!memoria.sugestoes(base).some((i) => i.titulo === ideias[0].titulo), 'o que já foi guardado sai das sugestões');
});

test('o texto montado é só texto — nada sai da máquina', () => {
  const { base, proposta } = operacaoReal();
  const r = perguntas.montar(base, 'oportunidades', { clienteId: proposta.clienteId });
  assert.strictEqual(typeof r.texto, 'string');
  assert.strictEqual(r.caracteres, r.texto.length);
  assert.ok(r.caracteres > 200, 'e leva contexto de verdade');
});
