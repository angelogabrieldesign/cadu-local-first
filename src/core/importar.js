'use strict';

/**
 * As funções de leitura de HTML são puras e testadas com trechos pequenos. Página do Behance
 * muda de layout sem aviso: quando mudar, é aqui que quebra, e o erro diz o que faltou.
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const portfolio = require('./portfolio');
const imagens = require('./imagens');

const NAVEGADOR = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';

const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'", '#064': '@' };

function decodificar(t) {
  return String(t || '')
    .replace(/&#x([0-9a-f]+);/gi, (_m, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_m, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z#0-9]+);/gi, (m, n) => ENTIDADES[n.toLowerCase()] ?? m);
}

/** Que tipo de link é. `null` para o que não é Behance nem Instagram. */
function tipoDeLink(texto) {
  let u;
  try {
    u = new URL(String(texto).trim());
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\./, '');
  if (host === 'behance.net') {
    if (/^\/gallery\/\d+/.test(u.pathname)) return 'behance-projeto';
    if (/^\/[^/]+\/?$/.test(u.pathname)) return 'behance-perfil';
    return null;
  }
  if (host === 'instagram.com') {
    if (/^\/(p|reel)\/[\w-]+/.test(u.pathname)) return 'instagram-post';
    return null;
  }
  return null;
}

/** O endereço sem ?query nem #, para reconhecer o mesmo projeto colado duas vezes. */
function linkLimpo(texto) {
  const u = new URL(String(texto).trim());
  return `https://www.${u.hostname.replace(/^www\./, '')}${u.pathname.replace(/\/$/, '')}`;
}

/** O código do projeto (Behance) ou do post (Instagram): o que não muda se o título mudar. */
function chaveDoLink(texto) {
  const u = new URL(String(texto).trim());
  const be = u.pathname.match(/^\/gallery\/(\d+)/);
  if (be) return `behance:${be[1]}`;
  const ig = u.pathname.match(/^\/(?:p|reel)\/([\w-]+)/);
  if (ig) return `instagram:${ig[1]}`;
  return null;
}

function metaDe(html, propriedade) {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${propriedade.replace(/[:.]/g, '\\$&')}["'][^>]*>`, 'i');
  const tag = String(html).match(re);
  if (!tag) return null;
  const conteudo = tag[0].match(/content=["']([^"']*)["']/i);
  return conteudo ? decodificar(conteudo[1]) : null;
}

/**
 * Título e capa de um projeto ou post.
 */
function metadados(html, tipo) {
  let titulo = metaDe(html, 'og:title') || '';
  const imagem = metaDe(html, 'og:image');
  if (tipo === 'behance-projeto') {
    const dono = String(html).match(/"owners":\[\{[^}]*?"displayName":"((?:[^"\\]|\\.)*)"/);
    const nomeDono = dono ? JSON.parse(`"${dono[1]}"`) : null;
    if (nomeDono && titulo.endsWith(` - ${nomeDono}`)) titulo = titulo.slice(0, -(nomeDono.length + 3));
  }
  if (tipo === 'instagram-post') {
    const legenda = titulo.match(/on Instagram:\s*["“](.*)/s) || (metaDe(html, 'og:description') || '').match(/:\s*["“](.*)/s);
    titulo = legenda ? legenda[1].split(/\n|["”]\s*$/)[0].trim() : '';
    titulo = titulo.slice(0, 60);
  }
  return { titulo: titulo.trim(), imagem: imagem || null };
}

/** Os projetos do perfil do Behance, na ordem da página, sem repetir. */
function projetosDoPerfil(html) {
  const vistos = new Set();
  const itens = [];
  for (const m of String(html).matchAll(/(?:https:\/\/www\.behance\.net)?\/gallery\/(\d{5,})\/([A-Za-z0-9-]+)/g)) {
    if (vistos.has(m[1])) continue;
    vistos.add(m[1]);
    itens.push({ url: `https://www.behance.net/gallery/${m[1]}/${m[2]}`, chave: `behance:${m[1]}`, nomeProvavel: m[2].replace(/-/g, ' ') });
  }
  return itens;
}

async function buscarTexto(url, { fetch = globalThis.fetch, limiteMs = 25000 } = {}) {
  const r = await fetch(url, { headers: { 'user-agent': NAVEGADOR, 'accept-language': 'pt-BR,pt;q=0.9' }, redirect: 'follow', signal: AbortSignal.timeout(limiteMs) });
  if (!r.ok) throw new Error(`${new URL(url).hostname} respondeu ${r.status}`);
  return r.text();
}

async function lerLink(url, opcoes) {
  const tipo = tipoDeLink(url);
  if (!tipo || tipo === 'behance-perfil') throw new Error('cole o link de um projeto do Behance (behance.net/gallery/...) ou de um post do Instagram (instagram.com/p/...)');
  const html = await buscarTexto(url, opcoes);
  const m = metadados(html, tipo);
  return { tipo, url: linkLimpo(url), chave: chaveDoLink(url), titulo: m.titulo, imagem: m.imagem };
}

async function listarPerfilBehance(url, opcoes) {
  if (tipoDeLink(url) !== 'behance-perfil') throw new Error('isso não é um perfil do Behance (behance.net/usuario)');
  const itens = projetosDoPerfil(await buscarTexto(url, opcoes));
  if (!itens.length) throw new Error('o Behance não listou nenhum projeto — a página pode ter mudado de formato');
  return itens;
}

/** Baixa a capa para um arquivo. Só imagem: um HTML de erro gravado como .jpg quebraria o sips em silêncio. */
async function baixarImagem(url, destino, { fetch = globalThis.fetch, limiteMs = 30000 } = {}) {
  const r = await fetch(url, { headers: { 'user-agent': NAVEGADOR }, signal: AbortSignal.timeout(limiteMs) });
  if (!r.ok) throw new Error(`a capa não baixou (${r.status})`);
  const tipo = r.headers.get('content-type') || '';
  if (!/^image\//.test(tipo)) throw new Error(`a capa não é imagem (${tipo || 'sem tipo'})`);
  const ext = /png/.test(tipo) ? '.png' : /webp/.test(tipo) ? '.webp' : '.jpg';
  const arquivo = `${destino}${ext}`;
  fs.writeFileSync(arquivo, Buffer.from(await r.arrayBuffer()));
  return arquivo;
}

/**
 * Um projeto novo no portfólio a partir de um link — o mesmo caminho para a CLI e para a tela.
 */
async function projetoDoLink(base, { lido, nome, arquivo, raiz, fetch }) {
  const dono = portfolio.daChave(base, lido.chave);
  if (dono) throw new Error(`esse link já está no portfólio, em "${dono.nome}" (${dono.id})`);
  const titulo = String(nome || lido.titulo || '').trim();
  if (!titulo) throw new Error('o link não trouxe título — dê um nome ao projeto');
  if (!arquivo && !lido.imagem) throw new Error('o link não trouxe a capa — escolha a imagem do projeto no computador');

  const id = portfolio.idDe(titulo);
  if (!id) throw new Error('esse nome não serve de identificação — dê um nome com letras ou números ao projeto');
  if (portfolio.listar(base, { todos: true }).some((x) => x.id === id)) throw new Error(`já existe um projeto com o id "${id}" — dê outro nome`);
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'capa-'));
  try {
    const origem = arquivo || (await baixarImagem(lido.imagem, path.join(pasta, 'capa'), { fetch }));
    const src = imagens.importar(origem, `img/portfolio/${id}`, { raiz });
    return portfolio.criar(base, { id, nome: titulo, tipo: 'imagem', imagens: [src], links: [{ url: lido.url, chave: lido.chave }] });
  } finally {
    fs.rmSync(pasta, { recursive: true, force: true });
  }
}

module.exports = { projetoDoLink, decodificar, tipoDeLink, linkLimpo, chaveDoLink, metadados, projetosDoPerfil, lerLink, listarPerfilBehance, baixarImagem };
