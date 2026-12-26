'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const clientes = require('../src/core/clientes');
const propostas = require('../src/core/propostas');
const projetos = require('../src/core/projetos');
const contratos = require('../src/core/contratos');
const portfolio = require('../src/core/portfolio');
const reunioes = require('../src/core/reunioes');
const apresentacao = require('../src/core/apresentacao');
const acoes = require('../src/core/acoes');

function comCliente() {
  const base = {};
  const c = clientes.criar(base, { nome: 'Helena', empresa: 'Boutique', telefone: '74999990003', em: '2026-09-01' });
  return { base, c };
}

test('projeto sem trabalho some; com trabalho, só na segunda palavra', () => {
  const { base, c } = comCliente();
  const p = projetos.criar(base, { clienteId: c.id, nome: 'Identidade', em: '2026-09-02' });
  const vazio = projetos.criar(base, { clienteId: c.id, nome: 'Rascunho', em: '2026-09-02' });

  assert.equal(projetos.apagar(base, vazio.id).nome, 'Rascunho');
  assert.equal(base.projetos.length, 1);

  const dem = projetos.adicionar(base, p.id, { titulo: 'Logo', em: '2026-09-03' });
  projetos.comentar(base, p.id, dem.id, 'ficou bom', { em: '2026-09-04' });
  assert.throws(() => projetos.apagar(base, p.id), /mesmo assim/);
  assert.equal(projetos.apagar(base, p.id, { mesmoAssim: true }).nome, 'Identidade');
  assert.equal(base.projetos.length, 0);
});

test('proposta no ar não se apaga; a que virou contrato pede insistência', () => {
  const { base, c } = comCliente();
  const servicos = require('../src/core/servicos');
  const s1 = servicos.criar(base, { nome: 'Identidade visual', preco: 2500, prazoDias: 15 });
  const p = propostas.criar(base, { cliente: c.nome, empresa: c.empresa, marcados: [{ id: s1.id }], em: '2026-09-02' });
  p.publicacao = { slug: 'abc', url: 'https://x/p/abc', publicadaEm: '2026-09-02', retiradaEm: null };
  assert.throws(() => propostas.apagar(base, p.numero), /no ar/);

  p.publicacao.retiradaEm = '2026-09-03';
  contratos.criar(base, { clienteId: c.id, propostaNumero: p.numero, servico: 'Social media', valor: 1500, inicio: '2026-09-05' });
  assert.throws(() => propostas.apagar(base, p.numero), /contrato/);
  assert.equal(propostas.apagar(base, p.numero, { mesmoAssim: true }).numero, p.numero);
});

test('contrato com mês pago resiste uma vez; portfólio usado em proposta, também', () => {
  const { base, c } = comCliente();
  const ct = contratos.criar(base, { clienteId: c.id, servico: 'Social media', valor: 1500, inicio: '2026-09-05' });
  contratos.registrarPagamento(base, ct.id, { mes: '2026-09', em: '2026-09-05' });
  assert.throws(() => contratos.apagar(base, ct.id), /encerre em vez de apagar/);
  assert.equal(contratos.apagar(base, ct.id, { mesmoAssim: true }).id, ct.id);

  const item = portfolio.criar(base, { nome: 'Marca do Davi', tipo: 'imagem', imagens: ['x.png'] });
  base.propostas = [{ numero: '2026-001', portfolio: [item.id] }];
  assert.throws(() => portfolio.apagar(base, item.id), /desative em vez de apagar/);
  assert.equal(portfolio.apagar(base, item.id, { mesmoAssim: true }).nome, 'Marca do Davi');
});

test('reunião, apresentação e documento somem sem cerimônia', () => {
  const { base, c } = comCliente();
  const r = reunioes.registrar(base, { clienteId: c.id, tipo: 'meet', quando: '2026-09-10', anotacao: 'falou do prazo' });
  assert.equal(reunioes.apagar(base, r.id).id, r.id);
  assert.equal(base.reunioes.length, 0);

  const p = projetos.criar(base, { clienteId: c.id, nome: 'Identidade', em: '2026-09-02' });
  const a = apresentacao.criar(base, p.id, { em: '2026-09-11', mesmoSemBriefing: true });
  assert.equal(apresentacao.apagar(base, a.id).id, a.id);

  acoes.registrarDocumento(base, p.id, { tipo: 'entrega', titulo: 'Entrega', arquivo: '/tmp/entrega.html', em: '2026-09-12' });
  assert.equal(acoes.apagarDocumento(base, p.id, '/tmp/entrega.html').titulo, 'Entrega');
  assert.equal(projetos.buscar(base, p.id).documentos.length, 0);
  assert.throws(() => acoes.apagarDocumento(base, p.id, 9), /não tem o documento/);
});

const aprovacao = require('../src/core/aprovacao');

function comDemandas() {
  const { base, c } = comCliente();
  const p = projetos.criar(base, { clienteId: c.id, nome: 'Pessoal', semRoteiro: true, em: '2026-10-01' });
  for (const d of [...p.demandas]) projetos.apagarDemanda(base, p.id, d.id);
  const vazia = projetos.adicionar(base, p.id, { titulo: 'Rascunho', em: '2026-10-02' });
  const comNota = projetos.adicionar(base, p.id, { titulo: 'Logo', em: '2026-10-02' });
  projetos.comentar(base, p.id, comNota.id, 'ficou bom', { em: '2026-10-03' });
  return { base, p, vazia, comNota };
}

test('demanda vazia some de primeira; com trabalho, só com --mesmo-assim; fica no histórico', () => {
  const { base, p, vazia, comNota } = comDemandas();
  assert.equal(projetos.apagarDemanda(base, p.id, vazia.id, { conferir: true, em: '2026-10-06' }).titulo, 'Rascunho');
  assert.ok(!p.demandas.some((d) => d.id === vazia.id));
  assert.ok(p.historico.some((h) => h.texto === 'demanda "Rascunho" apagada'));

  assert.throws(() => projetos.apagarDemanda(base, p.id, comNota.id, { conferir: true }), /1 comentário.*--mesmo-assim/);
  assert.ok(p.demandas.some((d) => d.id === comNota.id), 'recusou e não apagou');
  assert.equal(projetos.apagarDemanda(base, p.id, comNota.id, { conferir: true, mesmoAssim: true }).titulo, 'Logo');
  assert.equal(p.demandas.length, 0);
  assert.throws(() => projetos.apagarDemanda(base, p.id, 'd99', { conferir: true }), /não é do projeto/);
});

test('demanda num envio NO AR não se apaga nem insistindo; fora do ar, o envio deixa de citá-la', () => {
  const { base, p, comNota } = comDemandas();
  const outra = projetos.adicionar(base, p.id, { titulo: 'Cartão', em: '2026-10-02' });
  base.aprovacoes = [
    { id: 'ap1', projetoId: p.id, pecas: [{ demandaId: comNota.id, titulo: 'Logo', versao: 1 }, { demandaId: outra.id, titulo: 'Cartão', versao: 1 }], publicacao: { slug: 'x', url: 'https://exemplo.invalid/x', publicadaEm: '2026-10-04', retiradaEm: null } },
    { id: 'ap2', projetoId: p.id, pecas: [{ demandaId: comNota.id, titulo: 'Logo', versao: 1 }, { demandaId: outra.id, titulo: 'Cartão', versao: 1 }], publicacao: null },
    { id: 'ap3', projetoId: 'pj-outro', pecas: [{ demandaId: comNota.id, titulo: 'de outro projeto', versao: 1 }], publicacao: null },
  ];
  const s = projetos.oQueSeguraADemanda(base, p, comNota);
  assert.deepEqual(s.noAr.map((e) => e.id), ['ap1']);
  assert.deepEqual(s.envios.map((e) => e.id), ['ap2']);
  assert.deepEqual(s.trabalho, ['1 comentário']);

  assert.throws(() => projetos.apagarDemanda(base, p.id, comNota.id, { conferir: true, mesmoAssim: true }), /no ar \(ap1\).*retire do ar/);
  assert.ok(p.demandas.some((d) => d.id === comNota.id));
  assert.equal(base.aprovacoes[1].pecas.length, 2, 'recusou sem mexer nos envios');

  base.aprovacoes[0].publicacao.retiradaEm = '2026-10-05';
  projetos.apagarDemanda(base, p.id, comNota.id, { conferir: true, mesmoAssim: true });
  assert.deepEqual(base.aprovacoes[0].pecas.map((x) => x.demandaId), [outra.id]);
  assert.deepEqual(base.aprovacoes[1].pecas.map((x) => x.demandaId), [outra.id]);
  assert.equal(base.aprovacoes[2].pecas.length, 1, 'envio de outro projeto não é tocado');
  assert.doesNotThrow(() => aprovacao.listar(base));
});

test('o botão da tela (sem conferir) continua apagando como antes', () => {
  const { base, p, comNota } = comDemandas();
  const antes = p.historico.length;
  assert.equal(projetos.apagarDemanda(base, p.id, comNota.id).titulo, 'Logo');
  assert.equal(p.historico.length, antes);
});

test('T1 do QA da 12.1 (12.2a, AC 15): designer, custo, descrição, prazo, formato e etapa andada também seguram o apagar', () => {
  const base = require('../src/core/store/base').baseVazia();
  const c = clientes.criar(base, { nome: 'Cliente Fictício', em: '2026-10-01' });
  const p = projetos.criar(base, { clienteId: c.id, nome: 'Projeto T1', tipo: 'social', comRoteiro: false, em: '2026-10-01T09:00' });
  const nova = (dados) => projetos.adicionar(base, p.id, { em: '2026-10-01T09:00', ...dados });
  const cheia = nova({ titulo: 'Carrossel de outubro', descricao: 'roteiro em 6 cards', prazo: '2026-10-20', formatos: ['carrossel'] });
  cheia.designerId = 'dg1';
  cheia.custo = 150;
  projetos.mover(base, p.id, cheia.id, 'revisao', { em: '2026-10-02T09:00' });
  assert.deepEqual(projetos.oQueSeguraADemanda(base, p, cheia).trabalho, ['etapa "Revisão interna"', 'designer atribuído', 'custo registrado', 'descrição', 'prazo', 'formato']);
  assert.throws(() => projetos.apagarDemanda(base, p.id, cheia.id, { conferir: true }), /tem etapa "Revisão interna", designer atribuído, custo registrado, descrição, prazo, formato — isso some junto; para apagar assim mesmo: --mesmo-assim/);
  assert.ok(p.demandas.includes(cheia));
  // cada um sozinho segura
  const casos = [
    [nova({ titulo: 'Só designer' }), (d) => (d.designerId = 'dg1'), /designer atribuído/],
    [nova({ titulo: 'Só responsável', responsavel: 'Fulano' }), () => {}, /designer atribuído/],
    [nova({ titulo: 'Só custo' }), (d) => (d.custo = 0), /custo registrado/],
    [nova({ titulo: 'Só descrição', descricao: 'x' }), () => {}, /tem descrição —/],
    [nova({ titulo: 'Só prazo', prazo: '2026-10-20' }), () => {}, /tem prazo —/],
    [nova({ titulo: 'Só formato', formatos: ['storys'] }), () => {}, /tem formato —/],
    [nova({ titulo: 'Só etapa' }), (d) => projetos.mover(base, p.id, d.id, 'fazendo'), /tem etapa "Fazendo" —/],
  ];
  for (const [d, mexer, re] of casos) {
    mexer(d);
    assert.throws(() => projetos.apagarDemanda(base, p.id, d.id, { conferir: true }), re, d.titulo);
  }
  // alinhado com `demandasVazias`: tudo que ela NÃO chama de vazia, o apagar segura. O apagar é um
  // pouco mais largo (custo e responsável escrito à mão também seguram), nunca mais frouxo
  const vazia = nova({ titulo: 'Vazia de verdade' });
  const vazias = projetos.demandasVazias(p);
  for (const d of p.demandas) if (!vazias.includes(d)) assert.ok(projetos.oQueSeguraADemanda(base, p, d).trabalho.length > 0, d.titulo);
  assert.deepEqual(projetos.oQueSeguraADemanda(base, p, vazia).trabalho, []);
  assert.equal(projetos.apagarDemanda(base, p.id, vazia.id, { conferir: true }).titulo, 'Vazia de verdade');
  // insistindo, sai
  assert.equal(projetos.apagarDemanda(base, p.id, cheia.id, { conferir: true, mesmoAssim: true }).titulo, 'Carrossel de outubro');
  // peça pronta continua dizendo "peça pronta", sem repetir como etapa
  const pronta = nova({ titulo: 'Pronta' });
  projetos.mover(base, p.id, pronta.id, 'pronto');
  assert.deepEqual(projetos.oQueSeguraADemanda(base, p, pronta).trabalho, ['peça pronta']);
});

test('briefing no ar não se apaga, e o motivo diz de quem ele é', () => {
  const b = { id: 'b1', cliente: { nome: 'Helena Exemplo' }, publicacao: { slug: 'x', retiradaEm: null } };
  assert.throws(() => require('../src/core/briefing').apagar({ briefings: [b] }, 'b1'), /o briefing de Helena Exemplo está no ar/);
});
