'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const assistente = require('../src/core/assistente');
const pessoal = require('../src/core/pessoal');
const clientes = require('../src/core/clientes');
const projetos = require('../src/core/projetos');
const designers = require('../src/core/designers');

function operacao() {
  const base = {};
  const eu = clientes.criar(base, { nome: 'Alex Nunes', empresa: 'Estúdio Exemplo', pessoal: true, em: '2026-09-01' });
  const cliente = clientes.criar(base, { nome: 'Helena Moura', empresa: 'Loja de Pets', em: '2026-09-01' });

  const meu = projetos.criar(base, { clienteId: eu.id, nome: 'Meu portfólio', tipo: 'outro', comRoteiro: false, em: '2026-09-01T09:00' });
  projetos.adicionar(base, meu.id, { titulo: 'Refazer a home', prazo: '2026-09-15', em: '2026-09-01T09:00' });
  projetos.adicionar(base, meu.id, { titulo: 'Escrever o sobre', em: '2026-09-01T09:00' });

  const dela = projetos.criar(base, { clienteId: cliente.id, nome: 'Social da Boutique', tipo: 'social', comRoteiro: false, em: '2026-09-10T09:00' });
  projetos.adicionar(base, dela.id, { titulo: 'Post 18/09', prazo: '2026-09-18', em: '2026-09-10T09:00' });

  return { base, eu, cliente, meu, dela };
}

test('o que é dele é cobrado mais: atraso, parado e sem data', () => {
  const { base, meu } = operacao();
  const c = pessoal.cobranca(base, { hoje: '2026-09-19' });
  const rotulos = c.map((x) => x.rotulo).join(' | ');

  assert.match(rotulos, /atrasada/, 'coisa dele atrasada aparece');
  assert.match(rotulos, /sem data marcada/, 'demanda sua sem prazo é cobrada');
  assert.match(rotulos, /parado/, 'projeto seu parado há uma semana é cobrado');
  assert.ok(c.every((x) => x.grupo === 'É seu'));
  assert.strictEqual(c.find((x) => /atrasada/.test(x.rotulo)).urgencia, 1, 'entra na mesma altura do que é de cliente');

  const p = pessoal.placar(base, { hoje: '2026-09-19' });
  assert.strictEqual(p.projetos, 1);
  assert.match(p.frase, /Nenhuma entrega sua este mês/);

  const [d1] = projetos.buscar(base, meu.id).demandas;
  projetos.mover(base, meu.id, d1.id, 'pronto', { em: '2026-09-19T10:00' });
  assert.match(pessoal.placar(base, { hoje: '2026-09-19' }).frase, /1 entrega sua/);
});

test('projeto de cliente não vira projeto pessoal', () => {
  const { base, dela } = operacao();
  assert.ok(!projetos.listar(base, {}).find((p) => p.id === dela.id).pessoal);
  const meus = pessoal.meus(base, { hoje: '2026-09-19' });
  assert.deepStrictEqual(meus.map((p) => p.nome), ['Meu portfólio']);
});

test('o assistente entende a pergunta pelas palavras, e responde com a operação', () => {
  const { base } = operacao();
  const hoje = '2026-09-19';

  const atrasados = assistente.responder(base, 'o que está atrasado?', { hoje });
  assert.strictEqual(atrasados.id, 'atrasados');
  assert.match(atrasados.titulo, /2 demandas atrasadas/);
  assert.ok(atrasados.linhas.every((l) => l.destino === 'projetos'), 'toda linha leva a algum lugar');

  assert.strictEqual(assistente.responder(base, 'quem precisa de mim hoje', { hoje }).id, 'atencao-hoje');
  assert.strictEqual(assistente.responder(base, 'quais clientes estão sem resposta', { hoje }).id, 'sem-resposta');
  assert.strictEqual(assistente.responder(base, 'quanto tenho para receber essa semana', { hoje }).id, 'receber');
  assert.strictEqual(assistente.responder(base, 'quais designers estão sobrecarregados', { hoje }).id, 'equipe');
  assert.strictEqual(assistente.responder(base, 'o que posso delegar', { hoje }).id, 'delegar');

  const meu = assistente.responder(base, 'e as minhas coisas?', { hoje });
  assert.strictEqual(meu.id, 'meu');
  assert.match(JSON.stringify(meu.linhas), /Meu portfólio/);
});

test('pergunta que ele não conhece devolve a lista do que sabe responder', () => {
  const { base } = operacao();
  const r = assistente.responder(base, 'qual a previsão do tempo amanhã', { hoje: '2026-09-19' });
  assert.strictEqual(r.entendeu, false);
  assert.ok(r.sugestoes.length >= 8);
  assert.ok(r.sugestoes.every((s) => s.rotulo.endsWith('?')));
});

test('a resposta de equipe conta a carga de cada designer', () => {
  const { base, dela } = operacao();
  const joao = designers.criar(base, { nome: 'João', capacidade: 1, valorPadrao: 150, em: '2026-09-10' });
  const [peca] = projetos.buscar(base, dela.id).demandas;
  projetos.atribuir(base, dela.id, peca.id, joao.id, { custo: 150, em: '2026-09-11T09:00' });

  const r = assistente.porId(base, 'equipe', { hoje: '2026-09-19' });
  assert.match(JSON.stringify(r.linhas), /João — 1 em aberto, 1 atrasadas · lotado/);
});

test('as respostas usam os campos reais da base (achados do QA, 19/09/2026)', () => {
  const propostas = require('../src/core/propostas');
  const contratos = require('../src/core/contratos');
  const { base, cliente } = operacao();
  const hoje = '2026-09-19';

  // 1) pendências do funil não podem virar "undefined" na resposta mais usada
  const p = propostas.criar(base, { cliente: 'Helena Moura', empresa: 'Loja de Pets', marcados: [{ id: 'completa' }], validadeDias: 5, em: '2026-09-10' });
  p.clienteId = cliente.id;
  const hojeTem = assistente.porId(base, 'atencao-hoje', { hoje });
  assert.ok(!JSON.stringify(hojeTem.linhas).includes('undefined'), 'nada de "undefined" na tela');

  // 2) cliente de verdade tem etapa 'cliente' (a antiga 'fechado' não existe mais)
  clientes.mover(base, cliente.id, 'cliente');
  cliente.contatos = [{ em: '2026-01-10', canal: 'whatsapp', texto: 'combinamos' }];
  const sumidos = assistente.porId(base, 'reativar', { hoje });
  assert.match(JSON.stringify(sumidos.linhas), /Helena Moura/, 'quem está há meses sem contato aparece');

  const chance = assistente.porId(base, 'oportunidades', { hoje });
  assert.match(JSON.stringify(chance.linhas), /não tem mensal/, 'cliente sem contrato mensal é oportunidade');

  // 3) mensalidade atrasada usa `atrasados` (quantidade), não `atrasado`
  contratos.criar(base, { clienteId: cliente.id, nome: 'Social mensal', valor: 1200, pecasPorMes: 12, diaVencimento: 5, inicio: '2026-01-05' });
  const dinheiro = assistente.porId(base, 'receber', { hoje });
  assert.match(JSON.stringify(dinheiro.linhas), /mensalidades atrasadas/);
});
