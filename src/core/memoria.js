'use strict';

const tempo = require('./tempo');

/**
 * Nota solta vira arquivo morto. Aqui cada lembrança tem um **assunto** — e é pelo assunto que
 * ela entra no contexto certo: a regra de prazo aparece quando se fala de prazo, o jeito de
 * escrever aparece quando se escreve para cliente. Memória que não sabe quando aparecer é
 * memória que ninguém lê.
 *
 * Dado de cliente (briefing, reunião, proposta) já mora no seu lugar e é buscado de lá. Isto é
 * só o que é DELE: como trabalha, o que cobra, o que já decidiu que não faz mais.
 */

const ASSUNTOS = {
  processo: 'Como eu trabalho',
  precos: 'Preços e condições',
  prazos: 'Prazos',
  linguagem: 'Como eu escrevo',
  apresentacao: 'Padrão de apresentação',
  clientes: 'Tipos de cliente',
  decisoes: 'Decisões que eu já tomei',
  ferramentas: 'Ferramentas e arquivos',
};

const texto = (t) => String(t ?? '').trim();

function garantir(base) {
  if (!Array.isArray(base.memoria)) base.memoria = [];
  return base.memoria;
}

function buscar(base, id) {
  const m = garantir(base).find((x) => x.id === id);
  if (!m) throw new Error(`lembrança "${id}" não encontrada — veja com: memoria lista`);
  return m;
}

function proximoId(base) {
  const nums = garantir(base).map((m) => Number(String(m.id).replace(/^mem/, ''))).filter(Number.isFinite);
  return `mem${nums.length ? Math.max(...nums) + 1 : 1}`;
}

/**
 * Guarda uma lembrança.
 */
const MOMENTOS = ['sempre', 'proposta', 'briefing', 'producao', 'aprovacao', 'entrega', 'pos-venda'];

function guardar(base, { assunto, titulo, conteudo, quando = ['sempre'], em = tempo.agora() }) {
  if (!ASSUNTOS[assunto]) throw new Error(`assunto inválido: "${assunto}" (use ${Object.keys(ASSUNTOS).join(', ')})`);
  const t = texto(titulo);
  const c = texto(conteudo);
  if (!t) throw new Error('a lembrança precisa de um título — é por ele que você a encontra depois');
  if (!c) throw new Error('a lembrança está vazia');
  const momentos = [].concat(quando).filter((x) => MOMENTOS.includes(x));
  if (!momentos.length) throw new Error(`momento inválido (use ${MOMENTOS.join(', ')})`);

  const m = {
    id: proximoId(base),
    assunto,
    titulo: t,
    conteudo: c,
    quando: momentos,
    usos: 0,
    criadoEm: em,
    revisadoEm: em,
  };
  garantir(base).push(m);
  return m;
}

function editar(base, id, campos, { em = tempo.agora() } = {}) {
  const m = buscar(base, id);
  if (campos.assunto !== undefined) {
    if (!ASSUNTOS[campos.assunto]) throw new Error(`assunto inválido: "${campos.assunto}"`);
    m.assunto = campos.assunto;
  }
  if (campos.titulo !== undefined) {
    if (!texto(campos.titulo)) throw new Error('a lembrança precisa de um título');
    m.titulo = texto(campos.titulo);
  }
  if (campos.conteudo !== undefined) {
    if (!texto(campos.conteudo)) throw new Error('a lembrança está vazia');
    m.conteudo = texto(campos.conteudo);
  }
  if (campos.quando !== undefined) {
    const momentos = [].concat(campos.quando).filter((x) => MOMENTOS.includes(x));
    if (!momentos.length) throw new Error('momento inválido');
    m.quando = momentos;
  }
  m.revisadoEm = em;
  return m;
}

function esquecer(base, id) {
  const m = buscar(base, id);
  base.memoria = garantir(base).filter((x) => x !== m);
  return m;
}

/** As lembranças que valem num momento. `contar` marca que foram usadas. */
function paraMomento(base, momento, { contar = false } = {}) {
  const lista = garantir(base).filter((m) => m.quando.includes('sempre') || m.quando.includes(momento));
  if (contar) for (const m of lista) m.usos += 1;
  return lista.sort((a, b) => Object.keys(ASSUNTOS).indexOf(a.assunto) - Object.keys(ASSUNTOS).indexOf(b.assunto));
}

function listar(base, { assunto = null } = {}) {
  return garantir(base)
    .filter((m) => assunto === null || m.assunto === assunto)
    .sort((a, b) => Object.keys(ASSUNTOS).indexOf(a.assunto) - Object.keys(ASSUNTOS).indexOf(b.assunto) || a.titulo.localeCompare(b.titulo, 'pt-BR'));
}

/** A memória escrita em texto, para entrar num contexto. Vazia devolve string vazia. */
function emTexto(base, momento, { contar = false } = {}) {
  const lista = paraMomento(base, momento, { contar });
  if (!lista.length) return '';
  const porAssunto = new Map();
  for (const m of lista) {
    if (!porAssunto.has(m.assunto)) porAssunto.set(m.assunto, []);
    porAssunto.get(m.assunto).push(m);
  }
  const partes = ['## Como eu trabalho'];
  for (const [assunto, itens] of porAssunto) {
    partes.push(`\n### ${ASSUNTOS[assunto]}`);
    for (const m of itens) partes.push(`**${m.titulo}** — ${m.conteudo}`);
  }
  return partes.join('\n');
}

/**
 * O começo da memória, a partir do que o app já sabe.
 */
function sugestoes(base) {
  const servicos = Array.isArray(base.servicos) ? base.servicos : [];
  const ativos = servicos.filter((s) => s.ativo !== false);
  const ideias = [];

  if (ativos.length) {
    ideias.push({
      assunto: 'precos',
      titulo: 'Tabela de serviços',
      conteudo: ativos.map((s) => `- ${s.nome}: ${s.preco ? `R$ ${s.preco}` : 'a consultar'}${s.prazoDias ? `, ${s.prazoDias} dias úteis` : ''}`).join('\n'),
      quando: ['proposta'],
    });
  }
  ideias.push({
    assunto: 'processo',
    titulo: 'A ordem do trabalho',
    conteudo: 'Proposta → aceite → sinal de 50% → briefing → produção → aprovação por peça → saldo → entrega no Drive.',
    quando: ['sempre'],
  });
  ideias.push({
    assunto: 'decisoes',
    titulo: 'Nada vai ao cliente sem revisão interna',
    conteudo: 'Trabalho de designer passa por mim antes de ir ao cliente. O controle criativo final é meu.',
    quando: ['producao', 'aprovacao'],
  });
  return ideias.filter((i) => !garantir(base).some((m) => m.titulo === i.titulo));
}

module.exports = { ASSUNTOS, MOMENTOS, garantir, buscar, guardar, editar, esquecer, paraMomento, listar, emTexto, sugestoes };
