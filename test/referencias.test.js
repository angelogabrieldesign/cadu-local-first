'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const store = require('../src/core/store/base');
const projetos = require('../src/core/projetos');
const clientes = require('../src/core/clientes');
const designers = require('../src/core/designers');
const propostas = require('../src/core/propostas');
const briefing = require('../src/core/briefing');
const acoes = require('../src/core/acoes');
const retratos = require('../src/core/retratos');
const referencias = require('../src/core/referencias');
const delegacao = require('../src/core/delegacao');
const { MARCA } = require('../src/core/marca');

const CLI = path.join(__dirname, '..', 'src', 'cli', 'index.js');
const PNG = Buffer.from('89504e470d0a1a0a', 'hex');
const temp = (nome) => fs.mkdtempSync(path.join(os.tmpdir(), `design-8-2-${nome}-`));

function comProjeto() {
  const base = {};
  const c = clientes.criar(base, { nome: 'Helena Exemplo', empresa: 'Lume', em: '2026-09-01' });
  const p = projetos.criar(base, { clienteId: c.id, nome: 'Identidade — Lume', tipo: 'identidade', em: '2026-09-18T09:00' });
  return { base, p };
}

// ── o modelo ────────────────────────────────────────────────────────────────

test('8.2 AC1: projeto antigo sem o campo abre, lista vazio e ganha o campo só na primeira referência', () => {
  const { base, p } = comProjeto();
  assert.equal('referencias' in p, false);
  assert.deepEqual(projetos.listar(base, { status: null })[0].referencias, []);
  assert.deepEqual(referencias.listar(base, p.id), []);
  const r = referencias.adicionarLink(base, p.id, { url: 'https://feiraexemplo.example', aproveitar: 'o topo com vídeo', em: '2026-09-30T10:00' });
  assert.deepEqual(r, { id: 'r1', tipo: 'link', url: 'https://feiraexemplo.example/', aproveitar: 'o topo com vídeo', origem: 'eu', print: null, criadoEm: '2026-09-30T10:00' });
  assert.equal(p.referencias.length, 1);
});

test('8.2 AC3: só http e https; o mesmo link (www, barra, http) não entra duas vezes', () => {
  const { base, p } = comProjeto();
  for (const url of ['javascript:alert(1)', 'file:///etc/passwd', 'data:text/html,oi', 'feiraexemplo.example', '']) {
    assert.throws(() => referencias.adicionarLink(base, p.id, { url }), /http|endereço/, url);
  }
  assert.equal(referencias.deProjeto(p).length, 0);
  referencias.adicionarLink(base, p.id, { url: 'http://exemplo.example/loja/' });
  assert.throws(() => referencias.adicionarLink(base, p.id, { url: 'https://www.exemplo.example/loja' }), /já está nas referências/);
});

test('8.2 AC3: o print é pedido só para site; Instagram, Facebook, TikTok e Pinterest ficam sem', () => {
  const { base, p } = comProjeto();
  const site = referencias.adicionarLink(base, p.id, { url: 'http://site-antigo.example' });
  assert.deepEqual(referencias.pedidoDePrint(p, site), { id: `ref-${p.id}-r1`, url: 'http://site-antigo.example/', http: true, refazer: false });
  for (const url of ['https://www.instagram.com/p/abc/', 'https://m.facebook.com/marca', 'https://www.tiktok.com/@marca', 'https://br.pinterest.com/pin/1', 'https://pin.it/x']) {
    const r = referencias.adicionarLink(base, p.id, { url });
    assert.equal(referencias.pedidoDePrint(p, r), null, url);
  }
  assert.equal(referencias.redeSocial('https://www.behance.net/gallery/1'), null, 'Behance abre sem login');
});

test('8.2 AC3: o motor do retrato aceita http só quando a referência pede; o Portfólio continua só https', () => {
  assert.throws(() => retratos.pedidoDe({ id: 'x', url: 'http://a.example' }), /só aceita https/);
  assert.equal(retratos.pedidoDe({ id: 'x', url: 'http://a.example', http: true }).url, 'http://a.example/');
  assert.throws(() => retratos.pedidoDe({ id: 'x', url: 'javascript:alert(1)', http: true }), /http/);
});

test('8.2 AC3: print que falha não impede nem apaga a referência', async () => {
  const { base, p } = comProjeto();
  const dir = temp('falha');
  try {
    const ref = referencias.adicionarLink(base, p.id, { url: 'https://fora-do-ar.example' });
    const r = await referencias.tirarPrint({ lerBase: () => base, gravar: async (fn) => fn(base), projetoId: p.id, refId: ref.id, dir, obterPrint: async () => ({ pagina: null, falhas: [{ erro: 'o site não respondeu' }] }) });
    assert.deepEqual(r, { ok: false, motivo: 'o site não respondeu' });
    const lancou = await referencias.tirarPrint({ lerBase: () => base, gravar: async (fn) => fn(base), projetoId: p.id, refId: ref.id, dir, obterPrint: () => { throw new Error('sem Electron'); } });
    assert.deepEqual(lancou, { ok: false, motivo: 'sem Electron' });
    assert.equal(referencias.deProjeto(p).length, 1);
    assert.equal(referencias.deProjeto(p)[0].print, null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ── a CLI ───────────────────────────────────────────────────────────────────

test('8.2 AC2/AC3/AC4: a CLI adiciona, lista, edita, remove e refaz o print — tudo na pasta de dados', () => {
  const dados = temp('cli');
  const png = path.join(dados, '..', `print-${process.pid}.png`);
  fs.writeFileSync(png, PNG);
  const env = { ...process.env, DESIGN_DIR_DADOS: dados, DESIGN_PRINT_DE_TESTE: png };
  const cli = (args, extra = {}) => execFileSync(process.execPath, [CLI, ...args], { encoding: 'utf8', stdio: 'pipe', env: { ...env, ...extra } });
  const erroDe = (args, extra) => {
    try {
      cli(args, extra);
    } catch (e) {
      return String(e.stderr);
    }
    throw new Error(`devia ter falhado: ${args.join(' ')}`);
  };
  const lerBase = () => JSON.parse(fs.readFileSync(path.join(dados, 'base.json'), 'utf8'));
  try {
    cli(['cliente', 'novo', '--nome', 'Helena']);
    cli(['projeto', 'novo', '--cliente', 'c1', '--nome', 'Lume', '--tipo', 'identidade']);

    // site: print na pasta de referências
    assert.match(cli(['projeto', 'referencia', 'pj1', '--url', 'https://feiraexemplo.example', '--aproveitar', 'o topo com vídeo']), /print: .*referencias[/\\]pj1-r1\.png/);
    const print = path.join(dados, 'referencias', 'pj1-r1.png');
    assert.deepEqual(fs.readFileSync(print), PNG);
    assert.equal(lerBase().projetos[0].referencias[0].print, print);

    // rede social: guardada, sem print, sem erro
    assert.match(cli(['projeto', 'referencia', 'pj1', '--url', 'https://www.instagram.com/lume/']), /Instagram pede login/);
    assert.equal(lerBase().projetos[0].referencias[1].print, null);

    // falha do print: a referência fica
    assert.match(cli(['projeto', 'referencia', 'pj1', '--url', 'https://fora.example'], { DESIGN_PRINT_DE_TESTE: 'falha' }), /sem print: o site não respondeu[\s\S]*--refazer-print r3/);
    assert.equal(lerBase().projetos[0].referencias.length, 3);

    // javascript: recusado, nada gravado
    assert.match(erroDe(['projeto', 'referencia', 'pj1', '--url', 'javascript:alert(1)']), /só link http/);
    assert.equal(lerBase().projetos[0].referencias.length, 3);

    // imagem: copiada; formato fora da lista, recusado
    const foto = path.join(dados, '..', `moodboard-${process.pid}.jpg`);
    fs.writeFileSync(foto, 'jpeg');
    assert.match(cli(['projeto', 'referencia', 'pj1', '--imagem', foto, '--aproveitar', 'a paleta']), /imagem moodboard-\d+\.jpg \(r4\)/);
    assert.equal(fs.readFileSync(path.join(dados, 'referencias', 'pj1-r4.jpg'), 'utf8'), 'jpeg');
    fs.writeFileSync(`${foto}.gif`, 'gif');
    assert.match(erroDe(['projeto', 'referencia', 'pj1', '--imagem', `${foto}.gif`]), /formato não aceito/);

    // listar
    const lista = cli(['projeto', 'referencias', 'pj1']);
    assert.match(lista, /r1\s+https:\/\/feiraexemplo\.example\/\s+\[com print\]\n\s+↳ o topo com vídeo/);
    assert.match(lista, /r2\s+https:\/\/www\.instagram\.com\/lume\/\s+\[sem print \(Instagram\)\]/);
    assert.match(lista, /r4\s+imagem moodboard/);

    // editar
    cli(['projeto', 'referencia', 'pj1', 'r1', '--aproveitar', 'a paleta escura']);
    assert.equal(lerBase().projetos[0].referencias[0].aproveitar, 'a paleta escura');

    // refazer o print de quem falhou
    assert.match(cli(['projeto', 'referencia', 'pj1', '--refazer-print', 'r3']), /print novo/);
    assert.ok(fs.existsSync(path.join(dados, 'referencias', 'pj1-r3.png')));

    // remover leva o arquivo junto
    cli(['projeto', 'referencia', 'pj1', 'r4', '--remover']);
    assert.ok(!fs.existsSync(path.join(dados, 'referencias', 'pj1-r4.jpg')));
    assert.deepEqual(lerBase().projetos[0].referencias.map((r) => r.id), ['r1', 'r2', 'r3']);

    // nada disto foi parar no repositório
    assert.ok(!fs.existsSync(path.join(__dirname, '..', 'referencias')));
    fs.rmSync(foto, { force: true });
    fs.rmSync(`${foto}.gif`, { force: true });
  } finally {
    fs.rmSync(png, { force: true });
    fs.rmSync(dados, { recursive: true, force: true });
  }
});

// ── a delegação ─────────────────────────────────────────────────────────────

test('8.2 AC6: mandar para o designer leva a demanda, o prazo e cada referência com o "o que aproveitar"', () => {
  const { base, p } = comProjeto();
  designers.criar(base, { nome: 'João Pedro', contato: '+55 74 98888-1111', em: '2026-09-01' });
  const d = p.demandas[0];
  projetos.editarDemanda(base, p.id, d.id, { prazo: '2026-10-10' });
  referencias.adicionarLink(base, p.id, { url: 'https://feiraexemplo.example', aproveitar: 'o topo com vídeo' });
  p.referencias.push({ id: 'r2', tipo: 'imagem', arquivo: '/x/pj1-r2.png', nome: 'moodboard.png', aproveitar: 'a paleta', origem: 'eu', print: null, criadoEm: '2026-09-30T10:00' });

  assert.throws(() => delegacao.paraODesigner(base, p.id, d.id), /está com você/);
  projetos.atribuir(base, p.id, d.id, 'ds1');
  const m = delegacao.paraODesigner(base, p.id, d.id);
  assert.match(m.texto, /^Olá, João! Uma demanda para você:/);
  assert.match(m.texto, /\*Logo principal\* — Identidade — Lume \(Helena Exemplo · Lume\)/);
  assert.match(m.texto, /Prazo: 10\/10\/2026/);
  assert.match(m.texto, /Referências:\n1\. https:\/\/feiraexemplo\.example\/ — o topo com vídeo\n2\. imagem "moodboard\.png" — a paleta/);
  assert.equal(m.link, `https://wa.me/5574988881111?text=${encodeURIComponent(m.texto)}`);
  assert.equal(m.referencias, 2);

  designers.editar(base, 'ds1', { contato: '' });
  const semZap = delegacao.paraODesigner(base, p.id, d.id);
  assert.equal(semZap.link, null);
  assert.match(semZap.motivo, /não tem WhatsApp/);
  assert.equal(semZap.texto, m.texto, 'o texto continua, para copiar');
});

test('8.2 AC6: sem referência, a mensagem não traz a seção vazia', () => {
  const { base, p } = comProjeto();
  designers.criar(base, { nome: 'João', contato: '74988881111', em: '2026-09-01' });
  projetos.atribuir(base, p.id, 'd1', 'ds1');
  const m = delegacao.paraODesigner(base, p.id, 'd1');
  assert.doesNotMatch(m.texto, /Referências/);
  assert.match(m.texto, /Prazo: a combinar/);
});

// ── do briefing ─────────────────────────────────────────────────────────────

test('8.2 AC7: cada linha com link vira {url, o comentário da linha}; linha sem link é ignorada', () => {
  assert.deepEqual(referencias.linksDaResposta('https://marcaroxa.example — a simplicidade\nwww.marcaverde.example: as cores\nsó texto, sem link\n\n(https://x.example/a/). o tom'), [
    { url: 'https://marcaroxa.example/', aproveitar: 'a simplicidade' },
    { url: 'https://www.marcaverde.example/', aproveitar: 'as cores' },
    { url: 'https://x.example/a/', aproveitar: 'o tom' },
  ]);
  assert.deepEqual(referencias.linksDaResposta('javascript:alert(1) — isso não'), []);
  assert.deepEqual(referencias.linksDaResposta(undefined), []);
});

function comBriefingRespondido() {
  const base = store.baseVazia();
  const prop = propostas.criar(base, { cliente: 'Helena Exemplo', empresa: 'Lume', marcados: [{ id: 'completa' }] });
  propostas.aprovar(base, prop.numero, { escolha: { opcao: 'Identidade Completa', adicionais: [], pedidos: [], unico: 1000, mensal: 0 } });
  const p = projetos.daProposta(base, prop.numero);
  const b = briefing.daProposta(base, prop);
  // identidade visual não pergunta `referencias`; o roteiro geral sim — as duas entram no teste
  b.perguntas.push({ id: 'referencias', titulo: 'Referências que você gosta', tipo: 'links', obrigatoria: false });
  return { base, p, b, prop };
}

test('8.2 AC7: só `referencias` e `admira` viram referência, com origem briefing — concorrentes, canais e material não', () => {
  const { base, p, b } = comBriefingRespondido();
  briefing.registrarRespostas(base, b.id, {
    admira: 'https://marcaroxa.example — a simplicidade',
    referencias: 'https://www.dribbble.com/shots/1 a tipografia',
    concorrentes: 'https://concorrente.example',
    canais: 'https://instagram.com/lume',
    material: 'https://drive.google.com/pasta',
  }, { em: '2026-09-30T09:00' });
  const criadas = referencias.doBriefing(base, p.id, { em: '2026-09-30T09:00' });
  assert.deepEqual(criadas.map((r) => [r.url, r.aproveitar, r.origem]).sort(), [
    ['https://marcaroxa.example/', 'a simplicidade', 'briefing'],
    ['https://www.dribbble.com/shots/1', 'a tipografia', 'briefing'],
  ]);
});

test('8.2 AC7: re-sincronizar não duplica, não desfaz a edição dele e não ressuscita a apagada', () => {
  const { base, p, b } = comBriefingRespondido();
  briefing.registrarRespostas(base, b.id, { admira: 'https://marcaroxa.example — a simplicidade\nhttps://marcaverde.example — as cores' });
  assert.equal(referencias.doBriefing(base, p.id).length, 2);
  assert.equal(referencias.doBriefing(base, p.id).length, 0, 'de novo: nada novo');

  const marcaRoxa = referencias.deProjeto(p).find((r) => r.url.includes('marcaroxa'));
  referencias.editar(base, p.id, marcaRoxa.id, { aproveitar: 'só o roxo' });
  const marcaVerde = referencias.deProjeto(p).find((r) => r.url.includes('marcaverde'));
  referencias.remover(base, p.id, marcaVerde.id);

  // o cliente reescreve com barra, www e http — ainda é o mesmo link
  briefing.registrarRespostas(base, b.id, { admira: 'http://www.marcaroxa.example/ — outra coisa\nhttps://www.marcaverde.example/ — as cores' });
  assert.deepEqual(referencias.doBriefing(base, p.id), []);
  assert.deepEqual(referencias.deProjeto(p).map((r) => [r.url, r.aproveitar]), [['https://marcaroxa.example/', 'só o roxo']]);
});

test('8.2 AC7: a sincronia do briefing traz os links para o projeto da mesma venda', async () => {
  const { base, p, prop } = comBriefingRespondido();
  const nuvem = {
    exigirContaPessoal: async () => {},
    subirBriefing: async (b, { slug }) => {
      b.publicacao = { slug, url: `https://x/b/${slug}`, publicadaEm: '2026-09-29T10:00', retiradaEm: null };
      return b.publicacao;
    },
    lerRespostas: async () => ({ em: '2026-09-30T08:00', respostas: { admira: 'https://marcaroxa.example — a simplicidade', concorrentes: 'https://concorrente.example' } }),
  };
  await acoes.publicarBriefing(base, prop.numero, { nuvem, marca: MARCA });
  const r = await acoes.sincronizarBriefings(base, { nuvem });
  assert.deepEqual(r.referencias.map((x) => [x.projetoId, x.ref.url]), [[p.id, 'https://marcaroxa.example/']]);
  assert.deepEqual(referencias.deProjeto(p).map((x) => x.origem), ['briefing']);
  // o link que chegou é site: entra na fila de prints pendentes da tela
  assert.deepEqual(referencias.semPrint(base), [{ projetoId: p.id, refId: 'r1' }]);
});

test('8.2 AC7: projeto ligado à venda DEPOIS do briefing respondido também recebe os links', () => {
  const base = store.baseVazia();
  const c = clientes.criar(base, { nome: 'Davi', em: '2026-09-01' });
  const prop = propostas.criar(base, { cliente: 'Davi', clienteId: c.id, marcados: [{ id: 'completa' }] });
  propostas.aprovar(base, prop.numero, { escolha: { opcao: 'Identidade Completa', adicionais: [], pedidos: [], unico: 1000, mensal: 0 } });
  const b = briefing.daProposta(base, prop);
  briefing.registrarRespostas(base, b.id, { admira: 'https://marcaroxa.example — a simplicidade' });
  const p = projetos.criar(base, { clienteId: c.id, nome: 'Já existia', tipo: 'identidade' });
  projetos.ligarProposta(base, p.id, prop.numero);
  assert.deepEqual(referencias.deProjeto(p).map((r) => r.url), ['https://marcaroxa.example/']);
});

test('8.2 AC7: @perfil do briefing vira o Instagram, sem print; e-mail e nome inválido não', () => {
  assert.deepEqual(referencias.linksDaResposta('@Loja.Bonita_ — as fotos claras\n(@cafe_da_ana), o tom'), [
    { url: 'https://instagram.com/loja.bonita_', aproveitar: 'as fotos claras' },
    { url: 'https://instagram.com/cafe_da_ana', aproveitar: 'o tom' },
  ]);
  // e-mail, usuário com caractere que o Instagram recusa, ponto duplo, @ sozinho: nada
  assert.deepEqual(referencias.linksDaResposta('ana@loja.example\n@loja-bonita\n@.loja\n@a..b\n@'), []);
  // o @ que já está dentro de um link é do link, não um perfil a mais
  assert.deepEqual(referencias.linksDaResposta('https://www.tiktok.com/@marca o ritmo').map((x) => x.url), ['https://www.tiktok.com/@marca']);
  const { base, p } = comProjeto();
  const r = referencias.adicionarLink(base, p.id, { url: 'https://instagram.com/loja' });
  assert.equal(referencias.pedidoDePrint(p, r), null, 'rede social: sem print');
});

test('8.2 AC7: o @perfil casa com o link completo do mesmo perfil — www, barra no fim e maiúscula', () => {
  const { base, p, b } = comBriefingRespondido();
  referencias.adicionarLink(base, p.id, { url: 'https://www.instagram.com/Loja/' });
  briefing.registrarRespostas(base, b.id, { admira: '@loja — as cores\n@outra' });
  assert.deepEqual(referencias.doBriefing(base, p.id).map((x) => x.url), ['https://instagram.com/outra']);
  // e o contrário: o perfil que veio por @ recusa o link completo digitado depois
  assert.throws(() => referencias.adicionarLink(base, p.id, { url: 'http://instagram.com/OUTRA/' }), /já está nas referências/);
  // apagado, não volta nem pelo @ nem pelo link
  referencias.remover(base, p.id, 'r2');
  briefing.registrarRespostas(base, b.id, { admira: '@outra\nhttps://www.instagram.com/outra/' });
  assert.deepEqual(referencias.doBriefing(base, p.id), []);
});

test('8.2 AC6: mandar anota "enviada para João em 30/09" no histórico, uma vez por minuto', () => {
  const { base, p } = comProjeto();
  designers.criar(base, { nome: 'João Pedro', contato: '74988881111', em: '2026-09-01' });
  projetos.atribuir(base, p.id, 'd1', 'ds1', { em: '2026-09-30T09:00' });
  const hist = () => p.demandas[0].historico.map((x) => [x.texto, x.em]);
  const antes = hist().length;

  delegacao.paraODesigner(base, p.id, 'd1');
  assert.equal(hist().length, antes, 'só ver o texto não anota');

  const m = delegacao.mandar(base, p.id, 'd1', { em: '2026-09-30T21:40' });
  assert.match(m.texto, /Uma demanda para você/);
  assert.equal(m.anotado, true);
  assert.deepEqual(hist().at(-1), ['enviada para João em 30/09', '2026-09-30T21:40']);
  delegacao.mandar(base, p.id, 'd1', { em: '2026-09-30T21:40' });
  assert.equal(hist().length, antes + 1, 'dois cliques no mesmo minuto: uma linha');
  delegacao.mandar(base, p.id, 'd1', { em: '2026-09-30T21:41' });
  assert.equal(hist().length, antes + 2, 'no minuto seguinte é outro envio');
});

test('8.2 AC6: a CLI "projeto mandar" anota o envio com a data do tempo.js', () => {
  const dados = temp('mandar');
  const env = { ...process.env, DESIGN_DIR_DADOS: dados, DESIGN_HOJE: '2026-09-30T21:50' };
  const cli = (...args) => execFileSync(process.execPath, [CLI, ...args], { encoding: 'utf8', stdio: 'pipe', env });
  try {
    cli('cliente', 'novo', '--nome', 'Helena');
    cli('projeto', 'novo', '--cliente', 'c1', '--nome', 'Lume', '--tipo', 'identidade');
    cli('designer', 'novo', '--nome', 'Clara', '--contato', '74988881111');
    cli('projeto', 'atribuir', 'pj1', 'd1', 'ds1');
    assert.match(cli('projeto', 'mandar', 'pj1', 'd1'), /Olá, Clara!/);
    cli('projeto', 'mandar', 'pj1', 'd1');
    const hist = JSON.parse(fs.readFileSync(path.join(dados, 'base.json'), 'utf8')).projetos[0].demandas[0].historico;
    assert.deepEqual(hist.filter((x) => x.texto.startsWith('enviada')), [{ texto: 'enviada para Clara em 30/09', em: '2026-09-30T21:50' }]);
  } finally {
    fs.rmSync(dados, { recursive: true, force: true });
  }
});

test('QA A2: remover apaga só dentro de referencias/ — nem arquivo de fora, nem "..", nem a pasta irmã', () => {
  const raiz = temp('a2');
  const dir = path.join(raiz, 'dados');
  try {
    fs.mkdirSync(path.join(dir, 'referencias'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'referencias-x'), { recursive: true });
    const dentro = path.join(dir, 'referencias', 'pj1-r1.png');
    const alheios = [path.join(raiz, 'fora.png'), path.join(dir, 'referencias', '..', 'base.png'), path.join(dir, 'referencias-x', 'pj1-r2.png'), path.join(dir, 'referencias')];
    for (const f of [dentro, ...alheios.slice(0, 3)]) fs.writeFileSync(f, 'x');
    const { base, p } = comProjeto();
    p.referencias = [dentro, ...alheios].map((arquivo, i) => ({ id: `r${i + 1}`, tipo: 'imagem', arquivo, nome: 'x.png', aproveitar: '', origem: 'eu', print: null, criadoEm: '2026-09-30T10:00' }));
    for (const r of [...p.referencias]) referencias.remover(base, p.id, r.id, { dir });
    assert.ok(!fs.existsSync(dentro), 'o da pasta sai');
    for (const f of alheios) assert.ok(fs.existsSync(f), `ficou: ${f}`);
    assert.equal(referencias.naPasta(dir, path.join(dir, 'referencias', 'a.png')), true);
    assert.equal(referencias.naPasta(dir, null), false);
  } finally {
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

test('QA A3: o @perfil vai até 30 caracteres, o de 31 é recusado', () => {
  const trinta = 'a'.repeat(30);
  assert.deepEqual(referencias.linksDaResposta(`@${trinta}`).map((x) => x.url), [`https://instagram.com/${trinta}`]);
  assert.deepEqual(referencias.linksDaResposta(`@${trinta}b`), []);
});

test('QA A4: abrir a imagem da referência só dentro de referencias/ (main.js confere antes do openPath)', () => {
  const main = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'main.js'), 'utf8');
  const canal = main.slice(main.indexOf('  projetoReferenciaAbrir:'), main.indexOf('  projetoMandarDesigner:'));
  assert.match(canal, /if \(!referencias\.naPasta\(store\.diretorioDados\(\), ref\.arquivo\)\) throw[\s\S]*shell\.openPath\(ref\.arquivo\)/);
});

test('QA A5: no Instagram a query e o @ do caminho saem da chave; nos outros sites a query fica', () => {
  const k = referencias.chaveDaUrl;
  assert.equal(k('https://www.instagram.com/loja/?igsh=MWx3dGh'), k('https://instagram.com/loja'));
  assert.equal(k('https://instagram.com/@Loja'), k('https://instagram.com/loja'));
  assert.notEqual(k('https://blog.example/?p=12'), k('https://blog.example/?p=13'));
  const { base, p, b } = comBriefingRespondido();
  referencias.adicionarLink(base, p.id, { url: 'https://www.instagram.com/loja?igsh=abc' });
  briefing.registrarRespostas(base, b.id, { admira: '@loja\nhttps://instagram.com/@loja/' });
  assert.deepEqual(referencias.doBriefing(base, p.id), []);
});

test('QA A6: print que falhou não volta aos pendentes até pedirem de novo; projeto sumido não lança', async () => {
  const { base, p } = comProjeto();
  const dir = temp('a6');
  const png = path.join(dir, 'motor.png');
  try {
    fs.writeFileSync(png, PNG);
    const ref = referencias.adicionarLink(base, p.id, { url: 'https://fora.example' });
    const args = { lerBase: () => base, gravar: async (fn) => fn(base), projetoId: p.id, refId: ref.id, dir };
    assert.deepEqual(referencias.semPrint(base), [{ projetoId: p.id, refId: ref.id }]);
    await referencias.tirarPrint({ ...args, obterPrint: async () => ({ pagina: null, falhas: [{ erro: 'caiu' }] }), em: '2026-09-30T10:00' });
    assert.deepEqual(ref.printFalhou, { em: '2026-09-30T10:00', motivo: 'caiu' });
    assert.deepEqual(referencias.semPrint(base), [], 'não insiste');
    // quem pede de novo (refazer) consegue, e a marca sai
    const r = await referencias.tirarPrint({ ...args, refazer: true, obterPrint: async (pedido) => (assert.equal(pedido.refazer, true), { pagina: png }) });
    assert.equal(r.ok, true);
    assert.equal('printFalhou' in ref, false);
    // o projeto apagado no meio: resposta, não rejeição
    const sumiu = await referencias.tirarPrint({ ...args, projetoId: 'pj99', obterPrint: async () => ({ pagina: png }) });
    assert.equal(sumiu.ok, false);
    const noMeio = await referencias.tirarPrint({ ...args, obterPrint: async () => { base.projetos = []; return { pagina: png }; }, gravar: async (fn) => fn(base) });
    assert.equal(noMeio.ok, false);
    // e o laço do main.js pega o que escapar
    const main = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'main.js'), 'utf8');
    assert.match(main.slice(main.indexOf('async function printsPendentes'), main.indexOf('/** Um retrato de cada vez')), /try \{[\s\S]*\} catch \(erro\)/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('QA A7: depois de "Mandar para o designer" a gaveta da demanda se redesenha', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'render', 'app.js'), 'utf8');
  const trecho = app.slice(app.indexOf("if (mandar) mandar.addEventListener('click'"), app.indexOf("const aprovar = h('button'"));
  assert.match(trecho, /chamar\('projetoMandarDesigner'[\s\S]*\.then\(\(m\) => m && abrirDemanda\(projetoId, demandaId\)\)/);
});
