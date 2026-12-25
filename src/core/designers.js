'use strict';

const { EU } = require('./marca');
const tempo = require('./tempo');
const { numeroBR } = require('./numero');

const texto = (t) => String(t ?? '').trim();

const RESPONSAVEL_PADRAO = EU;

/** O nome de quem faz uma demanda. Serve para a lista, o cartão, o quadro e a CLI. */
const nomeDoResponsavel = (demanda) => texto(demanda && demanda.responsavel) || RESPONSAVEL_PADRAO;

function garantir(base) {
  if (!Array.isArray(base.designers)) base.designers = [];
  return base.designers;
}

function buscar(base, id) {
  const d = garantir(base).find((x) => x.id === id);
  if (!d) throw new Error(`designer "${id}" não encontrado — veja com: designer lista`);
  return d;
}

function proximoId(base) {
  const nums = garantir(base).map((d) => Number(String(d.id).replace(/^ds/, ''))).filter(Number.isFinite);
  return `ds${nums.length ? Math.max(...nums) + 1 : 1}`;
}

const chave = (t) => texto(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function encontrarPorNome(base, nome) {
  return garantir(base).find((d) => chave(d.nome) === chave(nome)) || null;
}

function criar(base, { nome, contato = '', email = '', especialidades = [], capacidade = 3, valorPadrao = null, observacao = '', em = tempo.hoje() }) {
  const n = texto(nome);
  if (!n) throw new Error('o designer precisa de um nome');
  // A mensagem mostra o nome COMO ESTÁ CADASTRADO, não como foi digitado: "já existe joão"
  // não ajuda ninguém a encontrar o "João" que está lá.
  const repetido = encontrarPorNome(base, n);
  if (repetido) throw new Error(`já existe ${repetido.nome} na equipe (${repetido.id})`);
  const d = {
    id: proximoId(base),
    nome: n,
    contato: texto(contato),
    email: texto(email),
    especialidades: [].concat(especialidades).map(texto).filter(Boolean),
    capacidade: Number(capacidade) || 0,
    valorPadrao: valorPadrao === null || valorPadrao === undefined || valorPadrao === '' ? null : numeroBR(valorPadrao),
    observacao: texto(observacao),
    ativo: true,
    criadoEm: tempo.exigirData(em),
  };
  garantir(base).push(d);
  return d;
}

function editar(base, id, campos) {
  const d = buscar(base, id);
  if (campos.nome !== undefined) {
    const n = texto(campos.nome);
    if (!n) throw new Error('o designer precisa de um nome');
    const outro = encontrarPorNome(base, n);
    if (outro && outro !== d) throw new Error(`já existe ${outro.nome} na equipe (${outro.id})`);
    d.nome = n;
  }
  for (const k of ['contato', 'email', 'observacao']) if (campos[k] !== undefined) d[k] = texto(campos[k]);
  if (campos.especialidades !== undefined) d.especialidades = [].concat(campos.especialidades).map(texto).filter(Boolean);
  if (campos.capacidade !== undefined) d.capacidade = Number(campos.capacidade) || 0;
  if (campos.valorPadrao !== undefined) d.valorPadrao = campos.valorPadrao === null || campos.valorPadrao === '' ? null : numeroBR(campos.valorPadrao);
  if (campos.ativo !== undefined) d.ativo = Boolean(campos.ativo);
  return d;
}

function inativar(base, id, { ativo = false } = {}) {
  return editar(base, id, { ativo });
}

function apagar(base, id) {
  const d = buscar(base, id);
  const temDemanda = (base.projetos || []).some((p) => p.demandas.some((x) => x.designerId === d.id));
  if (temDemanda) throw new Error(`${d.nome} já recebeu demanda — inative em vez de apagar, para não perder o histórico`);
  base.designers = garantir(base).filter((x) => x !== d);
  return d;
}

/**
 * O que está na mão de cada um — o "painel do designer" do plano.
 *
 * `emAberto` é o que conta para a capacidade: o que já foi entregue não ocupa lugar. E
 * `atrasadas` é o número que interessa numa conversa, então sai separado das outras contagens.
 */
function carga(base, id, { hoje = tempo.hoje() } = {}) {
  const projetos = Array.isArray(base.projetos) ? base.projetos : [];
  const minhas = [];
  for (const p of projetos) {
    for (const d of p.demandas) {
      if (d.designerId !== id) continue;
      minhas.push({ ...d, projetoId: p.id, projeto: p.nome, clienteId: p.clienteId });
    }
  }
  const por = (etapa) => minhas.filter((d) => d.etapa === etapa).length;
  const concluidas = minhas.filter((d) => d.etapa === 'pronto');
  const emAberto = minhas.filter((d) => d.etapa !== 'pronto');
  return {
    total: minhas.length,
    aFazer: por('a-fazer'),
    fazendo: por('fazendo'),
    emRevisao: por('revisao'),
    comCliente: por('com-cliente'),
    ajustes: por('ajustes'),
    concluidas: concluidas.length,
    emAberto: emAberto.length,
    atrasadas: emAberto.filter((d) => d.prazo && d.prazo < hoje).length,
    custoEmAberto: Math.round(emAberto.reduce((s, d) => s + (d.custo || 0), 0) * 100) / 100,
    custoPago: Math.round(concluidas.reduce((s, d) => s + (d.custo || 0), 0) * 100) / 100,
    demandas: minhas,
  };
}

function listar(base, { ativos = null, hoje = tempo.hoje() } = {}) {
  return garantir(base)
    .filter((d) => ativos === null || d.ativo === ativos)
    .map((d) => {
      const c = carga(base, d.id, { hoje });
      return { ...d, carga: c, lotado: Boolean(d.capacidade && c.emAberto >= d.capacidade) };
    })
    .sort((a, b) => Number(b.ativo) - Number(a.ativo) || b.carga.atrasadas - a.carga.atrasadas || a.nome.localeCompare(b.nome, 'pt-BR'));
}

module.exports = { RESPONSAVEL_PADRAO, nomeDoResponsavel, garantir, buscar, encontrarPorNome, criar, editar, inativar, apagar, carga, listar };
