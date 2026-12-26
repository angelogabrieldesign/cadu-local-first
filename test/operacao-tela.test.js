'use strict';

/** Operação e Ajustes na janela: as funções REAIS, recortadas de `app.js`. O caminho dos cliques está no `teste:tela`. */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const contratos = require('../src/core/contratos');

const APP = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'render', 'app.js'), 'utf8');
const trecho = (ini, fim) => {
  const i = APP.indexOf(ini);
  const j = APP.indexOf(fim, i);
  assert.ok(i >= 0 && j > i, `achei "${ini}" em app.js`);
  return APP.slice(i, j + fim.length);
};
const funcao = (nome) => trecho(`function ${nome}(`, '\n}\n');

test('a situação do contrato: o mês de hoje, e o atraso de outro mês que não some com o pagamento deste', () => {
  const situacao = new Function(`${trecho('const MESES =', ';\n')}${trecho('const oDia =', ';\n')}${trecho('const diaEMes =', ';\n')}${trecho('const plural =', ';\n')}${funcao('situacaoDoContrato')}; return situacaoDoContrato;`)();
  const hoje = '2026-08-18';
  const caso = ({ pagos = [], acao = null, ...dados }) => {
    const base = { clientes: [{ id: 'c1', nome: 'Lia' }] };
    const c = contratos.criar(base, { clienteId: 'c1', servico: 'Posts', valor: 900, diaCobranca: 5, inicio: '2026-06-01', ...dados });
    for (const mes of pagos) contratos.registrarPagamento(base, c.id, { mes, em: `${mes}-05` });
    if (acao) contratos[acao](base, c.id, {});
    return situacao(contratos.listar(base, { hoje })[0], contratos.STATUS);
  };
  const [junho, julho, agosto] = ['2026-06', '2026-07', '2026-08'];
  assert.deepEqual(caso({ pagos: [junho, julho, agosto] }), ['pronta', 'Pago', '']);
  assert.deepEqual(caso({ pagos: [junho, agosto] }), ['pronta', 'Pago', '1 mês em atraso']);
  assert.deepEqual(caso({ pagos: [junho, julho] }), ['atrasada', 'Venceu dia 5', '']);
  assert.deepEqual(caso({}), ['atrasada', 'Venceu dia 5', 'mais 2 meses em atraso']);
  assert.deepEqual(caso({ pagos: [junho, julho], diaCobranca: 25 }), ['cliente', 'Vence dia 25', '']);
  assert.deepEqual(caso({ pagos: [junho, julho, agosto], acao: 'pausar' }), ['fila', 'Pausado', '']);
  assert.deepEqual(caso({ inicio: '2026-09-01' }), ['fila', 'Começa em 1 set', '']);
  assert.deepEqual(caso({ pagos: [junho, julho], meses: 2 }), ['fila', 'Prazo encerrado', '']);
});

test('Sua marca só mostra: sem campo, sem gravar, e o documento e a chave Pix não chegam à janela', () => {
  const marca = trecho('    marca: async () => [', '\n    ],\n');
  assert.doesNotMatch(marca, /'(input|textarea|select)'|contentEditable/);
  assert.match(marca, /marca\.local\.json/);
  const main = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'main.js'), 'utf8');
  const i = main.indexOf('  configuracoes: () => ({');
  const canal = main.slice(i, main.indexOf('\n  }),\n', i));
  assert.match(canal, /contrato: Boolean\(/);
  assert.doesNotMatch(canal, /MARCA\.pix\.chave|contrato: MARCA\.contrato,|\.\.\.MARCA/);
});
