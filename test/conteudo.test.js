'use strict';

/**
 * O que importa:
 *  - **o mês fica espalhado**, não amontoado no começo;
 *  - **os formatos se alternam** — 8 estáticos seguidos e 2 carrosséis no fim é um feed
 *    preguiçoso, mesmo com a mesma conta;
 *  - **o app não inventa assunto** para a marca do cliente: título é a data, texto é molde;
 *  - **rodar de novo não duplica** o mês.
 */

const { test } = require('node:test');
const assert = require('node:assert');

process.env.DESIGN_HOJE = '2026-09-19';

const conteudo = require('../src/core/conteudo');
const projetos = require('../src/core/projetos');
const clientes = require('../src/core/clientes');

const diaDaSemana = (data) => {
  const [a, m, d] = data.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d)).getUTCDay();
};

test('as peças caem nos dias em que a marca publica', () => {
  const datas = conteudo.datasDoMes('2026-10', 12, { cadencia: 'tres-semana' });
  assert.strictEqual(datas.length, 12);
  assert.ok(datas.every((d) => [1, 3, 5].includes(diaDaSemana(d))), 'seg, qua e sex');
  assert.deepStrictEqual(datas, [...datas].sort(), 'em ordem');
});

test('o mês fica espalhado: a última peça não cai na primeira quinzena', () => {
  const datas = conteudo.datasDoMes('2026-10', 8, { cadencia: 'tres-semana' });
  assert.strictEqual(datas.length, 8);
  assert.ok(Number(datas[datas.length - 1].slice(8, 10)) > 20, `a última é ${datas[datas.length - 1]}`);
  assert.ok(Number(datas[0].slice(8, 10)) < 8, 'e a primeira é no começo');
});

test('quando faltam dias preferidos, completa com os outros úteis', () => {
  const datas = conteudo.datasDoMes('2026-10', 20, { cadencia: 'duas-semana' });
  assert.strictEqual(datas.length, 20);
  assert.ok(datas.some((d) => ![2, 4].includes(diaDaSemana(d))), 'saiu dos preferidos para caber');
  assert.strictEqual(new Set(datas).size, 20, 'sem data repetida');
});

test('os formatos se alternam em vez de sair em blocos', () => {
  const ordem = conteudo.rodizio({ estatico: 8, carrossel: 2, storys: 2 });
  assert.strictEqual(ordem.length, 12);
  assert.strictEqual(ordem.filter((f) => f === 'estatico').length, 8);

  const posicoes = ordem.map((f, i) => (f === 'carrossel' ? i : -1)).filter((i) => i >= 0);
  assert.ok(posicoes[1] - posicoes[0] >= 3, `os dois carrosséis ficam longe um do outro (${posicoes})`);
  assert.ok(posicoes[0] < 6, 'e o primeiro não fica para o fim do mês');
});

test('o calendário devolve data e formato, e o título é a data — o app não inventa assunto', () => {
  const pecas = conteudo.calendario('2026-10', { mistura: { estatico: 4, carrossel: 2 } });
  assert.strictEqual(pecas.length, 6);
  assert.strictEqual(pecas[0].titulo, `${pecas[0].data.slice(8, 10)}/10/2026`);
  assert.ok(pecas.every((p) => p.formatos.length === 1));
});

test('a mistura sugerida dá mais estático que carrossel', () => {
  const m = conteudo.misturaSugerida(12);
  assert.deepStrictEqual(m, { estatico: 8, carrossel: 2, storys: 2 });
  assert.strictEqual(Object.values(conteudo.misturaSugerida(16)).reduce((a, b) => a + b, 0), 16, 'a conta fecha');
});

test('o molde é esqueleto, não texto pronto', () => {
  const m = conteudo.molde('carrossel');
  assert.match(m, /Capa — a frase que faz parar de rolar:/);
  assert.match(m, /Legenda/);
  assert.strictEqual(conteudo.molde('inventado'), '');
});

test('criar o mês no projeto, sem duplicar o que já está lá', () => {
  const base = {};
  const c = clientes.criar(base, { nome: 'Davi Exemplo', empresa: 'Consultoria', em: '2026-09-01' });
  const projeto = projetos.criar(base, { clienteId: c.id, nome: 'Social media', tipo: 'social', em: '2026-09-19T09:00' });
  projetos.adicionar(base, projeto.id, { titulo: 'Peça que já existia', prazo: '2026-10-05', formatos: ['carrossel'] });

  const r = conteudo.criarMes(base, projeto.id, { mes: '2026-10', mistura: { estatico: 4, carrossel: 2 }, em: '2026-09-19T10:00' });
  assert.strictEqual(r.criadas.length, 6);
  assert.ok(!r.criadas.some((d) => d.prazo === '2026-10-05'), 'o dia que já tinha peça é pulado');
  assert.strictEqual(new Set(projeto.demandas.map((d) => d.prazo)).size, 7, 'uma peça por dia');
  assert.ok(r.criadas.every((d) => !d.descricao), 'a descrição nasce vazia — o molde vai no prompt, não em doze peças');

  const comMolde = conteudo.criarMes(base, projeto.id, { mes: '2026-11', mistura: { carrossel: 1 }, comMolde: true, em: '2026-09-19T10:00' });
  assert.match(comMolde.criadas[0].descricao, /Capa —/, 'quem pede o molde recebe o molde');
});

test('o prompt do mês leva o calendário, o molde de cada formato e o que já tem assunto', () => {
  const base = {};
  const c = clientes.criar(base, { nome: 'Davi Exemplo', empresa: 'Bistrô', em: '2026-09-01' });
  const projeto = projetos.criar(base, { clienteId: c.id, nome: 'Social media', tipo: 'social', em: '2026-09-19T09:00' });
  projetos.adicionar(base, projeto.id, { titulo: 'Bastidor da cozinha', prazo: '2026-10-05', formatos: ['storys'] });
  conteudo.criarMes(base, projeto.id, { mes: '2026-10', mistura: { estatico: 3, carrossel: 1 }, em: '2026-09-19T10:00' });

  const r = conteudo.promptDoMes(base, projeto.id, { mes: '2026-10' });
  assert.match(r.texto, /O calendário de out/);
  assert.match(r.texto, /05\/10 — Storys: Bastidor da cozinha/, 'peça que já tem assunto vai com o assunto ao lado');
  assert.match(r.texto, /Como eu monto cada formato/);
  assert.match(r.texto, /Capa — a frase que faz parar de rolar/, 'o molde entra uma vez, não por peça');
  assert.doesNotMatch(r.texto, /Capa — a frase que faz parar de rolar[\s\S]*Capa — a frase que faz parar de rolar/);
  assert.match(r.texto, /4 das 5 peças ainda estão sem assunto/);
  assert.match(r.texto, /# Social media/, 'o contexto do projeto vem junto, como em toda pergunta');
  assert.ok(r.caracteres > 200);

  assert.throws(() => conteudo.promptDoMes(base, projeto.id, { mes: '2026-12' }), /monte o calendário primeiro/);
});

test('o prompt sai sem criar peça nenhuma — ele leva para a IA e volta colando a resposta', () => {
  const base = {};
  const c = clientes.criar(base, { nome: 'Davi Exemplo', empresa: 'Bistrô', em: '2026-09-01' });
  const projeto = projetos.criar(base, { clienteId: c.id, nome: 'Social media', tipo: 'social', em: '2026-09-19T09:00' });

  const plano = conteudo.planoDoMes(base, projeto.id, { mes: '2026-10', mistura: { estatico: 3, carrossel: 1 } });
  const r = conteudo.promptDoMes(base, projeto.id, { mes: '2026-10', pecas: plano.pecas });

  assert.strictEqual(projeto.demandas.length, 0, 'nada foi criado no projeto');
  assert.strictEqual(plano.pecas.length, 4);
  assert.match(r.texto, /O calendário de out/);
  assert.match(r.texto, /Responda no formato abaixo/, 'a resposta vem no formato que o "Colar conteúdo" lê');
  assert.match(r.texto, /02\/10 - Estático - o assunto em poucas palavras/);
});

test('o plano respeita o que já está no mês, e o prompt junta os dois', () => {
  const base = {};
  const c = clientes.criar(base, { nome: 'Davi Exemplo', empresa: 'Bistrô', em: '2026-09-01' });
  const projeto = projetos.criar(base, { clienteId: c.id, nome: 'Social media', tipo: 'social', em: '2026-09-19T09:00' });
  projetos.adicionar(base, projeto.id, { titulo: 'Bastidor da cozinha', prazo: '2026-10-05', formatos: ['storys'] });

  const plano = conteudo.planoDoMes(base, projeto.id, { mes: '2026-10', mistura: { estatico: 3 } });
  assert.ok(!plano.pecas.some((p) => p.data === '2026-10-05'), 'o dia ocupado não entra no plano');

  const r = conteudo.promptDoMes(base, projeto.id, { mes: '2026-10', pecas: plano.pecas });
  assert.match(r.texto, /05\/10 — Storys: Bastidor da cozinha/, 'o que já existe entra como referência');
  assert.match(r.texto, /3 das 4 peças ainda estão sem assunto/);
});

test('mês mal escrito e cadência inventada são recusados antes de gerar nada', () => {
  assert.throws(() => conteudo.datasDoMes('outubro', 10, {}), /AAAA-MM/);
  assert.throws(() => conteudo.datasDoMes('2026-10', 10, { cadencia: 'quando-der' }), /cadência inválida/);
  assert.deepStrictEqual(conteudo.datasDoMes('2026-10', 0, {}), []);
});
