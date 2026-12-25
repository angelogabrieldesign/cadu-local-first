'use strict';

const { test } = require('node:test');
const assert = require('node:assert');

process.env.DESIGN_HOJE = '2026-09-19';

const pauta = require('../src/core/pauta');
const projetos = require('../src/core/projetos');
const clientes = require('../src/core/clientes');

const DOCUMENTO = `PAUTA DE OUTUBRO

01/10 - Carrossel - 5 sinais de que seu pet precisa de banho
03/10 — Estático — Promoção de outubro
dia 5 | Capa de Reels | Bastidores da tosa
08/10: Carrossel + Storys - Novidades da loja
10 de outubro - Post - Depoimento da cliente Ana
15/10 - Dia das crianças com o pet
Ideia solta para a semana que vem
`;

test('lê o documento do jeito que ele já escreve', () => {
  const r = pauta.interpretar(DOCUMENTO, { mes: '2026-10' });

  assert.deepStrictEqual(
    r.itens.map((i) => [i.prazo, i.formatos, i.titulo]),
    [
      ['2026-10-01', ['carrossel'], '5 sinais de que seu pet precisa de banho'],
      ['2026-10-03', ['estatico'], 'Promoção de outubro'],
      ['2026-10-05', ['capa-reels'], 'Bastidores da tosa'],
      ['2026-10-08', ['carrossel', 'storys'], 'Novidades da loja'],
      ['2026-10-10', ['estatico'], 'Depoimento da cliente Ana'],
      ['2026-10-15', [], 'Dia das crianças com o pet'],
    ],
  );
  // A linha sem data e sem formato no começo é CONTEÚDO da peça anterior, não peça nova.
  assert.strictEqual(r.itens[r.itens.length - 1].descricao, 'Ideia solta para a semana que vem');
  assert.strictEqual(r.ignoradas.length, 1, 'o título do documento não vira peça');
  assert.deepStrictEqual([r.semData, r.semFormato], [0, 1]);
  assert.strictEqual(r.pareceRoteiro, false);
});

test('a forma mais longa vence a curta, e "post" é o estático do feed', () => {
  assert.strictEqual(pauta.acharFormato('Capa de Reels nova').formato, 'capa-reels');
  assert.strictEqual(pauta.acharFormato('post único do mês').formato, 'estatico');
  assert.strictEqual(pauta.acharFormato('sem formato aqui'), null);
  assert.deepStrictEqual(pauta.acharFormatos('Carrossel e Storys').map((f) => f.formato), ['carrossel', 'storys']);
  assert.deepStrictEqual(pauta.acharFormatos('Reels').map((f) => f.formato), ['capa-reels'], 'reels é a CAPA que ele entrega');
});

test('a data sem ano usa o mês que ele está planejando', () => {
  assert.strictEqual(pauta.acharData('dia 7 - alguma coisa', '2026-11').data, '2026-11-07');
  assert.strictEqual(pauta.acharData('07/12 - alguma coisa', '2026-11').data, '2026-12-07');
  assert.strictEqual(pauta.acharData('31/02 - impossível', '2026-11'), null, 'data que não existe não passa');
});

test('importar a pauta cria as demandas, e colar de novo não duplica', () => {
  const base = {};
  const c = clientes.criar(base, { nome: 'Davi Exemplo', empresa: 'Consultoria', em: '2026-09-01' });
  const projeto = projetos.criar(base, { clienteId: c.id, nome: 'Social media', tipo: 'social', em: '2026-09-19T09:00' });

  const r = projetos.importarPauta(base, projeto.id, DOCUMENTO, { mes: '2026-10', em: '2026-09-19T10:00' });
  assert.strictEqual(r.criadas.length, 6);
  assert.strictEqual(projeto.demandas.length, 6);
  assert.deepStrictEqual(projeto.demandas[0].formatos, ['carrossel']);
  assert.deepStrictEqual(projeto.demandas[3].formatos, ['carrossel', 'storys'], 'a peça que é duas coisas guarda as duas');
  assert.strictEqual(projeto.demandas[0].prazo, '2026-10-01');

  const denovo = projetos.importarPauta(base, projeto.id, DOCUMENTO, { mes: '2026-10', em: '2026-09-19T11:00' });
  assert.strictEqual(denovo.criadas.length, 0);
  assert.strictEqual(denovo.repetidas.length, 6);
  assert.strictEqual(projeto.demandas.length, 6, 'colar a mesma pauta não dobra o mês do cliente');
});

test('formato inválido é recusado na criação da demanda', () => {
  const base = {};
  const c = clientes.criar(base, { nome: 'Ana', em: '2026-09-01' });
  const projeto = projetos.criar(base, { clienteId: c.id, nome: 'Social', tipo: 'social' });
  assert.throws(() => projetos.adicionar(base, projeto.id, { titulo: 'x', formatos: ['banner'] }), /formato inválido/);
  const d = projetos.adicionar(base, projeto.id, { titulo: 'x', formatos: ['carrossel', 'storys'] });
  assert.deepStrictEqual(d.formatos, ['carrossel', 'storys']);
  const repetido = projetos.adicionar(base, projeto.id, { titulo: 'y', formatos: ['storys', 'storys'] });
  assert.deepStrictEqual(repetido.formatos, ['storys'], 'marcar duas vezes o mesmo não duplica');
});

test('demanda sem responsável é dele, com nome', () => {
  const base = {};
  const c = clientes.criar(base, { nome: 'Ana', em: '2026-09-01' });
  const projeto = projetos.criar(base, { clienteId: c.id, nome: 'Identidade', tipo: 'identidade' });
  const [linha] = projetos.demandas(base, {});
  assert.strictEqual(linha.quemFaz, 'Alex');
  assert.strictEqual(projetos.listar(base)[0].demandas[0].quemFaz, 'Alex');
});

test('o nome do mês no alto é cabeçalho; no meio da linha é data', () => {
  const r = pauta.interpretar('OUTUBRO - BOUTIQUE\n10 de outubro - Post - depoimento da Ana\n', { mes: '2026-10' });
  assert.deepStrictEqual(r.ignoradas.map((i) => i.linha), ['OUTUBRO - BOUTIQUE']);
  assert.deepStrictEqual(r.itens.map((i) => [i.prazo, i.titulo]), [['2026-10-10', 'depoimento da Ana']]);
});

test('peça gravada quando o formato era um só vira lista, na abertura', () => {
  const base = {
    projetos: [
      { id: 'pj1', clienteId: 'c1', nome: 'Social', tipo: 'social', status: 'aberto', demandas: [
        { id: 'd1', titulo: 'antiga', formato: 'carrossel', etapa: 'a-fazer', historico: [], comentarios: [], arquivos: [] },
        { id: 'd2', titulo: 'sem formato', formato: null, etapa: 'a-fazer', historico: [], comentarios: [], arquivos: [] },
      ], historico: [] },
    ],
  };
  projetos.garantir(base);
  assert.deepStrictEqual(base.projetos[0].demandas[0].formatos, ['carrossel']);
  assert.deepStrictEqual(base.projetos[0].demandas[1].formatos, []);
  assert.ok(!('formato' in base.projetos[0].demandas[0]), 'o campo antigo não fica ao lado do novo');
});

const ROTEIRO = `Card: 18/09/2026 - Campanha Exemplo
POR QUE ESCOLHER [PRODUTO]?
Conceito
Criar um carrossel completo sobre cada produto, unindo as três ideias anteriores
Por que usar [Produto]?
Como [Produto] funciona?
3 pontos sobre [Produto]
Estrutura do carrossel
Card 1
Foto do Davi + produto.`;

test('roteiro de carrossel vira UMA peça com o conteúdo dentro, não dezenas', () => {
  const r = pauta.interpretar(ROTEIRO, { mes: '2026-09' });

  assert.strictEqual(r.itens.length, 1, 'só a linha com data abre peça');
  assert.strictEqual(r.itens[0].prazo, '2026-09-18');
  assert.match(r.itens[0].descricao, /Estrutura do carrossel/, 'o resto do roteiro vira a descrição da peça');
  assert.strictEqual(r.itens[0].descricao.split('\n').filter(Boolean).length, 9);
  assert.match(r.itens[0].descricao, /Estrutura do carrossel/);
});

test('a palavra do formato no MEIO da frase não abre peça; no começo, abre', () => {
  assert.strictEqual(pauta.abrePeca(null, pauta.acharFormatos('Criar um carrossel completo sobre o produto')), false);
  assert.strictEqual(pauta.abrePeca(null, pauta.acharFormatos('Estrutura do carrossel')), false);
  assert.strictEqual(pauta.abrePeca(null, pauta.acharFormatos('Carrossel - 5 dicas')), true);
  assert.strictEqual(pauta.abrePeca(null, pauta.acharFormatos('- Carrossel: 5 dicas')), true);
  assert.strictEqual(pauta.abrePeca(null, pauta.acharFormatos('1. Storys do bastidor')), true);
});

test('texto sem nenhuma data nem formato é reconhecido como roteiro, e nada é cadastrado', () => {
  const base = {};
  const c = clientes.criar(base, { nome: 'Davi', empresa: 'Consultoria', em: '2026-09-01' });
  const projeto = projetos.criar(base, { clienteId: c.id, nome: 'Social', tipo: 'social' });
  const soRoteiro = ROTEIRO.split('\n').slice(1).join('\n');

  const lido = pauta.interpretar(soRoteiro, { mes: '2026-09' });
  assert.strictEqual(lido.pareceRoteiro, true);
  assert.strictEqual(lido.itens.length, 0);

  const r = projetos.importarPauta(base, projeto.id, soRoteiro, { mes: '2026-09' });
  assert.strictEqual(r.pareceRoteiro, true);
  assert.deepStrictEqual(projeto.demandas, [], 'nada é cadastrado — quem decide é a tela');
  assert.match(r.soltas, /Conceito/);
});

test('o texto colado vira uma peça preenchida: título, prazo, tipo e o roteiro na descrição', () => {
  const r = pauta.umaPeca(ROTEIRO, { mes: '2026-09' });

  assert.strictEqual(r.titulo, 'Card: - Campanha Exemplo', 'o título sai da primeira linha, sem a data');
  assert.strictEqual(r.prazo, '2026-09-18', 'a data pode estar em qualquer lugar do texto');
  assert.deepStrictEqual(r.formatos, ['carrossel'], 'aqui o formato no meio da frase conta: é uma peça só');
  assert.match(r.descricao, /Estrutura do carrossel/);
  assert.strictEqual(r.descricao.split('\n').filter(Boolean).length, r.linhas, 'nenhuma linha se perde no caminho');
  assert.ok(r.descricao.includes('\n\n'), 'e os blocos ganham respiro');
});

test('texto sem data nem formato ainda vira peça — com o que dá para ler', () => {
  const r = pauta.umaPeca('Ideia para o feriado\nFalar da promoção da semana', { mes: '2026-10' });
  assert.strictEqual(r.titulo, 'Ideia para o feriado');
  assert.strictEqual(r.prazo, null);
  assert.deepStrictEqual(r.formatos, []);
  assert.strictEqual(pauta.umaPeca('   \n  ', {}), null, 'texto vazio não vira peça');
});

test('o cabeçalho do documento não vira título da peça', () => {
  const r = pauta.umaPeca('PAUTA DE OUTUBRO\nCarrossel sobre a inauguração\ndia 3', { mes: '2026-10' });
  assert.strictEqual(r.titulo, 'Carrossel sobre a inauguração'.replace('Carrossel ', ''), 'a palavra do formato sai do título');
  assert.strictEqual(r.prazo, '2026-10-03');
  assert.deepStrictEqual(r.formatos, ['carrossel']);
});

test('o roteiro ganha ar antes dos cards e dos títulos de seção', () => {
  const texto = [
    '01 — POR QUE ESCOLHER [PRODUTO]?',
    'Conceito',
    'Criar um carrossel completo sobre cada produto, unindo as três ideias anteriores dele.',
    'Capa',
    'POR QUE EU USO',
    '[PRODUTO]?',
    'Foto do Davi + produto.',
    'Card 1 — CAPA',
    'Apresentação visual do produto.',
  ].join('\n');

  const r = pauta.arrumarTexto(texto.split('\n'));
  assert.match(r, /\[PRODUTO\]\?\n\nConceito/, 'o título de seção descola do que veio antes');
  assert.match(r, /dele\.\n\nCapa/, '"Capa" não gruda no fim do parágrafo');
  assert.match(r, /POR QUE EU USO\n\[PRODUTO\]\?/, 'título de duas linhas continua sendo um só');
  assert.match(r, /produto\.\n\nCard 1 — CAPA/, 'cada card é um bloco');
});

test('o que o documento já separava fica como está, e o excesso de vazias some', () => {
  const r = pauta.arrumarTexto(['Primeiro parágrafo aqui.', '', '', 'Segundo parágrafo.', '', ''].map(String));
  assert.strictEqual(r, 'Primeiro parágrafo aqui.\n\nSegundo parágrafo.', 'duas vazias viram uma; as do fim somem');
});

test('a peça colada já vem com o texto arrumado na descrição', () => {
  const r = pauta.umaPeca('Conceito\nCriar um carrossel completo sobre o produto, unindo as ideias anteriores.\nCard 1 — CAPA\nFoto.', { mes: '2026-09' });
  assert.match(r.descricao, /\n\nCard 1 — CAPA/);
  assert.deepStrictEqual(r.formatos, ['carrossel']);
});

test('storys numerados no roteiro não viram quatro peças', () => {
  const texto = [
    '12/10 - Storys - Bastidor da cozinha',
    'Story 1: Quem chega primeiro na cozinha?',
    'Story 2: O preparo do molho',
    'Story 3 — enquete do dia',
    'Story 4) arraste para reservar',
    '',
    '16/10 - Estático - O prato da semana',
  ].join('\n');

  const r = pauta.interpretar(texto, { mes: '2026-10' });
  assert.strictEqual(r.itens.length, 2, 'duas peças: os storys numerados são o roteiro da primeira');
  assert.match(r.itens[0].descricao, /Story 4/, 'o roteiro inteiro fica dentro da peça');

  // A pauta de verdade continua abrindo peça pelo formato, com ou sem número na frente.
  const solto = pauta.interpretar('Storys - bastidores da loja\n2. Carrossel - 5 dicas', { mes: '2026-10' });
  assert.strictEqual(solto.itens.length, 2);
});
