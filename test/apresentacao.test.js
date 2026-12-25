'use strict';

const { test } = require('node:test');
const assert = require('node:assert');

process.env.DESIGN_HOJE = '2026-09-19';

const apresentacao = require('../src/core/apresentacao');
const projetos = require('../src/core/projetos');
const propostas = require('../src/core/propostas');
const briefing = require('../src/core/briefing');
const acoes = require('../src/core/acoes');

function comBriefingRespondido({ responder = true } = {}) {
  const base = {};
  const p = propostas.criar(base, { cliente: 'Helena Exemplo', empresa: 'Lume', marcados: [{ id: 'completa' }], em: '2026-09-14' });
  acoes.confirmar(base, p.numero, { fechouPorFora: true });
  const b = briefing.daProposta(base, propostas.buscar(base, p.numero), { em: '2026-09-15' });
  if (responder) {
    const respostas = Object.fromEntries(b.perguntas.filter((x) => x.obrigatoria).map((x) => [x.id, x.tipo === 'varias' ? ['Elegante', 'Tranquila'] : 'resposta']));
    briefing.registrarRespostas(base, b.id, {
      ...respostas,
      marca: 'Lume',
      significado: 'Nome da avó dela, que costurava.',
      oque: 'Roupas feitas sob medida.',
      cores_nao: 'nada de laranja',
      personalidade: ['Elegante', 'Delicada', 'Tranquila'],
    }, { em: '2026-09-18T09:00' });
  }
  const projeto = projetos.garantir(base)[0];
  return { base, projeto, proposta: p };
}

test('a apresentação nasce do briefing: o que a cliente contou já vem preenchido', () => {
  const { base, projeto } = comBriefingRespondido();
  const a = apresentacao.criar(base, projeto.id);

  assert.strictEqual(a.titulo, 'Lume');
  assert.strictEqual(a.perfil.significado, 'Nome da avó dela, que costurava.');
  // O briefing só aceita o que está na lista de opções — "Calma" não existe lá, e some.
  assert.deepStrictEqual(a.perfil.personalidade, ['Elegante', 'Delicada', 'Tranquila']);
  assert.strictEqual(a.perfil.coresNao, 'nada de laranja');
  assert.strictEqual(apresentacao.criar(base, projeto.id).id, a.id, 'chamar de novo não cria uma segunda');
});

test('sem o briefing respondido, a apresentação não abre — mas ele pode forçar', () => {
  const { base, projeto } = comBriefingRespondido({ responder: false });
  assert.throws(() => apresentacao.criar(base, projeto.id), /briefing ainda não voltou/);
  const a = apresentacao.criar(base, projeto.id, { mesmoSemBriefing: true });
  assert.strictEqual(a.perfil.respondido, false);
});

test('o deck longo vem inteiro, e diz o que falta em cada slide', () => {
  const { base, projeto } = comBriefingRespondido();
  const a = apresentacao.criar(base, projeto.id);
  const e = apresentacao.estado(base, a.id);

  assert.strictEqual(e.total, apresentacao.SLIDES.length - 1, 'sem posts, o slide de posts nem aparece');
  assert.ok(e.falta.some((f) => f.id === 'cores' && /paleta/.test(f.o)));
  assert.ok(e.falta.some((f) => f.id === 'logo' && /arte/.test(f.o)));
  assert.strictEqual(e.temPosts, false);
});

test('os posts entram só quando ele já os fez', () => {
  const { base, projeto } = comBriefingRespondido();
  const a = apresentacao.criar(base, projeto.id);
  assert.ok(!apresentacao.montar(base, a.id).some((s) => s.id === 'posts'));

  apresentacao.adicionarPost(base, a.id, { arquivo: 'apresentacao/lume-post-1.png', legenda: 'Lançamento' });
  const comPosts = apresentacao.montar(base, a.id);
  assert.ok(comPosts.some((s) => s.id === 'posts' && s.pronto), 'com post, o slide aparece pronto');
  assert.throws(() => apresentacao.adicionarPost(base, a.id, { arquivo: '  ' }), /precisa do arquivo/);
});

test('paleta: de 3 a 6 cores, cada uma com nome e hex de verdade', () => {
  const { base, projeto } = comBriefingRespondido();
  const a = apresentacao.criar(base, projeto.id);

  assert.throws(() => apresentacao.definirPaleta(base, a.id, [{ hex: '#000000', nome: 'Preto' }]), /de 3 a 6 cores/);
  assert.throws(() => apresentacao.definirPaleta(base, a.id, [
    { hex: 'azul', nome: 'Azul' }, { hex: '#FFFFFF', nome: 'Branco' }, { hex: '#000000', nome: 'Preto' },
  ]), /cor inválida/);
  assert.throws(() => apresentacao.definirPaleta(base, a.id, [
    { hex: '#123456', nome: '' }, { hex: '#FFFFFF', nome: 'Branco' }, { hex: '#000000', nome: 'Preto' },
  ]), /precisa de um nome/);

  apresentacao.definirPaleta(base, a.id, [
    { hex: '#1f2853', nome: 'Azul noite', uso: 'fundos' },
    { hex: '#FFFFFF', nome: 'Branco', uso: 'respiro' },
    { hex: '#C9A227', nome: 'Dourado', uso: 'detalhes' },
  ]);
  assert.strictEqual(a.paleta[0].hex, '#1F2853', 'o hex é guardado em maiúsculas');
  assert.ok(apresentacao.montar(base, a.id).find((s) => s.id === 'cores').pronto);
});

test('slide opcional sai e volta; o obrigatório não sai', () => {
  const { base, projeto } = comBriefingRespondido();
  const a = apresentacao.criar(base, projeto.id);

  apresentacao.alternarSlide(base, a.id, 'construcao');
  assert.ok(!apresentacao.montar(base, a.id).some((s) => s.id === 'construcao'));
  apresentacao.alternarSlide(base, a.id, 'construcao', { dentro: true });
  assert.ok(apresentacao.montar(base, a.id).some((s) => s.id === 'construcao'));
  assert.throws(() => apresentacao.alternarSlide(base, a.id, 'capa'), /parte fixa/);
});

test('cada slide leva só as respostas que são dele', () => {
  const { base, projeto } = comBriefingRespondido();
  const a = apresentacao.criar(base, projeto.id);
  const slides = apresentacao.montar(base, a.id);

  const conceito = slides.find((s) => s.id === 'conceito');
  assert.deepStrictEqual(Object.keys(conceito.perfil).sort(), ['diferente', 'oque', 'significado']);
  assert.strictEqual(slides.find((s) => s.id === 'logo').perfil, null, 'slide de arte não carrega texto do briefing');
});

test('a cor da marca é a mais colorida da paleta, não a primeira', () => {
  const { base, projeto } = comBriefingRespondido();
  const a = apresentacao.criar(base, projeto.id);
  apresentacao.definirPaleta(base, a.id, [
    { hex: '#F5F5F7', nome: 'Anti Flash White', uso: 'fundos' },
    { hex: '#1B1B1D', nome: 'Eerie Black', uso: 'textos' },
    { hex: '#F97C05', nome: 'Orange', uso: 'marca' },
    { hex: '#BDBDBD', nome: 'Grey', uso: 'apoio' },
  ]);
  assert.strictEqual(apresentacao.corPrincipal(a.paleta).hex, '#F97C05');
  assert.strictEqual(apresentacao.paraPagina(base, a.id).corDaMarca.nome, 'Orange');

  // Paleta inteira neutra: vale a mais escura, que ao menos se enxerga.
  apresentacao.definirPaleta(base, a.id, [
    { hex: '#FFFFFF', nome: 'Branco' }, { hex: '#BDBDBD', nome: 'Cinza' }, { hex: '#222222', nome: 'Grafite' },
  ]);
  assert.strictEqual(apresentacao.corPrincipal(a.paleta).hex, '#222222');
});

test('o deck sai em HTML com os slides que tem, e sem os que não tem', () => {
  const paginaApresentacao = require('../src/core/pagina-apresentacao');
  const { MARCA } = require('../src/core/marca');
  const { base, projeto } = comBriefingRespondido();
  const a = apresentacao.criar(base, projeto.id);
  apresentacao.definirConceito(base, a.id, 'Um conceito qualquer.');
  apresentacao.definirPaleta(base, a.id, [
    { hex: '#F5F5F7', nome: 'Branco' }, { hex: '#1B1B1D', nome: 'Preto' }, { hex: '#F97C05', nome: 'Laranja' },
  ]);
  apresentacao.definirTipografia(base, a.id, { display: 'Supersonic Rocketship', texto: 'SF Pro Display' });

  const html = paginaApresentacao.html(apresentacao.paraPagina(base, a.id), { marca: MARCA, ano: 2026 });
  assert.match(html, /--marca: #F97C05/, 'a cor da marca manda no deck');
  assert.match(html, /Supersonic Rocketship/);
  assert.ok(!/A marca nas redes/.test(html), 'sem posts, o slide não existe');
  assert.match(html, /falta subir a logo/, 'o que falta aparece no lugar da arte');
  assert.strictEqual((html.match(/class="slide/g) || []).length, 14, '13 slides + a segunda fonte');
});
