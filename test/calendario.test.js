'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const calendario = require('../src/core/calendario');
const projetos = require('../src/core/projetos');
const clientes = require('../src/core/clientes');
const pessoal = require('../src/core/pessoal');

function cenario() {
  const base = {};
  const eu = clientes.criar(base, { nome: 'Alex Nunes', empresa: 'Estúdio Exemplo', pessoal: true, em: '2026-09-01' });
  eu.pessoal = true;
  const ig = projetos.criar(base, { clienteId: eu.id, nome: 'Estúdio Exemplo', tipo: 'social', pessoal: true, em: '2026-10-01T09:00' });
  pessoal.marcarPapel(base, ig.id, 'instagram');
  const tresD = projetos.criar(base, { clienteId: eu.id, nome: 'oficina3d', tipo: 'social', pessoal: true, em: '2026-10-01T09:00' });
  projetos.adicionar(base, tresD.id, { titulo: 'do 3D', prazo: '2026-10-27', formatos: ['estatico'] });
  return { base, ig };
}

test('a semana: segunda a domingo, só o projeto Instagram, com "sem data" e "atrasados"', () => {
  const { base, ig } = cenario();
  const seg = projetos.adicionar(base, ig.id, { titulo: 'Logo em 3 passos', prazo: '2026-10-27', formatos: ['carrossel'] });
  projetos.adicionar(base, ig.id, { titulo: 'sem dia', formatos: ['estatico'] });
  projetos.adicionar(base, ig.id, { titulo: 'passou', prazo: '2026-10-20', formatos: ['estatico'] });
  const s = calendario.semana(base, '2026-10-29', { hoje: '2026-10-24' });
  assert.deepStrictEqual([s.inicio, s.fim], ['2026-10-26', '2026-11-01']);
  const terca = s.dias.find((d) => d.dia === '2026-10-27');
  assert.deepStrictEqual(terca.posts.map((p) => p.titulo), ['Logo em 3 passos'], 'a peça do 3D não entra');
  assert.strictEqual(terca.posts[0].id, seg.id);
  assert.strictEqual(terca.posts[0].hora, '18:00', 'sem hora escolhida, 18:00');
  assert.deepStrictEqual(s.semData.map((p) => p.titulo), ['sem dia']);
  assert.deepStrictEqual(s.atrasados.map((p) => p.titulo), ['passou']);
});

test('arrastar muda o dia e guarda a hora; "-" tira o dia', () => {
  const { base, ig } = cenario();
  const p = projetos.adicionar(base, ig.id, { titulo: 'A', prazo: '2026-10-27', formatos: ['estatico'] });
  calendario.definirHora(base, p.id, '09:30');
  calendario.moverPara(base, p.id, '2026-10-29');
  assert.deepStrictEqual([p.prazo, p.hora], ['2026-10-29', '09:30']);
  calendario.moverPara(base, p.id, null);
  assert.strictEqual(p.prazo, null);
  assert.throws(() => calendario.moverPara(base, p.id, '2026-02-31'), /data/);
  assert.throws(() => calendario.definirHora(base, p.id, '25:00'), /hora/);
});

test('legenda por rede, com o limite e os avisos', () => {
  const { base, ig } = cenario();
  const p = projetos.adicionar(base, ig.id, { titulo: 'A', prazo: '2026-10-27', formatos: ['estatico'] });
  let post = calendario.post(base, p.id);
  assert.deepStrictEqual(post.redes, ['instagram'], 'Instagram primeiro (decisão dele)');
  assert.deepStrictEqual(post.avisos, [{ rede: 'instagram', aviso: 'falta a legenda' }]);
  calendario.escreverLegenda(base, p.id, 'instagram', 'x'.repeat(2300));
  assert.match(calendario.post(base, p.id).avisos[0].aviso, /2300 caracteres \(máximo 2200\)/);
  calendario.escreverLegenda(base, p.id, 'instagram', 'Três passos para uma logo que dura.');
  post = calendario.post(base, p.id);
  assert.deepStrictEqual(post.avisos, []);
  assert.deepStrictEqual(calendario.kit(base, p.id, 'instagram'), { rede: 'instagram', legenda: 'Três passos para uma logo que dura.' });
  assert.throws(() => calendario.escreverLegenda(base, p.id, 'tiktok', 'x'), /não vai para/);
});

test('postado é ele quem marca, rede por rede — e o post postado sai dos atrasados', () => {
  const { base, ig } = cenario();
  const p = projetos.adicionar(base, ig.id, { titulo: 'passou', prazo: '2026-10-20', formatos: ['estatico'] });
  assert.strictEqual(calendario.semana(base, '2026-10-24', { hoje: '2026-10-24' }).atrasados.length, 1);
  calendario.marcarPostado(base, p.id, 'instagram', { em: '2026-10-20T18:05' });
  assert.deepStrictEqual(calendario.post(base, p.id).postado, { instagram: '2026-10-20T18:05' });
  assert.strictEqual(calendario.semana(base, '2026-10-24', { hoje: '2026-10-24' }).atrasados.length, 0);
  calendario.marcarPostado(base, p.id, 'instagram', { desfazer: true });
  assert.deepStrictEqual(calendario.post(base, p.id).postado, {});
});

test('sem projeto Instagram, o calendário diz como ligar', () => {
  const base = {};
  assert.throws(() => calendario.semana(base, '2026-10-24'), /projeto editar <id> --papel instagram/);
});
