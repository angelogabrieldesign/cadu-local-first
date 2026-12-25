'use strict';

const { MARCA } = require('./marca');

/**
 * O portfólio — os projetos que a proposta mostra.
 *
 * Os cinco iniciais são os do modelo do Figma. Dois formatos:
 */

/** Nasce vazio: cada um põe o seu. `portfolioInicial`, no marca.local.json, entra uma vez, na primeira abertura. */
const INICIAIS = MARCA.portfolioInicial || [];

const TIPOS = ['imagem', 'ficha', 'site'];

function copiar(item) {
  return { ...item, texto: [...(item.texto || [])], imagens: [...(item.imagens || [])], links: (item.links || []).map((l) => ({ ...l })) };
}

function garantir(base) {
  if (!Array.isArray(base.portfolio)) base.portfolio = [];
  if (!base.portfolioSemeado) {
    if (base.portfolio.length === 0) base.portfolio.push(...INICIAIS.map((i) => ({ ...copiar(i), ativo: true })));
    base.portfolioSemeado = true;
  }
  return base.portfolio;
}

function idDe(nome) {
  return String(nome)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function buscar(base, id) {
  const item = garantir(base).find((x) => x.id === id);
  if (!item) throw new Error(`projeto "${id}" não está no portfólio — veja com: portfolio lista`);
  return item;
}

function listar(base, { todos = false } = {}) {
  return garantir(base).filter((x) => todos || x.ativo !== false);
}

/**
 * Cadastra um projeto. `imagens` já são caminhos dentro de `site/` — a CLI copia os
 * arquivos antes e passa o destino.
 */
function criar(base, { nome, tipo, imagens = [], texto = [], cabecalho = null, id, links = [], url = null }) {
  const n = String(nome ?? '').trim();
  if (!n) throw new Error('o projeto precisa de um nome');
  if (!TIPOS.includes(tipo)) throw new Error(`tipo de projeto inválido: "${tipo}" (use imagem, ficha ou site)`);
  const lista = garantir(base);
  const novoId = idDe(id || n);
  if (!novoId) throw new Error('não consegui tirar um id desse nome — passe um com --id');
  if (lista.some((x) => x.id === novoId)) throw new Error(`já existe um projeto com o id "${novoId}"`);

  const fotos = imagens.map(String).filter(Boolean);
  const paragrafos = texto.map((t) => String(t).trim()).filter(Boolean);
  if (tipo === 'imagem' && fotos.length !== 1) throw new Error('projeto do tipo imagem leva exatamente uma imagem');
  if (tipo === 'ficha' && (fotos.length < 1 || fotos.length > 3)) throw new Error('a ficha leva de 1 a 3 fotos');
  if (tipo === 'ficha' && !paragrafos.length) throw new Error('a ficha precisa de texto — é o que a diferencia de uma imagem');
  if (tipo === 'site' && fotos.length > 1) throw new Error('o site leva uma imagem só: o print da primeira tela');
  const endereco = tipo === 'site' ? urlDeSite(url) : null;

  for (const l of links) {
    const dono = daChave(base, l.chave);
    if (dono) throw new Error(`esse link já está no portfólio, em "${dono.nome}" (${dono.id})`);
  }
  const item = { id: novoId, tipo, nome: n, cabecalho: cabecalho || null, texto: paragrafos, imagens: fotos, links: links.map(linkValido), ativo: true, ...(endereco ? { url: endereco } : {}) };
  lista.push(item);
  // A imagem nova mora em site/ e só chega ao link do cliente com o site publicado de novo.
  // A tela mostra o aviso enquanto isto estiver ligado (acoes.publicarSite desliga).
  base.sitePendente = true;
  return item;
}

/**
 * O endereço de um item `site`: só https. A proposta põe este endereço num `href` que o cliente
 * toca — `javascript:` ou `http://` ali não entram nem por engano.
 */
function urlDeSite(url) {
  const u = String(url ?? '').trim();
  let alvo = null;
  try {
    alvo = new URL(u);
  } catch {
    alvo = null;
  }
  if (!alvo || alvo.protocol !== 'https:') throw new Error('o endereço do site precisa começar com https://');
  return alvo.href;
}

/** O print de um item `site` — o caminho dentro de `site/`, como as outras imagens do portfólio. */
function trocarPrint(base, id, arquivo) {
  const item = buscar(base, id);
  if (item.tipo !== 'site') throw new Error(`"${item.nome}" não é um site — o print é só do tipo site`);
  item.imagens = [String(arquivo)];
  // O print mora em site/ e só chega ao link do cliente com o site publicado de novo.
  base.sitePendente = true;
  return item;
}

function doEndereco(base, url) {
  let alvo;
  try {
    alvo = urlDeSite(url);
  } catch {
    return null;
  }
  return garantir(base).find((x) => x.tipo === 'site' && x.url === alvo) || null;
}

/** Um link guardado: de onde veio e a chave que o identifica. */
function linkValido({ url, chave, rede }) {
  if (!url || !chave) throw new Error('link sem endereço ou sem chave');
  return { rede: rede || chave.split(':')[0], url, chave };
}

/** O projeto que já tem esse link, em qualquer estado — tirado do portfólio também conta. */
function daChave(base, chave) {
  if (!chave) return null;
  return garantir(base).find((x) => (x.links || []).some((l) => l.chave === chave)) || null;
}

function vincular(base, id, link) {
  const item = buscar(base, id);
  const dono = daChave(base, link.chave);
  if (dono === item) return item;
  if (dono) throw new Error(`esse link já está em "${dono.nome}" (${dono.id})`);
  item.links = [...(item.links || []), linkValido(link)];
  return item;
}

function desvincular(base, id, chave) {
  const item = buscar(base, id);
  item.links = (item.links || []).filter((l) => l.chave !== chave);
  return item;
}

/** Tirar não apaga: esconde, e o id fica reservado — igual aos serviços. */
function desativar(base, id) {
  const item = buscar(base, id);
  item.ativo = false;
  return item;
}

function reativar(base, id) {
  const item = buscar(base, id);
  item.ativo = true;
  return item;
}

/** Move um projeto para a posição `posicao` (1 = primeiro) entre os ativos. */
function mover(base, id, posicao) {
  const item = buscar(base, id);
  if (item.ativo === false) throw new Error(`o projeto "${id}" está fora do portfólio — reative antes de mover`);
  const outros = listar(base).filter((x) => x !== item);
  const alvo = Number(posicao);
  if (!Number.isInteger(alvo) || alvo < 1 || alvo > outros.length + 1) throw new Error(`posição inválida: "${posicao}" (de 1 a ${outros.length + 1})`);
  outros.splice(alvo - 1, 0, item);
  base.portfolio = [...outros, ...base.portfolio.filter((x) => x.ativo === false)];
  return outros;
}

/**
 * Os projetos que vão para uma proposta, já copiados.
 */
function paraProposta(base, ids) {
  if (ids === undefined || ids === null) return listar(base).map(copiar).map(({ ativo, ...resto }) => resto);
  const vistos = new Set();
  return ids.map((id) => {
    if (vistos.has(id)) throw new Error(`o projeto "${id}" foi pedido duas vezes`);
    vistos.add(id);
    const item = buscar(base, id);
    if (item.ativo === false) throw new Error(`o projeto "${id}" foi tirado do portfólio`);
    const { ativo, ...resto } = copiar(item);
    return resto;
  });
}

/** Todos os arquivos que um conjunto de projetos precisa — para conferir antes de publicar. */
function arquivos(itens) {
  return itens.flatMap((i) => [i.cabecalho, ...(i.imagens || [])]).filter(Boolean);
}

function apagar(base, id, { mesmoAssim = false } = {}) {
  const item = buscar(base, id);
  if (!mesmoAssim) {
    const usado = (base.propostas || []).some((p) => (p.portfolio || []).some((x) => x === item.id || x.id === item.id));
    if (usado) throw new Error(`"${item.nome}" já foi mostrado numa proposta — desative em vez de apagar, ou apague mesmo assim`);
  }
  base.portfolio = garantir(base).filter((x) => x !== item);
  return item;
}

module.exports = { INICIAIS, apagar, TIPOS, garantir, idDe, buscar, listar, criar, urlDeSite, trocarPrint, doEndereco, daChave, vincular, desvincular, desativar, reativar, mover, paraProposta, arquivos };
