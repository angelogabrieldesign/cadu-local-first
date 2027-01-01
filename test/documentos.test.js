'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const documentos = require('../src/core/documentos');
const paginaDocumento = require('../src/core/pagina-documento');
const projetos = require('../src/core/projetos');
const clientes = require('../src/core/clientes');
const propostas = require('../src/core/propostas');
const aprovacao = require('../src/core/aprovacao');
const { MARCA } = require('../src/core/marca');

/**
 * A regra que estes testes protegem: **nenhum número é digitado de novo**. Tudo sai da base —
 * o que foi vendido, o que foi feito, o que o cliente aprovou, o que entrou.
 */

function cenario() {
  const base = {};
  const c = clientes.criar(base, { nome: 'Helena Moura', empresa: 'Loja de Pets', email: 'helena@boutique.example', em: '2026-09-01' });
  const p = propostas.criar(base, { cliente: 'Helena Moura', empresa: 'Loja de Pets', marcados: [{ id: 'completa' }], validadeDias: 5, em: '2026-09-10' });
  p.clienteId = c.id;
  p.status = 'aprovada';
  p.escolha = { opcao: p.opcoes[0].nome, unico: 800 };
  p.pagamentos = [{ parte: 'sinal', valor: 500, em: '2026-09-12' }];

  const projeto = projetos.criar(base, { clienteId: c.id, nome: 'Identidade — Boutique', tipo: 'identidade', propostaNumero: p.numero, em: '2026-09-12T09:00' });
  return { base, cliente: c, proposta: p, projeto };
}

test('o documento de entrega lista o que foi aprovado e onde estão os arquivos', () => {
  const { base, projeto } = cenario();
  const d1 = projeto.demandas[0];
  const v = aprovacao.novaVersao(base, projeto.id, d1.id, { imagens: ['img/logo.png'], em: '2026-09-15T10:00' });
  v.estado = 'aprovado';
  v.respondidoEm = '2026-09-16T10:00';
  projetos.anexar(base, projeto.id, d1.id, { nome: 'logo-final.zip', link: 'https://drive/x' });

  const doc = documentos.montar(base, 'entrega', projeto.id, { hoje: '2026-09-19' });
  assert.strictEqual(doc.para, 'Loja de Pets');
  const texto = JSON.stringify(doc);
  assert.match(texto, /aprovada em 16\/09\/2026/);
  assert.match(texto, /logo-final\.zip/);
  assert.match(texto, /Onde estão os arquivos/);
  assert.ok(!doc.interno);
});

test('o relatório do mês conta o que foi feito, não o que se gostaria', () => {
  const { base, projeto } = cenario();
  projetos.adicionar(base, projeto.id, { titulo: 'Post 02/10', prazo: '2026-10-02', em: '2026-09-19T10:00' });
  const segunda = projetos.adicionar(base, projeto.id, { titulo: 'Post 07/10', prazo: '2026-10-07', em: '2026-09-19T10:00' });
  projetos.mover(base, projeto.id, segunda.id, 'pronto', { em: '2026-10-07T10:00' });

  const doc = documentos.montar(base, 'relatorio', projeto.id, { mes: '2026-10', hoje: '2026-10-31' });
  assert.match(doc.titulo, /out\/26/);
  const numeros = doc.blocos[0].itens.join(' ');
  assert.match(numeros, /Peças planejadas: 2/);
  assert.match(numeros, /Peças prontas: 1/);
  assert.match(JSON.stringify(doc), /ficou para o mês seguinte/);
});

test('o recibo sai do pagamento registrado, e não existe sem ele', () => {
  const { base, projeto, proposta } = cenario();
  const doc = documentos.montar(base, 'recibo', projeto.id, { hoje: '2026-09-19' });
  assert.match(JSON.stringify(doc), /R\$ 500,00/);
  assert.match(JSON.stringify(doc), /R\$ 500,00 — sinal"/, '500 de 800 não é 50%');
  assert.match(JSON.stringify(doc), /Ainda em aberto/, 'o recibo diz o que falta receber');

  proposta.pagamentos = [];
  assert.throws(() => documentos.montar(base, 'recibo', projeto.id, {}), /não há pagamento registrado/);
});

test('o resumo é interno, e diz isso na cara', () => {
  const { base, projeto } = cenario();
  projeto.demandas[0].custo = 150;
  const doc = documentos.montar(base, 'resumo', projeto.id, { hoje: '2026-09-19' });
  assert.ok(doc.interno, 'é documento interno');
  assert.match(JSON.stringify(doc), /Custo com designers: R\$ 150,00/);
  assert.match(JSON.stringify(doc), /Vendido: R\$ 800,00/, 'o valor vendido é o da escolha do cliente');
  assert.match(JSON.stringify(doc), /Margem: R\$ 650,00 \(81%\)/);

  const html = paginaDocumento.html(doc, { marca: MARCA, hoje: '19/09/2026' });
  assert.match(html, /Documento interno/, 'a folha leva a tarja');
  assert.match(html, /@page \{ size: A4/);
});

test('documento que não existe é recusado com a lista do que existe', () => {
  const { base, projeto } = cenario();
  assert.throws(() => documentos.montar(base, 'contrato-social', projeto.id, {}), /entrega, relatorio, recibo, resumo/);
});

test('o relatório mede o tempo de resposta DESTE cliente, e em português', () => {
  const { base, projeto, cliente } = cenario();
  const outroCliente = clientes.criar(base, { nome: 'Outro', empresa: 'Outra empresa', em: '2026-09-01' });
  const outroProjeto = projetos.criar(base, { clienteId: outroCliente.id, nome: 'Job do outro', tipo: 'identidade', em: '2026-09-12T09:00' });

  // O outro cliente demorou cinco dias; o nosso, duas horas.
  const lento = aprovacao.novaVersao(base, outroProjeto.id, outroProjeto.demandas[0].id, { imagens: ['img/a.png'], em: '2026-10-01T10:00' });
  lento.estado = 'aprovado';
  lento.enviadaEm = '2026-10-01T10:00';
  lento.respondidoEm = '2026-10-06T10:00';

  const nosso = aprovacao.novaVersao(base, projeto.id, projeto.demandas[0].id, { imagens: ['img/b.png'], em: '2026-10-02T10:00' });
  nosso.estado = 'aprovado';
  nosso.enviadaEm = '2026-10-02T10:00';
  nosso.respondidoEm = '2026-10-02T12:00';

  const doc = documentos.montar(base, 'relatorio', projeto.id, { mes: '2026-10', hoje: '2026-10-31' });
  const texto = JSON.stringify(doc);
  assert.doesNotMatch(texto, /object Object/, 'o tempo médio é texto, não objeto');
  assert.match(texto, /Tempo médio de resposta do cliente: 2h/, 'a média é a deste cliente, não a da base inteira');
});
