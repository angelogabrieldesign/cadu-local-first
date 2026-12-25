'use strict';

/**
 * A CLI de verdade, em base temporária — para defeitos que só aparecem entre dois comandos.
 */

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const CLI = path.join(__dirname, '..', 'src', 'cli', 'index.js');

function rodar(dir, ...args) {
  return execFileSync(process.execPath, [CLI, ...args], { encoding: 'utf8', env: { ...process.env, DESIGN_DIR_DADOS: dir } });
}

test('proposta antiga ganha cliente gravado já no primeiro comando, e os códigos não se repetem', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'design-cli-'));
  try {
    rodar(dir, 'proposta', 'nova', '--cliente', 'Tiago', '--empresa', 'Empresa Exemplo', '--servico', 'logo');
    // Simula uma base de antes do cadastro de clientes.
    const arquivo = path.join(dir, 'base.json');
    const base = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
    delete base.clientes;
    delete base.propostas[0].clienteId;
    fs.writeFileSync(arquivo, JSON.stringify(base));

    assert.match(rodar(dir, 'cliente', 'lista'), /c1\s+Tiago · Empresa Exemplo/);
    assert.match(rodar(dir, 'cliente', 'novo', '--nome', 'Júlia'), /\(c2\)/);
    const gravada = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
    assert.deepStrictEqual(gravada.clientes.map((c) => [c.id, c.nome]), [['c1', 'Tiago'], ['c2', 'Júlia']]);
    assert.strictEqual(gravada.propostas[0].clienteId, 'c1');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('toque: marca à mão, aparece na lista, some quando baixado e volta com outra data ao adiar', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'design-cli-toque-'));
  // Relógio congelado: as datas abaixo são conferidas de verdade, e um teste que só passa
  // hoje é um teste que quebra amanhã sozinho.
  process.env.DESIGN_HOJE = '2026-09-18';
  try {
    rodar(dir, 'cliente', 'novo', '--nome', 'Helena Exemplo', '--empresa', 'Lume', '--contato', '+55 74 99999-0000');
    const criado = rodar(dir, 'toque', 'novo', '--cliente', 'c1', '--tipo', 'depoimento', '--data', '2026-09-18');
    assert.match(criado, /Pedir depoimento e indicação · Helena Exemplo · 18\/09\/2026 \(t1\)/);

    assert.match(rodar(dir, 'toque'), /t1\s+18\/09\/2026\s+Helena Exemplo · Lume\s+Pedir depoimento/);
    assert.match(rodar(dir, 'toque', 'adiar', 't1', '--para', '2026-09-30'), /adiado para 30\/09\/2026/);
    assert.match(rodar(dir, 'toque'), /em seguida/, 'a partir de amanhã, sai de "para hoje"');

    rodar(dir, 'toque', 'feito', 't1', 'ela mandou o áudio');
    assert.match(rodar(dir, 'toque'), /nenhum toque marcado/);
    const base = JSON.parse(fs.readFileSync(path.join(dir, 'base.json'), 'utf8'));
    assert.strictEqual(base.toques[0].nota, 'ela mandou o áudio');
  } finally {
    delete process.env.DESIGN_HOJE;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('projeto demanda-apagar: apaga uma tarefa só; com trabalho, pede --mesmo-assim (story 12.1)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'design-cli-'));
  const falha = (...args) => {
    try { rodar(dir, ...args); } catch (e) { return String(e.stderr || '') + String(e.stdout || ''); }
    return null;
  };
  try {
    rodar(dir, 'cliente', 'novo', '--nome', 'Teste');
    rodar(dir, 'projeto', 'novo', '--cliente', 'c1', '--nome', 'Pessoal', '--sem-roteiro');
    rodar(dir, 'projeto', 'demanda', 'pj1', 'Logo');
    rodar(dir, 'projeto', 'demanda', 'pj1', 'Cartão');
    rodar(dir, 'projeto', 'comentar', 'pj1', 'd1', 'ficou bom');

    assert.match(falha('projeto', 'demanda-apagar', 'pj1'), /diga o projeto e a demanda/);
    assert.match(falha('projeto', 'demanda-apagar', 'pj1', 'd1'), /1 comentário.*--mesmo-assim/);
    assert.match(rodar(dir, 'projeto', 'demanda-apagar', 'pj1', 'd2'), /demanda "Cartão" \(d2\) apagada/);
    assert.match(rodar(dir, 'projeto', 'demanda-apagar', 'pj1', 'd1', '--mesmo-assim'), /demanda "Logo" \(d1\) apagada/);
    const base = JSON.parse(fs.readFileSync(path.join(dir, 'base.json'), 'utf8'));
    assert.equal(base.projetos[0].demandas.length, 0);
    assert.match(rodar(dir, 'ajuda'), /projeto demanda-apagar <id> <demanda>/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('venda sem pagamento: o resumo sai inteiro (quebrava em pagamentos.length); thumbnail 20 por R$ 300', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'design-cli-'));
  try {
    const saida = rodar(dir, 'venda', '--cliente', 'Cliente Teste', '--servico', 'thumbnail-mensal', '--mensal', '300', '--pecas', '20');
    assert.match(saida, /Thumbnail — mensal · R\$ 300,00 · nada recebido ainda/);
    assert.match(saida, /contrato mensal: R\$ 300,00/);
    const prop = rodar(dir, 'proposta', 'nova', '--cliente', 'Outro Teste', '--personalizada', '--servico', 'thumbnail-mensal=300', '--quantidade', 'thumbnail-mensal=20');
    assert.match(prop, /R\$ 300,00\/mês\s+Thumbnail — mensal/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
