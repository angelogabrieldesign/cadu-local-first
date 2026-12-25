/**
 * O site de propostas na Cloudflare.
 *
 * Publicado UMA vez. Cada proposta é uma chave no KV `PROPOSTAS`, gravada pela CLI com
 * data de expiração (ver `src/core/publicacao.js`). Este Worker lê a chave e monta a
 * página com o mesmo `pagina.js` que a CLI usa para a prévia — a prévia e o link do
 * cliente não têm como divergir.
 *
 * Fontes e imagens (`site/`) saem pelo `assets` do wrangler, antes deste código rodar.
 */

import pagina from '../src/core/pagina.js';
import paginaBriefing from '../src/core/pagina-briefing.js';
import paginaPublica from '../src/core/pagina-publica.js';
import paginaAprovacao from '../src/core/pagina-aprovacao.js';
import acompanhamento from '../src/core/acompanhamento.js';
import marca from '../src/core/marca.js';
import { sincronia, versao, kv, site, arquivoDoSite } from './sincronia.mjs';

/**
 * Cabeçalhos de toda resposta de proposta.
 */
const CABECALHOS = {
  'content-type': 'text/html; charset=utf-8',
  'cache-control': 'no-store',
  'x-robots-tag': 'noindex, nofollow, noai, noimageai',
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
  'content-security-policy': "default-src 'self'; img-src 'self'; font-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};

const SEGURANCA = {
  'x-frame-options': 'DENY',
  'strict-transport-security': 'max-age=31536000',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'x-content-type-options': 'nosniff',
};

function comSeguranca(resposta) {
  const h = new Headers(resposta.headers);
  for (const [k, v] of Object.entries(SEGURANCA)) if (!h.has(k)) h.set(k, v);
  return new Response(resposta.body, { status: resposta.status, statusText: resposta.statusText, headers: h });
}

const FREIO = { aceite: 10, briefing: 5, aprovacao: 10 };
const JANELA_DO_FREIO = 10 * 60 * 1000;
let tabelaDoFreio = false;

async function hashDoIp(request, env) {
  const ip = request.headers.get('cf-connecting-ip') || 'local';
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${env.FREIO_SEGREDO || 'freio-propostas'}|${ip}`));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
}

async function freado(request, env, tipo) {
  if (!env.DADOS) return false;
  try {
    if (!tabelaDoFreio) {
      await env.DADOS.exec('CREATE TABLE IF NOT EXISTS freio (ip TEXT NOT NULL, tipo TEXT NOT NULL, em INTEGER NOT NULL)');
      await env.DADOS.exec('CREATE INDEX IF NOT EXISTS freio_ip ON freio (ip, tipo, em)');
      tabelaDoFreio = true;
    }
    const ip = await hashDoIp(request, env);
    const agora = Date.now();
    // Sem cron no Worker, a próxima resposta é a oportunidade de apagar o que já passou
    // de um dia. Fazer sempre evita deixar o dado pessoal hashado por semanas em sites pouco usados.
    await env.DADOS.prepare('DELETE FROM freio WHERE em < ?1').bind(agora - 864e5).run();
    await env.DADOS.prepare('INSERT INTO freio (ip, tipo, em) VALUES (?1, ?2, ?3)').bind(ip, tipo, agora).run();
    const { n } = await env.DADOS.prepare('SELECT COUNT(*) AS n FROM freio WHERE ip = ?1 AND tipo = ?2 AND em > ?3').bind(ip, tipo, agora - JANELA_DO_FREIO).first();
    return n > FREIO[tipo];
  } catch (erro) {
    console.error('freio sem o D1', { tipo, erro: String(erro) });
    return false;
  }
}

/** POST de outro site (CSRF): o navegador sempre manda o Origin num POST; se veio e não é o nosso, fora. */
const origemDeFora = (request, url) => {
  const o = request.headers.get('origin');
  return Boolean(o) && o !== url.origin;
};

/** A porta de cada rota que recebe dado: método, origem e freio, nessa ordem. */
async function portaDoPost(request, env, url, tipo) {
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { allow: 'POST' } });
  if (origemDeFora(request, url)) return new Response(null, { status: 403 });
  if (await freado(request, env, tipo)) return new Response(null, { status: 429, headers: { 'retry-after': '600' } });
  return null;
}

/** Hoje em Salvador. O Worker roda em UTC: depois das 21h, `toISOString` já seria amanhã. */
function hojeEmSalvador(agora = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Bahia' }).format(agora);
}

const PAGINA = /^\/p\/([A-Za-z0-9]{8,32})\/?$/;
const ACEITE = /^\/p\/([A-Za-z0-9]{8,32})\/aceite$/;
const BRIEFING = /^\/b\/([A-Za-z0-9]{8,32})\/?$/;
const RESPOSTAS = /^\/b\/([A-Za-z0-9]{8,32})\/respostas$/;
const APROVACAO = /^\/a\/([A-Za-z0-9]{8,32})\/?$/;
const RESPOSTA_APROVACAO = /^\/a\/([A-Za-z0-9]{8,32})\/resposta$/;

/** Uma resposta por peça, com o texto do que mudar: some texto, não some arte. */
const LIMITE_APROVACAO_BYTES = 20000;

/** Briefing é texto livre: cabe mais que um aceite, e ainda assim tem teto. */
const LIMITE_BRIEFING_BYTES = 60000;

/** O aceite é pequeno: opção, alguns índices. Corpo maior que isso não é do nosso site. */
const LIMITE_ACEITE_BYTES = 4096;

async function lerProposta(env, slug) {
  const proposta = await env.PROPOSTAS.get(slug, 'json');
  // O KV apaga na expiração, mas a remoção pode atrasar alguns segundos; a validade é
  // conferida aqui também, para o link nunca oferecer (nem aceitar) depois do prazo.
  if (!proposta || proposta.validaAte < hojeEmSalvador()) return null;
  return proposta;
}

/**
 * Soma uma abertura. Roda depois da resposta (waitUntil): o cliente não espera por isso, e
 * uma falha aqui nunca derruba a página.
 */
async function contarVisita(env, slug, proposta, request) {
  try {
    const chave = `v:${slug}`;
    const atual = await env.PROPOSTAS.get(chave, 'json');
    const novo = acompanhamento.registrarVisita(atual, { agora: new Date().toISOString(), userAgent: request.headers.get('user-agent') });
    await env.PROPOSTAS.put(chave, JSON.stringify(novo), { expiration: acompanhamento.expiracaoRegistros(proposta.validaAte) });
  } catch (erro) {
    console.error('falha ao contar abertura', { slug, erro: String(erro) });
  }
}

async function receberAceite(request, env, slug) {
  if (Number(request.headers.get('content-length') || 0) > LIMITE_ACEITE_BYTES) return new Response(null, { status: 413 });
  const bruto = await request.arrayBuffer();
  if (bruto.byteLength > LIMITE_ACEITE_BYTES) return new Response(null, { status: 413 });
  const texto = new TextDecoder().decode(bruto);
  let corpo;
  try {
    corpo = JSON.parse(texto);
  } catch {
    return new Response(null, { status: 400 });
  }
  const proposta = await lerProposta(env, slug);
  if (!proposta) return new Response(null, { status: 410 });
  let registro;
  try {
    registro = acompanhamento.montarRegistroAceite(proposta, { marca: marca.MARCA, corpo, agora: new Date().toISOString() });
  } catch {
    return new Response(null, { status: 422 });
  }
  const chave = `a:${slug}`;
  const anteriores = (await env.PROPOSTAS.get(chave, 'json')) || [];
  const lista = [...(Array.isArray(anteriores) ? anteriores : []), registro].slice(-5);
  await env.PROPOSTAS.put(chave, JSON.stringify(lista), { expiration: acompanhamento.expiracaoRegistros(proposta.validaAte) });
  return new Response(null, { status: 204 });
}

/**
 * Guarda as respostas do briefing.
 */
async function receberRespostas(request, env, slug) {
  if (Number(request.headers.get('content-length') || 0) > LIMITE_BRIEFING_BYTES) return new Response(null, { status: 413 });
  const bruto = await request.arrayBuffer();
  if (bruto.byteLength > LIMITE_BRIEFING_BYTES) return new Response(null, { status: 413 });

  let corpo;
  try {
    corpo = JSON.parse(new TextDecoder().decode(bruto));
  } catch {
    return new Response(null, { status: 400 });
  }
  if (!corpo || !corpo.respostas || typeof corpo.respostas !== 'object' || Array.isArray(corpo.respostas)) return new Response(null, { status: 422 });

  const b = await env.PROPOSTAS.get(slug, 'json');
  if (!b) return new Response(null, { status: 410 });

  await env.PROPOSTAS.put(
    `r:${slug}`,
    JSON.stringify({ em: new Date().toISOString(), respostas: corpo.respostas }),
    { expiration: Math.floor(Date.now() / 1000) + 60 * 24 * 3600 },
  );
  return new Response(null, { status: 204 });
}

/**
 * A resposta do cliente às peças.
 *
 * Guarda em `ra:<slug>` e NÃO apaga o payload: o cliente pode voltar no link e ver que já
 * respondeu, em vez de encontrar um "não existe" e achar que perdeu o trabalho.
 */
async function receberAprovacao(request, env, slug) {
  const tamanho = Number(request.headers.get('content-length') || 0);
  if (tamanho > LIMITE_APROVACAO_BYTES) return new Response(null, { status: 413 });

  let corpo = null;
  try {
    const cru = await request.text();
    if (new TextEncoder().encode(cru).length > LIMITE_APROVACAO_BYTES) return new Response(null, { status: 413 });
    corpo = JSON.parse(cru);
  } catch {
    return new Response(null, { status: 400 });
  }
  if (!corpo || !corpo.respostas || typeof corpo.respostas !== 'object' || Array.isArray(corpo.respostas)) return new Response(null, { status: 422 });

  const envio = await env.PROPOSTAS.get(`ap:${slug}`, 'json');
  if (!envio) return new Response(null, { status: 410 });

  // Só o que a página oferece: estado conhecido e comentário curto, nas peças deste envio.
  const conhecidas = new Set((envio.pecas || []).map((p) => p.id));
  const limpo = {};
  for (const [id, r] of Object.entries(corpo.respostas)) {
    if (!conhecidas.has(id) || !r || !['aprovado', 'alteracao'].includes(r.estado)) continue;
    limpo[id] = { estado: r.estado, comentario: String(r.comentario || '').slice(0, 2000) };
  }
  if (!Object.keys(limpo).length) return new Response(null, { status: 422 });

  await env.PROPOSTAS.put(
    `ra:${slug}`,
    JSON.stringify({ em: new Date().toISOString(), respostas: limpo }),
    { expiration: Math.floor(Date.now() / 1000) + 60 * 24 * 3600 },
  );
  return new Response(null, { status: 204 });
}

export default {
  async fetch(request, env, ctx) {
    return comSeguranca(await responder(request, env, ctx));
  },
};

async function responder(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/sync')) return sincronia(request, env, url);
    if (url.pathname.startsWith('/api/versao')) return versao(request, env, url);
    if (url.pathname.startsWith('/api/kv')) return kv(request, env, url);
    if (url.pathname.startsWith('/api/site')) return site(request, env, url);

    const respostaAprovacao = RESPOSTA_APROVACAO.exec(url.pathname);
    if (respostaAprovacao) {
      const barrado = await portaDoPost(request, env, url, 'aprovacao');
      if (barrado) return barrado;
      try {
        return await receberAprovacao(request, env, respostaAprovacao[1]);
      } catch (erro) {
        console.error('falha ao gravar a aprovação', { slug: respostaAprovacao[1], erro: String(erro) });
        return new Response(null, { status: 503 });
      }
    }

    const respostas = RESPOSTAS.exec(url.pathname);
    if (respostas) {
      const barrado = await portaDoPost(request, env, url, 'briefing');
      if (barrado) return barrado;
      try {
        return await receberRespostas(request, env, respostas[1]);
      } catch (erro) {
        console.error('falha ao gravar o briefing', { slug: respostas[1], erro: String(erro) });
        return new Response(null, { status: 503 });
      }
    }

    const aceite = ACEITE.exec(url.pathname);
    if (aceite) {
      const barrado = await portaDoPost(request, env, url, 'aceite');
      if (barrado) return barrado;
      try {
        return await receberAceite(request, env, aceite[1]);
      } catch (erro) {
        console.error('falha ao gravar aceite', { slug: aceite[1], erro: String(erro) });
        return new Response(null, { status: 503 });
      }
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('método não permitido', { status: 405, headers: { allow: 'GET, HEAD' } });
    }

    const b = BRIEFING.exec(url.pathname);
    if (b) {
      let dados = null;
      try {
        dados = await env.PROPOSTAS.get(b[1], 'json');
      } catch (erro) {
        console.error('falha ao ler o briefing no KV', { slug: b[1], erro: String(erro) });
        return new Response(paginaBriefing.encerrada(marca.MARCA), { status: 503, headers: { ...CABECALHOS, 'retry-after': '30' } });
      }
      if (!dados || !dados.perguntas) return new Response(paginaBriefing.encerrada(marca.MARCA), { status: 410, headers: CABECALHOS });
      // Já respondido: mostra o agradecimento em vez do formulário em branco, que faria o
      // cliente achar que a resposta se perdeu.
      const respondido = await env.PROPOSTAS.get(`r:${b[1]}`, 'json');
      if (respondido) return new Response(paginaBriefing.encerrada(marca.MARCA, { respondido: true }), { status: 200, headers: CABECALHOS });
      return new Response(
        paginaBriefing.html(dados, { marca: marca.MARCA, raiz: '/', envioUrl: `/b/${b[1]}/respostas` }),
        { status: 200, headers: CABECALHOS },
      );
    }

    const a = APROVACAO.exec(url.pathname);
    if (a) {
      let dados = null;
      try {
        dados = await env.PROPOSTAS.get(`ap:${a[1]}`, 'json');
      } catch (erro) {
        console.error('falha ao ler a aprovação no KV', { slug: a[1], erro: String(erro) });
        return new Response(paginaAprovacao.encerrada(marca.MARCA), { status: 503, headers: { ...CABECALHOS, 'retry-after': '30' } });
      }
      if (!dados || !dados.pecas) return new Response(paginaAprovacao.encerrada(marca.MARCA), { status: 410, headers: CABECALHOS });
      const respondido = await env.PROPOSTAS.get(`ra:${a[1]}`, 'json');
      if (respondido) return new Response(paginaAprovacao.encerrada(marca.MARCA, { respondido: true }), { status: 200, headers: CABECALHOS });
      return new Response(
        paginaAprovacao.html(dados, { marca: marca.MARCA, raiz: '/', envioUrl: `/a/${a[1]}/resposta`, id: a[1] }),
        { status: 200, headers: CABECALHOS },
      );
    }

    if (url.pathname === '/') {
      return new Response(paginaPublica.inicio(marca.MARCA), { status: 200, headers: { ...CABECALHOS, 'x-robots-tag': 'all, noai, noimageai', 'cache-control': 'max-age=300' } });
    }
    if (url.pathname === '/privacidade' || url.pathname === '/privacidade/') {
      return new Response(paginaPublica.privacidade(marca.MARCA), { status: 200, headers: { ...CABECALHOS, 'x-robots-tag': 'all, noai, noimageai', 'cache-control': 'max-age=300' } });
    }

    if (request.method === 'GET') {
      const doR2 = await arquivoDoSite(env, url.pathname).catch(() => null);
      if (doR2) return doR2;
    }

    const m = PAGINA.exec(url.pathname);
    // Endereço que não é de proposta responde igual a proposta expirada: não há por que
    // contar a quem está tateando endereços quais links existem.
    if (!m) return new Response(pagina.expirada(), { status: 404, headers: CABECALHOS });

    let proposta = null;
    try {
      proposta = await lerProposta(env, m[1]);
    } catch (erro) {
      console.error('falha ao ler a proposta no KV', { slug: m[1], erro: String(erro) });
      return new Response(pagina.expirada(), { status: 503, headers: { ...CABECALHOS, 'retry-after': '30' } });
    }
    if (!proposta) return new Response(pagina.expirada(), { status: 410, headers: CABECALHOS });

    if (request.method === 'GET' && !url.searchParams.has('eu') && ctx && ctx.waitUntil) {
      ctx.waitUntil(contarVisita(env, m[1], proposta, request));
    }
    return new Response(pagina.html(proposta, { hoje: hojeEmSalvador(), aceiteUrl: `/p/${m[1]}/aceite` }), { headers: CABECALHOS });
}

export { hojeEmSalvador };
