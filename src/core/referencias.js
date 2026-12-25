'use strict';

const fs = require('node:fs');
const path = require('node:path');

const tempo = require('./tempo');
const projetos = require('./projetos');
const briefing = require('./briefing');

/**
 * Em `<dados>/referencias/<projeto>-<ref>.<ext>` — fora do git, e numa pasta que a sincronia leva
 * ao outro computador (`sincronia.PASTAS`). O print sai do motor do Portfólio (`retratos.js`,
 * que grava em `retratos/`, pasta que não viaja) e é copiado para cá.
 */

const PASTA = 'referencias';
const FORMATOS_IMAGEM = ['.png', '.jpg', '.jpeg', '.webp'];
const PERGUNTAS_DO_BRIEFING = ['referencias', 'admira'];

const REDES = [
  [/(^|\.)instagram\.com$/, 'Instagram'],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, 'Facebook'],
  [/(^|\.)tiktok\.com$/, 'TikTok'],
  [/(^|\.)(pinterest\.[a-z.]+|pin\.it)$/, 'Pinterest'],
];

const texto = (t) => String(t ?? '').trim();

const deProjeto = (projeto) => (Array.isArray(projeto.referencias) ? projeto.referencias : []);

function garantir(projeto) {
  if (!Array.isArray(projeto.referencias)) projeto.referencias = [];
  return projeto.referencias;
}

/**
 * O endereço conferido. Só http e https: `javascript:`, `file:` e `data:` num link que a tela abre
 * e que vai na mensagem ao designer seriam uma porta aberta.
 */
function urlSegura(url) {
  const bruto = texto(url);
  let alvo;
  try {
    alvo = new URL(bruto);
  } catch {
    throw new Error(`"${bruto}" não é um endereço — cole o link inteiro, com https://`);
  }
  if (alvo.protocol !== 'https:' && alvo.protocol !== 'http:') throw new Error(`só link http:// ou https:// (veio "${alvo.protocol}")`);
  return alvo.href;
}

function chaveDaUrl(url) {
  const u = new URL(url);
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'instagram.com') return `${host}${u.pathname.toLowerCase().replace(/^\/@/, '/').replace(/\/+$/, '')}`;
  return `${host}${u.pathname.replace(/\/+$/, '')}${u.search}`;
}

/** A rede que pede login, ou `null` para site. */
function redeSocial(url) {
  let host;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
  const achada = REDES.find(([re]) => re.test(host));
  return achada ? achada[1] : null;
}

function buscar(projeto, refId) {
  const r = deProjeto(projeto).find((x) => x.id === refId);
  if (!r) throw new Error(`referência "${refId}" não é do projeto ${projeto.nome} — veja com: projeto referencias ${projeto.id}`);
  return r;
}

function proximoId(projeto) {
  const nums = deProjeto(projeto).map((r) => Number(String(r.id).replace(/^r/, ''))).filter(Number.isFinite);
  return `r${nums.length ? Math.max(...nums) + 1 : 1}`;
}

const pastaDe = (dir) => path.join(dir, PASTA);

function naPasta(dir, arquivo) {
  if (!dir || !arquivo || typeof arquivo !== 'string') return false;
  return path.resolve(arquivo).startsWith(path.resolve(pastaDe(dir)) + path.sep);
}

function adicionarLink(base, projetoId, { url, aproveitar = '', origem = 'eu', em = tempo.agora() }) {
  const projeto = projetos.buscar(base, projetoId);
  const href = urlSegura(url);
  const igual = deProjeto(projeto).find((r) => r.tipo === 'link' && chaveDaUrl(r.url) === chaveDaUrl(href));
  if (igual) throw new Error(`esse link já está nas referências (${igual.id}) — edite o "o que aproveitar" dele`);
  const ref = { id: proximoId(projeto), tipo: 'link', url: href, aproveitar: texto(aproveitar), origem, print: null, criadoEm: em };
  garantir(projeto).push(ref);
  projeto.referenciasApagadas = (projeto.referenciasApagadas || []).filter((k) => k !== chaveDaUrl(href));
  return ref;
}

/**
 * A imagem vai para a pasta de dados como veio (PNG/JPG/WEBP) — sem conversão: o `sips` só
 * existe no Mac, e referência não vai para o 4G de cliente nenhum.
 */
function adicionarImagem(base, projetoId, { caminho, aproveitar = '', dir, em = tempo.agora() }) {
  const projeto = projetos.buscar(base, projetoId);
  if (!caminho || caminho === true) throw new Error('faltou o arquivo da imagem');
  const de = path.resolve(String(caminho));
  const ext = path.extname(de).toLowerCase();
  if (!FORMATOS_IMAGEM.includes(ext)) throw new Error(`formato não aceito: ${ext || '(sem extensão)'} (use PNG, JPG ou WEBP)`);
  if (!fs.existsSync(de) || !fs.statSync(de).isFile()) throw new Error(`imagem não encontrada: ${de}`);
  const id = proximoId(projeto);
  const para = path.join(pastaDe(dir), `${projeto.id}-${id}${ext === '.jpeg' ? '.jpg' : ext}`);
  fs.mkdirSync(path.dirname(para), { recursive: true });
  fs.copyFileSync(de, para);
  const ref = { id, tipo: 'imagem', arquivo: para, nome: path.basename(de), aproveitar: texto(aproveitar), origem: 'eu', print: null, criadoEm: em };
  garantir(projeto).push(ref);
  return ref;
}

function editar(base, projetoId, refId, { aproveitar }, { em = tempo.agora() } = {}) {
  const ref = buscar(projetos.buscar(base, projetoId), refId);
  if (aproveitar !== undefined) ref.aproveitar = texto(aproveitar);
  ref.editadoEm = em;
  return ref;
}

function remover(base, projetoId, refId, { dir } = {}) {
  const projeto = projetos.buscar(base, projetoId);
  const ref = buscar(projeto, refId);
  projeto.referencias = deProjeto(projeto).filter((x) => x !== ref);
  if (ref.tipo === 'link') {
    const k = chaveDaUrl(ref.url);
    projeto.referenciasApagadas = [...new Set([...(projeto.referenciasApagadas || []), k])];
  }
  if (dir) {
    for (const f of [ref.arquivo, ref.print]) {
      // só o que é da pasta de referências: o caminho vem da base, mas a base viaja entre computadores
      if (naPasta(dir, f)) fs.rmSync(f, { force: true });
    }
  }
  return ref;
}

// ── o print ─────────────────────────────────────────────────────────────────

function pedidoDePrint(projeto, ref, { refazer = false } = {}) {
  if (ref.tipo !== 'link' || redeSocial(ref.url)) return null;
  return { id: `ref-${projeto.id}-${ref.id}`, url: ref.url, http: true, refazer };
}

/** Liga o print que o motor tirou (caminho absoluto, em `retratos/`) à referência, copiando-o. */
function guardarPrint(base, projetoId, refId, printDoMotor, { dir, em = tempo.agora() }) {
  const projeto = projetos.buscar(base, projetoId);
  const ref = buscar(projeto, refId);
  const para = path.join(pastaDe(dir), `${projeto.id}-${ref.id}.png`);
  fs.mkdirSync(path.dirname(para), { recursive: true });
  fs.copyFileSync(printDoMotor, para);
  ref.print = para;
  ref.printEm = em;
  delete ref.printFalhou;
  return ref;
}

async function tirarPrint({ lerBase, gravar, projetoId, refId, dir, obterPrint, refazer = false, em = tempo.agora() }) {
  let pedido;
  try {
    const projeto = projetos.buscar(lerBase(), projetoId);
    const ref = buscar(projeto, refId);
    pedido = pedidoDePrint(projeto, ref, { refazer });
    if (!pedido) return { ok: false, motivo: ref.tipo === 'imagem' ? 'imagem não tem print' : `${redeSocial(ref.url)} pede login — fica o link, sem print` };
  } catch (erro) {
    return { ok: false, motivo: erro.message };
  }
  let motivo;
  try {
    const r = await obterPrint(pedido);
    if (r && r.pagina) {
      await gravar((b) => guardarPrint(b, projetoId, refId, r.pagina, { dir, em }));
      return { ok: true, print: path.join(pastaDe(dir), `${projetoId}-${refId}.png`) };
    }
    motivo = (r && r.falhas && r.falhas[0] && r.falhas[0].erro) || 'o site não abriu';
  } catch (erro) {
    motivo = erro.message;
  }
  // A falha fica marcada: os prints pendentes não insistem nela a cada briefing novo — só quando
  // alguém pede de novo (`--refazer-print`, "Tirar print" na tela).
  try {
    await gravar((b) => {
      const ref = buscar(projetos.buscar(b, projetoId), refId);
      ref.printFalhou = { em, motivo };
    });
  } catch {
    /* projeto que sumiu no meio: não há o que marcar */
  }
  return { ok: false, motivo };
}

/**
 * As referências de link sem print que podem ter um — as que chegaram do briefing, por exemplo.
 * A que já falhou fica de fora até alguém pedir o print de novo.
 */
function semPrint(base) {
  const lista = [];
  for (const p of projetos.garantir(base)) {
    for (const r of deProjeto(p)) if (!r.print && !r.printFalhou && pedidoDePrint(p, r)) lista.push({ projetoId: p.id, refId: r.id });
  }
  return lista;
}

// ── do briefing ─────────────────────────────────────────────────────────────

const PERFIL = /(^|[\s(,;:])@([A-Za-z0-9._]{1,30})(?![A-Za-z0-9._@-])/g;

function perfisDaLinha(linha) {
  const achados = [];
  for (const m of linha.matchAll(PERFIL)) {
    const usuario = m[2].replace(/\.+$/, '');
    // ponto no começo ou dois seguidos o Instagram recusa: não é usuário, é pontuação
    if (!usuario || usuario.startsWith('.') || usuario.includes('..')) continue;
    achados.push({ bruto: `@${m[2]}`, url: `https://instagram.com/${usuario.toLowerCase()}` });
  }
  return achados;
}

function linksDaResposta(resposta) {
  const saida = [];
  for (const linha0 of String(resposta ?? '').split(/\r?\n/)) {
    const achados = linha0.match(/\b(?:https?:\/\/|www\.)[^\s<>"']+/gi) || [];
    // Os perfis se procuram FORA dos links: `instagram.com/@x` ou `tiktok.com/@x` já são link.
    let linha = linha0;
    for (const a of achados) linha = linha.replace(a, ' ');
    const perfis = perfisDaLinha(linha);
    if (!achados.length && !perfis.length) continue;
    let comentario = linha;
    for (const p of perfis) comentario = comentario.replace(p.bruto, ' ');
    comentario = comentario.replace(/\s+/g, ' ').replace(/^[\s\-–—:;,|()•*]+|[\s\-–—:;,|()•*]+$/g, '').trim();
    for (const a of achados) {
      const limpo = a.replace(/[.,;:!?)\]]+$/, '');
      try {
        saida.push({ url: urlSegura(/^www\./i.test(limpo) ? `https://${limpo}` : limpo), aproveitar: comentario });
      } catch {
      }
    }
    for (const p of perfis) saida.push({ url: p.url, aproveitar: comentario });
  }
  return saida;
}

function briefingsDo(base, projeto) {
  return briefing.briefingsDoProjeto(base, projeto).filter((b) => b.respostas);
}

function doBriefing(base, projetoId, { em = tempo.agora() } = {}) {
  const projeto = projetos.buscar(base, projetoId);
  const lista = briefingsDo(base, projeto);
  if (!lista.length) return [];
  const conhecidas = new Set([...deProjeto(projeto).filter((r) => r.tipo === 'link').map((r) => chaveDaUrl(r.url)), ...(projeto.referenciasApagadas || [])]);
  const criadas = [];
  for (const b of lista) for (const pergunta of b.perguntas || []) {
    if (pergunta.tipo !== 'links' || !PERGUNTAS_DO_BRIEFING.includes(pergunta.id)) continue;
    for (const { url, aproveitar } of linksDaResposta(b.respostas[pergunta.id])) {
      const k = chaveDaUrl(url);
      if (conhecidas.has(k)) continue;
      conhecidas.add(k);
      const ref = { id: proximoId(projeto), tipo: 'link', url, aproveitar, origem: 'briefing', print: null, criadoEm: em };
      garantir(projeto).push(ref);
      criadas.push(ref);
    }
  }
  if (criadas.length) projeto.historico.push({ texto: `${criadas.length} ${criadas.length === 1 ? 'referência veio' : 'referências vieram'} do briefing`, em });
  return criadas;
}

/** Todos os projetos ligados a estes briefings — o que a sincronia do briefing chama. */
function dosBriefings(base, briefingsRespondidos, { em = tempo.agora() } = {}) {
  const alvo = new Set(briefingsRespondidos.flatMap((b) => briefing.projetosDoBriefing(base, b)));
  const criadas = [];
  for (const p of projetos.garantir(base)) {
    if (!alvo.has(p)) continue;
    for (const ref of doBriefing(base, p.id, { em })) criadas.push({ projetoId: p.id, ref });
  }
  return criadas;
}

/** A lista para a CLI e a tela: com a rede (para dizer por que não tem print). */
function listar(base, projetoId) {
  return deProjeto(projetos.buscar(base, projetoId)).map((r) => ({ ...r, rede: r.tipo === 'link' ? redeSocial(r.url) : null }));
}

module.exports = {
  PASTA,
  FORMATOS_IMAGEM,
  PERGUNTAS_DO_BRIEFING,
  deProjeto,
  urlSegura,
  chaveDaUrl,
  redeSocial,
  buscar,
  adicionarLink,
  adicionarImagem,
  editar,
  remover,
  pedidoDePrint,
  guardarPrint,
  tirarPrint,
  naPasta,
  semPrint,
  linksDaResposta,
  doBriefing,
  dosBriefings,
  listar,
};
