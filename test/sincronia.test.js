'use strict';

const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'design-sync-'));
process.on('exit', () => fs.rmSync(TMP, { recursive: true, force: true }));
const MAQ = {
  mac: { dados: path.join(TMP, 'mac', 'dados'), site: path.join(TMP, 'mac', 'site') },
  pc: { dados: path.join(TMP, 'pc', 'design-local-first'), site: path.join(TMP, 'pc', 'design-local-first', 'site') },
};
for (const m of Object.values(MAQ)) fs.mkdirSync(m.site, { recursive: true });
const em = (nome) => { process.env.DESIGN_DIR_DADOS = MAQ[nome].dados; fs.mkdirSync(MAQ[nome].dados, { recursive: true }); return MAQ[nome]; };

const store = require('../src/core/store/base');
const sincronia = require('../src/core/sincronia');

function r2Falso() {
  const objetos = new Map();
  const bytes = async (c) => (c == null ? Buffer.alloc(0) : c instanceof ReadableStream ? Buffer.from(await new Response(c).arrayBuffer()) : Buffer.from(c));
  return {
    objetos,
    async put(k, c, o = {}) { objetos.set(k, { b: await bytes(c), httpMetadata: o.httpMetadata || {}, customMetadata: o.customMetadata || {} }); },
    async get(k) { const o = objetos.get(k); return o ? { body: o.b, httpMetadata: o.httpMetadata, customMetadata: o.customMetadata, size: o.b.length, httpEtag: '"x"' } : null; },
    async delete(k) { objetos.delete(k); },
    async list({ prefix = '' } = {}) { return { objects: [...objetos].filter(([k]) => k.startsWith(prefix)).map(([key, o]) => ({ key, size: o.b.length, customMetadata: o.customMetadata })), truncated: false }; },
  };
}
function d1Falso() {
  const db = new DatabaseSync(':memory:');
  db.exec(fs.readFileSync(path.join(__dirname, '..', 'worker', 'esquema', '001-registros.sql'), 'utf8'));
  const preparar = (sql) => ({
    _args: [],
    bind(...a) { return { ...this, _args: a }; },
    async all() { return { results: db.prepare(sql).all(...this._args) }; },
    async run() { db.prepare(sql).run(...this._args); return {}; },
  });
  return { db, prepare: preparar, async batch(lista) { for (const p of lista) await p.run(); return []; } };
}
const TOKEN_CHAVE = 'k'.repeat(43);
const env = { PROPOSTAS: { async get() { return null; }, async put() {}, async delete() {} }, ARQUIVOS: r2Falso(), DADOS: d1Falso(), SYNC_TOKEN: sincronia.tokenDeAcesso(TOKEN_CHAVE) };
let worker;
global.fetch = async (url, init = {}) => worker.fetch(new Request(url, { ...init, duplex: 'half' }), env, { waitUntil() {} });

const SITE = (nome) => ({ site: MAQ[nome].site });
const ciclo = (nome, t) => { em(nome); return sincronia.sincronizar({ ...SITE(nome), agora: () => t }); };

before(async () => {
  worker = (await import('../worker/index.mjs')).default;
  const mac = em('mac');
  fs.mkdirSync(path.join(mac.dados, 'documentos'), { recursive: true });
  fs.mkdirSync(path.join(mac.dados, 'contratos'), { recursive: true });
  const doc = path.join(mac.dados, 'documentos', 'entrega-campanha.html');
  fs.writeFileSync(doc, '<h1>Entrega da Helena</h1>');
  fs.writeFileSync(path.join(mac.dados, 'contratos', 'Contrato-2026-002-Helena.html'), 'contrato v1');
  fs.mkdirSync(path.join(mac.site, 'img', 'portfolio'), { recursive: true });
  fs.writeFileSync(path.join(mac.site, 'img', 'portfolio', 'dr-exemplo.jpg'), 'jpeg do portfolio');
  fs.writeFileSync(path.join(mac.dados, 'google.json'), JSON.stringify({ clientId: 'id-oauth', clientSecret: 'segredo-oauth', refreshToken: 'token-do-mac' }));
  const base = store.carregar();
  base.propostas = [{ id: 'p1', numero: '2026-002', cliente: 'Helena Exemplo', total: 1200 }];
  base.projetos = [{ id: 'j1', nome: 'Temporada', documentos: [{ arquivo: doc, tipo: 'entrega' }] }];
  base.config = { driveRaizId: 'drive-1' };
  base.motor = { binario: '/Applications/Open Design.app/daemon-cli.mjs' };
  store.salvar(base);
  sincronia.configurar({ chave: TOKEN_CHAVE, servidor: 'https://propostas.teste' });
});

test('o Mac sobe tudo, e o servidor não lê nada da base nem dos documentos', async () => {
  const r = await ciclo('mac', 1000);
  assert.ok(r.subiram >= 4 && r.enviados === 2 && r.imagensEnviadas === 1, JSON.stringify(r));
  const noD1 = env.DADOS.db.prepare('SELECT chave, dados FROM registros').all().map((x) => x.chave + x.dados).join(' ');
  const selados = [...env.ARQUIVOS.objetos].filter(([k]) => k.startsWith('dados/')).map(([k, o]) => k + o.b.toString('latin1')).join(' ');
  for (const legivel of ['Helena', '2026-002', 'propostas', 'Entrega', 'contrato v1', 'segredo-oauth', 'drive-1']) {
    assert.ok(!noD1.includes(legivel) && !selados.includes(legivel), `o servidor leu "${legivel}"`);
  }
});

test('o PC recebe tudo, com os caminhos DELE; o motor e o token do Google do Mac não vêm', async () => {
  const pc = em('pc');
  sincronia.configurar({ chave: TOKEN_CHAVE, servidor: 'https://propostas.teste' });
  const r = await ciclo('pc', 2000);
  assert.ok(r.desceram >= 4 && r.baixados === 2 && r.imagensBaixadas === 1, JSON.stringify(r));
  const base = store.carregar();
  assert.equal(base.propostas[0].cliente, 'Helena Exemplo');
  const arquivo = base.projetos[0].documentos[0].arquivo;
  assert.equal(arquivo, path.join(pc.dados, 'documentos', 'entrega-campanha.html'), 'caminho do PC, não do Mac');
  assert.equal(fs.readFileSync(arquivo, 'utf8'), '<h1>Entrega da Helena</h1>');
  assert.equal(base.motor, undefined, 'o OpenDesign é de cada máquina');
  assert.equal(fs.readFileSync(path.join(pc.site, 'img', 'portfolio', 'dr-exemplo.jpg'), 'utf8'), 'jpeg do portfolio');
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(pc.dados, 'google-cliente.json'), 'utf8')), { clientId: 'id-oauth', clientSecret: 'segredo-oauth' });
  assert.ok(!fs.existsSync(path.join(pc.dados, 'google.json')), 'o login do Google é de cada computador');
});

test('a imagem que o PC subiu aparece no endereço público do site, sem deploy', async () => {
  const pc = em('pc');
  fs.mkdirSync(path.join(pc.site, 'apresentacao'), { recursive: true });
  fs.writeFileSync(path.join(pc.site, 'apresentacao', 'deck-capa.jpg'), 'capa feita no pc');
  await ciclo('pc', 3000);
  const r = await worker.fetch(new Request('https://propostas.teste/apresentacao/deck-capa.jpg'), env, { waitUntil() {} });
  assert.equal(r.status, 200);
  assert.equal(await r.text(), 'capa feita no pc');
  assert.equal(r.headers.get('content-type'), 'image/jpeg');
  await ciclo('mac', 3001);
  assert.equal(fs.readFileSync(path.join(MAQ.mac.site, 'apresentacao', 'deck-capa.jpg'), 'utf8'), 'capa feita no pc');
});

test('coisas diferentes nos dois ficam as duas; o mesmo registro fica com o mais recente', async () => {
  em('pc');
  let b = store.carregar();
  b.config.driveRaizId = 'drive-do-pc';
  store.salvar(b);
  await ciclo('pc', 4000);
  em('mac');
  b = store.carregar();
  b.propostas[0].total = 1500;
  store.salvar(b);
  await ciclo('mac', 4001);
  assert.equal(store.carregar().config.driveRaizId, 'drive-do-pc');
  await ciclo('pc', 4002);
  assert.equal(store.carregar().propostas[0].total, 1500);
});

test('contrato refeito com o MESMO nome chega, e não volta à versão velha nos ciclos seguintes', async () => {
  const contrato = (m) => path.join(MAQ[m].dados, 'contratos', 'Contrato-2026-002-Helena.html');
  em('mac');
  fs.writeFileSync(contrato('mac'), 'contrato v2');
  await ciclo('mac', 5000);
  for (let i = 1; i <= 3; i++) await ciclo('pc', 5000 + i);
  assert.equal(fs.readFileSync(contrato('pc'), 'utf8'), 'contrato v2');
  await ciclo('mac', 5010);
  assert.equal(fs.readFileSync(contrato('mac'), 'utf8'), 'contrato v2');
  assert.equal([...env.ARQUIVOS.objetos.keys()].filter((k) => k.startsWith('dados/')).length, 2, 'a versão velha saiu do servidor');
});

test('imagem apagada no PC some do site e do Mac', async () => {
  fs.rmSync(path.join(MAQ.pc.site, 'apresentacao', 'deck-capa.jpg'));
  await ciclo('pc', 6000);
  assert.ok(!env.ARQUIVOS.objetos.has('site/apresentacao/deck-capa.jpg'));
  await ciclo('mac', 6001);
  assert.ok(!fs.existsSync(path.join(MAQ.mac.site, 'apresentacao', 'deck-capa.jpg')));
  assert.ok(fs.existsSync(path.join(MAQ.mac.site, 'img', 'portfolio', 'dr-exemplo.jpg')), 'o resto fica');
});

test('o passo que grava a base roda na fila de gravação da tela', async () => {
  let naFila = 0;
  em('mac');
  await sincronia.sincronizar({ ...SITE('mac'), agora: () => 7000, emFila: async (fn) => { naFila++; return fn(); } });
  assert.equal(naFila, 1);
});

const crypto = require('node:crypto');
function registroDaVersaoAntiga(chave, dados, em) {
  const derivar = (uso) => Buffer.from(crypto.hkdfSync('sha256', Buffer.from(TOKEN_CHAVE, 'utf8'), Buffer.from('design-sync'), Buffer.from(uso), 32));
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', derivar('cripto'), iv);
  const corpo = Buffer.concat([c.update(Buffer.from(JSON.stringify({ c: chave, v: dados }))), c.final()]);
  return { chave: crypto.createHmac('sha256', derivar('nomes')).update(chave).digest('hex').slice(0, 40), dados: Buffer.concat([iv, c.getAuthTag(), corpo]).toString('base64'), em, apagado: false };
}

test('8.1 AC6: vitrine, landing, blocos e motor vindos de um PC antigo não voltam à base; o site do portfólio sincroniza', async () => {
  const antigos = [
    registroDaVersaoAntiga('vitrine/feira', { id: 'feira', nome: 'Feira', url: 'https://feiraexemplo.example/' }, 8000),
    registroDaVersaoAntiga('landings/lp1', { id: 'lp1', nome: 'teste-12' }, 8000),
    registroDaVersaoAntiga('blocos/b1', { id: 'b1', nome: 'Hero' }, 8000),
    registroDaVersaoAntiga('@motor', { binario: '/x' }, 8000),
    registroDaVersaoAntiga('@sites', [], 8000),
  ];
  const r = await worker.fetch(new Request('https://propostas.teste/api/sync/enviar', { method: 'POST', headers: { authorization: `Bearer ${env.SYNC_TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify({ registros: antigos }) }), env, { waitUntil() {} });
  assert.equal(r.status, 200);

  // O Mac (versão nova) pôs um site no portfólio.
  em('mac');
  const b = store.carregar();
  b.portfolio = [...(b.portfolio || []), { id: 'marcaazul-links', tipo: 'site', nome: 'Marca Azul', url: 'https://www.marcaazul.example/links/', imagens: ['img/portfolio/marcaazul-links.png'], texto: [], links: [], ativo: true }];
  store.salvar(b);
  const doMac = await ciclo('mac', 8001);
  assert.ok(!doMac.erro, 'o sync não quebra');
  const mac = store.carregar();
  for (const k of ['vitrine', 'landings', 'blocos', 'sites']) assert.equal(mac[k], undefined, `${k} não voltou ao Mac`);
  assert.notDeepEqual(mac.motor, { binario: '/x' });

  await ciclo('pc', 8002);
  const pc = store.carregar();
  assert.deepEqual(pc.portfolio.find((x) => x.id === 'marcaazul-links').url, 'https://www.marcaazul.example/links/', 'o item migrado chega ao PC');
  for (const k of ['vitrine', 'landings', 'blocos', 'motor', 'sites']) assert.equal(pc[k], undefined, `${k} não chegou ao PC`);
});

test('8.1 AC6: uma base que ainda tem as listas do Studio não as manda ao servidor, e aplicar direto também recusa', () => {
  const regs = sincronia.decompor({ portfolio: [{ id: 'a', tipo: 'site' }], vitrine: [{ id: 'v' }], landings: [], blocos: [{ id: 'b' }], estante: [{ id: 'e' }], motor: { x: 1 } });
  assert.deepEqual(Object.keys(regs).filter((k) => !k.startsWith('#')), ['portfolio/a']);
  const base = {};
  sincronia.aplicar(base, 'vitrine/v', { id: 'v' }, false);
  sincronia.aplicar(base, '@motor', { x: 1 }, false);
  assert.deepEqual(base, {});
});

test('8.2 AC8: a referência chega ao PC com o caminho DELE, e o print e a imagem chegam pela pasta referencias/', async () => {
  const mac = em('mac');
  fs.mkdirSync(path.join(mac.dados, 'referencias'), { recursive: true });
  const print = path.join(mac.dados, 'referencias', 'j1-r1.png');
  const imagem = path.join(mac.dados, 'referencias', 'j1-r2.jpg');
  fs.writeFileSync(print, 'png do print');
  fs.writeFileSync(imagem, 'jpg do moodboard');
  const b = store.carregar();
  b.projetos[0].referencias = [
    { id: 'r1', tipo: 'link', url: 'https://feiraexemplo.example/', aproveitar: 'o topo com vídeo', origem: 'eu', print, criadoEm: '2026-09-30T10:00' },
    { id: 'r2', tipo: 'imagem', arquivo: imagem, nome: 'moodboard.jpg', aproveitar: 'a paleta', origem: 'eu', print: null, criadoEm: '2026-09-30T10:01' },
  ];
  store.salvar(b);
  const subiu = await ciclo('mac', 9000);
  assert.equal(subiu.enviados, 2, JSON.stringify(subiu));
  const selados = [...env.ARQUIVOS.objetos].filter(([k]) => k.startsWith('dados/')).map(([, o]) => o.b.toString('latin1')).join(' ');
  assert.ok(!selados.includes('moodboard') && !selados.includes('referencias'), 'o servidor não lê nome nem conteúdo');

  const pc = em('pc');
  const desceu = await ciclo('pc', 9001);
  assert.equal(desceu.baixados, 2, JSON.stringify(desceu));
  const [r1, r2] = store.carregar().projetos[0].referencias;
  assert.equal(r1.print, path.join(pc.dados, 'referencias', 'j1-r1.png'), 'caminho do PC, não do Mac');
  assert.equal(r2.arquivo, path.join(pc.dados, 'referencias', 'j1-r2.jpg'));
  assert.equal(fs.readFileSync(r1.print, 'utf8'), 'png do print');
  assert.equal(fs.readFileSync(r2.arquivo, 'utf8'), 'jpg do moodboard');
  assert.equal(r1.aproveitar, 'o topo com vídeo');
});

test('QA A1 da 8.2: o PC na versão antiga não conhece referencias/; atualizado, baixa o que ficou para trás — e só isso', async () => {
  const mac = em('mac');
  fs.writeFileSync(path.join(mac.dados, 'referencias', 'j1-r9.png'), 'print novo do mac');
  await ciclo('mac', 10000);

  const pc = em('pc');
  const i = sincronia.PASTAS.indexOf('referencias');
  sincronia.PASTAS.splice(i, 1);
  let antigo;
  try {
    antigo = await ciclo('pc', 10001);
  } finally {
    sincronia.PASTAS.splice(i, 0, 'referencias');
  }
  assert.equal(antigo.baixados, 0);
  assert.ok(!fs.existsSync(path.join(pc.dados, 'referencias', 'j1-r9.png')));

  const atualizado = await ciclo('pc', 10002);
  assert.equal(atualizado.baixados, 1, JSON.stringify(atualizado));
  assert.equal(fs.readFileSync(path.join(pc.dados, 'referencias', 'j1-r9.png'), 'utf8'), 'print novo do mac');
  assert.equal((await ciclo('pc', 10003)).baixados, 0, 'o esquecimento é uma vez só');
  assert.equal((await ciclo('mac', 10004)).baixados, 0, 'no Mac, que já conhecia a pasta, nada desce à toa');
});

test('QA A1 da 8.2: estado gravado antes do conserto (sem a lista de pastas) não baixa de novo nem põe versão velha por cima', async () => {
  const contrato = (m) => path.join(MAQ[m].dados, 'contratos', 'Contrato-2026-002-Helena.html');
  em('mac');
  fs.writeFileSync(contrato('mac'), 'contrato v3');
  await ciclo('mac', 11000);
  const pc = em('pc');
  await ciclo('pc', 11001);
  fs.writeFileSync(contrato('pc'), 'contrato do pc');
  await ciclo('pc', 11002);

  const estado = JSON.parse(fs.readFileSync(sincronia.caminhoEstado(), 'utf8'));
  const vistosAntes = [...estado.dados.vistos].sort();
  delete estado.dados.pastas;
  fs.writeFileSync(sincronia.caminhoEstado(), JSON.stringify(estado));
  const r = await ciclo('pc', 11003);
  assert.equal(r.baixados, 0, JSON.stringify(r));
  assert.equal(fs.readFileSync(contrato('pc'), 'utf8'), 'contrato do pc', 'a v3 esquecida não volta por cima do arquivo que o PC tem');
  const depois = JSON.parse(fs.readFileSync(sincronia.caminhoEstado(), 'utf8')).dados;
  assert.deepEqual(depois.pastas, sincronia.PASTAS);
  assert.deepEqual([...depois.vistos].sort(), vistosAntes, 'o que está no disco continua lembrado');
  assert.equal(fs.readFileSync(path.join(pc.dados, 'referencias', 'j1-r9.png'), 'utf8'), 'print novo do mac');
});

// o app não importa mais logo: aqui os arquivos são gravados como a versão antiga os deixava
const svgDe = (cor) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="5" height="5" fill="${cor}"/><circle cx="7" cy="7" r="2"/></svg>`;
const daLogo = (dir, id, ext) => path.join(dir, 'logos', `${id}.${ext}`);
function guardarLogo(dir, cor, nome, instante) {
  const id = `logo-${require('node:crypto').createHash('sha256').update(cor).digest('hex').slice(0, 10)}`;
  fs.mkdirSync(path.join(dir, 'logos'), { recursive: true });
  fs.writeFileSync(daLogo(dir, id, 'svg'), svgDe(cor));
  fs.writeFileSync(daLogo(dir, id, 'json'), JSON.stringify({ id, nome, instante, avisos: [] }));
  return { id };
}
const logosEm = (dir) => (fs.existsSync(path.join(dir, 'logos')) ? fs.readdirSync(path.join(dir, 'logos')).filter((f) => !f.startsWith('.')).sort() : []);

test('9.1 (A1 da 8.2 para logos/): o PC na versão antiga não conhece logos/; atualizado, baixa a logo que ficou para trás', async () => {
  const mac = em('mac');
  const l = guardarLogo(mac.dados, '#e4572e', 'marca-velha', 1);
  await ciclo('mac', 12000);

  const pc = em('pc');
  const i = sincronia.PASTAS.indexOf('logos');
  assert.ok(i >= 0, 'logos/ viaja');
  sincronia.PASTAS.splice(i, 1);
  let antigo;
  try {
    antigo = await ciclo('pc', 12001);
  } finally {
    sincronia.PASTAS.splice(i, 0, 'logos');
  }
  assert.equal(antigo.baixados, 0);
  assert.deepEqual(logosEm(pc.dados), []);

  const atualizado = await ciclo('pc', 12002);
  assert.equal(atualizado.baixados, 2, JSON.stringify(atualizado)); // o SVG e o registro
  assert.deepEqual(logosEm(pc.dados), [`${l.id}.json`, `${l.id}.svg`]);
  assert.equal((await ciclo('pc', 12003)).baixados, 0, 'o esquecimento é uma vez só');
});

test('9.1: logo importada num computador aparece no outro, nos dois sentidos — só SVG e registro', async () => {
  const mac = em('mac');
  const doMac = guardarLogo(mac.dados, '#17bebb', 'do-mac', 10);
  fs.writeFileSync(path.join(mac.dados, 'logos', `.${doMac.id}.svg.123.tmp`), 'meio arquivo');
  await ciclo('mac', 13000);
  const pc = em('pc');
  await ciclo('pc', 13001);
  for (const ext of ['svg', 'json']) assert.equal(fs.readFileSync(daLogo(pc.dados, doMac.id, ext), 'utf8'), fs.readFileSync(daLogo(mac.dados, doMac.id, ext), 'utf8'));
  assert.ok(!fs.readdirSync(path.join(pc.dados, 'logos')).some((f) => f.startsWith('.')), 'o temporário não viaja');

  // a volta: o PC importa, o Mac recebe; e a lista dos dois fica igual
  const doPc = guardarLogo(pc.dados, '#f2c230', 'do-pc', 20);
  await ciclo('pc', 13002);
  await ciclo('mac', 13003);
  assert.ok(logosEm(mac.dados).includes(`${doPc.id}.svg`), 'a que veio do PC está no Mac');
  assert.deepEqual(logosEm(mac.dados), logosEm(pc.dados));
  const arquivos = logosEm(pc.dados);
  assert.ok(arquivos.every((f) => /^logo-[0-9a-f]{10}\.(svg|json)$/.test(f)), arquivos.join(' '));
  // o servidor não lê a logo
  const selados = [...env.ARQUIVOS.objetos].filter(([k]) => k.startsWith('dados/')).map(([, o]) => o.b.toString('latin1')).join(' ');
  assert.ok(!selados.includes('do-pc') && !selados.includes('<svg'), 'o servidor não lê nome nem SVG');
});

test('o app não anima mais logo, e as que já existiam ficam: abrir, salvar e sincronizar não apagam em nenhum dos dois', async () => {
  const mac = em('mac');
  guardarLogo(mac.dados, '#5b2a86', 'antiga', 30);
  await ciclo('mac', 13500);
  const pc = em('pc');
  await ciclo('pc', 13501);
  const antes = logosEm(mac.dados).map((f) => [f, fs.readFileSync(path.join(mac.dados, 'logos', f), 'utf8')]);
  assert.ok(antes.length >= 2);

  // edita dos dois lados e sincroniza de novo
  em('mac');
  const base = store.carregar();
  clientesMod.criar(base, { nome: 'Cliente Exemplo', em: '2026-10-01' });
  store.salvar(base);
  await ciclo('mac', 13502);
  em('pc');
  await ciclo('pc', 13503);
  store.salvar(store.carregar());
  await ciclo('pc', 13504);
  em('mac');
  await ciclo('mac', 13505);
  for (const m of [mac, pc]) assert.deepEqual(logosEm(m.dados).map((f) => [f, fs.readFileSync(path.join(m.dados, 'logos', f), 'utf8')]), antes);
});

const briefingMod = require('../src/core/briefing');
const projetosMod = require('../src/core/projetos');
const clientesMod = require('../src/core/clientes');

function briefingNovo(id) {
  const perguntas = JSON.parse(JSON.stringify(briefingMod.ROTEIROS['identidade-visual'].perguntas));
  return { id, servico: 'identidade-visual', servicoNome: 'Identidade visual', propostaNumero: `2026-${id}`, cliente: { nome: 'Fictícia' }, perguntas, respostas: null };
}
const noBriefing = (id) => store.carregar().briefings.find((b) => b.id === id);

test('10.2 QA L-1: o PC que abre a versão nova com a base velha não atropela o "desligar" e a resposta do Mac', async () => {
  const acoes = require('../src/core/acoes');
  em('mac');
  let base = store.carregar();
  base.briefings = [...(base.briefings || []), briefingNovo('b61')];
  base.projetos.push({ id: 'j61', nome: 'Da venda b61', propostaNumero: '2026-b61' });
  // a proposta de mentira do começo do arquivo ganha cliente: `abrirBase` daria a ela um de verdade
  for (const p of base.propostas) p.clienteId = p.clienteId || 'c-teste';
  store.salvar(base);
  await ciclo('mac', 30000);
  em('pc');
  await ciclo('pc', 30001);
  assert.equal('projetoId' in noBriefing('b61'), false, 'o PC tem a base velha');

  // o Mac abre a versão nova (liga), depois desliga à mão e registra a resposta; sobe
  em('mac');
  base = acoes.abrirBase(store);
  assert.equal(base.briefings.find((b) => b.id === 'b61').projetoId, 'j61');
  Object.assign(base.briefings.find((b) => b.id === 'b61'), { projetoId: null, respostas: { marca: 'Fictícia' }, respondidoEm: '2026-10-01T09:00' });
  store.salvar(base);
  await ciclo('mac', 30002);

  // o PC abre a versão nova com a base de antes: a migração liga o b61 lá, e só depois sincroniza
  em('pc');
  assert.equal(acoes.abrirBase(store).briefings.find((b) => b.id === 'b61').projetoId, 'j61');
  await ciclo('pc', 30003);
  assert.equal(noBriefing('b61').projetoId, null, 'o PC recebe o "desligar" do Mac');
  assert.equal(noBriefing('b61').respondidoEm, '2026-10-01T09:00', 'e a resposta');

  em('mac');
  await ciclo('mac', 30004);
  assert.equal(noBriefing('b61').projetoId, null, 'o Mac não ganha o vínculo de volta');
  assert.deepEqual(noBriefing('b61').respostas, { marca: 'Fictícia' }, 'nem perde a resposta');
});

const comBase = (nome, fn) => { em(nome); const base = store.carregar(); const r = fn(base); store.salvar(base); return r; };
/** Projeto de site fictício criado no Mac e já nos dois computadores. */
async function projetoNosDois(nome, t) {
  const pj = comBase('mac', (base) => {
    const c = clientesMod.criar(base, { nome: `Cliente ${nome}`, empresa: 'Casa Iaiá', em: '2026-10-01' });
    return projetosMod.criar(base, { clienteId: c.id, nome, tipo: 'site', em: '2026-10-01T09:00' }).id;
  });
  await ciclo('mac', t);
  await ciclo('pc', t + 1);
  return pj;
}
const projetoEm = (maq, pj) => { em(maq); return store.carregar().projetos.find((p) => p.id === pj); };
const quietos = async (t) => {
  const r = [await ciclo('mac', t), await ciclo('pc', t + 1), await ciclo('mac', t + 2)];
  assert.deepEqual(r.map((x) => [x.subiram, x.desceram]), [[0, 0], [0, 0], [0, 0]], JSON.stringify(r));
};

// ── a fusão normal ───────────────────────────────────────────────────────────

test('projeto editado num computador só chega inteiro ao outro: tarefa nova, movida, apagada e campo que o app não conhece', async () => {
  const pj = await projetoNosDois('Site — um lado', 60000);
  const antes = projetoEm('mac', pj).demandas.length;
  comBase('mac', (base) => {
    projetosMod.adicionar(base, pj, { titulo: 'Só no Mac' });
    projetosMod.mover(base, pj, 'd2', 'fazendo');
    projetosMod.apagarDemanda(base, pj, 'd3');
    const p = base.projetos.find((x) => x.id === pj);
    p.campoDeOutraVersao = { a: [1, { b: 2 }] };
    p.demandas[0].campoDeOutraVersao = 'fica';
  });
  await ciclo('mac', 60002);
  await ciclo('pc', 60003);
  const noPc = projetoEm('pc', pj);
  assert.deepEqual(noPc, projetoEm('mac', pj), 'os dois iguais');
  assert.equal(noPc.demandas.length, antes);
  assert.deepEqual([noPc.demandas.some((d) => d.id === 'd3'), noPc.demandas.find((d) => d.id === 'd2').etapa, noPc.demandas.at(-1).titulo], [false, 'fazendo', 'Só no Mac']);
  assert.deepEqual([noPc.campoDeOutraVersao, noPc.demandas[0].campoDeOutraVersao], [{ a: [1, { b: 2 }] }, 'fica']);
  await quietos(60004);
});

test('o mesmo projeto mexido nos dois: vale a cópia inteira do último que subiu, e os dois ficam iguais', async () => {
  const pj = await projetoNosDois('Site — dois lados', 61000);
  comBase('mac', (base) => projetosMod.adicionar(base, pj, { titulo: 'Tarefa do Mac' }));
  comBase('pc', (base) => {
    projetosMod.adicionar(base, pj, { titulo: 'Tarefa do PC' });
    projetosMod.editar(base, pj, { observacao: 'anotado no PC' });
  });
  await ciclo('mac', 61002);
  await ciclo('pc', 61003);
  await ciclo('mac', 61004);
  const noMac = projetoEm('mac', pj);
  assert.deepEqual(noMac, projetoEm('pc', pj));
  assert.deepEqual([noMac.demandas.some((d) => d.titulo === 'Tarefa do Mac'), noMac.demandas.at(-1).titulo, noMac.observacao], [false, 'Tarefa do PC', 'anotado no PC']);
  await quietos(61005);
});

test('projeto apagado num computador some do outro; briefing apagado também', async () => {
  const pj = await projetoNosDois('Site — apagado', 62000);
  comBase('mac', (base) => { base.briefings = [...(base.briefings || []), briefingNovo('b62')]; });
  await ciclo('mac', 62002);
  await ciclo('pc', 62003);
  assert.equal(noBriefing('b62').id, 'b62');
  comBase('pc', (base) => {
    base.projetos = base.projetos.filter((p) => p.id !== pj);
    base.briefings = base.briefings.filter((b) => b.id !== 'b62');
  });
  await ciclo('pc', 62004);
  await ciclo('mac', 62005);
  assert.equal(projetoEm('mac', pj), undefined);
  assert.equal(noBriefing('b62'), undefined);
});

test('a fusão devolve o que veio, sem pedir para subir de volta, quando não há nada de antes a guardar', () => {
  const base = { projetos: [{ id: 'j1', nome: 'velho', demandas: [{ id: 'd1', titulo: 'a' }] }], briefings: [{ id: 'b1', respostas: null }] };
  const vindo = { id: 'j1', nome: 'novo', demandas: [{ id: 'd1', titulo: 'b' }, { id: 'd2', titulo: 'c' }], extra: { x: 1 } };
  assert.equal(sincronia.aplicar(base, 'projetos/j1', vindo, false), false);
  assert.deepEqual(base.projetos[0], vindo);
  const bv = { id: 'b1', respostas: { marca: 'X' }, extra: 1 };
  assert.equal(sincronia.aplicar(base, 'briefings/b1', bv, false), false);
  assert.deepEqual(base.briefings[0], bv);
});

test('briefing: a cópia sem o vínculo não solta o projeto; "desligado" (null) e projeto apagado soltam', () => {
  const aplicar = (atual, vindo) => {
    const base = { briefings: [{ id: 'b1', ...atual }] };
    const subir = sincronia.aplicar(base, 'briefings/b1', { id: 'b1', ...vindo }, false);
    return [base.briefings[0].projetoId, subir];
  };
  assert.deepEqual(aplicar({ projetoId: 'j1' }, {}), ['j1', true]);
  assert.deepEqual(aplicar({ projetoId: 'j1' }, { projetoId: null }), [null, false]);
  assert.deepEqual(aplicar({ projetoId: 'j1' }, { projetoId: 'j2' }), ['j2', false]);
  assert.deepEqual(aplicar({ projetoId: 'j1' }, { projetoApagado: 'j1' }), [undefined, false]);
});

// ── dados de uma versão anterior, que tinha agentes de IA ────────────────────
// O app não os cria mais, mas uma base antiga pode trazê-los: a sincronia não os perde.

test('base antiga — análise de briefing: pronta > analisando viva > erro > fila; sem análise não apaga; refazer depois vence', () => {
  const m = (local, vindo) => {
    const base = { briefings: [{ id: 'b1', analise: local }] };
    sincronia.aplicar(base, 'briefings/b1', { id: 'b1', analise: vindo }, false);
    return base.briefings[0].analise.estado;
  };
  const VIVA = '2099-01-01T00:00';
  assert.equal(m({ estado: 'pronta', em: '2026-09-30T10:00' }, { estado: 'fila', em: '2026-09-30T11:00' }), 'pronta');
  assert.equal(m({ estado: 'analisando', em: VIVA }, { estado: 'fila', em: VIVA }), 'analisando');
  assert.equal(m({ estado: 'analisando', em: '2020-01-01T00:00' }, { estado: 'fila', em: '2026-09-30T11:55' }), 'fila', 'trava velha não segura');
  assert.equal(m({ estado: 'erro', em: '2026-09-30T11:00' }, { estado: 'fila', em: '2026-09-30T11:55' }), 'erro');
  assert.equal(m({ estado: 'erro', em: '2026-09-30T11:00' }, { estado: 'pronta', em: '2026-09-30T10:00' }), 'pronta');
  assert.equal(m({ estado: 'pronta', em: '2026-09-30T10:00' }, { estado: 'fila', em: '2026-09-30T11:00', refazer: true }), 'fila');
  assert.equal(m({ estado: 'pronta', em: '2026-09-30T11:30' }, { estado: 'fila', em: '2026-09-30T11:00', refazer: true }), 'pronta');
  assert.equal(m({ estado: 'pronta', em: '2026-09-30T10:00' }, undefined), 'pronta');
});

test('base antiga — a escolha de caminho mais nova fica, venha de onde vier', () => {
  const pronta = (escolhido) => ({ estado: 'pronta', em: '2026-09-30T10:00', maquina: 'mac', ...(escolhido ? { escolhido } : {}) });
  const m = (local, vindo) => {
    const base = { briefings: [{ id: 'b1', analise: pronta(local) }] };
    sincronia.aplicar(base, 'briefings/b1', { id: 'b1', analise: pronta(vindo) }, false);
    return base.briefings[0].analise.escolhido.caminho;
  };
  assert.equal(m({ caminho: 'A', ms: 1 }, null), 'A');
  assert.equal(m({ caminho: 'A', ms: 1 }, { caminho: 'C', ms: 2 }), 'C');
  assert.equal(m({ caminho: 'A', ms: 3 }, { caminho: 'C', ms: 2 }), 'A');
});

const TITULOS = ['Escrever o texto da home', 'Pedir ao cliente a história da doceria', 'Definir as fotos da página Sobre'];
/** Uma rodada pronta como a versão anterior gravava: o registro no projeto e as tarefas com `origem`. */
function rodadaAntiga(maq, pj, ms) {
  return comBase(maq, (base) => {
    const tarefas = TITULOS.map((titulo) => {
      const d = projetosMod.adicionar(base, pj, { titulo, em: '2026-10-07T10:00' });
      d.origem = { agente: 'rumo', via: 'direto', rodada: 'rd1', bloco: '— guia · rumo · 07/10 —\nPor quê: exemplo inventado\n— fim do guia —' };
      return { demandaId: d.id, titulo };
    });
    const p = base.projetos.find((x) => x.id === pj);
    p.rodadas = [{ id: 'rd1', agente: 'rumo', estado: 'pronta', em: '2026-10-07T10:00', ms, maquina: maq, tarefas, apagadas: [], mantidas: [] }];
    return tarefas.map((t) => t.demandaId);
  });
}
const doRumo = (maq, pj) => projetoEm(maq, pj).demandas.filter((d) => d.origem).map((d) => d.titulo);

test('base antiga — a cópia do PC que não conhece a rodada sobe depois e NÃO apaga as tarefas dela; o que o PC fez também fica', async () => {
  const pj = await projetoNosDois('Site — cópia velha', 63000);
  rodadaAntiga('mac', pj, 631);
  await ciclo('mac', 63002);
  comBase('pc', (base) => {
    projetosMod.mover(base, pj, 'd3', 'fazendo');
    projetosMod.adicionar(base, pj, { titulo: 'Tarefa criada no PC' });
  });
  await ciclo('pc', 63003);
  assert.deepEqual(doRumo('pc', pj), [], 'o PC ainda não tem as tarefas (a edição dele venceu a descida)');
  await ciclo('mac', 63004);
  const noMac = projetoEm('mac', pj);
  assert.deepEqual(doRumo('mac', pj), TITULOS);
  assert.equal(noMac.demandas.find((d) => d.id === 'd3').etapa, 'fazendo');
  assert.ok(noMac.demandas.some((d) => d.titulo === 'Tarefa criada no PC'));
  assert.equal(new Set(noMac.demandas.map((d) => d.id)).size, noMac.demandas.length, 'nenhum id repetido');
  assert.deepEqual(noMac.demandas.filter((d) => d.origem).map((d) => d.id), noMac.rodadas[0].tarefas.map((t) => t.demandaId), 'a rodada aponta para os ids de agora');
  await ciclo('pc', 63005);
  assert.deepEqual(projetoEm('pc', pj).demandas, noMac.demandas);
  await quietos(63006);
});

test('base antiga — quem conhece a rodada e apagou uma tarefa dela mantém apagado nos dois', async () => {
  const pj = await projetoNosDois('Site — apagou de propósito', 64000);
  const ids = rodadaAntiga('mac', pj, 521);
  await ciclo('mac', 64002);
  await ciclo('pc', 64003);
  assert.deepEqual(doRumo('pc', pj), TITULOS);
  comBase('pc', (base) => projetosMod.apagarDemanda(base, pj, ids[1]));
  await ciclo('pc', 64004);
  await ciclo('mac', 64005);
  assert.deepEqual(doRumo('mac', pj), [TITULOS[0], TITULOS[2]]);
});

test('base antiga — rodada desfeita: o que ficou não some quando o PC velho sobe a cópia dele, e o que saiu não volta', async () => {
  const pj = await projetoNosDois('Site — mantidas', 65000);
  const ids = rodadaAntiga('mac', pj, 541);
  await ciclo('mac', 65001);
  await ciclo('pc', 65002); // o PC tem a rodada pronta
  comBase('mac', (base) => {
    projetosMod.comentar(base, pj, ids[0], 'meu comentário importante');
    const p = base.projetos.find((x) => x.id === pj);
    Object.assign(p.rodadas[0], { estado: 'desfeita', apagadas: ids.slice(1).map((demandaId) => ({ demandaId })), mantidas: [{ demandaId: ids[0], motivo: 'você já comentou' }] });
    p.demandas = p.demandas.filter((d) => !ids.slice(1).includes(d.id));
  });
  comBase('pc', (base) => projetosMod.mover(base, pj, ids[2], 'fazendo'));
  await ciclo('mac', 65003);
  await ciclo('pc', 65004);
  await ciclo('mac', 65005);
  const noMac = projetoEm('mac', pj);
  assert.deepEqual([noMac.rodadas[0].estado, noMac.rodadas[0].apagadas.length], ['desfeita', 1]);
  assert.deepEqual(doRumo('mac', pj), [TITULOS[0], TITULOS[2]], 'a que o PC moveu fica; a que ninguém mexeu sai');
  assert.match(noMac.rodadas[0].mantidas.at(-1).motivo, /no outro computador/);
  await ciclo('pc', 65006);
  assert.deepEqual(projetoEm('pc', pj), noMac);
  await quietos(65007);
});

test('base antiga — os dois computadores com uma "rd1" diferente: ficam as duas, cada uma com o seu id e as suas tarefas', () => {
  const lado = (maquina, ms) => ({ id: 'j1', demandas: [{ id: 'd1', titulo: `do ${maquina}`, origem: { rodada: 'rd1' } }], rodadas: [{ id: 'rd1', estado: 'pronta', em: '2026-10-07T10:00', ms, maquina, tarefas: [{ demandaId: 'd1' }] }] });
  const base = { projetos: [lado('mac', 1)] };
  assert.equal(sincronia.aplicar(base, 'projetos/j1', lado('pc', 2), false), true);
  const p = base.projetos[0];
  assert.deepEqual(p.rodadas.map((r) => [r.maquina, r.id, r.tarefas[0].demandaId]), [['pc', 'rd1', 'd1'], ['mac', 'rd2', 'd2']]);
  assert.deepEqual(p.demandas.map((d) => [d.id, d.titulo, d.origem.rodada]), [['d1', 'do pc', 'rd1'], ['d2', 'do mac', 'rd2']]);
});

test('base antiga — a pauta e o dia de prospecção guardados ficam com o estado mais adiantado, sem perder registro', () => {
  const base = { segundas: [{ id: 's1', estado: 'pronta' }], cacaDias: [{ id: 'c1', leads: [{ id: 'l1', estado: 'aprovado' }, { id: 'l2', estado: 'novo' }] }] };
  assert.equal(sincronia.aplicar(base, 'segundas/s1', { id: 's1', estado: 'rodando' }, false), true);
  assert.equal(base.segundas[0].estado, 'pronta');
  assert.equal(sincronia.aplicar(base, 'cacaDias/c1', { id: 'c1', leads: [{ id: 'l1', estado: 'novo' }] }, false), true);
  assert.deepEqual(base.cacaDias[0].leads, [{ id: 'l1', estado: 'aprovado' }, { id: 'l2', estado: 'novo' }]);
});

test('base antiga completa: abrir, salvar e sincronizar não perde nada, e a chave de busca guardada fica no disco', async () => {
  const acoes = require('../src/core/acoes');
  const antiga = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'base-antiga.json'), 'utf8'));
  const mac = em('mac');
  const chave = path.join(mac.dados, 'places.json');
  fs.writeFileSync(chave, JSON.stringify({ chave: 'chave-inventada' }));
  let base = store.carregar();
  const falta = (onde) => {
    const b = store.carregar();
    for (const [k, v] of Object.entries(antiga)) {
      if (!Array.isArray(v)) { assert.deepEqual(b[k], v, `${onde}: ${k}`); continue; }
      for (const x of v) {
        const achado = (b[k] || []).find((y) => y.id === x.id);
        assert.ok(achado, `${onde}: ${k}/${x.id}`);
        for (const [c, valor] of Object.entries(x)) assert.deepEqual(achado[c], valor, `${onde}: ${k}/${x.id}.${c}`);
      }
    }
  };
  for (const [k, v] of Object.entries(antiga)) base[k] = Array.isArray(v) ? [...(base[k] || []), ...v] : v;
  // a proposta de mentira do começo do arquivo não tem cliente de verdade para a abertura ligar
  for (const p of base.propostas) p.clienteId = p.clienteId || 'c-teste';
  store.salvar(base);
  base = acoes.abrirBase(store);
  store.salvar(base);
  falta('ao abrir e salvar');
  await ciclo('mac', 70000);
  await ciclo('pc', 70001);
  em('pc');
  acoes.abrirBase(store);
  falta('no outro computador');
  comBase('pc', (b) => projetosMod.editar(b, 'pj-antigo', { observacao: 'mexido no PC' }));
  await ciclo('pc', 70002);
  await ciclo('mac', 70003);
  em('mac');
  assert.equal(store.carregar().projetos.find((p) => p.id === 'pj-antigo').observacao, 'mexido no PC');
  assert.equal(JSON.parse(fs.readFileSync(chave, 'utf8')).chave, 'chave-inventada');
});

test('um #arquivo que esta versão não conhece, já no servidor, não é apagado de lá para o outro computador', async () => {
  em('mac');
  const estado = JSON.parse(fs.readFileSync(sincronia.caminhoEstado(), 'utf8'));
  estado.hashes['#places-chave'] = 'veio-da-versao-anterior';
  fs.writeFileSync(sincronia.caminhoEstado(), JSON.stringify(estado));
  const r = await ciclo('mac', 71000);
  assert.equal(r.subiram, 0, 'nenhuma ordem de apagar');
});
