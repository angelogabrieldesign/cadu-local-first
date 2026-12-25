'use strict';

process.env.DESIGN_HOJE = '2026-10-14T10:00';

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const store = require('../src/core/store/base');
const clientes = require('../src/core/clientes');
const projetos = require('../src/core/projetos');
const pessoal = require('../src/core/pessoal');
const sincronia = require('../src/core/sincronia');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'design-fixo-'));
after(() => fs.rmSync(TMP, { recursive: true, force: true }));

function baseComEu({ eus = 1 } = {}) {
  const base = store.baseVazia();
  const cli = clientes.criar(base, { nome: 'Rita Fictícia', empresa: 'Loja Fictícia', em: '2026-09-01' });
  const pj = projetos.criar(base, { clienteId: cli.id, nome: 'Instagram', tipo: 'social', em: '2026-09-02T10:00' });
  const lista = [];
  for (let i = 0; i < eus; i++) lista.push(clientes.criar(base, { nome: i ? `Alex ${i + 1}` : 'Alex', pessoal: true, em: `2026-09-0${3 + i}` }));
  return { base, cli, pjCliente: pj, eu: lista[0], eus: lista };
}

test('AC 1: o projeto fixo nasce UMA vez sob o cadastro "é você", com papel, histórico e aviso — sem roteiro, social, pessoal', () => {
  const { base, eu, pjCliente } = baseComEu();
  assert.equal(pessoal.projetoFixo(base, 'instagram').projeto, null, 'sem criar: não há');
  const a = pessoal.projetoFixo(base, 'instagram', { criar: true, em: '2026-10-14T10:00' });
  assert.equal(a.criado, true);
  assert.deepEqual([a.projeto.nome, a.projeto.tipo, a.projeto.pessoal, a.projeto.papel, a.projeto.clienteId, a.projeto.demandas.length], ['Instagram', 'social', true, 'instagram', eu.id, 0]);
  assert.deepEqual(a.projeto.historico.map((h) => h.texto), ['projeto aberto', 'criado para o seu Instagram']);
  assert.match(a.avisos[0], /criei o projeto Instagram \(pj-instagram-[0-9a-f]{6}\) no seu cadastro "é você" \(Alex\)/);
  assert.notEqual(a.projeto.id, pjCliente.id);
  assert.match(a.projeto.id, /^pj-instagram-[0-9a-f]{6}$/, 'id que não colide entre máquinas (QA 4)');
  const b = pessoal.projetoFixo(base, 'instagram', { criar: true });
  assert.equal(b.criado, false);
  assert.equal(b.projeto, a.projeto, 'cria uma vez só');
  assert.equal(projetos.garantir(base).filter((p) => p.papel === 'instagram').length, 1);
  projetos.editar(base, a.projeto.id, { nome: 'Meu Insta' });
  assert.equal(pessoal.projetoFixo(base, 'instagram').projeto, a.projeto);
});

test('papel que não existe é recusado, dizendo quais existem', () => {
  const { base } = baseComEu();
  assert.throws(() => pessoal.projetoFixo(base, 'tiktok', { criar: true }), /"tiktok" não é um papel — papéis: instagram$/);
});

test('base antiga: projeto com um papel que o app não usa mais segue como projeto comum, e "nenhum" tira o papel', () => {
  const { base, eu } = baseComEu();
  const p = projetos.criar(base, { clienteId: eu.id, nome: 'Comercial', tipo: 'outro', em: '2026-10-01T09:00' });
  p.papel = 'comercial';
  assert.equal(pessoal.rotuloDoPapel(p), '');
  assert.ok(projetos.listar(base, { status: 'aberto' }).some((x) => x.id === p.id), 'aparece em Projetos');
  assert.ok(pessoal.meus(base).some((x) => x.id === p.id));
  pessoal.marcarPapel(base, p.id, 'nenhum');
  assert.equal('papel' in p, false);
});

test('AC 1: sem cadastro "é você" recusa com o comando — e NÃO cria cliente nenhum', () => {
  const base = store.baseVazia();
  clientes.criar(base, { nome: 'Rita Fictícia', em: '2026-09-01' });
  assert.throws(() => pessoal.projetoFixo(base, 'instagram', { criar: true }), (e) => e.codigo === 'sem-eu' && /cliente novo --nome "Alex" --pessoal/.test(e.message));
  assert.equal(base.clientes.length, 1);
  assert.equal(projetos.garantir(base).length, 0);
  // cadastro "é você" arquivado não conta
  const eu = clientes.criar(base, { nome: 'Alex', pessoal: true, em: '2026-09-02' });
  eu.arquivado = true;
  assert.throws(() => pessoal.projetoFixo(base, 'instagram', { criar: true }), /não há cadastro "é você"/);
});

test('AC 1: mais de um cadastro "é você": usa o mais antigo e diz qual', () => {
  const { base, eus } = baseComEu({ eus: 2 });
  const f = pessoal.projetoFixo(base, 'instagram', { criar: true });
  assert.equal(f.projeto.clienteId, eus[0].id);
  assert.ok(f.avisos.some((a) => /há 2 cadastros "é você": usei o mais antigo, Alex \(c2\)/.test(a)), f.avisos.join(' | '));
});

test('AC 1: projeto com papel CONCLUÍDO não conta (nasce outro); pausado conta', () => {
  const { base } = baseComEu();
  const a = pessoal.projetoFixo(base, 'instagram', { criar: true }).projeto;
  projetos.editar(base, a.id, { status: 'pausado' });
  assert.equal(pessoal.projetoFixo(base, 'instagram', { criar: true }).projeto, a, 'pausado ainda é ele');
  projetos.editar(base, a.id, { status: 'concluido' });
  const b = pessoal.projetoFixo(base, 'instagram', { criar: true });
  assert.equal(b.criado, true);
  assert.notEqual(b.projeto, a);
  // apagado também não conta
  projetos.garantir(base).splice(projetos.garantir(base).indexOf(b.projeto), 1);
  assert.equal(pessoal.projetoFixo(base, 'instagram', { criar: true }).criado, true);
});

test('AC 1: marcar o papel num projeto que existe move o papel, com aviso; projeto de cliente e concluído recusam; "nenhum" tira', () => {
  const { base, eu, pjCliente } = baseComEu();
  const fixo = pessoal.projetoFixo(base, 'instagram', { criar: true }).projeto;
  const meu = projetos.criar(base, { clienteId: eu.id, nome: 'Perfil do estúdio', tipo: 'social', em: '2026-10-01T09:00' });
  const r = pessoal.marcarPapel(base, meu.id, 'instagram', { em: '2026-10-14T11:00' });
  assert.equal(meu.papel, 'instagram');
  assert.equal(fixo.papel, undefined);
  assert.deepEqual(r.avisos, [`o papel Instagram saiu de "Instagram" (${fixo.id})`]);
  assert.match(fixo.historico.at(-1).texto, new RegExp(`deixou de ser o projeto Instagram \\(passou para ${meu.id}\\)`));
  assert.equal(meu.historico.at(-1).texto, 'passou a ser o projeto Instagram');
  assert.equal(pessoal.projetoFixo(base, 'instagram').projeto, meu);
  assert.throws(() => pessoal.marcarPapel(base, pjCliente.id, 'instagram'), /é projeto de cliente — o papel Instagram só vale em projeto do seu cadastro "é você"/);
  assert.equal(pjCliente.papel, undefined);
  projetos.editar(base, fixo.id, { status: 'concluido' });
  assert.throws(() => pessoal.marcarPapel(base, fixo.id, 'instagram'), /está concluído/);
  assert.throws(() => pessoal.marcarPapel(base, meu.id, 'blog'), /"blog" não é um papel/);
  pessoal.marcarPapel(base, meu.id, 'nenhum');
  assert.equal(meu.papel, undefined);
  assert.equal(pessoal.rotuloDoPapel(fixo), '');
});

test('AC 11 + QA 4: o papel viaja com o projeto; os dois computadores criando o Instagram AO MESMO TEMPO, da mesma base — a fusão deixa os dois, nada se perde, projetoFixo usa o MAIS ANTIGO e avisa', () => {
  const dir = fs.mkdtempSync(path.join(TMP, 'dados-'));
  // a MESMA base nos dois (é assim que a sincronia deixa): o próximo pjN seria o mesmo
  const inicio = JSON.stringify(baseComEu().base);
  const mac = JSON.parse(inicio);
  const pc = JSON.parse(inicio);
  const doMac = pessoal.projetoFixo(mac, 'instagram', { criar: true, em: '2026-10-14T10:00' }).projeto;
  const doPc = pessoal.projetoFixo(pc, 'instagram', { criar: true, em: '2026-10-14T10:01' }).projeto;
  assert.notEqual(doMac.id, doPc.id, 'sem forçar: os ids não colidem');
  projetos.adicionar(pc, doPc.id, { titulo: 'Post feito à mão no PC' });
  const regs = sincronia.decompor(pc, dir);
  assert.equal(regs[`projetos/${doPc.id}`].papel, 'instagram');
  for (const [k, v] of Object.entries(regs)) if (k.startsWith('projetos/')) sincronia.aplicar(mac, k, JSON.parse(JSON.stringify(v)), false, dir);
  const ambos = projetos.garantir(mac).filter((p) => p.papel === 'instagram');
  assert.equal(ambos.length, 2, 'a fusão deixa os dois');
  assert.ok(ambos.find((p) => p.id === doPc.id).demandas.some((d) => d.titulo === 'Post feito à mão no PC'), 'a tarefa do PC não some');
  const f = pessoal.projetoFixo(mac, 'instagram', { criar: true });
  assert.equal(f.projeto.id, doMac.id, 'o mais antigo');
  assert.equal(f.criado, false);
  assert.match(f.avisos[0], new RegExp(`há 2 projetos Instagram \\(${doMac.id}, ${doPc.id}\\): usei o mais antigo, ${doMac.id} — arquive \\(conclua\\) os outros`));
});

test('QA 4: o Mac cria o Instagram, o PC cria um projeto de CLIENTE ao mesmo tempo — nenhum cai em cima do outro; projeto de cliente com papel não conta', () => {
  const dir = fs.mkdtempSync(path.join(TMP, 'dados-'));
  const inicio = JSON.stringify(baseComEu().base);
  const mac = JSON.parse(inicio);
  const pc = JSON.parse(inicio);
  const insta = pessoal.projetoFixo(mac, 'instagram', { criar: true, em: '2026-10-14T10:00' }).projeto;
  insta.rodadas = [{ id: 'rd1', agente: 'prancha', estado: 'pronta', em: '2026-10-14T10:00', ms: 1, maquina: 'mac', tarefas: [] }];
  const doCliente = projetos.criar(pc, { clienteId: 'c1', nome: 'Site da loja', tipo: 'site', em: '2026-10-14T10:01' });
  for (const [k, v] of Object.entries(sincronia.decompor(pc, dir))) if (k.startsWith('projetos/')) sincronia.aplicar(mac, k, JSON.parse(JSON.stringify(v)), false, dir);
  const daqui = projetos.garantir(mac);
  assert.equal(daqui.find((p) => p.id === insta.id).rodadas[0].agente, 'prancha', 'a rodada continua no Instagram');
  assert.equal(daqui.find((p) => p.id === doCliente.id).nome, 'Site da loja');
  assert.equal(daqui.find((p) => p.id === doCliente.id).papel, undefined);
  assert.equal(pessoal.projetoFixo(mac, 'instagram').projeto.id, insta.id);
  // um projeto de cliente que chegou com o papel (base antiga) não é o fixo
  daqui.find((p) => p.id === doCliente.id).papel = 'instagram';
  projetos.editar(mac, insta.id, { status: 'concluido' });
  assert.equal(pessoal.projetoFixo(mac, 'instagram').projeto, null);
});
