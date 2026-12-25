'use strict';

/** A ponte com o app de finanças: o que está PREVISTO entrar, nunca o que já entrou. */

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

process.env.DESIGN_HOJE = '2026-09-17';

const store = require('../src/core/store/base');
const propostas = require('../src/core/propostas');
const aReceber = require('../src/core/a-receber');

function fechada(base, extra = {}) {
  const p = propostas.criar(base, { cliente: 'Helena Exemplo', empresa: 'Lume', marcados: [{ id: 'completa' }], ...extra });
  propostas.aprovar(base, p.numero, { escolha: { opcao: 'Identidade Completa', adicionais: [], pedidos: [], unico: 1000, mensal: 0 } });
  return p;
}

test('fechada e sem pagamento: metade neste mês, metade no mês seguinte — o combinado da proposta', () => {
  const base = store.baseVazia();
  fechada(base);
  const r = aReceber.previsoes(base, { hoje: '2026-09-17' });
  assert.strictEqual(r.meses['2026-09'].total, 500);
  assert.strictEqual(r.meses['2026-10'].total, 500);
  assert.strictEqual(r.meses['2026-09'].itens[0].parte, 'sinal');
});

test('depois do sinal, sobra só o saldo; pago por inteiro, some da previsão', () => {
  const base = store.baseVazia();
  const p = fechada(base);
  propostas.registrarPagamento(base, p.numero, { parte: 'sinal', valor: 500, em: '2026-09-17' });
  const comSinal = aReceber.previsoes(base, { hoje: '2026-09-17' });
  assert.deepStrictEqual(Object.keys(comSinal.meses), ['2026-09']);
  assert.strictEqual(comSinal.meses['2026-09'].itens[0].parte, 'saldo');

  propostas.registrarPagamento(base, p.numero, { parte: 'final', valor: 500, em: '2026-09-20' });
  assert.deepStrictEqual(aReceber.previsoes(base, { hoje: '2026-09-17' }).meses, {}, 'o que entrou vira extrato lá, não previsão aqui');
});

test('mensalidade projeta os meses do contrato, dentro do horizonte', () => {
  const base = store.baseVazia();
  const p = propostas.criar(base, { cliente: 'Tiago', empresa: 'Empresa Exemplo', marcados: [{ id: 'logo' }], contratoMinimoMeses: 3 });
  propostas.aprovar(base, p.numero, { escolha: { opcao: 'Gestão', adicionais: [], pedidos: [], unico: 0, mensal: 1000 } });
  const r = aReceber.previsoes(base, { hoje: '2026-09-17' });
  assert.deepStrictEqual(Object.keys(r.meses).sort(), ['2026-09', '2026-10', '2026-11']);
  assert.strictEqual(r.meses['2026-11'].total, 1000);
});

test('proposta ainda aberta não entra na previsão — previsão é de venda fechada', () => {
  const base = store.baseVazia();
  propostas.criar(base, { cliente: 'Quem sabe', marcados: [{ id: 'logo' }] });
  assert.deepStrictEqual(aReceber.previsoes(base, { hoje: '2026-09-17' }).meses, {});
});

test('o bilhete gravado só leva nome, valor, mês e a parte — nada além disso', () => {
  const base = store.baseVazia();
  const p = fechada(base);
  propostas.registrarPagamento(base, p.numero, { parte: 'sinal', valor: 500, em: '2026-09-17' });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'design-areceber-'));
  try {
    const r = aReceber.escrever(base, { diretorioDados: dir, hoje: '2026-09-17' });
    const gravado = JSON.parse(fs.readFileSync(path.join(dir, 'a-receber.json'), 'utf8'));
    assert.strictEqual(gravado.meses['2026-09'].total, 500);
    assert.deepStrictEqual(Object.keys(gravado.meses['2026-09'].itens[0]).sort(), ['cliente', 'mes', 'numero', 'parte', 'valor']);
    // Nada de contato, e-mail ou histórico do cliente atravessa.
    const texto = JSON.stringify(gravado);
    assert.ok(!texto.includes('@'));
    assert.strictEqual(fs.statSync(r.arquivo).mode & 0o777, 0o600);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
