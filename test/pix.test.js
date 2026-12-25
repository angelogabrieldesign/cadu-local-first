'use strict';

const { test } = require('node:test');
const assert = require('node:assert');

process.env.DESIGN_HOJE = '2026-09-26';

const store = require('../src/core/store/base');
const propostas = require('../src/core/propostas');
const clientes = require('../src/core/clientes');
const pagina = require('../src/core/pagina');
const { MARCA } = require('../src/core/marca');
const pix = require('../src/core/pix');

test('o dígito de verificação bate com o exemplo do manual do Banco Central e com o valor de referência do CRC', () => {
  const semCrc = '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304';
  assert.strictEqual(pix.crc16(semCrc), '1D3D');
  // O "check" do CRC-16/CCITT-FALSE: o valor que todo catálogo de CRC publica para "123456789".
  assert.strictEqual(pix.crc16('123456789'), '29B1');
});

test('o copia e cola do Design, com R$ 150, é exatamente o código de referência (CRC ED96)', () => {
  const esperado =
    '00020126360014br.gov.bcb.pix0114000000000001915204000053039865406150.005802BR5912ALEX NUNES E6014CIDADE EXEMPLO62070503***6304ED96';
  assert.strictEqual(pix.copiaECola({ valor: 150 }), esperado);
});

test('o copia e cola leva a chave do Design, o valor com ponto e duas casas, e fecha com o CRC certo', () => {
  const c = pix.copiaECola({ valor: 80 });
  assert.ok(c.includes('0014br.gov.bcb.pix0114' + '00000000000191'), 'a chave, com o tamanho certo');
  assert.ok(c.includes('540580.00'), 'valor: campo 54, 5 caracteres, 80.00');
  assert.ok(c.startsWith('000201'));
  assert.strictEqual(c.slice(-4), pix.crc16(c.slice(0, -4)));
  assert.ok(pix.copiaECola({ valor: 12.79 }).includes('540512.79'));
});

test('a etiqueta é a do MARCA.pix — a mesma do Pix do sinal que a página da proposta gera', () => {
  assert.strictEqual(pix.CHAVE, '00000000000191');
  assert.strictEqual(pix.NOME, MARCA.pix.nome);
  assert.strictEqual(pix.CIDADE, MARCA.pix.cidade);
  // Dois geradores no mesmo app (o da página roda no navegador do cliente): se um dia
  // divergirem, o cliente recebe dois códigos diferentes para a mesma cobrança.
  for (const v of [1, 80, 500, 12.79, 1999.99]) assert.strictEqual(pix.copiaECola({ valor: v }), pagina.pixCopiaECola(MARCA.pix, v, null), `R$ ${v}`);
});

test('nome e cidade com acento viram ASCII — o padrão não aceita acento', () => {
  const c = pix.copiaECola({ valor: 1, nome: 'Alex Nunes', cidade: 'São Paulo' });
  assert.ok(c.includes('5910Alex Nunes'));
  assert.ok(c.includes('6009Sao Paulo'));
  const longo = pix.copiaECola({ valor: 1, nome: 'ALEX NUNES PEREIRA DA SILVA', cidade: 'Cidade Exemplo' });
  assert.ok(longo.includes('5925ALEX NUNES PEREIRA DA SIL60'));
  assert.ok(longo.includes('6014Cidade Exemplo62'));
});

function comProposta(contato = '+55 74 99999-0001') {
  const base = store.baseVazia();
  const p = propostas.criar(base, { cliente: 'Ana Clara Souza', empresa: 'Lume', contato, marcados: [{ id: 'logo' }], em: '2026-09-20' });
  return { base, p };
}

test('a cobrança de uma proposta: mensagem com valor e chave, e um link para cada mensagem', () => {
  const { base, p } = comProposta();
  const c = pix.cobranca(base, { numero: p.numero, valor: '80,00', referente: 'sinal de 50%' });
  assert.strictEqual(c.valor, 80);
  assert.match(c.texto, new RegExp(`^Olá, Ana! Segue o Pix \\(sinal de 50%\\) — proposta ${p.numero}:`));
  assert.match(c.texto, /R\$\s80,00/); // o espaço é o que não quebra linha
  assert.ok(c.texto.includes('Chave Pix (CNPJ): 00000000000191'));
  assert.ok(!c.texto.includes('e-mail'), 'a etiqueta antiga saiu');
  assert.ok(c.link.startsWith('https://wa.me/5574999990001?text='));
  assert.strictEqual(decodeURIComponent(c.linkCodigo.split('text=')[1]), c.codigo, 'a segunda mensagem é SÓ o código');
  assert.ok(c.codigo.includes('540580.00'));
});

test('a cobrança direto do cliente usa o WhatsApp do cadastro (com +55)', () => {
  const base = store.baseVazia();
  const cl = clientes.criar(base, { nome: 'João Pedro', contato: '+55 74 99999-0000' });
  const c = pix.cobranca(base, { clienteId: cl.id, valor: 250 });
  assert.match(c.texto, /^Olá, João! Segue o Pix:/);
  assert.ok(c.link.startsWith('https://wa.me/5574999990000?text='));
  assert.ok(c.codigo.includes('5406250.00'));
});

test('sem telefone: sem link, com o motivo — o texto e o código continuam para copiar', () => {
  const { base, p } = comProposta('');
  const c = pix.cobranca(base, { numero: p.numero, valor: 50 });
  assert.strictEqual(c.link, null);
  assert.strictEqual(c.linkCodigo, null);
  assert.match(c.motivo, /não tem WhatsApp/);
  assert.ok(c.codigo.includes('540550.00'));
});

test('valor vazio, zero ou negativo é recusado; sem proposta nem cliente também', () => {
  const { base, p } = comProposta();
  for (const v of ['', 0, -5, 'abc']) assert.throws(() => pix.cobranca(base, { numero: p.numero, valor: v }), /valor/);
  assert.throws(() => pix.cobranca(base, { valor: 10 }), /proposta ou cliente/);
});

test('a sugestão de valor: o saldo da proposta fechada; aberta ou quitada não sugere nada', () => {
  const { base, p } = comProposta();
  assert.strictEqual(pix.sugestao(base, { numero: p.numero }).valor, null, 'aberta: ele digita');
  propostas.aprovar(base, p.numero, { em: '2026-09-21' });
  const total = propostas.recebido(p).total;
  assert.ok(total > 0);
  assert.strictEqual(pix.sugestao(base, { numero: p.numero }).valor, total);
  propostas.registrarPagamento(base, p.numero, { parte: 'sinal', valor: total / 2, em: '2026-09-22' });
  assert.strictEqual(pix.sugestao(base, { numero: p.numero }).valor, Math.round((total / 2) * 100) / 100);
  propostas.registrarPagamento(base, p.numero, { parte: 'final', valor: total / 2, em: '2026-09-23' });
  assert.strictEqual(pix.sugestao(base, { numero: p.numero }).valor, null);
  assert.strictEqual(pix.sugestao(base, { numero: p.numero }).temContato, true);
});

test('a CLI `pix`: cobra o cliente pela base de verdade, e sem valor recusa com a frase do núcleo', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { execFileSync, spawnSync } = require('node:child_process');
  const CLI = path.join(__dirname, '..', 'src', 'cli', 'index.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'design-cli-pix-'));
  const env = { ...process.env, DESIGN_DIR_DADOS: dir };
  try {
    execFileSync(process.execPath, [CLI, 'cliente', 'novo', '--nome', 'Ana Teste', '--contato', '+55 74 99999-0001'], { encoding: 'utf8', env });
    const saida = execFileSync(process.execPath, [CLI, 'pix', '--cliente', 'c1', '--v', '150'], { encoding: 'utf8', env });
    assert.match(saida, /Olá, Ana! Segue o Pix:/);
    assert.ok(saida.includes(pix.copiaECola({ valor: 150 })), 'o mesmo código do núcleo');
    assert.ok(saida.includes('https://wa.me/5574999990001?text='));
    const sem = spawnSync(process.execPath, [CLI, 'pix', '--cliente', 'c1'], { encoding: 'utf8', env });
    assert.strictEqual(sem.status, 1);
    assert.match(sem.stderr, /diga o valor do Pix/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a tela: o botão Pix está na gaveta da proposta e na do cliente, e a ponte tem os três canais', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const ui = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', f), 'utf8');
  const app = ui('render/app.js');
  const gaveta = (nome) => app.slice(app.indexOf(`async function ${nome}(`), app.indexOf('\n}\n', app.indexOf(`async function ${nome}(`)));
  assert.match(gaveta('abrirProposta'), /botaoPix\(\{ numero \}\)/);
  assert.match(gaveta('abrirCliente'), /botaoPix\(\{ clienteId: id \}\)/);
  for (const c of ['pixSugestao', 'pixPrevia', 'pixEnviar']) {
    assert.match(ui('preload.js'), new RegExp(`'${c}'`), `${c} na ponte`);
    assert.match(ui('main.js'), new RegExp(`\\n  ${c}[:(]`), `${c} no processo principal`);
  }
  // Só wa.me sai do app pelo envio do Pix.
  assert.match(ui('main.js'), /pixEnviar[\s\S]{0,300}startsWith\('https:\/\/wa\.me\/'\)/);
});

test('24/10: o Pix de "1.200" é de R$ 1.200, não de R$ 1,20 (o parser trocava só a vírgula)', () => {
  const { base, p } = comProposta();
  assert.strictEqual(pix.cobranca(base, { numero: p.numero, valor: '1.200' }).valor, 1200);
  assert.strictEqual(pix.cobranca(base, { numero: p.numero, valor: '1.200,00' }).valor, 1200);
  assert.strictEqual(pix.cobranca(base, { numero: p.numero, valor: '80.5' }).valor, 80.5);
});
