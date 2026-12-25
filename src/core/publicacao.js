'use strict';

const crypto = require('node:crypto');
const { numeroWa } = require('./pagina');
const portfolio = require('./portfolio');
const briefing = require('./briefing');
const tempo = require('./tempo');
// A conta da expiração mora em acompanhamento.js, que o site na Cloudflare também usa.
const { expiracao } = require('./acompanhamento');

/**
 * Pôr uma proposta no ar — e tirar.
 *
 * Este módulo só decide O QUE vai e ATÉ QUANDO. Quem conversa com a Cloudflare é a CLI,
 * pelo wrangler — aqui dentro tudo é testável sem rede.
 */

const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
const TAMANHO_SLUG = 14;

/**
 * O pedaço do link: `k7Qx9mR2aB4c`.
 *
 * A rejeição de bytes acima do múltiplo do alfabeto evita viés: `byte % 57` sozinho faria
 * as primeiras letras saírem mais que as outras.
 */
function gerarSlug(aleatorio = crypto.randomBytes) {
  const limite = 256 - (256 % ALFABETO.length);
  let slug = '';
  while (slug.length < TAMANHO_SLUG) {
    for (const b of aleatorio(TAMANHO_SLUG * 2)) {
      if (b < limite && slug.length < TAMANHO_SLUG) slug += ALFABETO[b % ALFABETO.length];
    }
  }
  return slug;
}

/**
 * O que sobe para a Cloudflare: só o que a página mostra.
 */
function payload(p) {
  return {
    numero: p.numero,
    modelos: p.modelos,
    ocultar: p.ocultar || [],
    secoesPersonalizadas: p.secoesPersonalizadas || [],
    status: p.status,
    cliente: { nome: p.cliente.nome, empresa: p.cliente.empresa },
    opcoes: p.opcoes.map((o) => ({ nome: o.nome, resumo: o.resumo, blocos: o.blocos, valor: o.valor, recorrencia: o.recorrencia || 'unica', prazoDias: o.prazoDias })),
    adicionais: p.adicionais.map((a) => ({ nome: a.nome, valor: a.valor, ...(a.por ? { por: a.por } : {}), ...(a.subopcoes ? { subopcoes: a.subopcoes } : {}) })),
    portfolio: (p.portfolio || []).map((i) => ({ tipo: i.tipo, nome: i.nome, cabecalho: i.cabecalho || null, texto: i.texto || [], imagens: i.imagens, ...(i.tipo === 'site' && i.url ? { url: i.url } : {}) })),
    enviadaEm: p.enviadaEm,
    validaAte: p.validaAte,
    observacao: p.observacao,
    contratoMinimoMeses: p.contratoMinimoMeses || null,
    ...(p.formato === 'direta' ? { formato: 'direta', direta: payloadDireta(p.direta) } : {}),
  };
}

/** O bloco da Direta que sobe: só o que a página mostra. */
function payloadDireta(d) {
  return {
    titulo: d.titulo || '',
    subtitulo: d.subtitulo || '',
    intro: d.intro || '',
    itens: d.itens.map((i) => ({ nome: i.nome, descricao: i.descricao || '', valor: i.valor })),
    pacoteValor: d.pacoteValor,
    participacao: d.participacao,
    observacoes: d.observacoes || [],
    descontoPix: d.descontoPix || null,
  };
}

/** Os motivos para NÃO publicar. Lista vazia = pode. */
function impedimentos(p, { marca, agoraSeg = Math.floor(Date.now() / 1000), hoje, arquivoExiste = () => true }) {
  const motivos = [];
  if (p.status !== 'aberta') motivos.push(`a proposta está ${p.status}`);
  else if (p.validaAte < hoje) motivos.push(`a proposta venceu em ${p.validaAte} — renove antes: proposta renovar ${p.numero}`);
  // O KV recusa expiração a menos de 60 s. Só acontece nos minutos finais do último dia.
  else if (expiracao(p.validaAte) - agoraSeg < 60) motivos.push('faltam segundos para a proposta vencer — renove antes de publicar');
  if (!String(marca.nome || '').trim()) motivos.push('o nome da sua marca não está configurado (marca.local.json)');
  if (!numeroWa(marca.whatsapp)) motivos.push('o WhatsApp do botão de aceite não está configurado (marca.local.json)');
  // Imagem que não existe em site/ vira quadro quebrado no celular do cliente.
  const faltando = portfolio.arquivos(p.portfolio || []).filter((f) => !arquivoExiste(f));
  if (faltando.length) motivos.push(`imagens do portfólio que não estão em site/: ${faltando.join(', ')}`);
  if (!marca.urlBase) motivos.push('o endereço do site de propostas não está configurado (marca.local.json) — o Worker ainda não foi publicado');
  return motivos;
}

function link(marca, slug) {
  return `${marca.urlBase.replace(/\/+$/, '')}/p/${slug}`;
}

function payloadBriefing(b, { marca }) {
  return briefing.payload(b, { marca });
}

/**
 * Até quando o link do briefing responde: 60 dias.
 */
function expiracaoBriefing(hoje = tempo.hoje()) {
  const [a, m, d] = hoje.split('-').map(Number);
  return Math.floor(Date.UTC(a, m - 1, d + 60, 3) / 1000);
}

module.exports = {
  payloadBriefing,
  expiracaoBriefing, ALFABETO, TAMANHO_SLUG, gerarSlug, expiracao, payload, impedimentos, link };
