'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const portfolio = require('../src/core/portfolio');
const propostas = require('../src/core/propostas');
const publicacao = require('../src/core/publicacao');
const pagina = require('../src/core/pagina');
const fimDoStudio = require('../src/core/fim-do-studio');

const MARCA = { ...require('../src/core/marca').MARCA, whatsapp: '(71) 98888-7777' };
const PNG = Buffer.from('89504e470d0a1a0a', 'hex'); // o começo de um PNG: o conteúdo não importa aqui

const temp = (nome) => fs.mkdtempSync(path.join(os.tmpdir(), `design-8-1-${nome}-`));

// ── núcleo ──────────────────────────────────────────────────────────────────

test('8.1 AC4: criar site — nome e https; sem print ou com um só; guarda a url', () => {
  const base = {};
  const s = portfolio.criar(base, { nome: 'Feira Exemplo', tipo: 'site', url: 'https://feiraexemplo.example' });
  assert.deepEqual([s.id, s.tipo, s.url, s.imagens], ['feira-exemplo', 'site', 'https://feiraexemplo.example/', []]);
  assert.ok(portfolio.TIPOS.includes('site'));
  for (const url of ['http://feiraexemplo.example', 'javascript:alert(1)', '', 'feiraexemplo.example']) {
    assert.throws(() => portfolio.criar(base, { nome: `X ${url}`, tipo: 'site', url }), /https:\/\//, url);
  }
  assert.throws(() => portfolio.criar(base, { nome: 'Dois', tipo: 'site', url: 'https://a.example', imagens: ['a.png', 'b.png'] }), /uma imagem só/);
  // os outros tipos continuam sem url
  assert.equal('url' in portfolio.criar(base, { nome: 'Café', tipo: 'imagem', imagens: ['x.jpg'] }), false);
});

test('8.1 AC4: trocarPrint só no site, liga a imagem e marca o site para publicar', () => {
  const base = { portfolioSemeado: true, portfolio: [] };
  portfolio.criar(base, { nome: 'Feira', tipo: 'site', url: 'https://feiraexemplo.example' });
  base.sitePendente = false;
  assert.deepEqual(portfolio.trocarPrint(base, 'feira', 'img/portfolio/feira.png').imagens, ['img/portfolio/feira.png']);
  assert.equal(base.sitePendente, true);
  portfolio.criar(base, { nome: 'Café', tipo: 'imagem', imagens: ['x.jpg'] });
  assert.throws(() => portfolio.trocarPrint(base, 'cafe', 'y.png'), /não é um site/);
  assert.equal(portfolio.doEndereco(base, 'https://feiraexemplo.example/').id, 'feira');
  assert.equal(portfolio.doEndereco(base, 'https://outro.example'), null);
});

// ── a proposta ──────────────────────────────────────────────────────────────

function propostaComSite(url = 'https://feiraexemplo.example/') {
  const base = { portfolioSemeado: true, portfolio: [] };
  portfolio.criar(base, { nome: 'Feira <Exemplo>', tipo: 'site', url, imagens: ['img/portfolio/feira.png'] });
  portfolio.criar(base, { nome: 'Café', tipo: 'imagem', imagens: ['img/portfolio/cafe.jpg'] });
  return propostas.criar(base, { cliente: 'Igor', marcados: [{ id: 'logo' }], portfolioIds: ['feira-exemplo', 'cafe'], em: '2026-09-16' });
}

test('8.1 AC4: o site é escolhível na proposta como os outros, e o payload leva a url só dele', () => {
  const p = propostaComSite();
  assert.deepEqual(p.portfolio.map((x) => x.tipo), ['site', 'imagem']);
  const d = publicacao.payload(p);
  assert.equal(d.portfolio[0].url, 'https://feiraexemplo.example/');
  assert.deepEqual(d.portfolio[0].imagens, ['img/portfolio/feira.png']);
  assert.equal('url' in d.portfolio[1], false);
});

test('8.1 AC4: a página pública mostra o print com o link clicável em aba nova — e nenhum <script> a mais', () => {
  const p = propostaComSite();
  const html = pagina.html(p, { hoje: '2026-09-16', marca: MARCA });
  const ini = html.indexOf('<section class="tela branca site-tela"');
  const secao = ini < 0 ? '' : html.slice(ini, html.indexOf('</section>', ini));
  assert.ok(secao.length > 0, 'a seção do site existe');
  assert.match(secao, /<a class="no-ar" href="https:\/\/feiraexemplo\.example\/" target="_blank" rel="noopener noreferrer"><img src="\/img\/portfolio\/feira\.png"/);
  assert.match(secao, /<a class="endereco" href="https:\/\/feiraexemplo\.example\/"[^>]*>feiraexemplo\.example<\/a>/);
  assert.match(secao, /Feira &lt;Exemplo&gt;/, 'o nome é escapado');
  assert.doesNotMatch(secao, /<script|on[a-z]+=/i, 'sem script nem handler');
  // a mesma proposta sem o site tem o mesmo número de <script>: o item não traz script nenhum
  const semSite = { ...p, portfolio: p.portfolio.filter((x) => x.tipo !== 'site') };
  const scripts = (t) => (t.match(/<script/g) || []).length;
  assert.equal(scripts(html), scripts(pagina.html(semSite, { hoje: '2026-09-16', marca: MARCA })));
});

test('8.1 AC4: endereço que não é https na proposta (dado antigo ou mexido à mão) não vira link', () => {
  const p = propostaComSite();
  p.portfolio[0].url = 'javascript:alert(1)';
  const html = pagina.html(p, { hoje: '2026-09-16', marca: MARCA });
  assert.doesNotMatch(html, /javascript:alert/);
  assert.match(html, /<span class="no-ar"><img/);
});

// ── a migração ──────────────────────────────────────────────────────────────

function baseDoStudio() {
  return {
    portfolioSemeado: true,
    portfolio: [{ id: 'dr-exemplo', tipo: 'imagem', nome: 'Dr. Exemplo', imagens: ['img/port-dr-exemplo.jpg'], texto: [], links: [], ativo: true }],
    sitePendente: false,
    landings: [{ id: 'lp1', nome: 'teste-12' }],
    sites: [],
    blocos: [{ id: 'b1' }],
    estante: [{ id: 'e1' }],
    motor: { endereco: 'http://127.0.0.1:7456' },
    vitrine: [
      { id: 'feira-exemplo', nome: 'Feira Exemplo', url: 'https://feiraexemplo.example/', imagemManual: null },
      { id: 'dr-exemplo', nome: 'Dr. Exemplo Site', url: 'https://dr-exemplo.example/', imagemManual: 'vitrine-dr-exemplo-manual.jpg' },
      { id: 'sem-print', nome: 'Sem Print', url: 'https://semprint.example/', imagemManual: null },
      { id: 'ruim', nome: 'Ruim', url: 'http://inseguro.example/' },
    ],
  };
}

test('8.1 AC5: a vitrine vira Portfólio tipo Site (mesmo id se livre, print reaproveitado); o Studio sai; sitePendente fica', () => {
  const raiz = temp('raiz');
  const retratos = temp('retratos');
  try {
    fs.writeFileSync(path.join(retratos, 'url-feira-exemplo.png'), PNG);
    fs.writeFileSync(path.join(retratos, 'url-dr-exemplo.png'), 'print automatico');
    fs.writeFileSync(path.join(retratos, 'vitrine-dr-exemplo-manual.jpg'), 'a imagem dele');
    const base = baseDoStudio();
    const r = fimDoStudio.migrar(base, { pastaRetratos: retratos, raiz });
    assert.deepEqual(r.portfolio, ['feira-exemplo', 'dr-exemplo-2', 'sem-print']);
    assert.deepEqual(r.falhas.map((f) => f.id), ['ruim']);
    const site = (id) => base.portfolio.find((x) => x.id === id);
    assert.deepEqual(site('feira-exemplo'), { id: 'feira-exemplo', tipo: 'site', nome: 'Feira Exemplo', cabecalho: null, texto: [], imagens: ['img/portfolio/feira-exemplo.png'], links: [], ativo: false, url: 'https://feiraexemplo.example/' });
    assert.deepEqual(fs.readFileSync(path.join(raiz, 'site', 'img', 'portfolio', 'feira-exemplo.png')), PNG);
    // o id "dr-exemplo" já era do portfólio: ganha -2; a imagem trocada à mão vence o print automático
    assert.deepEqual(site('dr-exemplo-2').imagens, ['img/portfolio/dr-exemplo-2.jpg']);
    assert.equal(fs.readFileSync(path.join(raiz, 'site', 'img', 'portfolio', 'dr-exemplo-2.jpg'), 'utf8'), 'a imagem dele');
    assert.deepEqual(site('sem-print').imagens, [], 'sem print: nasce sem imagem, nunca quebrada');
    for (const k of fimDoStudio.COLECOES) assert.equal(k in base, false, `${k} saiu`);
    assert.equal('sitePendente' in base, true, 'o aviso de publicar o site é do portfólio, fica');
  } finally {
    fs.rmSync(raiz, { recursive: true, force: true });
    fs.rmSync(retratos, { recursive: true, force: true });
  }
});

test('8.1 AC5: rodar duas vezes não duplica — nem quando a vitrine volta com o item já migrado (o outro computador)', () => {
  const base = baseDoStudio();
  fimDoStudio.migrar(base, {});
  const depois = JSON.stringify(base);
  assert.equal(fimDoStudio.migrar(base, {}), null, 'sem nada do Studio, não faz nada');
  assert.equal(JSON.stringify(base), depois);
  base.vitrine = [{ id: 'feira-exemplo', nome: 'Feira Exemplo', url: 'https://feiraexemplo.example' }];
  assert.deepEqual(fimDoStudio.migrar(base, {}).portfolio, []);
  assert.equal(base.portfolio.filter((x) => x.url === 'https://feiraexemplo.example/').length, 1);
});

test('8.1 AC5: no PC (sem retratos/) o print que a sincronia já trouxe para site/ é o usado', () => {
  const raiz = temp('pc');
  try {
    fs.mkdirSync(path.join(raiz, 'site', 'img', 'portfolio'), { recursive: true });
    fs.writeFileSync(path.join(raiz, 'site', 'img', 'portfolio', 'feira-exemplo.png'), PNG);
    const base = { portfolioSemeado: true, portfolio: [], vitrine: [{ id: 'feira-exemplo', nome: 'Feira Exemplo', url: 'https://feiraexemplo.example/' }] };
    fimDoStudio.migrar(base, { raiz, pastaRetratos: path.join(raiz, 'nao-existe') });
    assert.deepEqual(base.portfolio[0].imagens, ['img/portfolio/feira-exemplo.png']);
  } finally {
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

test('8.1 AC5: ao abrir a base (CLI), a migração roda uma vez, com backup forçado ANTES, e grava', () => {
  const dados = temp('dados');
  const raiz = temp('raiz');
  const CLI = path.join(__dirname, '..', 'src', 'cli', 'index.js');
  const env = { ...process.env, DESIGN_DIR_DADOS: dados, DESIGN_RAIZ_PROJETO: raiz };
  try {
    fs.mkdirSync(path.join(dados, 'retratos'), { recursive: true });
    fs.writeFileSync(path.join(dados, 'retratos', 'url-feira-exemplo.png'), PNG);
    const original = JSON.stringify(baseDoStudio());
    fs.writeFileSync(path.join(dados, 'base.json'), original);
    // um backup de agora há pouco: o intervalo de 10 min pularia o de antes da migração
    fs.mkdirSync(path.join(dados, 'backups'));
    fs.writeFileSync(path.join(dados, 'backups', 'base-2000-01-01T00-00-00-000Z.json'), '{"velho":true}');

    const saida = execFileSync(process.execPath, [CLI, 'portfolio', 'lista', '--todos'], { encoding: 'utf8', env });
    assert.match(saida, /feira-exemplo\s+site\s+Feira Exemplo  \(fora\)/, 'migrado, e desativado (L-3)');
    const gravada = JSON.parse(fs.readFileSync(path.join(dados, 'base.json'), 'utf8'));
    assert.equal(gravada.vitrine, undefined);
    assert.equal(gravada.landings, undefined);
    const backups = fs.readdirSync(path.join(dados, 'backups')).filter((f) => f.startsWith('base-') && f !== 'base-2000-01-01T00-00-00-000Z.json');
    assert.equal(backups.length, 1, 'um backup novo no rodízio, mesmo com um recente');
    assert.equal(fs.readFileSync(path.join(dados, 'backups', backups[0]), 'utf8'), original, 'é a base de ANTES');
    assert.equal(fs.readFileSync(path.join(dados, 'backups', 'antes-da-8.1.json'), 'utf8'), original, 'e a cópia fora do rodízio também (M-3)');
    assert.ok(fs.existsSync(path.join(raiz, 'site', 'img', 'portfolio', 'feira-exemplo.png')), 'o print foi para o site/ da raiz de quem abriu');

    execFileSync(process.execPath, [CLI, 'portfolio', 'lista'], { encoding: 'utf8', env });
    const deNovo = JSON.parse(fs.readFileSync(path.join(dados, 'base.json'), 'utf8'));
    assert.equal(deNovo.portfolio.filter((x) => x.tipo === 'site').length, 3, 'a segunda abertura não duplica');
  } finally {
    fs.rmSync(dados, { recursive: true, force: true });
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

// ── a CLI ───────────────────────────────────────────────────────────────────

test('8.1 AC4: CLI — portfolio site cria e tira o print; --refazer tira de novo; https conferido antes de tudo', () => {
  const dados = temp('dados');
  const raiz = temp('raiz');
  const png = path.join(dados, 'print-de-teste.png');
  const CLI = path.join(__dirname, '..', 'src', 'cli', 'index.js');
  const cli = (args, extra = {}) => execFileSync(process.execPath, [CLI, ...args], { encoding: 'utf8', stdio: 'pipe', env: { ...process.env, DESIGN_DIR_DADOS: dados, DESIGN_RAIZ_PROJETO: raiz, DESIGN_PRINT_DE_TESTE: png, ...extra } });
  const erroDe = (args, extra) => {
    try {
      cli(args, extra);
      return '';
    } catch (e) {
      return String(e.stderr) + String(e.stdout);
    }
  };
  try {
    fs.writeFileSync(png, PNG);
    assert.match(erroDe(['portfolio', 'site', '--nome', 'X', '--url', 'http://x.example']), /https:\/\//);
    assert.equal(fs.existsSync(path.join(dados, 'retratos')), false, 'nada de print para endereço recusado');

    const saida = cli(['portfolio', 'site', '--nome', 'Feira Exemplo', '--url', 'https://feiraexemplo.example']);
    assert.match(saida, /Feira Exemplo \(feira-exemplo\) entrou no portfólio/);
    assert.match(saida, /print novo: site\/img\/portfolio\/feira-exemplo\.png/);
    const base = () => JSON.parse(fs.readFileSync(path.join(dados, 'base.json'), 'utf8'));
    const item = base().portfolio.find((x) => x.id === 'feira-exemplo');
    assert.deepEqual([item.tipo, item.url, item.imagens], ['site', 'https://feiraexemplo.example/', ['img/portfolio/feira-exemplo.png']]);
    assert.deepEqual(fs.readFileSync(path.join(raiz, 'site', 'img', 'portfolio', 'feira-exemplo.png')), PNG);
    assert.equal(base().sitePendente, true);

    assert.match(cli(['portfolio', 'site', '--id', 'feira-exemplo', '--refazer']), /print novo/);
    assert.match(erroDe(['portfolio', 'site', '--id', 'marca-a', '--refazer']), /não é um site/);

    // print que falha: o item fica, sem imagem, e a CLI diz como tentar de novo
    const falhou = erroDe(['portfolio', 'site', '--nome', 'Fora do Ar', '--url', 'https://fora.example'], { DESIGN_PRINT_DE_TESTE: 'falha' });
    assert.match(falhou, /sem print desta vez[\s\S]*portfolio site --id fora-do-ar --refazer/);
    assert.deepEqual(base().portfolio.find((x) => x.id === 'fora-do-ar').imagens, []);
  } finally {
    fs.rmSync(dados, { recursive: true, force: true });
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

const acoes = require('../src/core/acoes');
const store = require('../src/core/store/base');

/** Uma pasta de dados temporária com a base do Studio gravada; `DESIGN_DIR_DADOS` aponta para ela. */
function comDados(fn) {
  const dados = temp('qa');
  const raiz = temp('qa-raiz');
  const antes = process.env.DESIGN_DIR_DADOS;
  process.env.DESIGN_DIR_DADOS = dados;
  try {
    return fn({ dados, raiz });
  } finally {
    if (antes === undefined) delete process.env.DESIGN_DIR_DADOS;
    else process.env.DESIGN_DIR_DADOS = antes;
    fs.rmSync(dados, { recursive: true, force: true });
    fs.rmSync(raiz, { recursive: true, force: true });
  }
}

test('QA 8.1 M-1: o item que chegou sem print (o PC migrou antes) ganha o print que ESTE computador tem', () => {
  const raiz = temp('m1');
  const retratos = temp('m1-retratos');
  try {
    fs.writeFileSync(path.join(retratos, 'url-feira-exemplo.png'), PNG);
    const base = { portfolioSemeado: true, portfolio: [], sitePendente: false, vitrine: [{ id: 'feira-exemplo', nome: 'Feira Exemplo', url: 'https://feiraexemplo.example/' }] };
    portfolio.criar(base, { id: 'feira-exemplo', nome: 'Feira Exemplo', tipo: 'site', url: 'https://feiraexemplo.example/', imagens: [] });
    base.sitePendente = false;
    const r = fimDoStudio.migrar(base, { pastaRetratos: retratos, raiz });
    assert.deepEqual(r.portfolio, [], 'não cria outro');
    assert.equal(base.portfolio.length, 1);
    assert.deepEqual(base.portfolio[0].imagens, ['img/portfolio/feira-exemplo.png']);
    assert.deepEqual(fs.readFileSync(path.join(raiz, 'site', 'img', 'portfolio', 'feira-exemplo.png')), PNG);
    assert.equal(base.sitePendente, true, 'o print novo precisa ir ao ar');
    // e o item que já tem print não é mexido
    const outra = { portfolioSemeado: true, portfolio: [], vitrine: [{ id: 'feira-exemplo', nome: 'A', url: 'https://feiraexemplo.example/' }] };
    portfolio.criar(outra, { id: 'feira-exemplo', nome: 'A', tipo: 'site', url: 'https://feiraexemplo.example/', imagens: ['img/portfolio/outro.png'] });
    fimDoStudio.migrar(outra, { pastaRetratos: retratos, raiz });
    assert.deepEqual(outra.portfolio[0].imagens, ['img/portfolio/outro.png']);
  } finally {
    fs.rmSync(raiz, { recursive: true, force: true });
    fs.rmSync(retratos, { recursive: true, force: true });
  }
});

test('QA 8.1 M-3: a cópia de antes fica fora do rodízio — sobrevive à poda e não é sobrescrita', () => comDados(({ dados }) => {
  fs.writeFileSync(path.join(dados, 'base.json'), '{"primeira":true}');
  const alvo = store.guardarCopiaFixa('antes-da-8.1.json');
  assert.equal(alvo, path.join(dados, 'backups', 'antes-da-8.1.json'));
  fs.writeFileSync(path.join(dados, 'base.json'), '{"segunda":true}');
  store.guardarCopiaFixa('antes-da-8.1.json');
  assert.equal(fs.readFileSync(alvo, 'utf8'), '{"primeira":true}', 'a primeira cópia é a de antes: não sobrescreve');
  // doze gerações de rodízio: a poda leva as antigas, nunca a cópia fixa
  for (let i = 0; i < 12; i++) fs.writeFileSync(path.join(dados, 'backups', `base-2000-01-${String(i + 1).padStart(2, '0')}.json`), '{}');
  store.guardarBackup({ forcar: true });
  assert.ok(fs.readdirSync(path.join(dados, 'backups')).filter((f) => f.startsWith('base-')).length <= 10);
  assert.equal(fs.readFileSync(alvo, 'utf8'), '{"primeira":true}');
  assert.throws(() => store.guardarCopiaFixa('base-x.json'), /inválido/, 'nome do rodízio seria podado');
}));

test('QA 8.1 L-1: sem conseguir guardar a cópia de antes, não migra — e migra na próxima abertura', () => comDados(({ dados, raiz }) => {
  const original = JSON.stringify(baseDoStudio());
  fs.writeFileSync(path.join(dados, 'base.json'), original);
  fs.writeFileSync(path.join(dados, 'backups'), 'um arquivo no lugar da pasta'); // mkdir de backups/ falha
  const avisos = [];
  const erroDoConsole = console.error;
  console.error = (m) => avisos.push(String(m));
  let base;
  try {
    base = acoes.abrirBase(store, { raiz });
  } finally {
    console.error = erroDoConsole;
  }
  assert.ok(Array.isArray(base.vitrine), 'a base abre como está');
  const noDisco = JSON.parse(fs.readFileSync(path.join(dados, 'base.json'), 'utf8'));
  assert.equal(noDisco.vitrine.length, 4, 'a vitrine continua no disco');
  assert.equal(noDisco.landings.length, 1, 'e a landing também');
  assert.equal(noDisco.portfolio.filter((x) => x.tipo === 'site').length, 0, 'nada migrado');
  assert.match(avisos.join('\n'), /\[8\.1\].*próxima abertura/);

  fs.rmSync(path.join(dados, 'backups'));
  const depois = acoes.abrirBase(store, { raiz });
  assert.equal(depois.vitrine, undefined, 'na próxima abertura, migra');
  const copia = JSON.parse(fs.readFileSync(path.join(dados, 'backups', 'antes-da-8.1.json'), 'utf8'));
  assert.equal(copia.vitrine.length, 4, 'a cópia de antes tem o Studio inteiro');
}));

test('QA 8.1 L-2: a migração grava mesmo quando nada mais da abertura mudou (o `migrou ||` do salvar)', () => {
  // clientes/propostas/toques que a abertura não mexe: só a migração justifica gravar
  const base = { portfolioSemeado: true, portfolio: [], clientes: [], propostas: [], toques: [], contratos: [], vitrine: [] };
  const gravadas = [];
  const falso = {
    carregar: () => base,
    salvar: (b) => gravadas.push(JSON.parse(JSON.stringify(b))),
    diretorioDados: () => os.tmpdir(),
    guardarCopiaFixa: () => 'ok',
    guardarBackup: () => null,
  };
  const antes = JSON.stringify([base.clientes, base.propostas, base.toques]);
  acoes.abrirBase(falso, { raiz: null });
  assert.equal(JSON.stringify([base.clientes, base.propostas, base.toques]), antes, 'premissa: a abertura não mexeu no resto');
  assert.equal(gravadas.length, 1, 'gravou');
  assert.equal('vitrine' in gravadas[0], false);
  acoes.abrirBase(falso, { raiz: null });
  assert.equal(gravadas.length, 1, 'e a segunda abertura não grava de novo');
});

test('QA 8.1 L-2: aspas no endereço (dado antigo que passou por fora de urlDeSite) não saem do href', () => {
  const p = propostaComSite();
  p.portfolio[0].url = 'https://x.example/"><img src=x onerror=alert(1)>';
  const html = pagina.html(p, { hoje: '2026-09-16', marca: MARCA });
  assert.doesNotMatch(html, /"><img src=x/);
  assert.match(html, /href="https:\/\/x\.example\/&quot;&gt;&lt;img src=x onerror=alert\(1\)&gt;"/);
});

test('L-3 (decisão dele, 27/09/2026): o site migrado entra desativado — fora da proposta nova até ele ligar; o criado à mão entra ativo', () => {
  const base = baseDoStudio();
  fimDoStudio.migrar(base, {});
  const migrados = base.portfolio.filter((x) => x.tipo === 'site');
  assert.equal(migrados.length, 3);
  assert.ok(migrados.every((x) => x.ativo === false), 'todos desativados');
  assert.deepEqual(portfolio.paraProposta(base).map((x) => x.id), ['dr-exemplo'], 'proposta nova sem --portfolio não leva os sites');
  portfolio.reativar(base, 'feira-exemplo');
  assert.deepEqual(portfolio.paraProposta(base).map((x) => x.id), ['dr-exemplo', 'feira-exemplo'], 'ligado, entra');
  // à mão (CLI ou tela) continua como os outros
  assert.equal(acoes.novoSiteNoPortfolio(base, { nome: 'Novo', url: 'https://novo.example' }).ativo, true);
});

test('L-3 + M-1: o item que já existia não muda de estado quando ganha o print', () => {
  for (const ativo of [true, false]) {
    const raiz = temp('l3');
    const retratos = temp('l3-r');
    try {
      fs.writeFileSync(path.join(retratos, 'url-feira-exemplo.png'), PNG);
      const base = { portfolioSemeado: true, portfolio: [], vitrine: [{ id: 'feira-exemplo', nome: 'Feira', url: 'https://feiraexemplo.example/' }] };
      portfolio.criar(base, { id: 'feira-exemplo', nome: 'Feira', tipo: 'site', url: 'https://feiraexemplo.example/', imagens: [] });
      if (!ativo) portfolio.desativar(base, 'feira-exemplo');
      fimDoStudio.migrar(base, { pastaRetratos: retratos, raiz });
      assert.equal(base.portfolio[0].imagens.length, 1);
      assert.equal(base.portfolio[0].ativo, ativo);
    } finally {
      fs.rmSync(raiz, { recursive: true, force: true });
      fs.rmSync(retratos, { recursive: true, force: true });
    }
  }
});
