'use strict';

/** Propostas e Clientes na janela: as funções REAIS, recortadas de `app.js`. O caminho dos cliques está no `teste:tela`. */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const propostas = require('../src/core/propostas');

const APP = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'render', 'app.js'), 'utf8');
const trecho = (ini, fim) => {
  const i = APP.indexOf(ini);
  const j = APP.indexOf(fim, i);
  assert.ok(i >= 0 && j > i, `achei "${ini}" em app.js`);
  return APP.slice(i, j + fim.length);
};
const funcao = (nome) => trecho(`function ${nome}(`, '\n}\n');

const partes = new Function(`${trecho('const PARTES_DO_PAGAMENTO =', ';\n')}${trecho('const nomeDaParte =', ';\n')}; return { PARTES_DO_PAGAMENTO, nomeDaParte };`)();

test('todo pagamento que o núcleo grava tem o seu nome na lista: "à vista" não é mensalidade', () => {
  assert.equal(partes.nomeDaParte('avista'), 'Tudo, à vista');
  const nomes = ['sinal', 'avista', 'final', 'mensalidade'].map(partes.nomeDaParte);
  assert.equal(new Set(nomes).size, 4);
  // As partes da tela são as que o núcleo aceita, e nenhuma a mais.
  const base = { propostas: [{ id: 'p1', numero: '2026-001', status: 'aprovada', clienteId: 'c1', opcoes: [{ valor: 500 }] }] };
  for (const parte of Object.keys(partes.PARTES_DO_PAGAMENTO)) propostas.registrarPagamento(base, '2026-001', { parte, valor: 1 });
  assert.throws(() => propostas.registrarPagamento(base, '2026-001', { parte: 'outra' }), /parte inválida/);
});

const { situacao, passo } = new Function(`
  ${trecho('const maiuscula =', ';\n')}${trecho('const plural =', ';\n')}${trecho('const soMensal =', ';\n')}
  ${funcao('situacaoDaProposta')}${funcao('passoDaProposta')}
  return { situacao: situacaoDaProposta, passo: passoDaProposta };`)();
const p = (campos) => ({ estado: 'aberta', aceites: [], noAr: true, visitas: null, sincronizadoEm: null, followup: null, prazoTexto: 'venceu há 3 dias', escolha: null, recebido: { quitado: false, comecou: false, pagamentos: [] }, ...campos });

test('cada situação da proposta tem as suas palavras e o seu próximo passo', () => {
  const recebido = (r) => ({ quitado: false, comecou: false, pagamentos: [], ...r });
  const mensal = { unico: 0, mensal: 900 };
  const casos = [
    [p({ noAr: false }), 'Fora do ar', 'Publicar'],
    [p({}), 'No ar', null],
    [p({ sincronizadoEm: '2026-08-18', followup: {} }), 'Ainda não abriu', 'Lembrar'],
    [p({ visitas: { total: 1 } }), 'Aberta 1 vez', null],
    [p({ aceites: [{}], noAr: false }), 'Aceite recebido', 'Confirmar'],
    [p({ estado: 'vencida', noAr: false }), 'Venceu há 3 dias', 'Renovar'],
    [p({ estado: 'vencida', aceites: [{}] }), 'Aceite recebido', 'Confirmar'],
    [p({ estado: 'recusada' }), 'Recusada', null],
    [p({ estado: 'aprovada' }), 'Falta o pagamento', 'Receber'],
    [p({ estado: 'aprovada', recebido: recebido({ comecou: true }) }), 'Falta o restante', 'Receber'],
    [p({ estado: 'aprovada', recebido: recebido({ comecou: true, quitado: true }) }), 'Paga', null],
    [p({ estado: 'aprovada', escolha: mensal }), 'Falta o pagamento', 'Receber'],
    [p({ estado: 'aprovada', escolha: mensal, recebido: recebido({ pagamentos: [{}] }) }), 'Mensalidade recebida', null],
  ];
  for (const [proposta, palavras, proximo] of casos) assert.deepEqual([situacao(proposta)[1], passo(proposta)], [palavras, proximo]);
});

test('Mensais é quem tem contrato mensal em vigor; arquivado só aparece em Arquivados', () => {
  const filtros = new Function(`${trecho('const temMensal =', ';\n')}${trecho('const FILTROS_DE_CLIENTE = [', '\n];\n')}; return FILTROS_DE_CLIENTE;`)();
  const em = (c) => filtros.filter(([, , serve]) => serve(c)).map(([valor]) => valor);
  assert.deepEqual(em({ ativo: false, contratos: [] }), ['todos']);
  assert.deepEqual(em({ ativo: true, recorrente: true, contratos: [{ status: 'encerrado' }] }), ['todos', 'ativos']);
  assert.deepEqual(em({ ativo: true, contratos: [{ status: 'pausado' }] }), ['todos', 'ativos', 'mensais']);
  assert.deepEqual(em({ ativo: true, arquivado: true, contratos: [{ status: 'ativo' }] }), ['arquivados']);
});

test('a conta da Direta lê o valor como o núcleo: "1.200" é mil e duzentos', () => {
  const { numeroBR } = require('../src/core/numero');
  const fonte = trecho('  const numeroDe = (t) => {', '\n  };\n');
  const numeroDe = new Function(`${fonte}; return numeroDe;`)();
  for (const t of ['1.200', '1.200,50', '19,99', '80.5', 'R$ 700', '']) assert.equal(numeroDe(t), numeroBR(t) || 0, t);
});

test('a tela não cita a etapa que não existe, nem oferece o que ficou de fora desta fatia', () => {
  assert.ok(!APP.includes('Primeiro contato'));
  assert.match(APP, /Metade no começo e metade na entrega/);
  assert.ok(!/Parcelas|Não abordar/.test(APP));
});

test('o pagamento só vem preenchido quando o app sabe o valor: um clique não grava o que ninguém combinou', () => {
  const { conta, mensal } = new Function(`
    ${trecho('const real =', ';\n')}${trecho('const semCentavos =', ';\n')}${trecho('const soMensal =', ';\n')}${funcao('contaDoRecebimento')}
    return { conta: contaDoRecebimento, mensal: soMensal };`)();
  const uma = (valor, recorrencia = 'unico') => ({ valor, recorrencia });
  const ver = (campos) => {
    const proposta = { status: 'aprovada', formato: 'completa', opcoes: [uma(500), uma(1000)], adicionais: [], escolha: null, pagamentos: [], ...campos };
    const p2 = { ...proposta, recebido: propostas.recebido(proposta) };
    const c = conta(p2);
    return { ...c, falta: c.falta.replace(/\u00a0/g, ' '), mensal: mensal(p2) }; // o Intl põe espaço duro depois do R$
  };
  const nada = { sinal: 0, avista: 0, final: 0, mensalidade: 0 };

  const escolhida = ver({ escolha: { unico: 1000, mensal: 0 } });
  assert.deepEqual([escolhida.sugerido, escolhida.falta], [{ sinal: 500, avista: 1000, final: 1000, mensalidade: 0 }, 'R$ 1.000']);
  // fechada por conversa: duas opções, com adicional ou Direta, o app não sabe o que ficou
  for (const c of [{}, { opcoes: [uma(500)], adicionais: [{ nome: 'x', valor: 100 }] }, { opcoes: [uma(900)], formato: 'direta' }]) assert.deepEqual([ver(c).sugerido, ver(c).falta], [nada, 'confira']);
  assert.equal(ver({ opcoes: [uma(500)] }).sugerido.sinal, 250, 'uma opção só: é essa');
  const mes = ver({ opcoes: [uma(1200, 'mensal')] });
  assert.deepEqual([mes.mensal, mes.sugerido], [true, { ...nada, mensalidade: 1200 }], 'pacote mensal não tem sinal de 50%');
  assert.equal(ver({ opcoes: [uma(1200, 'mensal'), uma(500)] }).mensal, false);
  const semValor = ver({ escolha: { unico: 1000, mensal: 0 }, pagamentos: [{ parte: 'sinal', valor: null }] });
  assert.deepEqual([semValor.sugerido.final, semValor.falta], [0, 'confira'], 'sinal antigo sem valor: não sugere o total inteiro');
  assert.equal(ver({ escolha: { unico: 1000, mensal: 0 }, pagamentos: [{ parte: 'sinal', valor: 500 }] }).sugerido.final, 500);
  const mista = ver({ escolha: { unico: 1000, mensal: 300 }, pagamentos: [{ parte: 'sinal', valor: 500 }, { parte: 'mensalidade', valor: null }] });
  assert.deepEqual([mista.sugerido.final, mista.falta], [500, 'R$ 500']);
  assert.equal(ver({ pagamentos: [{ parte: 'avista', valor: 700 }] }).falta, 'R$ 0');
});

test('o dia é o de casa: resposta que chegou às 22h não aparece com a data de amanhã', () => {
  const { dia, curta } = new Function(`${trecho('const MESES =', ';\n')}${trecho('const oDia =', ';\n')}${trecho('const dataCurta =', '; };\n')}${trecho('const diaEMes =', '; };\n')}; return { dia: diaEMes, curta: dataCurta };`)();
  assert.equal(dia('2026-08-19T01:30:00.000Z'), '18 ago');
  assert.equal(curta('2026-08-19T01:30:00Z'), '18/08/2026');
  assert.deepEqual(['2026-08-18', '2026-08-18T23:40'].map(dia), ['18 ago', '18 ago']);
  assert.deepEqual([dia(null), dia('')], ['', '']);
  assert.equal(curta(''), '');
});
