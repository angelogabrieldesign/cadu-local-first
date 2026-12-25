'use strict';

const pagina = require('./pagina');

/**
 * Roda nos dois lados: o site na Cloudflare grava (a cada abertura e a cada aceite) e o app
 * lê. Por isso não toca em `process`, `fs` nem no relógio — a hora chega por parâmetro.
 */

const RETENCAO_DIAS = 60;

/**
 * Quando a Cloudflare apaga a proposta: o fim do último dia de validade, em Salvador.
 */
function expiracao(validaAte) {
  const [a, m, d] = validaAte.split('-').map(Number);
  return Math.floor(Date.UTC(a, m - 1, d + 1, 3, 0, 0) / 1000);
}

function expiracaoRegistros(validaAte) {
  return expiracao(validaAte) + RETENCAO_DIAS * 86400;
}

/** Celular ou computador, pelo navegador. Tablet conta como celular: é tela de toque. */
function dispositivo(userAgent) {
  return /Mobi|Android|iPhone|iPad|iPod/i.test(String(userAgent || '')) ? 'celular' : 'computador';
}

/** Soma uma abertura ao registro que já existe (ou começa um). `agora` em ISO UTC. */
function registrarVisita(atual, { agora, userAgent }) {
  const r = atual && typeof atual === 'object' ? atual : {};
  const tipo = dispositivo(userAgent);
  return {
    total: (Number(r.total) || 0) + 1,
    primeira: r.primeira || agora,
    ultima: agora,
    celular: (Number(r.celular) || 0) + (tipo === 'celular' ? 1 : 0),
    computador: (Number(r.computador) || 0) + (tipo === 'computador' ? 1 : 0),
  };
}

const inteiro = (v) => Number.isInteger(v) && v >= 0;

/**
 * A escolha do cliente, conferida contra a proposta e montada pelo MESMO código da página.
 *
 * O corpo vem do navegador, então nada nele é confiável: índice fora da proposta, tipo
 * errado ou lista gigante são recusados. O texto e os valores gravados saem de
 * `pagina.montarAceite` com os dados da própria proposta — não do que o navegador mandou.
 */
function montarRegistroAceite(p, { marca, corpo, agora }) {
  if (p.formato === 'direta') return require('./direta').registroAceite(p, { corpo, agora });
  const c = corpo && typeof corpo === 'object' ? corpo : {};
  if (!inteiro(c.opcao) || c.opcao >= p.opcoes.length) throw new Error('opção inválida');
  const adicionais = Array.isArray(c.adicionais) ? c.adicionais : [];
  if (adicionais.length > 50 || !adicionais.every((i) => inteiro(i) && i < (p.adicionais || []).length)) throw new Error('adicionais inválidos');
  const subs = {};
  const bruto = c.subescolhas && typeof c.subescolhas === 'object' ? c.subescolhas : {};
  for (const i of adicionais) {
    const lista = Array.isArray(bruto[i]) ? bruto[i] : [];
    const total = (p.adicionais[i].subopcoes || []).length;
    if (lista.length > 50 || !lista.every((j) => inteiro(j) && j < total)) throw new Error('sub-opções inválidas');
    subs[i] = [...new Set(lista)];
  }
  const unicos = [...new Set(adicionais)];
  const a = pagina.montarAceite(pagina.dadosDoAceite(p, marca), c.opcao, unicos, subs);
  return {
    em: agora,
    opcao: p.opcoes[c.opcao].nome,
    adicionais: unicos.filter((i) => p.adicionais[i].valor !== null).map((i) => p.adicionais[i].nome),
    pedidos: a.pedidos,
    unico: a.unico,
    mensal: a.mensal,
    texto: a.texto,
  };
}

module.exports = { RETENCAO_DIAS, expiracao, expiracaoRegistros, dispositivo, registrarVisita, montarRegistroAceite };
