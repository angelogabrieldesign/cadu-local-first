'use strict';

/**
 * O que importa:
 *  - **os números batem com as telas de onde vieram** (o painel é vista, não fonte).
 *  - **zero não vira linha**: painel cheio de zeros não é lido.
 *  - **cada linha sabe para onde levar**, que é o que o plano exige dos números clicáveis.
 */

const { test } = require('node:test');
const assert = require('node:assert');
const painel = require('../src/core/painel');
const projetos = require('../src/core/projetos');
const propostas = require('../src/core/propostas');
const contratos = require('../src/core/contratos');
const designers = require('../src/core/designers');
const clientes = require('../src/core/clientes');
const acoes = require('../src/core/acoes');
const agenda = require('../src/core/agenda');

function operacaoCheia() {
  const base = {};
  // Uma venda em aberto, com aceite esperando confirmação.
  const aberta = propostas.criar(base, { cliente: 'Tiago', empresa: 'Empresa Exemplo', marcados: [{ id: 'logo' }], em: '2026-09-15' });
  aberta.publicacao = { slug: 'abcdefabcdef', url: 'https://x/p/abcdefabcdef', publicadaEm: '2026-09-15T10:00', retiradaEm: null };
  aberta.acompanhamento = { sincronizadoEm: '2026-09-18T09:00', visitas: { total: 2, ultima: '2026-09-16T10:00:00Z' }, aceites: [{ em: '2026-09-17T10:00:00Z', opcao: 'Logo Essencial', unico: 500, mensal: 0 }] };

  // Um projeto em produção, com demanda atrasada e uma com o cliente.
  const fechada = propostas.criar(base, { cliente: 'Helena Exemplo', empresa: 'Lume', marcados: [{ id: 'completa' }], em: '2026-09-10' });
  acoes.confirmar(base, fechada.numero, { fechouPorFora: true });
  const projeto = projetos.garantir(base)[0];
  projetos.editarDemanda(base, projeto.id, projeto.demandas[0].id, { prazo: '2026-09-15' });
  projetos.editarDemanda(base, projeto.id, projeto.demandas[1].id, { prazo: '2026-09-18' });
  projetos.mover(base, projeto.id, projeto.demandas[2].id, 'com-cliente', { em: '2026-09-17T10:00' });
  projetos.mover(base, projeto.id, projeto.demandas[3].id, 'revisao', { em: '2026-09-17T10:00' });

  // Um designer com demanda atrasada na mão.
  const joao = designers.criar(base, { nome: 'João', valorPadrao: 150, capacidade: 1, em: '2026-09-01' });
  projetos.atribuir(base, projeto.id, projeto.demandas[0].id, joao.id);

  // Um contrato mensal vencido.
  const cliente = clientes.buscar(base, fechada.clienteId);
  contratos.criar(base, { clienteId: cliente.id, servico: 'Social media', valor: 1200, diaCobranca: 5, inicio: '2026-09-01' });
  contratos.marcarCobrancas(base, { hoje: '2026-09-18' });

  // Um depoimento marcado para hoje.
  agenda.agendar(base, { clienteId: cliente.id, tipos: ['depoimento'], desde: '2026-09-11' });

  return { base, projeto, joao, cliente };
}

test('o painel responde "o que está acontecendo agora" com os números das telas', () => {
  const { base } = operacaoCheia();
  const r = painel.resumo(base, { hoje: '2026-09-18' });

  assert.strictEqual(r.vendas.aguardandoAceite, 1);
  assert.strictEqual(r.vendas.abertas, 1);
  assert.deepStrictEqual([r.projetos.ativos, r.projetos.atrasadas, r.projetos.paraHoje], [1, 1, 1]);
  assert.strictEqual(r.projetos.aguardandoCliente, 1);
  assert.strictEqual(r.projetos.emRevisao, 1);
  assert.deepStrictEqual([r.delegacao.comDesigners, r.delegacao.atrasadasComEles, r.delegacao.aPagar], [1, 1, 150]);
  assert.strictEqual(r.delegacao.lotados, 1, 'capacidade 1 com 1 em aberto');
  assert.strictEqual(r.dinheiro.recorrenteAtivo, 1200);
  assert.strictEqual(r.dinheiro.contratosAtrasados, 1);
  assert.strictEqual(r.posVenda.depoimentos, 1);
});

test('os números do painel são os mesmos das telas de onde vêm', () => {
  const { base } = operacaoCheia();
  const funil = require('../src/core/funil');
  const r = painel.resumo(base, { hoje: '2026-09-18' });

  assert.strictEqual(r.projetos.demandasAbertas, projetos.operacao(base, { hoje: '2026-09-18' }).demandasAbertas);
  assert.strictEqual(r.vendas.abertas, funil.numeros(base, { hoje: '2026-09-18' }).ativas);
  assert.strictEqual(r.dinheiro.recorrenteAtivo, contratos.receita(base, { hoje: '2026-09-18' }).ativo);
  assert.strictEqual(r.hojeTem, funil.pendencias(base, { hoje: '2026-09-18' }).length);
});

test('as linhas vêm em ordem de urgência, e o que está zerado não aparece', () => {
  const { base } = operacaoCheia();
  const linhas = painel.linhas(base, { hoje: '2026-09-18' });

  assert.ok(linhas.every((l) => l.valor > 0), 'zero não vira linha');
  assert.ok(linhas.every((l) => l.destino), 'toda linha leva a algum lugar');
  assert.strictEqual(linhas[0].urgencia, 1);
  const urgencias = linhas.map((l) => l.urgencia);
  assert.deepStrictEqual(urgencias, [...urgencias].sort((a, b) => a - b), 'da mais urgente para a menos');
  assert.ok(linhas.some((l) => l.rotulo === 'demanda atrasada' && l.filtro.atrasadas));
});

test('operação vazia devolve um painel vazio, não um painel de zeros', () => {
  const linhas = painel.linhas({}, { hoje: '2026-09-18' });
  assert.deepStrictEqual(linhas, []);
  const r = painel.resumo({}, { hoje: '2026-09-18' });
  assert.deepStrictEqual([r.hojeTem, r.projetos.ativos, r.dinheiro.recorrenteAtivo], [0, 0, 0]);
});

test('um só vai no singular: "1 designer lotado", não "1 designers lotados"', () => {
  const { base } = operacaoCheia();
  const um = painel.linhas(base, { hoje: '2026-09-18' }).filter((l) => l.valor === 1).map((l) => l.rotulo);
  for (const r of ['demanda atrasada', 'aceite esperando confirmação', 'mensalidade em atraso', 'designer lotado', 'atrasada com designer', 'depoimento para pedir']) assert.ok(um.includes(r), `${r}: ${um.join(' | ')}`);
  assert.deepStrictEqual(um.filter((r) => /^(\S+s) /.test(r)), []);
});
