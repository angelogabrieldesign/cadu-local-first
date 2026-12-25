'use strict';

/**
 *  - **cobrança no dia seguinte**, e depois espaçada (D+1, D+3, D+7);
 *  - **quando o briefing volta**, uma mensagem que agradece e crava o prazo;
 *  - **a cobrança morre** quando a resposta chega.
 */

const { test } = require('node:test');
const assert = require('node:assert');

// Relógio congelado: o agradecimento nasce "hoje", e o prazo é contado a partir daí. Sem
// isto o teste passava no dia em que foi escrito e quebrava no seguinte.
process.env.DESIGN_HOJE = '2026-09-18';

const acoes = require('../src/core/acoes');
const propostas = require('../src/core/propostas');
const briefing = require('../src/core/briefing');
const agenda = require('../src/core/agenda');
const funil = require('../src/core/funil');
const { MARCA } = require('../src/core/marca');

function nuvemFalsa({ respostas = null } = {}) {
  return {
    exigirContaPessoal: async () => {},
    subirBriefing: async (b, { slug }) => {
      b.publicacao = { slug, url: `https://x/b/${slug}`, publicadaEm: '2026-09-15T10:00', retiradaEm: null };
      return b.publicacao;
    },
    lerRespostas: async () => respostas,
  };
}

async function comBriefingNoAr() {
  const base = {};
  const p = propostas.criar(base, { cliente: 'Helena Exemplo', empresa: 'Lume', contato: '+55 74 99999-0000', marcados: [{ id: 'completa' }], em: '2026-09-14' });
  p.acompanhamento = { sincronizadoEm: '2026-09-14T12:00', visitas: null, aceites: [{ em: '2026-09-14T11:00:00Z', opcao: 'Identidade Completa', adicionais: [], pedidos: [], unico: 1000, mensal: 0 }] };
  acoes.confirmar(base, p.numero);
  await acoes.publicarBriefing(base, p.numero, { nuvem: nuvemFalsa(), marca: MARCA, hoje: '2026-09-15' });
  return { base, proposta: p };
}

test('publicar o briefing já marca a cobrança: amanhã, em 3 dias e em uma semana', async () => {
  const { base } = await comBriefingNoAr();
  const marcados = agenda.listar(base, { estado: 'pendente' }).filter((t) => t.tipo.startsWith('briefing'));
  assert.deepStrictEqual(marcados.map((t) => [t.tipo, t.quando]).sort(), [
    ['briefing-d1', '2026-09-16'],
    ['briefing-d3', '2026-09-18'],
    ['briefing-d7', '2026-09-22'],
  ]);
});

test('a cobrança aparece no que fazer hoje, com o link e há quantos dias está parado', async () => {
  const { base } = await comBriefingNoAr();
  const linhas = funil.pendencias(base, { hoje: '2026-09-18', marca: MARCA });
  const linha = linhas.find((x) => String(x.tipo).startsWith('briefing'));

  assert.ok(linha, 'o toque do briefing entra na lista do dia');
  assert.strictEqual(linhas.filter((x) => String(x.tipo).startsWith('briefing')).length, 1, 'dois toques da mesma proposta são uma conversa só');
  assert.strictEqual(linha.tipo, 'briefing-d3', 'e o rótulo é o do toque mais recente');
  assert.match(linha.followup.texto, /há 3 dias/);
  assert.match(linha.followup.texto, /https:\/\/x\/b\//, 'o link do briefing vai junto');
  assert.match(linha.followup.texto, /sem ele eu não começo/);
  assert.ok(linha.followup.whatsapp, 'dá para mandar direto');
});

test('quando o briefing volta: para de cobrar e nasce o agradecimento com o prazo', async () => {
  const { base, proposta } = await comBriefingNoAr();
  const b = briefing.garantir(base)[0];
  const respostas = Object.fromEntries(b.perguntas.filter((x) => x.obrigatoria).map((x) => [x.id, 'respondido']));

  await acoes.sincronizarBriefings(base, { nuvem: nuvemFalsa({ respostas: { em: '2026-09-18T09:00', respostas } }) });

  const pendentes = agenda.listar(base, { estado: 'pendente' }).filter((t) => t.tipo.startsWith('briefing'));
  assert.deepStrictEqual(pendentes.map((t) => t.tipo), ['briefing-recebido'], 'a cobrança morre, o agradecimento nasce');

  const linha = funil.pendencias(base, { hoje: '2026-09-18', marca: MARCA }).find((x) => x.tipo === 'briefing-recebido');
  assert.match(linha.followup.texto, /Recebi o seu briefing/);
  assert.match(linha.followup.texto, /10 dias úteis/, 'o prazo é o da opção que ela escolheu');
  assert.match(linha.followup.texto, /02\/10\/2026/, 'e a data sai contada em dias úteis');
  assert.strictEqual(propostas.buscar(base, proposta.numero).status, 'aprovada');
});

test('o quadro do projeto sabe que está esperando o briefing', async () => {
  const { base } = await comBriefingNoAr();
  const projetos = require('../src/core/projetos');
  const [projeto] = projetos.listar(base, { hoje: '2026-09-18' });

  assert.ok(projeto.aguardandoBriefing, 'o projeto avisa que o briefing não voltou');
  assert.strictEqual(projeto.aguardandoBriefing.enviado, true);
  assert.match(projeto.aguardandoBriefing.url, /\/b\//);

  const briefingDoProjeto = briefing.garantir(base)[0];
  const respostas = Object.fromEntries(briefingDoProjeto.perguntas.filter((x) => x.obrigatoria).map((x) => [x.id, 'ok']));
  briefing.registrarRespostas(base, briefingDoProjeto.id, respostas, { em: '2026-09-18T10:00' });
  assert.strictEqual(projetos.listar(base, { hoje: '2026-09-18' })[0].aguardandoBriefing, null, 'respondido, a tarja some');
});
