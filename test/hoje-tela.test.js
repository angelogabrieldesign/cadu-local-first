'use strict';

/** A tela Hoje: as funções REAIS da janela, recortadas de `app.js`, com um DOM mínimo. */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const APP = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'render', 'app.js'), 'utf8');
const trecho = (ini, fim) => {
  const i = APP.indexOf(ini);
  const j = APP.indexOf(fim, i);
  assert.ok(i >= 0 && j > i, `achei "${ini}" em app.js`);
  return APP.slice(i, j);
};
const HOJE = '2026-08-18';
const ROTULOS = { 'a-fazer': 'A fazer', fazendo: 'Fazendo', 'com-cliente': 'Com o cliente', pronto: 'Pronto' };

function janela() {
  const visto = { chamadas: [], abertas: [], avisos: [], recargas: 0 };
  const h = (tag, attrs, ...filhos) => {
    const el = { tag, attrs: attrs || {}, filhos: filhos.flat(Infinity).filter(Boolean), cliques: [], addEventListener: (_, f) => el.cliques.push(f) };
    if (el.attrs.onclick) el.cliques.push(el.attrs.onclick);
    return el;
  };
  const texto = (el) => (typeof el === 'string' ? el : el.filhos.map(texto).join('|'));
  const fonte = [
    trecho('const situacao =', '/** Título, uma contagem'),
    trecho('const nomeLink =', 'const numerosEmFila'),
    trecho('const MESES =', 'const hojeISO'),
    trecho('const oDia =', 'const dataCurta'),
    trecho('function prazoFalado(', 'const quando'),
    trecho('const chaveDaConversa =', 'function blocoAgora('),
    'return { prazoFalado, situacaoDaTarefa, linhaDaTarefa, tituloDaConversa, chaveDaConversa };',
  ].join('\n');
  const api = new Function('h', 'icone', 'chamar', 'executar', 'avisoComAcao', 'abrirDemanda', 'recarregar', fonte)(
    h, () => null,
    async (canal, d) => { visto.chamadas.push([canal, d]); return visto.falha ? undefined : d.demandaId; },
    async (_b, f) => f(),
    (t, _r, acao) => visto.avisos.push([t, acao]),
    (p, d) => visto.abertas.push([p, d]),
    () => { visto.recargas += 1; });
  return { ...api, visto, texto };
}

const TAREFA = { id: 'd1', projetoId: 'pj1', titulo: 'Cardápio de mesa', cliente: 'Iara', projeto: 'Cardápio', etapa: 'com-cliente', prazo: '2026-08-14', atrasada: true, prioridade: 'normal', designerId: null, quemFaz: 'Alex' };

test('o prazo se lê como se fala, inclusive na virada do mês', () => {
  const { prazoFalado } = janela();
  assert.deepEqual(['2026-08-14', '2026-08-17', HOJE, '2026-08-19', '2026-09-01', null].map((d) => prazoFalado(d, HOJE)), ['há 4 dias', 'há 1 dia', 'hoje', 'amanhã', '1 set', 'sem prazo']);
  assert.equal(prazoFalado('2027-01-01', '2026-12-31'), 'amanhã');
});

test('a situação separa o atraso seu do silêncio do cliente', () => {
  const { situacaoDaTarefa, texto } = janela();
  const de = (t) => { const s = situacaoDaTarefa({ ...TAREFA, ...t }, ROTULOS); return [s.attrs.class.trim(), texto(s)]; };
  assert.deepEqual(de({}), ['situacao atrasada', '|Não respondeu']);
  assert.deepEqual(de({ etapa: 'fazendo' }), ['situacao atrasada', '|Atrasada']);
  assert.deepEqual(de({ atrasada: false }), ['situacao cliente', '|Com o cliente']);
  assert.deepEqual(de({ atrasada: false, etapa: 'a-fazer' }), ['situacao fila', '|A fazer']);
  assert.deepEqual(de({ atrasada: false, etapa: 'fazendo' }), ['situacao', '|Fazendo']);
});

test('concluir na linha move a tarefa certa para pronto, avisa com o caminho dela e recarrega', async () => {
  const j = janela();
  const linha = j.linhaDaTarefa(TAREFA, { hoje: HOJE, rotulos: ROTULOS });
  const concluir = linha.filhos[0];
  assert.equal(concluir.attrs['aria-label'], 'Concluir Cardápio de mesa');
  await concluir.cliques[0]();
  assert.deepEqual(j.visto.chamadas, [['projetoMover', { id: 'pj1', demandaId: 'd1', etapa: 'pronto' }]]);
  assert.equal(j.visto.recargas, 1);
  assert.equal(j.visto.avisos[0][0], 'Concluída: Cardápio de mesa');
  j.visto.avisos[0][1]();
  assert.deepEqual(j.visto.abertas, [['pj1', 'd1']]);

  const k = janela();
  k.visto.falha = true;
  await k.linhaDaTarefa(TAREFA, { hoje: HOJE, rotulos: ROTULOS }).filhos[0].cliques[0]();
  assert.deepEqual([k.visto.recargas, k.visto.avisos.length], [0, 0], 'se o núcleo recusou, nada de "Concluída"');
});

test('a linha diz quem faz só quando é designer, e a prioridade só quando foge da normal', () => {
  const j = janela();
  const detalhe = (t) => j.texto(j.linhaDaTarefa({ ...TAREFA, ...t }, { hoje: HOJE, rotulos: ROTULOS }));
  assert.doesNotMatch(detalhe({}), /Alex|prioridade/);
  assert.match(detalhe({ designerId: 'ds1', quemFaz: 'João', prioridade: 'alta' }), /Iara · Cardápio · João · prioridade alta/);
});

test('duas mensalidades do mesmo cliente são duas conversas', () => {
  const { chaveDaConversa, tituloDaConversa } = janela();
  const a = { tipo: 'mensalidade', toqueId: 't1', cliente: 'Lia' };
  assert.notEqual(chaveDaConversa(a), chaveDaConversa({ ...a, toqueId: 't2' }));
  assert.deepEqual(['mensalidade', 'aceite', 'abriu'].map((tipo) => tituloDaConversa({ tipo, cliente: 'Lia' })), ['Cobrar Lia', 'Confirmar o fechamento: Lia', 'Falar com Lia']);
});
