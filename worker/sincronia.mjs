
const json = (dados, status = 200) =>
  new Response(JSON.stringify(dados), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

function mesmaChave(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length || !b) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

const PASTAS = new Set(["dados"]);
const NOME_OK = /^[\w .()+,-]{1,200}$/u;
const LOTE = 50;

const INSERIR = `INSERT INTO registros (chave, dados, em, apagado, rev)
  VALUES (?1, ?2, ?3, ?4, (SELECT COALESCE(MAX(rev), 0) + 1 FROM registros))
  ON CONFLICT(chave) DO UPDATE SET dados = excluded.dados, em = excluded.em,
    apagado = excluded.apagado, rev = excluded.rev
  WHERE excluded.em > registros.em`;

export function autorizado(request, env) {
  const chave = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  return mesmaChave(chave, env.SYNC_TOKEN || "");
}

const CHAVE_KV = /^[a-z]{0,3}:?[A-Za-z0-9_-]{1,80}$/;
export async function kv(request, env, url) {
  if (!autorizado(request, env)) return json({ erro: "chave inválida" }, 401);
  const chave = decodeURIComponent(url.pathname.replace(/^\/api\/kv\/?/, ""));
  if (!CHAVE_KV.test(chave)) return json({ erro: "chave do KV inválida" }, 400);
  if (request.method === "PUT") {
    const exp = Number(url.searchParams.get("expiracao")) || 0;
    await env.PROPOSTAS.put(chave, await request.text(), exp ? { expiration: exp } : {});
    return json({ ok: true });
  }
  if (request.method === "GET") {
    const v = await env.PROPOSTAS.get(chave);
    return v === null ? json({ erro: "não existe" }, 404) : new Response(v, { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
  }
  if (request.method === "DELETE") {
    await env.PROPOSTAS.delete(chave);
    return json({ ok: true });
  }
  return json({ erro: "método" }, 405);
}

export const SITE_OK = /^(img|landing|aprovacao|apresentacao|fontes)\/[\w .()+,\/-]{1,200}$/u;
export async function site(request, env, url) {
  if (!autorizado(request, env)) return json({ erro: "chave inválida" }, 401);
  const rel = decodeURIComponent(url.pathname.replace(/^\/api\/site\/?/, ""));
  if (rel === "" && request.method === "GET") {
    const arquivos = [];
    let cursor;
    do {
      const r = await env.ARQUIVOS.list({ prefix: "site/", cursor, limit: 1000, include: ["customMetadata"] });
      for (const o of r.objects) arquivos.push({ nome: o.key.slice(5), tamanho: o.size, sha1: o.customMetadata?.sha1 || null });
      cursor = r.truncated ? r.cursor : undefined;
    } while (cursor);
    return json({ arquivos });
  }
  if (!SITE_OK.test(rel) || rel.split("/").includes("..")) return json({ erro: "caminho inválido" }, 400);
  if (request.method === "PUT") {
    await env.ARQUIVOS.put(`site/${rel}`, request.body, {
      httpMetadata: { contentType: request.headers.get("content-type") || "application/octet-stream" },
      customMetadata: { sha1: request.headers.get("x-sha1") || "" },
    });
    return json({ ok: true });
  }
  if (request.method === "DELETE") {
    await env.ARQUIVOS.delete(`site/${rel}`);
    return json({ ok: true });
  }
  if (request.method === "GET") {
    const o = await env.ARQUIVOS.get(`site/${rel}`);
    return o ? new Response(o.body) : json({ erro: "não existe" }, 404);
  }
  return json({ erro: "método" }, 405);
}

/** O que os assets não têm e o R2 tem: a imagem que subiu depois do último deploy. Público. */
export async function arquivoDoSite(env, pathname) {
  const rel = decodeURIComponent(pathname.replace(/^\//, ""));
  if (!SITE_OK.test(rel) || rel.split("/").includes("..")) return null;
  const o = await env.ARQUIVOS.get(`site/${rel}`);
  if (!o) return null;
  return new Response(o.body, { headers: { "content-type": o.httpMetadata?.contentType || "application/octet-stream", "cache-control": "public, max-age=300", etag: o.httpEtag } });
}

export async function versao(request, env, url) {
  if (!autorizado(request, env)) return json({ erro: "chave inválida" }, 401);
  const rota = url.pathname.replace(/^\/api\/versao\/?/, "");
  if (rota === "" && request.method === "GET") {
    const o = await env.ARQUIVOS.get("versoes/meta.json");
    return o ? new Response(o.body, { headers: { "content-type": "application/json", "cache-control": "no-store" } }) : json({ erro: "nenhuma versão publicada" }, 404);
  }
  if (rota === "pacote" && request.method === "GET") {
    const o = await env.ARQUIVOS.get("versoes/pacote.json.gz");
    return o ? new Response(o.body, { headers: { "cache-control": "no-store" } }) : json({ erro: "sem pacote" }, 404);
  }
  if (rota === "publicar" && request.method === "PUT") {
    const meta = JSON.parse(request.headers.get("x-versao") || "null");
    if (!meta || !meta.versao || !meta.sha256) return json({ erro: "x-versao?" }, 400);
    await env.ARQUIVOS.put("versoes/pacote.json.gz", request.body);
    await env.ARQUIVOS.put("versoes/meta.json", JSON.stringify(meta));
    return json({ ok: true });
  }
  return json({ erro: "rota desconhecida" }, 404);
}

export async function sincronia(request, env, url) {
  if (!autorizado(request, env)) return json({ erro: "chave inválida" }, 401);

  const rota = url.pathname.replace(/^\/api\/sync\/?/, "");

  if (rota === "mudancas" && request.method === "GET") {
    const desde = Number(url.searchParams.get("desde")) || 0;
    const { results } = await env.DADOS.prepare(
      "SELECT chave, dados, em, apagado, rev FROM registros WHERE rev > ?1 ORDER BY rev LIMIT 1000",
    ).bind(desde).all();
    const rev = results.length ? results.at(-1).rev : desde;
    return json({
      rev,
      mais: results.length === 1000,
      registros: results.map((r) => ({ chave: r.chave, dados: JSON.parse(r.dados), em: r.em, apagado: !!r.apagado })),
    });
  }

  if (rota === "enviar" && request.method === "POST") {
    const { registros } = await request.json();
    if (!Array.isArray(registros)) return json({ erro: "registros?" }, 400);
    for (let i = 0; i < registros.length; i += LOTE) {
      await env.DADOS.batch(
        registros.slice(i, i + LOTE).map((r) =>
          env.DADOS.prepare(INSERIR).bind(String(r.chave), JSON.stringify(r.dados ?? null), Number(r.em), r.apagado ? 1 : 0),
        ),
      );
    }
    return json({ ok: true, recebidos: registros.length });
  }

  if (rota === "arquivos" && request.method === "GET") {
    const arquivos = [];
    let cursor;
    do {
      const r = await env.ARQUIVOS.list({ prefix: "dados/", cursor, limit: 1000 });
      for (const o of r.objects) arquivos.push({ nome: o.key, tamanho: o.size });
      cursor = r.truncated ? r.cursor : undefined;
    } while (cursor);
    return json({ arquivos });
  }

  const m = /^arquivo\/([a-z]+)\/(.+)$/.exec(rota);
  if (m) {
    const nome = decodeURIComponent(m[2]);
    if (!PASTAS.has(m[1]) || !NOME_OK.test(nome)) return json({ erro: "arquivo inválido" }, 400);
    const k = `${m[1]}/${nome}`;
    if (request.method === "PUT") {
      await env.ARQUIVOS.put(k, request.body);
      return json({ ok: true });
    }
    if (request.method === "GET") {
      const o = await env.ARQUIVOS.get(k);
      return o ? new Response(o.body) : json({ erro: "não existe" }, 404);
    }
    if (request.method === "DELETE") {
      await env.ARQUIVOS.delete(k);
      return json({ ok: true });
    }
  }

  return json({ erro: "rota desconhecida" }, 404);
}
