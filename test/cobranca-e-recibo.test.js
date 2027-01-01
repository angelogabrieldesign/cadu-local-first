'use strict';

/** O que vai para o cliente (a cobrança do restante e o recibo) nunca leva valor chutado. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const acoes = require('../src/core/acoes');
const documentos = require('../src/core/documentos');
const propostas = require('../src/core/propostas');

const MARCA = { nome: 'Estúdio Exemplo' };
const opcao = (nome, valor, recorrencia = 'unica') => ({ servicoIds: [], nome, valor, precoTabela: valor, recorrencia, blocos: [], prazoDias: 5 });
const pago = (parte, valor) => ({ parte, valor, em: '2026-08-18' });
const DUAS = [opcao('Básica', 1000), opcao('Completa', 1800)];
const UMA = { opcoes: [opcao('Site', 1000)], escolha: { opcao: 'Site', unico: 1000, mensal: 0 } };

const base = (dados) => ({
  clientes: [{ id: 'c1', nome: 'Cliente Teste', empresa: '', contato: '11900001234', marcas: [] }],
  propostas: [{ id: 'p1', numero: '2026-900', clienteId: 'c1', cliente: { nome: 'Cliente Teste', empresa: '', contato: '11900001234' }, adicionais: [], status: 'aprovada', validaAte: '2026-12-31', pagamentos: [], ...dados }],
  projetos: [{ id: 'pj1', nome: 'Projeto', clienteId: 'c1', propostaNumero: '2026-900', demandas: [], historico: [] }],
});
const cobrar = (dados, valor) => acoes.cobrarSaldo(base(dados), '2026-900', { marca: MARCA, valor, hoje: '2026-08-18' });
const recibo = (dados, opcoes = {}) => {
  const blocos = documentos.montar(base(dados), 'recibo', 'pj1', { hoje: '2026-08-18', ...opcoes }).blocos;
  const de = (t) => (blocos.find((b) => b.titulo === t) || { texto: null }).texto;
  return [de('A quantia de').split(' — ')[0], de('Situação')];
};
const SEM_VALOR = /registrado sem o valor/;

test('cobrar o restante: com a conta certa, a mensagem sai pronta', () => {
  const r = cobrar({ ...UMA, pagamentos: [pago('sinal', 500)] });
  assert.equal(r.saldo, 500);
  assert.match(r.mensagem.texto, /R\$\s?500,00 restantes/);
});

test('cobrar o restante: sem saber quanto falta, só há mensagem depois que ele diz o valor', () => {
  const soMensal = { opcoes: [opcao('Gestão', 900, 'mensal')], escolha: { opcao: 'Gestão', unico: 0, mensal: 900 } };
  for (const dados of [{ opcoes: DUAS, pagamentos: [pago('sinal', 900)] }, { ...UMA, pagamentos: [pago('sinal', null)] }, soMensal]) {
    assert.equal(cobrar(dados).mensagem, null);
    assert.equal(cobrar(dados, '  ').mensagem, null);
    const dito = cobrar(dados, '900,50');
    assert.equal(dito.saldo, 900.5);
    assert.match(dito.mensagem.texto, /R\$\s?900,50 restantes/);
    assert.throws(() => cobrar(dados, '0'), /quanto falta/);
    assert.throws(() => cobrar(dados, 'abc'), /valor inválido/);
  }
});

test('cobrar o restante: preço estimado ou a consultar não trava a cobrança, e venda paga continua travada', () => {
  const resto = (dados) => propostas.recebido(base(dados).propostas[0]).podeCobrarResto;
  for (const dados of [{ opcoes: DUAS, pagamentos: [pago('sinal', 1000)] }, { opcoes: [opcao('A consultar', null)], pagamentos: [pago('sinal', null)] }]) {
    assert.equal(resto(dados), true);
    assert.equal(cobrar(dados).mensagem, null);
    assert.match(cobrar(dados, '900').mensagem.texto, /900,00 restantes/);
  }
  for (const pagamentos of [[pago('sinal', 1000)], [pago('avista', null)], [pago('sinal', 500), pago('final', null)]]) {
    assert.equal(resto({ ...UMA, pagamentos }), false);
    assert.throws(() => cobrar({ ...UMA, pagamentos }, '900'), /já está paga/);
  }
  assert.equal(resto({ ...UMA, pagamentos: [] }), false, 'antes do primeiro pagamento não há restante');
  assert.equal(resto({ ...UMA, pagamentos: [pago('sinal', 500)] }), true);
  assert.equal(resto({ opcoes: [opcao('Gestão', 900, 'mensal')], escolha: { opcao: 'Gestão', unico: 0, mensal: 900 }, pagamentos: [pago('sinal', 450)] }), false, 'só mensal');
});

test('mensal fechada por conversa: a mensalidade não é o total de um projeto', () => {
  const dados = { opcoes: [opcao('Gestão', 900, 'mensal')], pagamentos: [pago('sinal', 450)] };
  assert.equal(propostas.recebido(base(dados).propostas[0]).totalCerto, false);
  assert.equal(cobrar(dados).mensagem, null);
  assert.deepEqual(recibo(dados), ['R$ 450,00', null]);
});

test('recibo: o valor registrado manda, e a situação só aparece quando é certa', () => {
  assert.deepEqual(recibo({ ...UMA, pagamentos: [pago('sinal', 500)] }), ['R$ 500,00', 'Ainda em aberto: R$ 500,00 de R$ 1.000,00.']);
  assert.deepEqual(recibo({ opcoes: DUAS, pagamentos: [pago('sinal', 900)] }), ['R$ 900,00', null], 'fechada por conversa: não diz quanto falta');
  assert.deepEqual(recibo({ opcoes: DUAS, pagamentos: [pago('sinal', 1000)] }), ['R$ 1.000,00', null], 'nem "quitado" pela opção mais barata');
  assert.throws(() => recibo({ ...UMA, pagamentos: [pago('sinal', 500)] }, { valor: '700' }), /registrado com R\$ 500,00/);
  assert.deepEqual(recibo({ ...UMA, pagamentos: [pago('sinal', 500), pago('final', 500)] }), ['R$ 500,00', 'Quitado.']);
  assert.deepEqual(recibo({ ...UMA, pagamentos: [pago('sinal', 500), pago('final', 300)] }), ['R$ 300,00', null], 'faltaram 200: pode ser desconto, e o recibo não afirma');
  assert.deepEqual(recibo({ opcoes: DUAS, pagamentos: [pago('sinal', 900), pago('final', 900)] }), ['R$ 900,00', 'Quitado.'], 'ele marcou o restante como pago');
});

test('recibo de pagamento sem valor: só o que sai da conta, e o resto ele escreve', () => {
  assert.throws(() => recibo({ ...UMA, pagamentos: [pago('sinal', null)] }), SEM_VALOR, 'sinal sem valor: pede, não usa a metade (decisão dele, 31/12/2026)');
  assert.deepEqual(recibo({ ...UMA, pagamentos: [pago('sinal', 500), pago('final', null)] }), ['R$ 500,00', 'Quitado.'], 'o restante é o que o sinal não cobriu');
  assert.throws(() => recibo({ ...UMA, pagamentos: [pago('sinal', null), pago('final', 600)] }, { indice: 1 }), SEM_VALOR, 'nem pela diferença do restante');
  assert.equal(recibo({ ...UMA, pagamentos: [pago('avista', null)] })[0], 'R$ 1.000,00');
  const mista = { opcoes: UMA.opcoes, escolha: { opcao: 'Site', unico: 1000, mensal: 300 } };
  assert.equal(recibo({ ...mista, pagamentos: [pago('sinal', 500), pago('mensalidade', null)] })[0], 'R$ 300,00');
  assert.equal(recibo({ ...mista, pagamentos: [pago('mensalidade', 300), pago('final', null)] })[0], 'R$ 1.000,00', 'a mensalidade não entra na conta do restante');
  for (const pagamentos of [[pago('sinal', null)], [pago('sinal', 900), pago('final', null)], [pago('mensalidade', null)]]) {
    assert.throws(() => recibo({ opcoes: DUAS, pagamentos }), SEM_VALOR);
    assert.equal(recibo({ opcoes: DUAS, pagamentos }, { valor: '750' })[0], 'R$ 750,00');
  }
  assert.throws(() => recibo({ ...UMA, pagamentos: [pago('sinal', null), pago('final', null)] }), SEM_VALOR);
  assert.throws(() => recibo({ ...UMA, pagamentos: [pago('sinal', null)] }, { valor: '0' }), /maior que zero/);
  assert.deepEqual(recibo({ ...UMA, pagamentos: [pago('sinal', 500), pago('final', null)] }, { valor: '300' }), ['R$ 300,00', null], 'o valor escrito agora também conta na situação');
  assert.deepEqual(recibo({ ...UMA, pagamentos: [pago('sinal', null)] }, { valor: '400' }), ['R$ 400,00', 'Ainda em aberto: R$ 600,00 de R$ 1.000,00.']);
  assert.throws(() => recibo({ ...UMA, pagamentos: [pago('sinal', 500), pago('sinal', null)] }), SEM_VALOR, 'segundo sinal sem valor: não é metade de novo');
  assert.deepEqual(recibo({ ...UMA, pagamentos: [pago('sinal', 1000), pago('sinal', null)] }, { indice: 1 }), ['R$ 1.000,00', null]);
});

test('recibo do sinal: "50%" só quando ele foi mesmo a metade', () => {
  const quantia = (dados, opcoes = {}) => documentos.montar(base(dados), 'recibo', 'pj1', { hoje: '2026-08-18', ...opcoes }).blocos.find((b) => b.titulo === 'A quantia de').texto;
  assert.equal(quantia({ ...UMA, pagamentos: [pago('sinal', null)] }, { valor: '500' }), 'R$ 500,00 — sinal (50%)');
  assert.equal(quantia({ ...UMA, pagamentos: [pago('sinal', null)] }, { valor: '400' }), 'R$ 400,00 — sinal');
  assert.equal(quantia({ ...UMA, pagamentos: [pago('sinal', 500.01)] }), 'R$ 500,01 — sinal');
  assert.equal(quantia({ opcoes: DUAS, pagamentos: [pago('sinal', 450)] }), 'R$ 450,00 — sinal', 'sem total certo, não afirma a metade');
});

test('na tela, sem saber quanto falta, os botões de envio só aparecem com o valor escrito', async () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'render', 'app.js'), 'utf8');
  const i = app.indexOf('function mensagemDoSaldo(');
  const codigo = app.slice(i, app.indexOf('\n}\n', i) + 3);
  const h = (tag, props, ...filhos) => ({ tag, ...props, filhos, ouvintes: {}, addEventListener(n, f) { this.ouvintes[n] = f; }, replaceChildren(...x) { this.filhos = x; } });
  const pedidos = [];
  const chamar = (canal, dados) => new Promise((ok, erro) => pedidos.push({ canal, dados, ok, erro }));
  const tela = new Function('h', 'botoesFollowup', 'chamar', `${codigo} return mensagemDoSaldo;`)(h, (m, ler) => ({ botoes: true, ler }), chamar);
  const espera = () => new Promise((r) => setImmediate(r));

  const sabe = tela('2026-900', { mensagem: { texto: 'pronta' } });
  assert.deepEqual([sabe[0].value, sabe[1].ler()], ['pronta', 'pronta']);

  const [, campo, pronta] = tela('2026-900', { mensagem: null });
  const valor = campo.filhos.find((x) => x.tag === 'input');
  assert.deepEqual([pronta.hidden, pronta.filhos.length], [true, 0]);
  const digita = (v) => { valor.value = v; return valor.ouvintes.input(); };
  digita('9');
  digita('900');
  pedidos[1].ok({ mensagem: { texto: 'faltam 900' } });
  await espera();
  pedidos[0].ok({ mensagem: { texto: 'faltam 9' } });
  await espera();
  assert.deepEqual(pedidos.map((x) => [x.canal, x.dados.valor]), [['cobrarSaldo', '9'], ['cobrarSaldo', '900']]);
  assert.deepEqual([pronta.hidden, pronta.filhos[1].ler()], [false, 'faltam 900'], 'a resposta atrasada não troca o valor');
  digita('9');
  assert.equal(pronta.hidden, true, 'a mensagem anterior some na hora');
  digita('900');
  digita('9');
  pedidos[4].ok({ mensagem: { texto: 'novo 9' } });
  await espera();
  pedidos[2].ok({ mensagem: { texto: 'velho 9' } });
  await espera();
  assert.equal(pronta.filhos[1].ler(), 'novo 9');
  digita('abc');
  pedidos[5].erro(new Error('valor inválido'));
  await espera();
  assert.equal(pronta.hidden, true, 'valor inválido esconde o envio');
  await digita('');
  assert.equal(pronta.hidden, true);
});
