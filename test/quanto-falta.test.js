'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const propostas = require('../src/core/propostas');
const pix = require('../src/core/pix');

const opcao = (nome, valor, recorrencia = 'unica') => ({ servicoIds: [], nome, valor, precoTabela: valor, recorrencia, blocos: [], prazoDias: 5 });
const pago = (parte, valor) => ({ parte, valor, em: '2026-08-18' });

function conta(dados) {
  const p = { id: 'p1', numero: '2026-900', cliente: { nome: 'Cliente Teste', empresa: '', contato: '11900001234' }, adicionais: [], status: 'aprovada', validaAte: '2026-12-31', pagamentos: [], ...dados };
  const r = propostas.recebido(p);
  return { falta: r.restante, quitado: r.quitado, somado: r.somado, pix: pix.sugestao({ clientes: [], propostas: [p] }, { numero: p.numero }).valor };
}

const MISTA = { opcoes: [opcao('Site', 1000)], escolha: { opcao: 'Site', unico: 1000, mensal: 300 } };
const DUAS = { opcoes: [opcao('Básica', 1000), opcao('Completa', 1800)] };

test('mensalidade paga não abate o valor único', () => {
  assert.deepEqual(conta({ ...MISTA, pagamentos: [pago('sinal', 500), pago('mensalidade', 300)] }), { falta: 500, quitado: false, somado: 800, pix: 500 });
  assert.deepEqual(conta({ ...MISTA, pagamentos: [pago('mensalidade', 1000)] }), { falta: 1000, quitado: false, somado: 1000, pix: 1000 });
  assert.deepEqual(conta({ ...MISTA, pagamentos: [pago('sinal', 500), pago('mensalidade', null)] }), { falta: 500, quitado: false, somado: 500, pix: 500 });
  assert.equal(conta({ ...MISTA, pagamentos: [pago('sinal', 500), pago('mensalidade', 300), pago('sinal', 500)] }).quitado, true);
  assert.equal(conta({ opcoes: [opcao('Site', 1000)], pagamentos: [pago('sinal', 500), pago('mensalidade', 300)] }).falta, 500, 'por conversa, com um preço único só');
});

test('só o adicional é valor único: a mensalidade paga não quita o adicional', () => {
  assert.equal(conta({ opcoes: [opcao('Gestão', 900, 'mensal')], adicionais: [{ nome: 'Capa', valor: 200 }], escolha: { opcao: 'Gestão', unico: 200, mensal: 900 }, pagamentos: [pago('mensalidade', 900)] }).falta, 200);
});

test('fechada por conversa com opção mensal: a mensalidade paga continua valendo como paga', () => {
  assert.deepEqual(conta({ opcoes: [opcao('Gestão', 300, 'mensal'), opcao('Site', 1000)], pagamentos: [pago('mensalidade', 300)] }), { falta: 0, quitado: true, somado: 300, pix: null });
  assert.deepEqual(conta({ opcoes: [opcao('Gestão', 900, 'mensal')], pagamentos: [pago('mensalidade', 900)] }), { falta: 0, quitado: true, somado: 900, pix: null });
});

test('o Pix só sugere valor quando o app sabe quanto falta', () => {
  assert.equal(conta(DUAS).pix, null, 'fechada por conversa com dois preços: não chuta o mais barato');
  assert.equal(conta({ ...DUAS, pagamentos: [pago('sinal', 900)] }).pix, null);
  assert.equal(conta({ ...DUAS, escolha: { opcao: 'Completa', unico: 1800, mensal: 0 } }).pix, 1800, 'com a escolha gravada, sugere');
  assert.equal(conta({ opcoes: [opcao('Logo', 1000)] }).pix, 1000, 'um preço só: não há o que confundir');
  assert.equal(conta({ opcoes: [opcao('Logo', 1000)], adicionais: [{ nome: 'Cartão', valor: 200 }] }).pix, null, 'pode ter levado o adicional');
  assert.equal(conta({ opcoes: [opcao('Projeto completo', 1000)], formato: 'direta' }).pix, null, 'na Direta pode ter levado só parte dos itens');
  assert.equal(conta({ opcoes: [opcao('Logo', 1000)], escolha: { opcao: 'Logo', unico: 1000, mensal: 0 }, pagamentos: [pago('sinal', null)] }).pix, null, 'sinal sem valor: não cobra o total de novo');
});

test('`projeto dinheiro`: total, recebido e pendente são do valor único e fecham a conta', (t) => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { execFileSync } = require('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'design-dinheiro-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const p = { ...MISTA, numero: '2026-900', status: 'aprovada', cliente: { nome: 'Teste' }, pagamentos: [pago('sinal', 500), pago('mensalidade', 300)] };
  fs.writeFileSync(path.join(dir, 'base.json'), JSON.stringify({ propostas: [p], projetos: [{ id: 'pj1', nome: 'Teste', propostaNumero: p.numero, demandas: [] }] }));
  const saida = execFileSync(process.execPath, [path.join(__dirname, '..', 'src', 'cli', 'index.js'), 'projeto', 'dinheiro', 'pj1'], { encoding: 'utf8', env: { ...process.env, DESIGN_DIR_DADOS: dir } });
  assert.match(saida, /recebido\s+R\$\s*500,00/);
  assert.match(saida, /pendente\s+R\$\s*500,00/);
  assert.match(saida, /mensalidade\s+R\$\s*300,00 recebido à parte/);
});
