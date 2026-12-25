'use strict';

const propostas = require('./propostas');

/**
 * (Não confundir com `modelos.js`, que são as narrativas da página — "Identidade Visual",
 * "Por que ter". Aqui é o molde dos parâmetros de uma proposta.)
 */

/** Os campos de `propostas.criar` que um modelo pode guardar. */
const CAMPOS = ['tipo', 'marcados', 'pacotes', 'extras', 'outros', 'prazoDias', 'validadeDias', 'validadeUteis', 'observacao', 'contratoMinimoMeses', 'portfolioIds', 'ocultar', 'secoesPersonalizadas'];

const idDe = (nome) => String(nome || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function garantir(base) {
  if (!Array.isArray(base.modelosProposta)) base.modelosProposta = [];
  return base.modelosProposta;
}

function buscar(base, nome) {
  const m = garantir(base).find((x) => x.id === idDe(nome));
  if (!m) throw new Error(`modelo "${nome}" não existe — veja com: modelo lista`);
  return m;
}

/** Só os campos conhecidos, e só os que vieram preenchidos. */
function limpar(params) {
  const saida = {};
  for (const k of CAMPOS) if (params[k] !== undefined && params[k] !== null) saida[k] = JSON.parse(JSON.stringify(params[k]));
  return saida;
}

/**
 * Os parâmetros de uma proposta que já existe, para virar modelo.
 */
function deProposta(p) {
  const personalizada = p.tipo === 'personalizada';
  const umServico = p.opcoes.filter((o) => o.servicoIds.length === 1);
  const pacotes = p.opcoes.filter((o) => o.servicoIds.length > 1);
  return limpar({
    tipo: p.tipo,
    marcados: umServico.map((o) => ({
      id: o.servicoIds[0],
      ...(personalizada && o.valor !== o.precoTabela ? { valor: o.valor } : {}),
      ...(personalizada && o.quantidade && o.quantidade !== o.quantidadeTabela ? { quantidade: o.quantidade } : {}),
    })),
    pacotes: pacotes.map((o) => ({ nome: o.nome, ids: o.servicoIds, ...(o.valor !== o.precoTabela ? { valor: o.valor } : {}) })),
    extras: (p.adicionais || []).filter((a) => !a.subopcoes).map((a) => ({ nome: a.nome, valor: a.valor === null ? 'consultar' : a.valor, ...(a.por ? { por: a.por } : {}) })),
    outros: (p.adicionais || []).filter((a) => a.subopcoes).map((a) => a.nome),
    validadeDias: p.validadeDias,
    validadeUteis: p.validadeUteis || undefined,
    observacao: p.observacao || undefined,
    contratoMinimoMeses: p.contratoMinimoMeses || undefined,
    portfolioIds: (p.ocultar || []).includes('portfolio') ? undefined : (p.portfolio || []).map((i) => i.id).filter(Boolean),
    ocultar: p.ocultar,
    secoesPersonalizadas: p.secoesPersonalizadas,
  });
}

/**
 * Salva (ou substitui, com `substituir`) um modelo. Antes de salvar, gera uma proposta de
 * teste numa cópia da base: modelo com serviço que não existe ou pacote misturado dá erro
 * AGORA, não no dia de mandar proposta para um cliente.
 */
function salvar(base, nome, params, { substituir = false } = {}) {
  const id = idDe(nome);
  if (!id) throw new Error('o modelo precisa de um nome');
  const lista = garantir(base);
  const existente = lista.find((m) => m.id === id);
  if (existente && !substituir) throw new Error(`já existe o modelo "${id}" — use --substituir para trocar`);
  const guardados = limpar(params);
  if (!(guardados.marcados || []).length && !(guardados.pacotes || []).length) throw new Error('o modelo precisa de pelo menos um serviço ou pacote');
  const copia = JSON.parse(JSON.stringify(base));
  propostas.criar(copia, { ...guardados, cliente: 'Teste do modelo' });
  const modelo = { id, nome: String(nome).trim(), params: guardados };
  if (existente) Object.assign(existente, modelo);
  else lista.push(modelo);
  return modelo;
}

/** Os parâmetros para `propostas.criar`: o modelo, com o que foi passado na hora por cima. */
function aplicar(base, nome, porCima = {}) {
  const m = buscar(base, nome);
  return { ...JSON.parse(JSON.stringify(m.params)), ...limpar(porCima) };
}

function remover(base, nome) {
  const m = buscar(base, nome);
  base.modelosProposta = garantir(base).filter((x) => x !== m);
  return m;
}

module.exports = { CAMPOS, idDe, garantir, buscar, deProposta, salvar, aplicar, remover };
