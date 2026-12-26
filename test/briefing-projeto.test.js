'use strict';

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

process.env.DESIGN_HOJE = '2026-09-30';

const store = require('../src/core/store/base');
const propostas = require('../src/core/propostas');
const clientes = require('../src/core/clientes');
const projetos = require('../src/core/projetos');
const briefing = require('../src/core/briefing');
const referencias = require('../src/core/referencias');
const apresentacao = require('../src/core/apresentacao');
const perguntas = require('../src/core/perguntas');
const funil = require('../src/core/funil');
const agenda = require('../src/core/agenda');
const sincronia = require('../src/core/sincronia');
const acoes = require('../src/core/acoes');
const { MARCA } = require('../src/core/marca');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'design-10-2-'));
after(() => fs.rmSync(TMP, { recursive: true, force: true }));
let seq = 0;
const pasta = (nome) => {
  const d = path.join(TMP, `${nome}-${++seq}`);
  fs.mkdirSync(d, { recursive: true });
  return d;
};
const CLI = path.join(__dirname, '..', 'src', 'cli', 'index.js');

function venda(base = store.baseVazia(), { cliente = 'Helena Exemplo', empresa = 'Lume' } = {}) {
  const p = propostas.criar(base, { cliente, empresa, marcados: [{ id: 'logo' }, { id: 'completa' }] });
  propostas.aprovar(base, p.numero, { escolha: { opcao: 'Identidade Completa', adicionais: [], pedidos: [], unico: 1000, mensal: 0 } });
  return { base, p };
}

const nuvemFalsa = () => {
  const pedidos = [];
  return {
    pedidos,
    exigirContaPessoal: async () => {},
    subirBriefing: async (b, { slug }) => {
      pedidos.push(b.id);
      b.publicacao = { slug, url: `https://propostas.estudio.example/b/${slug}`, publicadaEm: '2026-09-30T10:00:00', retiradaEm: null };
      return b.publicacao;
    },
    lerRespostas: async () => ({ em: '2026-09-30T12:00', respostas: { objetivo: 'vender', quem: 'mães', referencias: 'https://exemplo.example/loja — o topo' } }),
  };
};

test('AC1: briefingsDoProjeto junta os ligados direto e os antigos pela proposta; desligado (null) não entra', () => {
  const { base, p } = venda();
  const antigo = briefing.daProposta(base, p); // sem projeto ainda: campo ausente
  assert.equal('projetoId' in antigo, false);
  const pj = projetos.criar(base, { clienteId: p.clienteId, nome: 'Identidade', tipo: 'identidade', propostaNumero: null, em: '2026-09-30T09:00' });
  assert.deepEqual(briefing.briefingsDoProjeto(base, pj), []);
  const novo = briefing.doProjeto(base, pj, { roteiro: 'site' });
  assert.deepEqual(briefing.briefingsDoProjeto(base, pj).map((b) => b.id), [novo.id]);

  // um projeto da venda (criado direto no array, como uma base antiga): a ponte pela proposta vale
  const daVenda = { id: 'pj9', clienteId: p.clienteId, propostaNumero: p.numero, nome: 'Da venda', tipo: 'identidade' };
  base.projetos.push(daVenda);
  assert.deepEqual(briefing.briefingsDoProjeto(base, daVenda).map((b) => b.id), [antigo.id]);
  briefing.desligar(base, antigo.id);
  assert.equal(antigo.projetoId, null);
  assert.deepEqual(briefing.briefingsDoProjeto(base, daVenda), [], 'desligado à mão não volta pela proposta');
  assert.deepEqual(briefing.vinculosPendentes(base), [], 'nem pela migração');
});

test('AC1: vários briefings por projeto (identidade + site), e o caminho de volta', () => {
  const { base, p } = venda();
  const pj = projetos.daProposta(base, p.numero, { em: '2026-09-30T09:00' });
  const a = briefing.daProposta(base, p);
  const b = briefing.doProjeto(base, pj, { roteiro: 'site' });
  assert.equal(a.projetoId, pj.id, 'pela proposta, com o projeto já aberto, nasce ligado (AC3)');
  assert.deepEqual(briefing.briefingsDoProjeto(base, pj).map((x) => x.id), [a.id, b.id]);
  assert.deepEqual(briefing.projetosDoBriefing(base, b).map((x) => x.id), [pj.id]);
  // o briefing "da proposta" continua o de identidade, nunca o de site criado no projeto
  assert.equal(briefing.daProposta(base, p).id, a.id);
});

test('AC3: criar pelo projeto, sem proposta — roteiro sugerido pelo tipo, cliente e marca do projeto', () => {
  const base = store.baseVazia();
  const c = clientes.criar(base, { nome: 'Davi Lima', empresa: 'Lima Advocacia', em: '2026-09-01' });
  const m2 = clientes.garantirMarca(base, c.id, 'Bistrô do Davi');
  const pj = projetos.criar(base, { clienteId: c.id, marcaId: m2.id, nome: 'Site do bistrô', tipo: 'site', em: '2026-09-30T09:00' });
  const b = briefing.doProjeto(base, pj);
  assert.equal(b.servico, 'site');
  assert.equal(b.projetoId, pj.id);
  assert.equal(b.propostaNumero, null);
  assert.equal(b.origem, 'projeto');
  assert.deepEqual(b.cliente, { nome: 'Davi Lima', empresa: 'Bistrô do Davi' });
  assert.equal(b.clienteId, c.id);
  assert.equal(b.perguntas.length, briefing.ROTEIROS.site.perguntas.length);
  for (const [tipo, roteiro] of Object.entries({ identidade: 'identidade-visual', social: 'social-media', site: 'site', material: 'geral', outro: 'geral' })) {
    assert.equal(briefing.roteiroSugerido(tipo), roteiro, tipo);
  }
  assert.equal(briefing.doProjeto(base, pj, { roteiro: 'landing-page' }).servico, 'landing-page');
  assert.throws(() => briefing.doProjeto(base, pj, { roteiro: 'logo' }), /roteiro inválido/);
});

test('AC3: projeto que nasce depois da proposta liga o briefing; ligarProposta também; ambíguo fica sem', () => {
  const { base, p } = venda();
  const b = briefing.daProposta(base, p);
  const pj = projetos.daProposta(base, p.numero, { em: '2026-09-30T09:00' });
  assert.equal(b.projetoId, pj.id);

  const v2 = venda(base, { cliente: 'Iara Santos', empresa: 'Casa Iaiá' });
  const b2 = briefing.daProposta(base, v2.base.propostas.find((x) => x.numero === v2.p.numero));
  const solto = projetos.criar(base, { clienteId: v2.p.clienteId, nome: 'Já em andamento', tipo: 'identidade', em: '2026-09-30T09:00' });
  projetos.ligarProposta(base, solto.id, v2.p.numero);
  assert.equal(b2.projetoId, solto.id);

  // ambíguo: dois projetos com a mesma proposta (um concluído e um novo)
  const v3 = venda(base, { cliente: 'Breno', empresa: 'Uy' });
  base.projetos.push({ id: 'pj80', propostaNumero: v3.p.numero, clienteId: v3.p.clienteId, nome: 'velho', tipo: 'site' }, { id: 'pj81', propostaNumero: v3.p.numero, clienteId: v3.p.clienteId, nome: 'novo', tipo: 'site' });
  const b3 = briefing.daProposta(base, v3.p);
  assert.equal('projetoId' in b3, false);
  assert.deepEqual(briefing.projetosDoBriefing(base, b3).map((x) => x.id), ['pj80', 'pj81'], 'a ficha dos dois oferece ligar');
  briefing.ligar(base, b3.id, base.projetos.find((x) => x.id === 'pj81'));
  assert.deepEqual(briefing.projetosDoBriefing(base, b3).map((x) => x.id), ['pj81']);
});

test('AC3: criar o de identidade pelo projeto e depois "pôr no ar pela proposta" não duplica', () => {
  const { base, p } = venda();
  const pj = projetos.daProposta(base, p.numero, { em: '2026-09-30T09:00' });
  const peloProjeto = briefing.doProjeto(base, pj);
  assert.equal(peloProjeto.servico, 'identidade-visual');
  assert.equal(peloProjeto.propostaNumero, p.numero, 'continua sendo o briefing da venda');
  assert.equal(briefing.daProposta(base, p).id, peloProjeto.id);
  assert.equal(base.briefings.length, 1);
});

test('AC3: o site criado no projeto primeiro não vira "o briefing da proposta" — a venda ganha o de identidade', () => {
  const { base, p } = venda();
  const pj = projetos.daProposta(base, p.numero, { em: '2026-09-30T09:00' });
  const site = briefing.doProjeto(base, pj, { roteiro: 'site' });
  const daVenda = briefing.daProposta(base, p);
  assert.notEqual(daVenda.id, site.id);
  assert.equal(daVenda.servico, 'identidade-visual');
  assert.equal(daVenda.projetoId, pj.id);
});

test('ligar recusa projeto de outro cliente', () => {
  const { base, p } = venda();
  const b = briefing.daProposta(base, p);
  const outro = clientes.criar(base, { nome: 'Outra Pessoa', em: '2026-09-01' });
  const dele = projetos.criar(base, { clienteId: outro.id, nome: 'Dele', tipo: 'outro', em: '2026-09-30T09:00' });
  assert.throws(() => briefing.ligar(base, b.id, dele), /é de Helena Exemplo/);
});

test('QA L-4: apagar o projeto deixa o briefing SEM o campo; o projeto recriado pela venda o acha de novo', () => {
  const { base, p } = venda();
  const pj = projetos.daProposta(base, p.numero, { em: '2026-09-30T09:00' });
  const b = briefing.daProposta(base, p);
  assert.equal(b.projetoId, pj.id);
  projetos.apagar(base, pj.id);
  assert.equal('projetoId' in b, false, 'sem o campo, não null');
  assert.equal(b.projetoApagado, pj.id, 'a lembrança para a sincronia');
  const novo = projetos.daProposta(base, p.numero, { em: '2026-09-30T10:00' });
  assert.equal(b.projetoId, novo.id, 'recriado pela mesma venda, recupera o briefing');
  assert.equal('projetoApagado' in b, false);
  assert.equal(projetos.aguardandoBriefing(base, novo).briefingId, b.id);

  // a sincronia: o outro computador ainda tem o vínculo velho; o "solto" que chegou não volta a apontar
  const outro = { briefings: [{ id: 'b1', projetoId: 'pj1' }] };
  sincronia.aplicar(outro, 'briefings/b1', { id: 'b1', projetoApagado: 'pj1' }, false, TMP);
  assert.equal('projetoId' in outro.briefings[0], false);
});

test('AC2: migração — único liga, ambíguo e nenhum ficam sem, idempotente', () => {
  const { base, p } = venda();
  const unico = briefing.daProposta(base, p);
  const v2 = venda(base, { cliente: 'Dois Projetos', empresa: 'D' });
  const ambiguo = briefing.daProposta(base, v2.p);
  const v3 = venda(base, { cliente: 'Sem Projeto', empresa: 'S' });
  const nenhum = briefing.daProposta(base, v3.p);
  // os projetos entram direto, como numa base antiga (sem passar por projetos.criar)
  base.projetos = [
    { id: 'pj1', propostaNumero: p.numero, nome: 'a' },
    { id: 'pj2', propostaNumero: v2.p.numero, nome: 'b' },
    { id: 'pj3', propostaNumero: v2.p.numero, nome: 'c' },
  ];
  assert.deepEqual(briefing.ligarPelaProposta(base), [{ briefingId: unico.id, projetoId: 'pj1' }]);
  assert.equal(unico.projetoId, 'pj1');
  assert.equal('projetoId' in ambiguo, false);
  assert.equal('projetoId' in nenhum, false);
  const depois = JSON.stringify(base);
  assert.deepEqual(briefing.ligarPelaProposta(base), []);
  assert.equal(JSON.stringify(base), depois);
});

test('AC2: abrirBase faz a cópia fixa antes, liga e grava; a segunda abertura não mexe nem faz backup', () => {
  const dir = pasta('dados');
  const antesEnv = process.env.DESIGN_DIR_DADOS;
  process.env.DESIGN_DIR_DADOS = dir;
  try {
    const { base, p } = venda();
    const b = briefing.daProposta(base, p);
    base.projetos = [{ id: 'pj1', propostaNumero: p.numero, nome: 'Identidade — Lume', clienteId: p.clienteId, tipo: 'identidade', status: 'aberto', demandas: [], historico: [] }];
    store.salvar(base);
    const aberta = acoes.abrirBase(store);
    assert.equal(aberta.briefings.find((x) => x.id === b.id).projetoId, 'pj1');
    const noDisco = JSON.parse(fs.readFileSync(path.join(dir, 'base.json'), 'utf8'));
    assert.equal(noDisco.briefings[0].projetoId, 'pj1', 'gravou');
    const copia = JSON.parse(fs.readFileSync(path.join(dir, 'backups', acoes.COPIA_ANTES_DA_10_2), 'utf8'));
    assert.equal('projetoId' in copia.briefings[0], false, 'a cópia é a de ANTES');
    const backups = () => fs.readdirSync(path.join(dir, 'backups')).filter((f) => f.startsWith('base-')).length;
    const n = backups();
    acoes.abrirBase(store);
    assert.equal(backups(), n, 'nada a ligar: sem backup forçado');
  } finally {
    if (antesEnv === undefined) delete process.env.DESIGN_DIR_DADOS;
    else process.env.DESIGN_DIR_DADOS = antesEnv;
  }
});

// ── as pontes antigas ────────────────────────────────────────────────────────────────────────

test('pontes: aguardando briefing, referências, apresentação e perguntas pelo vínculo direto', async () => {
  const base = store.baseVazia();
  const c = clientes.criar(base, { nome: 'Iara Santos', empresa: 'Casa Iaiá', contato: '+55 71 98888-7777', em: '2026-09-01' });
  const pj = projetos.criar(base, { clienteId: c.id, nome: 'Identidade sem venda', tipo: 'identidade', em: '2026-09-30T09:00' });
  const b = briefing.doProjeto(base, pj);
  assert.equal(projetos.aguardandoBriefing(base, pj).briefingId, b.id, 'sem proposta, a tarja aparece');
  const nuvem = nuvemFalsa();
  nuvem.lerRespostas = async () => ({ em: '2026-09-30T12:00', respostas: { marca: 'Casa Iaiá', admira: 'https://exemplo.example/doces — a paleta' } });
  await acoes.publicarBriefing(base, b.id, { nuvem, marca: MARCA });
  const r = await acoes.sincronizarBriefings(base, { nuvem });
  assert.equal(r.respondidos.length, 1);
  assert.equal(projetos.aguardandoBriefing(base, pj), null);
  assert.deepEqual(r.referencias.map((x) => [x.projetoId, x.ref.url]), [[pj.id, 'https://exemplo.example/doces']], 'referência 8.2 pelo vínculo');
  assert.equal('analise' in b, false, 'responder não põe o briefing em fila nenhuma');
  assert.equal(apresentacao.perfilDaMarca(base, pj).briefingId, b.id);
  assert.match(perguntas.doProjeto(base, pj.id), /Briefing de Identidade visual \(resumo\)/);
  assert.deepEqual(briefing.projetoDoAviso(base, [{ id: b.id }]), { id: pj.id, nome: pj.nome }, 'o aviso leva ao projeto (AC7)');
  assert.equal(briefing.projetoDoAviso(base, [{ id: 'b99' }]), null);
});

test('pontes antigas pela proposta (briefing sem o campo) continuam funcionando', () => {
  const { base, p } = venda();
  const b = briefing.daProposta(base, p);
  const pj = { id: 'pj5', clienteId: p.clienteId, propostaNumero: p.numero, nome: 'antigo', tipo: 'identidade', referencias: [], historico: [], demandas: [] };
  base.projetos = [pj];
  assert.equal('projetoId' in b, false);
  assert.equal(projetos.aguardandoBriefing(base, pj).briefingId, b.id);
  briefing.registrarRespostas(base, b.id, { marca: 'Lume', admira: 'https://exemplo.example/a' });
  assert.equal(referencias.doBriefing(base, pj.id, { em: '2026-09-30T10:00' }).length, 1);
  assert.equal(apresentacao.perfilDaMarca(base, p.numero).briefingId, b.id, 'o jeito antigo de chamar');
});

test('AC4: briefing sem venda — a régua se pendura nele, e responder não cancela a cobrança de outro cliente', async () => {
  const base = store.baseVazia();
  const c = clientes.criar(base, { nome: 'Iara Santos', contato: '+55 71 98888-7777', em: '2026-09-01' });
  const pj = projetos.criar(base, { clienteId: c.id, nome: 'Sem venda', tipo: 'social', em: '2026-09-30T09:00' });
  const antes = briefing.doProjeto(base, pj, { roteiro: 'geral' }); // outro sem venda, no ar antes
  const b = briefing.doProjeto(base, pj);
  const outra = venda(base, { cliente: 'Outra Cliente', empresa: 'O' });
  const nuvem = nuvemFalsa();
  await acoes.publicarBriefing(base, outra.p.numero, { nuvem, marca: MARCA });
  await acoes.publicarBriefing(base, antes.id, { nuvem, marca: MARCA });
  const { toques } = await acoes.publicarBriefing(base, b.id, { nuvem, marca: MARCA });
  assert.deepEqual(toques.map((t) => [t.referencia, t.propostaNumero]), [[`briefing:${b.id}`, null], [`briefing:${b.id}`, null], [`briefing:${b.id}`, null]]);
  const alvo = funil.alvoDoToque(base, toques[0], { hoje: '2026-10-01' });
  assert.notEqual(antes.publicacao.url, b.publicacao.url);
  assert.equal(alvo.alvo.briefingUrl, b.publicacao.url, 'a cobrança leva o link DESTE briefing');

  nuvem.lerRespostas = async (slug) => (slug === b.publicacao.slug ? { em: '2026-09-30T12:00', respostas: { objetivo: 'x' } } : null);
  await acoes.sincronizarBriefings(base, { nuvem });
  const pendentes = agenda.garantir(base).filter((t) => t.estado === 'pendente' && agenda.CADENCIA_BRIEFING.includes(t.tipo));
  assert.equal(pendentes.length, 6, 'a régua da outra cliente e a do outro briefing seguem de pé');
  assert.ok(pendentes.every((t) => t.propostaNumero === outra.p.numero || t.referencia === `briefing:${antes.id}`));
  assert.ok(agenda.garantir(base).some((t) => t.tipo === 'briefing-recebido' && t.referencia === `briefing:${b.id}`));
});

test('AC4: mandar põe no ar (uma vez) e monta o WhatsApp do cliente; sem número, só o texto', async () => {
  const base = store.baseVazia();
  const c = clientes.criar(base, { nome: 'Iara Santos', contato: '+55 71 98888-7777', em: '2026-09-01' });
  const pj = projetos.criar(base, { clienteId: c.id, nome: 'Sem venda', tipo: 'identidade', em: '2026-09-30T09:00' });
  const b = briefing.doProjeto(base, pj);
  const nuvem = nuvemFalsa();
  const m = await acoes.mandarBriefing(base, b.id, { nuvem, marca: MARCA });
  assert.match(m.texto, /^Oi, Iara! Tudo bem\? Para eu começar o seu projeto de identidade visual/);
  assert.ok(m.texto.includes(m.pub.url));
  assert.doesNotMatch(m.texto, /pagamento/);
  assert.ok(m.whatsapp.startsWith('https://wa.me/5571988887777?text='));
  await acoes.mandarBriefing(base, b.id, { nuvem, marca: MARCA });
  assert.deepEqual(nuvem.pedidos, [b.id], 'no ar já: não sobe de novo');

  const semNumero = clientes.criar(base, { nome: 'Sem Zap', em: '2026-09-01' });
  const pj2 = projetos.criar(base, { clienteId: semNumero.id, nome: 'x', tipo: 'outro', em: '2026-09-30T09:00' });
  const m2 = await acoes.mandarBriefing(base, briefing.doProjeto(base, pj2).id, { nuvem, marca: MARCA });
  assert.equal(m2.whatsapp, null);
  assert.ok(m2.texto.length > 20);
});

// ── sincronia ───────────────────────────────────────────────────────────────────────────────

test('sincronia: o campo viaja; o PC na versão antiga (sem o campo) não apaga o vínculo daqui', () => {
  const base = { briefings: [] };
  sincronia.aplicar(base, 'briefings/b1', { id: 'b1', projetoId: 'pj2', cliente: { nome: 'x' } }, false, TMP);
  assert.equal(base.briefings[0].projetoId, 'pj2', 'chega com o campo');
  const subir = sincronia.aplicar(base, 'briefings/b1', { id: 'b1', cliente: { nome: 'x' }, respondidoEm: '2026-09-30T12:00' }, false, TMP);
  assert.equal(base.briefings[0].projetoId, 'pj2');
  assert.equal(base.briefings[0].respondidoEm, '2026-09-30T12:00', 'a resposta do PC entra');
  assert.equal(subir, true, 'e a versão juntada sobe de volta');
  assert.equal(sincronia.aplicar(base, 'briefings/b1', { id: 'b1', projetoId: null, cliente: { nome: 'x' } }, false, TMP), false);
  assert.equal(base.briefings[0].projetoId, null, 'desligar (null) também viaja');
  assert.equal(sincronia.decompor({ briefings: [{ id: 'b1', projetoId: 'pj2' }] }, TMP)['briefings/b1'].projetoId, 'pj2');
});

function cli(dir, args) {
  try {
    return { ok: true, saida: execFileSync(process.execPath, [CLI, ...args], { encoding: 'utf8', stdio: 'pipe', timeout: 30000, env: { ...process.env, HOME: pasta('casa'), DESIGN_DIR_DADOS: dir } }) };
  } catch (erro) {
    return { ok: false, saida: `${erro.stdout}${erro.stderr}` };
  }
}

test('AC8: projeto briefing / briefings, briefing ligar / --desligar e briefing lista com o projeto', { timeout: 60000 }, () => {
  const dir = pasta('cli');
  const antesEnv = process.env.DESIGN_DIR_DADOS;
  process.env.DESIGN_DIR_DADOS = dir;
  let pj;
  try {
    const base = store.baseVazia();
    const c = clientes.criar(base, { nome: 'Iara Santos', em: '2026-09-01' });
    pj = projetos.criar(base, { clienteId: c.id, nome: 'Casa Iaiá', tipo: 'identidade', em: '2026-09-30T09:00' });
    store.salvar(base);
  } finally {
    if (antesEnv === undefined) delete process.env.DESIGN_DIR_DADOS;
    else process.env.DESIGN_DIR_DADOS = antesEnv;
  }
  const ler = () => JSON.parse(fs.readFileSync(path.join(dir, 'base.json'), 'utf8'));

  assert.match(cli(dir, ['projeto', 'briefings', pj.id]).saida, /ainda não tem briefing.*--roteiro identidade-visual/s);
  const novo = cli(dir, ['projeto', 'briefing', pj.id]);
  assert.ok(novo.ok, novo.saida);
  assert.match(novo.saida, /briefing b1 de Iara Santos · Identidade visual · \d+ perguntas · projeto pj1/);
  assert.ok(cli(dir, ['projeto', 'briefing', pj.id, '--roteiro', 'site']).ok);
  assert.equal(cli(dir, ['projeto', 'briefing', pj.id, '--roteiro', 'nada']).ok, false);
  const lista = cli(dir, ['projeto', 'briefings', pj.id]).saida;
  assert.match(lista, /2 briefings/);
  assert.match(lista, /b1 {3}Identidade visual {2}.*Rascunho/);
  assert.match(lista, /b2 {3}Site/);

  assert.match(cli(dir, ['briefing', 'lista']).saida, /b1 {3}sem proposta .*\n\s+projeto pj1 \(Casa Iaiá\)/);
  assert.ok(cli(dir, ['briefing', 'ligar', 'b2', '--desligar']).ok);
  assert.equal(ler().briefings[1].projetoId, null);
  assert.match(cli(dir, ['briefing', 'lista']).saida, /b2 .*\n\s+sem projeto/);
  assert.ok(cli(dir, ['briefing', 'ligar', 'b2', '--projeto', pj.id]).ok);
  assert.equal(ler().briefings[1].projetoId, pj.id);
  assert.equal(cli(dir, ['briefing', 'ligar', 'b2']).ok, false, 'sem --projeto nem --desligar: uso');
});

/** As peças que toda tela usa, recortadas de verdade. */
const PECAS = [['const situacao = ', ';\n'], ['const grupo = ', ';\n'], ['const emLinhas = ', ';\n'], ['const nomeLink = ', ';\n'], ['const plural = ', ';\n'], ['function situacaoDoBriefing(', '\n}\n']];

function montarSecao() {
  const fonte = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'render', 'app.js'), 'utf8');
  const recorte = (ini, fim) => {
    const i = fonte.indexOf(ini);
    const j = fonte.indexOf(fim, i);
    assert.ok(i >= 0 && j > i, `recorte "${ini}" sumiu de app.js`);
    return fonte.slice(i, j + fim.length);
  };
  class No {
    constructor(tag) {
      this.tagName = String(tag).toUpperCase();
      this.filhos = [];
      this.atributos = {};
      this.ouvintes = {};
      this.style = { setProperty() {} };
      this.dataset = {};
      this._texto = '';
    }
    append(...xs) { for (const x of xs) this.filhos.push(typeof x === 'string' ? Object.assign(new No('#text'), { _texto: x }) : x); }
    appendChild(x) { this.append(x); return x; }
    setAttribute(k, v) { this.atributos[k] = String(v); }
    addEventListener(t, f) { this.ouvintes[t] = f; }
    set innerHTML(_) { throw new Error('innerHTML na seção de briefings'); }
    set textContent(t) { this._texto = String(t); this.filhos = []; }
    get textContent() { return this._texto + this.filhos.map((f) => f.textContent).join(''); }
    achar(f) { return [...(f(this) ? [this] : []), ...this.filhos.flatMap((x) => (x.achar ? x.achar(f) : []))]; }
    async clicar() { return this.ouvintes.click && this.ouvintes.click(); }
  }
  const document = { createElement: (t) => new No(t), createTextNode: (t) => Object.assign(new No('#text'), { _texto: String(t) }), createElementNS: (_n, t) => new No(t) };
  const chamadas = [];
  const chamar = async (canal, dados) => {
    chamadas.push([canal, dados]);
    if (canal === 'briefingMandar') return { whatsapp: 'https://wa.me/5571988887777?text=oi', texto: 'oi', cliente: 'Iara' };
    return {};
  };
  const executar = async (_b, fn) => fn();
  const vistos = [];
  const codigo = [
    recorte('function h(', '\n}\n'),
    'const diaEMes = (d) => d;',
    ...PECAS.map(([ini, fim]) => recorte(ini, fim)), recorte('const mandarBriefing = ', '`));\n'),
    recorte('// SEÇÃO BRIEFINGS DO PROJETO', '// FIM DA SEÇÃO BRIEFINGS DO PROJETO'),
    'return secaoBriefingsDoProjeto;',
  ].join('\n');
  const secao = new Function('document', 'Node', 'icone', 'chamar', 'executar', 'recarregar', 'confirmarNaTela', 'abrirGaveta', 'verRespostas', codigo)(
    document, No, () => null, chamar, executar, () => {}, () => true, () => {}, (b) => vistos.push(b.id));
  return { secao, chamadas, vistos };
}

test('AC5: a seção Briefings — texto do cliente como texto, botões nos canais certos', async () => {
  const { secao, chamadas, vistos } = montarSecao();
  const malicioso = '<img src=x onerror="alert(1)">';
  const p = {
    id: 'pj1',
    nome: 'Casa Iaiá',
    briefingSugerido: 'identidade-visual',
    briefings: [
      { id: 'b1', servicoNome: malicioso, estado: 'respondido', rotuloEstado: 'Respondido', criadoEm: '2026-09-29', respondidoEm: '2026-09-30T12:00', respostas: { a: 1 }, faltando: [], link: 'https://x/b/abc' },
      { id: 'b2', servicoNome: 'Site', estado: 'rascunho', rotuloEstado: 'Rascunho', criadoEm: '2026-09-30', respondidoEm: null, respostas: null, faltando: [], link: null, ambiguo: true },
    ],
    briefingsParaLigar: [{ id: 'b7', servicoNome: 'Landing page', estado: 'enviado', rotuloEstado: 'Enviado', projetoId: null }],
  };
  const el = secao(p, [{ id: 'site', nome: 'Site' }]);
  assert.deepEqual(el.achar((x) => x.tagName === 'H2').map((x) => x.textContent), ['Briefings2Novo briefing', 'Outros briefings deste cliente']);
  assert.deepEqual(el.achar((x) => String(x.className).startsWith('situacao')).map((x) => x.textContent), ['Respondido', 'Fora do ar', 'Esperando resposta']);
  assert.ok(el.textContent.includes(malicioso), 'o texto aparece como texto');
  assert.equal(el.achar((x) => x.tagName === 'IMG').length, 0, 'e não vira elemento');
  const botoes = el.achar((x) => x.tagName === 'BUTTON');
  const botao = (rotulo, n = 0) => botoes.filter((x) => x.textContent === rotulo)[n];

  await botao('Ver respostas').clicar();
  assert.deepEqual(vistos, ['b1']);
  await botao('Copiar link').clicar();
  assert.deepEqual(chamadas.pop(), ['copiar', { texto: 'https://x/b/abc' }]);
  await botao('Pôr no ar').clicar();
  assert.deepEqual(chamadas.pop(), ['briefingPublicar', { id: 'b2' }]);
  await botao('Mandar no WhatsApp').clicar();
  assert.deepEqual(chamadas.slice(-2), [['briefingMandar', { id: 'b2' }], ['abrirLink', { url: 'https://wa.me/5571988887777?text=oi' }]]);
  await botao('Ligar a este projeto', 0).clicar();
  assert.deepEqual(chamadas.pop(), ['briefingLigar', { id: 'b2', projetoId: 'pj1' }]);
  await botao('Ligar a este projeto', 1).clicar();
  assert.deepEqual(chamadas.pop(), ['briefingLigar', { id: 'b7', projetoId: 'pj1' }]);
  await botao('Desligar do projeto').clicar();
  assert.deepEqual(chamadas.pop(), ['briefingDesligar', { id: 'b1' }]);
  assert.equal(botoes.filter((x) => x.textContent === 'Mandar no WhatsApp').length, 1, 'respondido não oferece mandar');
});

test('AC7: o aviso com projeto oferece "Abrir o projeto" (recorte da janela)', () => {
  const fonte = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'render', 'app.js'), 'utf8');
  const i = fonte.indexOf('if (window.design.aoAvisar)');
  assert.ok(i >= 0);
  const linha = fonte.slice(i, fonte.indexOf('\n', i));
  const feitos = [];
  let ouvinte;
  const window = { design: { aoAvisar: (f) => { ouvinte = f; } } };
  new Function('window', 'aviso', 'avisoComAcao', 'abrirProjeto', linha)(
    window,
    (t) => feitos.push(['aviso', t]),
    (t, rotulo, f) => { feitos.push(['acao', t, rotulo]); f(); },
    (id, b) => feitos.push(['abrir', id, b]),
  );
  ouvinte({ texto: 'Chegou: 1 briefing respondido', tipo: 'ok', projetoId: 'pj3' });
  ouvinte({ texto: 'Chegou: 1 peça aprovada', tipo: 'ok' });
  ouvinte({ texto: 'Chegou o briefing: Iara', tipo: 'ok', projetoId: 'pj3', briefingId: 'b2' });
  assert.deepEqual(feitos, [
    ['acao', 'Chegou: 1 briefing respondido', 'Abrir o projeto'], ['abrir', 'pj3', undefined],
    ['aviso', 'Chegou: 1 peça aprovada'],
    ['acao', 'Chegou o briefing: Iara', 'Abrir o projeto'], ['abrir', 'pj3', 'b2'],
  ]);
});

// ── o main.js de verdade, com um Electron falso ───────────────

function chamarMain(dados, chamadas) {
  const script = `
    const Module = require('node:module');
    const handlers = {};
    const falso = {
      app: { isPackaged: false, getPath: () => ${JSON.stringify(dados)}, setPath() {}, setName() {}, on() {}, whenReady: () => new Promise(() => {}), setAppUserModelId() {} },
      ipcMain: { handle: (n, f) => { handlers[n] = f; } },
      BrowserWindow: class { static getAllWindows() { return []; } },
      dialog: {}, shell: {}, clipboard: {}, nativeTheme: {},
      Notification: class { static isSupported() { return false; } },
    };
    const carregar = Module._load;
    Module._load = function (pedido, ...resto) { return pedido === 'electron' ? falso : carregar.call(this, pedido, ...resto); };
    global.setInterval = () => 0;
    require(${JSON.stringify(path.join(__dirname, '..', 'src', 'ui', 'main.js'))});
    (async () => {
      const saida = [];
      for (const [canal, arg] of ${JSON.stringify(chamadas)}) saida.push(await handlers[canal]({}, arg));
      process.stdout.write(JSON.stringify(saida), () => process.exit(0));
    })();
  `;
  return JSON.parse(execFileSync(process.execPath, ['-e', script], { encoding: 'utf8', timeout: 30000, maxBuffer: 64 * 1024 * 1024, env: { ...process.env, HOME: pasta('casa'), DESIGN_DIR_DADOS: dados, DESIGN_RAIZ_PROJETO: dados } }));
}

test('AC5/AC6: os canais — criar pelo projeto, ficha com os briefings, ligar, desligar e a tela Briefings com o projeto', { timeout: 60000 }, () => {
  const dir = pasta('main');
  const antesEnv = process.env.DESIGN_DIR_DADOS;
  process.env.DESIGN_DIR_DADOS = dir;
  try {
    const base = store.baseVazia();
    const c = clientes.criar(base, { nome: 'Iara Santos', em: '2026-09-01' });
    projetos.criar(base, { clienteId: c.id, nome: 'Casa Iaiá', tipo: 'social', em: '2026-09-30T09:00' });
    store.salvar(base);
  } finally {
    if (antesEnv === undefined) delete process.env.DESIGN_DIR_DADOS;
    else process.env.DESIGN_DIR_DADOS = antesEnv;
  }
  const [novo, ficha, desligar, fichaSem, ligar, tela] = chamarMain(dir, [
    ['projetoBriefingNovo', { id: 'pj1' }],
    ['projetos', {}],
    ['briefingDesligar', { id: 'b1' }],
    ['projetos', {}],
    ['briefingLigar', { id: 'b1', projetoId: 'pj1' }],
    ['briefings', {}],
  ]);
  assert.deepEqual(novo, { ok: true, dados: { id: 'b1', servicoNome: 'Social media' } });
  const p = ficha.dados.lista[0];
  assert.equal(p.briefingSugerido, 'social-media');
  assert.deepEqual(p.briefings.map((b) => [b.id, b.estado, b.rotuloEstado, b.pelaProposta, b.ambiguo]), [['b1', 'rascunho', 'Rascunho', false, false]]);
  assert.ok(ficha.dados.roteirosDeBriefing.some((r) => r.id === 'identidade-visual'));
  assert.equal(desligar.ok, true);
  assert.deepEqual(fichaSem.dados.lista[0].briefings, []);
  assert.deepEqual(fichaSem.dados.lista[0].briefingsParaLigar.map((b) => b.id), ['b1'], 'o solto do mesmo cliente aparece para ligar');
  assert.deepEqual(ligar, { ok: true, dados: 'pj1' });
  assert.deepEqual(tela.dados.lista[0].projetos, [{ id: 'pj1', nome: 'Casa Iaiá' }]);
  const preload = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'preload.js'), 'utf8');
  for (const canal of ['projetoBriefingNovo', 'briefingMandar', 'briefingLigar', 'briefingDesligar']) assert.match(preload, new RegExp(`'${canal}'`), canal);
});

/** Venda de identidade com projeto, e o de site criado no projeto: os dois no ar. */
async function identidadeESite() {
  const { base, p } = venda();
  clientes.editar(base, p.clienteId, { contato: '+55 74 99999-0001' });
  const pj = projetos.daProposta(base, p.numero, { em: '2026-09-30T09:00' });
  const nuvem = nuvemFalsa();
  const id = (await acoes.publicarBriefing(base, p.numero, { nuvem, marca: MARCA })).b;
  const site = briefing.doProjeto(base, pj, { roteiro: 'site' });
  const r = await acoes.publicarBriefing(base, site.id, { nuvem, marca: MARCA });
  return { base, p, pj, nuvem, id, site, toquesDoSite: r.toques };
}
const pendentesDe = (base, b) => agenda.garantir(base).filter((t) => t.estado === 'pendente' && t.referencia === `briefing:${b.id}`).map((t) => t.tipo).sort();

test('QA M-1: identidade + site da mesma venda — um lembrete por briefing, cada um com o seu link', async () => {
  const { base, id, site, toquesDoSite } = await identidadeESite();
  assert.equal(toquesDoSite.length, 3, 'o segundo briefing da venda ganha a sua cobrança');
  assert.deepEqual(pendentesDe(base, id), ['briefing-d1', 'briefing-d3', 'briefing-d7']);
  assert.deepEqual(pendentesDe(base, site), ['briefing-d1', 'briefing-d3', 'briefing-d7']);
  const linhas = funil.pendencias(base, { hoje: '2026-10-01' }).filter((x) => String(x.tipo).startsWith('briefing'));
  assert.equal(linhas.length, 2, 'duas conversas, não uma');
  assert.ok(linhas.some((x) => x.followup.texto.includes(id.publicacao.url)));
  assert.ok(linhas.some((x) => x.followup.texto.includes(site.publicacao.url)));
});

for (const ordem of [['site', 'id'], ['id', 'site']]) {
  test(`QA M-1: respondendo ${ordem.join(' e depois ')} — cada resposta cancela só a sua cobrança e cria o seu "recebido"`, async () => {
    const x = await identidadeESite();
    const alvo = { id: x.id, site: x.site };
    const [primeiro, segundo] = ordem.map((k) => alvo[k]);
    x.nuvem.lerRespostas = async (slug) => (slug === primeiro.publicacao.slug ? { em: '2026-09-30T12:00', respostas: { objetivo: 'x' } } : null);
    await acoes.sincronizarBriefings(x.base, { nuvem: x.nuvem });
    assert.deepEqual(pendentesDe(x.base, primeiro), ['briefing-recebido']);
    assert.deepEqual(pendentesDe(x.base, segundo), ['briefing-d1', 'briefing-d3', 'briefing-d7'], 'o irmão segue sendo cobrado');
    x.nuvem.lerRespostas = async (slug) => (slug === segundo.publicacao.slug ? { em: '2026-09-30T13:00', respostas: { objetivo: 'y' } } : null);
    await acoes.sincronizarBriefings(x.base, { nuvem: x.nuvem });
    assert.deepEqual(pendentesDe(x.base, segundo), ['briefing-recebido']);
    assert.deepEqual(pendentesDe(x.base, primeiro), ['briefing-recebido'], 'um "recebido" por briefing, sem duplicar');
  });
}

test('QA M-1: a régua antiga (só a proposta) passa para o briefing da venda, sem duplicar; abrirBase guarda a cópia antes', () => {
  const { base, p } = venda();
  const b = briefing.daProposta(base, p);
  // como gravava o código antes do conserto
  agenda.agendar(base, { clienteId: p.clienteId, propostaNumero: p.numero, tipos: agenda.CADENCIA_BRIEFING, desde: '2026-09-30' });
  // um d1 que já tinha nascido preso ao briefing: o antigo cancela em vez de virar dois
  agenda.agendar(base, { clienteId: p.clienteId, propostaNumero: p.numero, referencia: `briefing:${b.id}`, tipos: ['briefing-d1'], desde: '2026-09-30' });
  assert.equal(briefing.toquesParaMigrar(base).length, 3);
  const dir = pasta('regua');
  const antesEnv = process.env.DESIGN_DIR_DADOS;
  process.env.DESIGN_DIR_DADOS = dir;
  try {
    store.salvar(base);
    const aberta = acoes.abrirBase(store);
    assert.deepEqual(pendentesDe(aberta, b), ['briefing-d1', 'briefing-d3', 'briefing-d7']);
    assert.equal(aberta.toques.filter((t) => t.estado === 'pendente').length, 3, 'nenhum duplicado');
    assert.match(aberta.toques.find((t) => t.estado === 'cancelado').nota, /virou o lembrete do briefing b1/);
    assert.ok(fs.existsSync(path.join(dir, 'backups', acoes.COPIA_ANTES_DA_REGUA)));
    assert.equal(briefing.toquesParaMigrar(aberta).length, 0, 'idempotente');
  } finally {
    if (antesEnv === undefined) delete process.env.DESIGN_DIR_DADOS;
    else process.env.DESIGN_DIR_DADOS = antesEnv;
  }
});

test('QA L-2: cancelar à mão o lembrete de um briefing cancela só o dele', async () => {
  const base = store.baseVazia();
  const c = clientes.criar(base, { nome: 'Iara Santos', em: '2026-09-01' });
  const pj = projetos.criar(base, { clienteId: c.id, nome: 'Sem venda', tipo: 'outro', em: '2026-09-30T09:00' });
  const b1 = briefing.doProjeto(base, pj);
  const b2 = briefing.doProjeto(base, pj, { roteiro: 'site' });
  const nuvem = nuvemFalsa();
  await acoes.publicarBriefing(base, b1.id, { nuvem, marca: MARCA });
  await acoes.publicarBriefing(base, b2.id, { nuvem, marca: MARCA });
  const d1 = agenda.garantir(base).find((t) => t.tipo === 'briefing-d1' && t.referencia === `briefing:${b1.id}`);
  agenda.cancelarToque(base, d1.id);
  assert.equal(d1.estado, 'cancelado');
  assert.deepEqual(pendentesDe(base, b2), ['briefing-d1', 'briefing-d3', 'briefing-d7']);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'main.js'), 'utf8'), /agenda\.cancelarToque\(base, id\)/, 'a tela usa o mesmo');
  assert.match(fs.readFileSync(CLI, 'utf8'), /agenda\.cancelarToque\(base, soltos\[0\]/, 'a CLI também');
});

test('QA L-3: o de site criado no projeto não tira a venda de "fechadas sem briefing" nem muda a fase', () => {
  const { base, p } = venda();
  const pj = projetos.daProposta(base, p.numero, { em: '2026-09-30T09:00' });
  const site = briefing.doProjeto(base, pj, { roteiro: 'site' });
  site.publicacao = { slug: 'x', url: 'https://x/b/x', publicadaEm: '2026-09-30T10:00', retiradaEm: null }; // o de site no ar
  assert.equal(briefing.briefingDaVenda(base, p), null);
  propostas.registrarPagamento(base, p.numero, { parte: 'sinal', valor: 500, em: '2026-09-30' });
  assert.equal(funil.faseDoCliente(base, p.clienteId).rotulo, 'Pago · falta mandar o briefing');
  const dir = pasta('l3');
  const antesEnv = process.env.DESIGN_DIR_DADOS;
  process.env.DESIGN_DIR_DADOS = dir;
  try {
    store.salvar(base);
  } finally {
    if (antesEnv === undefined) delete process.env.DESIGN_DIR_DADOS;
    else process.env.DESIGN_DIR_DADOS = antesEnv;
  }
  const [tela] = chamarMain(dir, [['briefings', {}]]);
  assert.deepEqual(tela.dados.semBriefing.map((x) => x.numero), [p.numero]);
});

test('QA L-5: na tela Briefings, o botão do projeto abre o projeto', async () => {
  const fonte = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'render', 'app.js'), 'utf8');
  const recorte = (ini, fim) => {
    const i = fonte.indexOf(ini);
    const j = fonte.indexOf(fim, i);
    assert.ok(i >= 0 && j > i, `recorte "${ini}" sumiu de app.js`);
    return fonte.slice(i, j + fim.length);
  };
  class No {
    constructor(tag) { this.tagName = String(tag).toUpperCase(); this.filhos = []; this.ouvintes = {}; this.style = { setProperty() {} }; this.dataset = {}; this._t = ''; }
    append(...xs) { this.filhos.push(...xs); }
    setAttribute() {}
    addEventListener(t, f) { this.ouvintes[t] = f; }
    get textContent() { return this._t + this.filhos.map((f) => f.textContent).join(''); }
    achar(f) { return [...(f(this) ? [this] : []), ...this.filhos.flatMap((x) => (x.achar ? x.achar(f) : []))]; }
  }
  const document = { createElement: (t) => new No(t), createTextNode: (t) => Object.assign(new No('#text'), { _t: String(t) }), createElementNS: (_n, t) => new No(t) };
  const dados = {
    lista: [{ id: 'b1', estado: 'respondido', cliente: { nome: 'Iara', empresa: '' }, servicoNome: 'Site', faltando: [], respostas: { a: 1 }, propostaNumero: null, link: null, projetos: [{ id: 'pj4', nome: 'Casa Iaiá' }] }],
    estados: { respondido: 'Respondido' },
    roteiros: [],
    semBriefing: [],
  };
  const abertos = [];
  const tela = new Function('document', 'Node', 'icone', 'chamar', 'executar', 'recarregar', 'botaoApagar', 'abrirProjeto', 'cabeca', 'verRespostas', 'verRoteiro',
    [recorte('function h(', '\n}\n'), ...PECAS.map(([ini, fim]) => recorte(ini, fim)), recorte('// LINHA DO BRIEFING', '// FIM DA LINHA DO BRIEFING'), recorte('async function telaBriefing', '\n}\n'), 'return telaBriefing;'].join('\n'))(
    document, No, () => null, async () => dados, async () => {}, () => {}, () => null, (id) => abertos.push(id), () => null, () => {}, () => {});
  const el = await tela();
  const botao = el.achar((x) => x.tagName === 'BUTTON' && x.textContent === 'Casa Iaiá')[0];
  assert.ok(botao, 'o atalho existe');
  let parou = false;
  botao.ouvintes.click({ stopPropagation() { parou = true; } });
  assert.deepEqual(abertos, ['pj4']);
  assert.ok(parou, 'a linha de baixo não abre junto');
});

const MAU = '<img src=x onerror="alert(1)">';

/** O briefing de identidade respondido, com um pouco de tudo (e uma resposta maliciosa). */
function respondido() {
  const perguntas = JSON.parse(JSON.stringify(briefing.ROTEIROS['identidade-visual'].perguntas));
  return {
    id: 'b1', servicoNome: 'Identidade Completa', cliente: { nome: 'Helena Exemplo', empresa: 'Lume' }, propostaNumero: '2026-002', perguntas,
    respostas: {
      marca: 'Lume',
      significado: `linha um\nlinha dois ${MAU}`,
      personalidade: ['Leve', 'Elegante'],
      tempo: '1 a 2 anos',
      tom: { classico: 2, seria: 5 },
      concorrentes: '@docesexemplo1 — gosto das cores\nhttps://exemplo.example/loja o topo\nhttp://inseguro.example velho\njavascript:alert(1)\nwww.semesquema.example',
      cores_nao: '',
    },
  };
}

test('AC 11: as respostas por seção, cada tipo do seu jeito, o que faltou no fim e o texto para copiar', () => {
  const v = briefing.respostasParaTela(respondido());
  assert.deepEqual(v.secoes.map((s) => s.titulo), ['A marca', 'Se a marca fosse uma pessoa', 'O projeto'], 'na ordem do roteiro');
  const item = (id) => v.secoes.flatMap((s) => s.itens).find((x) => x.id === id);
  assert.deepEqual(item('personalidade'), { id: 'personalidade', titulo: 'Como ela seria? Marque quantas quiser', tipo: 'escolha', valor: ['Leve', 'Elegante'] });
  assert.deepEqual(item('tempo').valor, ['1 a 2 anos'], 'escolha vira etiqueta também');
  assert.deepEqual(item('tom').valor, [{ id: 'classico', esquerda: 'Clássica', direita: 'Moderna', valor: 2 }, { id: 'seria', esquerda: 'Séria', direita: 'Descontraída', valor: 5 }]);
  assert.equal(item('concorrentes').tipo, 'links');
  assert.equal(item('cores_nao'), undefined, 'vazio é "não respondeu"');
  assert.ok(v.naoRespondeu.includes('E cores que NÃO podem entrar?'));
  assert.ok(v.naoRespondeu.includes('E-mail para eu enviar os arquivos'));
  assert.match(v.texto, /^Briefing de Identidade Completa — Helena Exemplo — Lume\n\nA MARCA\n\nNome da marca, exatamente como deve aparecer na logo\nLume\n/);
  assert.match(v.texto, /Clássica ↔ Moderna: 2 de 5\nSéria ↔ Descontraída: 5 de 5/);
  assert.match(v.texto, /Leve, Elegante/);
  assert.match(v.texto, /\nNão respondeu: .*E cores que NÃO podem entrar\?/);
});

/** Recorta pedaços de app.js e roda num DOM que lança em innerHTML. */
function janela(pedacos, retorno, extras = {}) {
  const fonte = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'render', 'app.js'), 'utf8');
  const recorte = ([ini, fim]) => {
    const i = fonte.indexOf(ini);
    const j = fonte.indexOf(fim, i);
    assert.ok(i >= 0 && j > i, `recorte "${ini}" sumiu de app.js`);
    return fonte.slice(i, j + fim.length);
  };
  const criados = [];
  class No {
    constructor(tag) { this.tagName = String(tag).toUpperCase(); this.filhos = []; this.atributos = {}; this.ouvintes = {}; this.style = { setProperty() {} }; this.dataset = {}; this._t = ''; this.className = ''; criados.push(this); }
    append(...xs) { this.filhos.push(...xs); }
    setAttribute(k, v) { this.atributos[k] = String(v); }
    addEventListener(t, f) { this.ouvintes[t] = f; }
    set innerHTML(_) { throw new Error('innerHTML na janela'); }
    get textContent() { return this._t + this.filhos.map((f) => f.textContent).join(''); }
    achar(f) { return [...(f(this) ? [this] : []), ...this.filhos.flatMap((x) => (x.achar ? x.achar(f) : []))]; }
    clicar() { return this.ouvintes.click && this.ouvintes.click({ stopPropagation() {} }); }
  }
  const document = { createElement: (t) => new No(t), createTextNode: (t) => Object.assign(new No('#text'), { _t: String(t) }), createElementNS: (_n, t) => new No(t) };
  const chamadas = [];
  const base = {
    document, Node: No, icone: () => null, chamar: async (c, d) => { chamadas.push([c, d]); return {}; }, executar: async (_b, fn) => fn(),
    recarregar: () => {}, confirmarNaTela: () => true, abrirGaveta: () => {}, verRespostas: () => {}, abrirProjeto: () => {},
    diaEMes: (d) => d, botaoApagar: () => null,
    ...(typeof extras === 'function' ? extras({ document }) : extras),
  };
  const nomes = Object.keys(base);
  const codigo = [['function h(', '\n}\n'], ...pedacos].map(recorte).join('\n') + `\nreturn ${retorno};`;
  const fn = new Function(...nomes, codigo)(...nomes.map((k) => base[k]));
  return { fn, chamadas, criados };
}
const LINKS = ['const TOKEN_DE_LINK', '  return saida;\n}\n'];

test('AC 11: o bloco das respostas — seções, rótulo e resposta, etiquetas, régua, links por linha, "copiar tudo", escapado', async () => {
  const { fn: bloco, chamadas, criados } = janela([LINKS, ['// RESPOSTAS DO BRIEFING', '// FIM DAS RESPOSTAS DO BRIEFING']], 'blocoRespostas');
  const v = briefing.respostasParaTela(respondido());
  const el = bloco(v);
  assert.ok(!criados.some((x) => x.tagName === 'IMG'), 'o texto do cliente não vira HTML');
  assert.ok(el.textContent.includes(MAU));
  assert.deepEqual(el.achar((x) => x.tagName === 'H3').map((x) => x.textContent), ['A marca', 'Se a marca fosse uma pessoa', 'O projeto']);
  const perguntas = el.achar((x) => x.className === 'pergunta').map((x) => x.textContent);
  assert.ok(perguntas.includes('Nome da marca, exatamente como deve aparecer na logo'));
  const longa = el.achar((x) => x.className === 'resposta-texto').find((x) => x.textContent.startsWith('linha um'));
  assert.equal(longa.textContent, `linha um\nlinha dois ${MAU}`, 'a quebra de linha fica (pre-wrap no CSS)');
  assert.deepEqual(el.achar((x) => x.className === 'chips')[0].filhos.map((x) => x.textContent), ['1 a 2 anos']);
  const reguas = el.achar((x) => x.className === 'regua-tom');
  assert.equal(reguas.length, 2);
  assert.deepEqual(reguas[0].filhos.map((x) => x.textContent), ['Clássica', '', 'Moderna']);
  assert.deepEqual(reguas[0].achar((x) => x.tagName === 'I').map((x) => x.className), ['', 'marcado', '', '', ''], 'a posição 2 marcada');
  const linhas = el.achar((x) => x.className === 'linhas-links')[0].filhos;
  assert.equal(linhas.length, 5, 'um por linha');
  assert.equal(linhas[0].textContent, '@docesexemplo1 — gosto das cores', 'o texto junto do link fica visível');
  const links = el.achar((x) => x.className === 'link-texto');
  assert.deepEqual(links.map((x) => x.textContent), ['@docesexemplo1', 'https://exemplo.example/loja', 'www.semesquema.example'], 'http e javascript: não viram link');
  for (const l of links) await l.clicar();
  assert.deepEqual(chamadas.splice(0).map((x) => x[1].url), ['https://www.instagram.com/docesexemplo1/', 'https://exemplo.example/loja', 'https://www.semesquema.example']);
  assert.match(el.achar((x) => x.className === 'dica nao-respondeu')[0].textContent, /^Não respondeu: .*E cores que NÃO podem entrar\?/);
  await el.achar((x) => x.tagName === 'BUTTON' && x.textContent === 'Copiar tudo')[0].clicar();
  assert.deepEqual(chamadas.pop(), ['copiar', { texto: v.texto }]);
});

test('AC 11: a linha do briefing leva ao próximo passo, e a ficha tem todas as ações dele', async () => {
  const apagar = [];
  const abertos = [];
  const respostas = [];
  const fichas = [];
  const b = {
    id: 'b1', estado: 'respondido', respondidoEm: '2026-09-30T12:00', cliente: { nome: MAU, empresa: 'Lume' }, servicoNome: 'Identidade Completa', propostaNumero: '2026-002', faltando: [], respostas: { a: 1 },
    link: 'https://x/b/abc', publicacao: { publicadaEm: '2026-09-28T10:00' }, projetos: [{ id: 'pj2', nome: 'Identidade visual, Lume' }],
  };
  const outros = [
    { ...b, id: 'b2', estado: 'rascunho', respondidoEm: null, respostas: null, link: null, publicacao: null, propostaNumero: null, projetos: [] },
    { ...b, id: 'b3', estado: 'enviado', respondidoEm: null, respostas: null },
    { ...b, id: 'b4', estado: 'incompleto', faltando: ['x', 'y'] },
  ];
  const chamadas = [];
  const { fn } = janela([...PECAS, ['const mandarBriefing = ', '`));\n'], ['const publicarBriefing = ', "');\n"], ['// LINHA DO BRIEFING', '// FIM DA LINHA DO BRIEFING'], ['// FICHA DO BRIEFING', '// FIM DA FICHA DO BRIEFING']], '{ linhaDoBriefing, abrirBriefing }', ({ document }) => ({
    chamar: async (c, d) => { chamadas.push([c, d]); return c === 'briefings' ? { lista: [b, ...outros] } : c === 'briefingMandar' ? { whatsapp: 'https://wa.me/55?text=oi', cliente: 'Iara' } : { url: 'https://x/b/novo' }; },
    botaoApagar: (...a) => { apagar.push(a); return document.createElement('button'); },
    abrirProjeto: (id) => abertos.push(id), verRespostas: (x) => respostas.push(x.id), abrirGaveta: (g) => fichas.push(g),
    guardarFicha: () => () => {}, fichaAberta: () => false, fecharGaveta: () => {}, abrirProposta: () => {}, aviso: () => {},
  }));
  const botoesDe = (el) => el.achar((x) => x.tagName === 'BUTTON');
  const passo = (x) => botoesDe(fn.linhaDoBriefing(x)).at(-1);

  const linha = fn.linhaDoBriefing(b);
  assert.deepEqual(linha.filhos.map((x) => x.textContent), [`${MAU}Lume · Identidade Completa`, 'Respondido', 'Identidade visual, Lume', 'Ver respostas'], 'nome escapado, serviço, situação, projeto e o passo');
  await linha.achar((x) => x.textContent === 'Identidade visual, Lume' && x.tagName === 'BUTTON')[0].clicar();
  assert.deepEqual(abertos, ['pj2']);
  assert.deepEqual([b, ...outros].map((x) => [fn.linhaDoBriefing(x).filhos[1].textContent, passo(x).textContent]), [['Respondido', 'Ver respostas'], ['Fora do ar', 'Pôr no ar'], ['Esperando resposta', 'Mandar'], ['Faltam 2 respostas', 'Ver respostas']]);
  await passo(b).clicar();
  assert.deepEqual(respostas, ['b1']);
  await passo(outros[0]).clicar();
  assert.deepEqual(chamadas.splice(0), [['briefingPublicar', { id: 'b2' }], ['copiar', { texto: 'https://x/b/novo' }]], 'pôr no ar já copia o link');
  await passo(outros[1]).clicar();
  assert.deepEqual(chamadas.splice(0), [['briefingMandar', { id: 'b3' }], ['abrirLink', { url: 'https://wa.me/55?text=oi' }]]);

  // a ficha: cada situação com as suas ações, e o apagar avisando das respostas
  const acoes = async (id) => { fichas.length = 0; await fn.abrirBriefing(id); return fichas[0].miolo[1].filhos; };
  assert.deepEqual((await acoes('b1')).map((x) => x.textContent), ['Ver respostas', 'Copiar link']);
  assert.deepEqual((await acoes('b2')).map((x) => x.textContent), ['Pôr no ar', 'Mandar no WhatsApp']);
  assert.deepEqual((await acoes('b3')).map((x) => x.textContent), ['Mandar no WhatsApp', 'Copiar link']);
  assert.equal(fichas[0].pe, null, 'no ar não se apaga: o núcleo recusa');
  assert.equal(apagar.length, 1);
  assert.deepEqual(apagar[0].slice(0, 3), ['este briefing', 'briefingApagar', { id: 'b2' }]);
  assert.match(apagar[0][4].pergunta, /respostas que ele já mandou somem junto/);
  chamadas.length = 0;
  await (await acoes('b1'))[1].clicar();
  assert.deepEqual(chamadas.pop(), ['copiar', { texto: 'https://x/b/abc' }]);
  // a lixeira de verdade: só ícone, com o verbo no tooltip
  const fonte = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'render', 'app.js'), 'utf8');
  assert.match(fonte, /h\('button', \{ class: 'icone apagar', title: `Apagar \$\{rotulo\}`/);
});

test('11.2 AC 9: comLinks — HTTPS:// vira https:// na URL; javascript, http e data seguem texto; www. em e-mail não é link', async () => {
  const { fn: comLinks, chamadas } = janela([LINKS], 'comLinks');
  const links = (texto) => comLinks(texto).filter((x) => x && x.className === 'link-texto');
  const abrir = async (texto) => {
    chamadas.length = 0;
    for (const l of links(texto)) await l.clicar();
    return chamadas.map((x) => x[1].url);
  };
  assert.deepEqual(await abrir('veja HTTPS://loja.example agora'), ['https://loja.example']);
  assert.deepEqual(await abrir('Https://Loja.example/Caminho'), ['https://Loja.example/Caminho'], 'só o esquema muda');
  assert.equal(links('HTTPS://loja.example')[0].textContent, 'HTTPS://loja.example', 'o texto mostrado é o que o cliente escreveu');
  for (const texto of ['JAVASCRIPT://alert(1)', 'javascript:alert(1)', 'http://loja.example', 'HTTP://loja.example', 'data:text/html,oi', 'contato@www.loja.example', 'iara@casa.example', 'xwww.loja.example']) {
    assert.deepEqual(links(texto), [], texto);
    assert.equal(comLinks(texto).map((x) => (typeof x === 'string' ? x : x.textContent)).join(''), texto, `${texto}: o texto fica inteiro`);
  }
  assert.deepEqual(await abrir('www.loja.example'), ['https://www.loja.example']);
  assert.deepEqual(await abrir('(www.loja.example)'), ['https://www.loja.example']);
  assert.deepEqual(await abrir('https://www.loja.example'), ['https://www.loja.example']);
  assert.deepEqual(await abrir('escreva para contato@www.loja.example ou veja www.loja.example'), ['https://www.loja.example'], 'o e-mail fica texto, o www solto é link');
  // toda URL que sai para o canal passa na trava do main.js (que não foi afrouxada)
  assert.ok(chamadas.every(([c, d]) => c === 'abrirLink' && /^https:\/\//.test(d.url)));
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'main.js'), 'utf8'), /abrirLink\(\{ url \}\) \{\n\s+if \(!\/\^https:\\\/\\\/\/\.test/, 'o canal segue só https');
});
