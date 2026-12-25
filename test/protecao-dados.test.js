'use strict';

/**
 * Barra dado pessoal no repositório. Três camadas: o `.gitignore` segura os arquivos de dado, o hook
 * segura o commit, e a varredura abaixo lê tudo que o git acompanha à procura de contato, documento,
 * chave, identificador de conta e caminho de computador.
 *
 * Aqui só há formatos, nunca nomes: uma lista de clientes proibidos seria, ela mesma, o vazamento.
 */
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

const RAIZ = path.join(__dirname, '..');
// quem baixou o zip não tem git
const semGit = fs.existsSync(path.join(RAIZ, '.git')) ? false : 'esta pasta não é um repositório git';
const git = (...a) => execFileSync('git', a, { cwd: RAIZ, encoding: 'utf8', maxBuffer: 1 << 28 });

const ISCAS = ['base.json', 'dados/base.json', 'backups/base-1.json', 'clientes.csv', 'contrato.pdf', 'Proposta-2026-001.html', 'marca.local.json', 'wrangler.jsonc',
  '.env', '.env.local', '.dev.vars', 'google.json', 'google-cliente.json', 'client_secret_1.json', 'certificado.key', 'certificado.p12', 'certificado.pfx', 'site/aprovacao/arte.png', 'site/img/portfolio/cliente.png', 'site/img/foto-perfil.png', 'site/img/assinatura.svg'];

test('o git ignora todo arquivo de dado, de marca e de segredo', { skip: semGit }, () => {
  const soltos = ISCAS.filter((f) => spawnSync('git', ['check-ignore', '-q', '--no-index', f], { cwd: RAIZ }).status !== 0);
  assert.deepStrictEqual(soltos, [], 'estes caminhos entrariam num commit');
});

test('o que o app precisa continua acompanhado', { skip: semGit }, () => {
  const presos = ['marca.exemplo.json', 'wrangler.example.jsonc', 'site/img/fundo-grade-claro.png', 'site/fontes/Montserrat-OFL.txt', 'package-lock.json']
    .filter((f) => spawnSync('git', ['check-ignore', '-q', '--no-index', f], { cwd: RAIZ }).status === 0);
  assert.deepStrictEqual(presos, []);
});

const digitos = (t) => t.replace(/\D/g, '');
const cpfValido = (t) => {
  const d = digitos(t);
  if (d.length !== 11 || /^(\d)\1+$/.test(d) || ['12345678909', '12345678900', '98765432100'].includes(d)) return false; // os três exemplos de sempre
  const dv = (n) => { let s = 0; for (let i = 0; i < n; i++) s += d[i] * (n + 1 - i); return ((s * 10) % 11) % 10; };
  return dv(9) === +d[9] && dv(10) === +d[10];
};
const cnpjValido = (t) => {
  const d = digitos(t);
  if (d.length !== 14 || /^0{8}/.test(d)) return false;
  const dv = (n) => { let s = 0; for (let i = 0; i < n; i++) s += d[i] * (((n - 1 - i) % 8) + 2); const r = s % 11; return r < 2 ? 0 : 11 - r; };
  return dv(12) === +d[12] && dv(13) === +d[13];
};
/** Telefone inventado: dígito repetido em sequência, contagem ou final 000x. */
const telefoneFicticio = (t) => {
  const d = digitos(t).replace(/^55(?=\d{10,11}$)/, '').slice(2);
  return /(\d)\1{3}/.test(d) || /12345|98765|7654/.test(d) || /00\d\d$|[01]000\d?|(\d\d)\1$/.test(d) || /^9?0000/.test(d) || new Set(d).size <= 3;
};
const emailFicticio = (t) => /@(?:[\w-]+\.)*(?:exemplo|example|teste?|loja|casa|farol|lume|boutique|b|y|x)\b/i.test(t) || /\.(?:invalid|example|test)$/i.test(t);

const REGRAS = [
  ['caminho de um computador', /(?:\/Users\/|\/home\/|[A-Z]:\\+Users\\+)(?!(?:x|eu|fulano|voce|user|runner|ana|\.\.\.|<)\b)[\w.-]+/g],
  ['CPF', /(?<![\d.])\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?![\d.])/g, cpfValido],
  ['CNPJ', /(?<!\d)\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}(?!\d)/g, cnpjValido],
  ['telefone', /(?<![\w.\/-])(?:\+?55 ?)?\(?[1-9]\d\)? ?9\d{4}[- ]?\d{4}(?![\w.-])/g, (t) => !telefoneFicticio(t)],
  ['link de WhatsApp', /wa\.me\/55\d{10,11}/g, (t) => !telefoneFicticio(t.slice(6))],
  ['e-mail', /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, (t) => !emailFicticio(t)],
  ['pasta ou arquivo do Google', /(?:drive|docs)\.google\.com\/[^\s'"`]*?[\w-]{25,}/g],
  ['identificador da Cloudflare', /"(?:id|database_id|account_id)"\s*:\s*"(?:[0-9a-f]{32}|[0-9a-f]{8}-[0-9a-f-]{27})"/g],
  ['subdomínio workers.dev', /[\w-]+\.[\w-]+\.workers\.dev/g],
  ['chave do Google', /AIza[0-9A-Za-z_-]{35}|GOCSPX-[\w-]{20,}|\d{9,}-[a-z0-9]{32}\.apps\.googleusercontent\.com/g, (t) => !/(.)\1{7}/.test(t)],
  ['token', /gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{30,}|sk-(?:ant-|proj-)?[A-Za-z0-9_-]{30,}|AKIA[0-9A-Z]{16}|\b\d{8,10}:[A-Za-z0-9_-]{35}\b/g, (t) => !/(.)\1{7}/.test(t)],
  ['chave privada', /-----BEGIN [A-Z ]*PRIVATE KEY-----/g],
];

function varrer(texto) {
  const achados = [];
  for (const [nome, re, ehReal = () => true] of REGRAS) for (const m of texto.matchAll(re)) if (ehReal(m[0])) achados.push(`${nome}: ${m[0].slice(0, 6)}…`);
  return achados;
}

test('nenhum arquivo acompanhado traz contato, documento, chave ou caminho real', { skip: semGit }, () => {
  const lista = git('ls-files', '-z', '--cached', '--others', '--exclude-standard').split('\0').filter(Boolean);
  const achados = [];
  for (const f of lista) {
    if (/\.(png|woff2|icns|ico)$/.test(f) || f === 'package-lock.json' || !fs.existsSync(path.join(RAIZ, f)) || f === 'test/protecao-dados.test.js') continue;
    for (const a of varrer(fs.readFileSync(path.join(RAIZ, f), 'utf8'))) achados.push(`${f} → ${a}`);
  }
  assert.deepStrictEqual(achados, []);
});

test('a varredura acusa cada tipo de dado (montado em pedaços, para não acusar a si mesma)', () => {
  const j = (...p) => p.join('');
  const reais = [j('/Us', 'ers/mariana/Projetos'), j('529.982', '.247-25'), j('11.222.333', '/0001-81'), j('(71) 9', '1357-2468'), j('wa.me/55', '71913572468'), j('mariana.reis@g', 'mail.com'),
    j('drive.google.com/drive/folders/1a', 'B3dE5fG7hI9jK1lM3nO5pQ7rS9t'), j('"id": "0123456789abcdef', '0123456789abcdef"'), j('site.mariana.work', 'ers.dev'), j('AI', 'zaSyD3kP9qW2xR7vT5mN8bL4cJ6hG1fE0aZQu'), j('gh', 'p_a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6'), j('-----BEGIN PRIV', 'ATE KEY-----')];
  for (const r of reais) assert.ok(varrer(` ${r} `).length, `passou sem ser visto: ${r.slice(0, 8)}…`);
});

test('de fábrica não há marca, serviço, portfólio, servidor nem recurso ligado', () => {
  const vazio = path.join(fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'virgem-')), 'marca.json');
  fs.writeFileSync(vazio, '{}');
  const codigo = `const {MARCA}=require('./src/core/marca');const b={};
    console.log(JSON.stringify({nome:MARCA.nome,pix:MARCA.pix,url:MARCA.urlBase,recursos:MARCA.recursos,servicos:require('./src/core/servicos').garantir(b).length,portfolio:require('./src/core/portfolio').garantir(b).length,
    servidor:require('./src/core/sincronia').SERVIDOR}))`;
  const saida = execFileSync(process.execPath, ['-e', codigo], { cwd: RAIZ, encoding: 'utf8', env: { ...process.env, DESIGN_MARCA: vazio } });
  assert.deepStrictEqual(JSON.parse(saida), { nome: '', pix: null, url: '', recursos: { geradorDeArtes: false }, servicos: 0, portfolio: 0, servidor: '' });
});

test('marca incompleta continua segura para abrir o app', () => {
  const { montar, VAZIA } = require('../src/core/marca');
  const marca = montar({ redes: null, quemSou: null, pagamento: { meios: null, notaPreco: null }, recursos: null, espacos: null, contasBloqueadas: null, pix: null });
  assert.deepStrictEqual(marca.redes, []);
  assert.deepStrictEqual(marca.quemSou, []);
  assert.deepStrictEqual(marca.pagamento.meios, VAZIA.pagamento.meios);
  assert.deepStrictEqual(marca.pagamento.notaPreco, VAZIA.pagamento.notaPreco);
  assert.deepStrictEqual(marca.recursos, VAZIA.recursos);
  assert.deepStrictEqual(marca.espacos, {});
  assert.deepStrictEqual(marca.contasBloqueadas, []);
  assert.strictEqual(marca.pix, null);
});
