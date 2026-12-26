'use strict';

const { MARCA } = require('./marca');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const tempo = require('./tempo');
const clientes = require('./clientes');
const drive = require('./drive');
const google = require('./google');

// O Biel lê este nome e o antigo, "angeloia-demanda": quem ainda publica pela versão anterior continua valendo.
const CONTRATO = 'biel-demanda';
const VERSAO = 1;
const PREFIXO = 'design-';
const PASTA_RAIZ = 'Biel · demandas do Cadu';
const PASTA_RAIZ_ANTIGA = 'AngeloIA · demandas do Design';

/**
 * O Biel já se chamou AngeloIA, e três coisas gravadas ficam com o nome antigo: a chave do espaço no cliente e
 * na marca, `base.config.angeloia` (o id das pastas) e o arquivo local abaixo. A base é a mesma nos dois
 * computadores e um deles pode estar na versão anterior: com outro nome, ele acharia que nada está ligado e
 * mandaria para a lixeira as tarefas que o outro publicou.
 */
const CHAVE = 'angeloia';
const ARQUIVO_LOCAL = 'angeloia-publicados.json';

/** Os espaços do seu Biel, `{ slug: nome }`, configurados na marca. */
const ESPACOS = MARCA.espacos;
const SLUG_OK = /^[a-z0-9][a-z0-9-]{1,39}$/;

/** O formato da peça → o tipo de lá. A peça que é mais de uma coisa vai como a principal. */
const TIPO_DO_FORMATO = [['carrossel', 'carrossel'], ['estatico', 'estatico'], ['capa-reels', 'capa'], ['storys', 'story']];

const STATUS_DA_ETAPA = { 'a-fazer': 'a fazer', ajustes: 'refazer', pronto: 'feita' };

const pastasGuardadas = (base) => (base.config && base.config[CHAVE] && base.config[CHAVE].pastas) || {};

function definirEspaco(base, clienteId, marcaId, slug) {
  const cliente = clientes.buscar(base, clienteId);
  const marca = marcaId ? (cliente.marcas || []).find((m) => m.id === marcaId) : null;
  if (marcaId && !marca) throw new Error(`marca "${marcaId}" não encontrada em ${cliente.nome}`);
  const alvo = marca || cliente;
  const s = slug === null || slug === undefined ? '' : String(slug).trim().toLowerCase();
  if (!s) {
    delete alvo[CHAVE];
    return { nome: alvo.nome, slug: null };
  }
  if (!SLUG_OK.test(s)) throw new Error(`espaço "${slug}" inválido: use um dos espaços do Biel (${Object.keys(ESPACOS).join(', ')})`);
  alvo[CHAVE] = s;
  return { nome: alvo.nome, slug: s };
}

function espacoDoProjeto(base, projeto) {
  const cliente = (base.clientes || []).find((c) => c.id === projeto.clienteId);
  if (!cliente) return null;
  const marca = projeto.marcaId ? (cliente.marcas || []).find((m) => m.id === projeto.marcaId) : null;
  const slug = (marca || cliente)[CHAVE];
  return slug ? { slug, nome: (marca || cliente).nome } : null;
}

/** Os espaços ligados, para a tela e a CLI. */
function espacos(base) {
  const lista = [];
  for (const c of base.clientes || []) {
    if (c[CHAVE]) lista.push({ slug: c[CHAVE], clienteId: c.id, marcaId: null, nome: c.nome });
    for (const m of c.marcas || []) if (m[CHAVE]) lista.push({ slug: m[CHAVE], clienteId: c.id, marcaId: m.id, nome: m.nome });
  }
  const pastas = pastasGuardadas(base);
  return lista.map((e) => ({ ...e, pasta: pastas[e.slug] || null }));
}

const tipoDa = (demanda) => {
  const formatos = demanda.formatos || [];
  const achado = TIPO_DO_FORMATO.find(([f]) => formatos.includes(f));
  return achado ? achado[1] : null;
};

const LINK = /https?:\/\/[^\s)]+/g;
const ARQUIVO_DO_DRIVE = /https:\/\/drive\.google\.com\/(?:file\/d\/|open\?id=)[\w-]+[^\s)]*/;

/**
 * Sem nenhum marcador, o texto inteiro é o card 1 — carrossel sem texto ainda também aparece lá.
 */
function lerCards(textoArte) {
  const t = String(textoArte || '');
  const marcador = /^\s*card\s*(\d{1,2})\s*(\(s[óo] texto\))?\s*[:\-–]\s*/gim;
  const achados = [...t.matchAll(marcador)];
  if (!achados.length) return [{ texto: t.trim() }];
  return achados
    .map((m, i) => {
      const fim = i + 1 < achados.length ? achados[i + 1].index : t.length;
      let corpo = t.slice(m.index + m[0].length, fim);
      const foto = (corpo.match(ARQUIVO_DO_DRIVE) || [])[0] || null;
      if (foto) corpo = corpo.replace(foto, '');
      const card = { numero: Number(m[1]), texto: corpo.trim() };
      if (m[2]) card.soTexto = true;
      else if (foto) card.foto = foto;
      return card;
    })
    .sort((a, b) => a.numero - b.numero)
    .slice(0, 20)
    .map(({ numero, ...card }) => card);
}

/** O `<id>.json` de uma peça. `null` quando a peça não é post (sem formato de post). */
function montar(base, projeto, demanda, { espaco = espacoDoProjeto(base, projeto), em = new Date().toISOString() } = {}) {
  if (!espaco) return null;
  const tipo = tipoDa(demanda);
  if (!tipo) return null;
  const textoArte = demanda.textoArte || '';
  const links = [...new Set(String(demanda.descricao || '').match(LINK) || [])].slice(0, 30).map((url) => ({ url, papel: 'referencia' }));
  return {
    contrato: CONTRATO,
    versao: VERSAO,
    id: `${PREFIXO}${projeto.id}-${demanda.id}`,
    cliente: espaco.slug,
    clienteNome: ESPACOS[espaco.slug] || espaco.nome,
    tipo,
    data: demanda.prazo || null,
    titulo: demanda.titulo,
    texto: tipo === 'carrossel' ? '' : textoArte.trim(),
    cards: tipo === 'carrossel' ? lerCards(textoArte) : [],
    foto: null,
    fotosPasta: null,
    legenda: '',
    referencia: String(demanda.descricao || '').trim().slice(0, 2000),
    links,
    status: STATUS_DA_ETAPA[demanda.etapa] || 'em andamento',
    atualizadoEm: em,
  };
}

/** Tudo que devia estar nas pastas agora, por espaço. */
function desejados(base, { em } = {}) {
  const porEspaco = new Map();
  for (const projeto of base.projetos || []) {
    if (projeto.tipo !== 'social') continue;
    const espaco = espacoDoProjeto(base, projeto);
    if (!espaco) continue;
    if (!porEspaco.has(espaco.slug)) porEspaco.set(espaco.slug, new Map());
    for (const demanda of projeto.demandas || []) {
      const j = montar(base, projeto, demanda, { espaco, em });
      if (j) porEspaco.get(espaco.slug).set(j.id, j);
    }
  }
  return porEspaco;
}

/** A impressão digital do conteúdo, sem a hora — a hora muda sempre e não é mudança. */
const digital = (j) => crypto.createHash('sha256').update(JSON.stringify({ ...j, atualizadoEm: null })).digest('hex').slice(0, 16);

function lerLocal(diretorioDados) {
  try {
    return JSON.parse(fs.readFileSync(path.join(diretorioDados, ARQUIVO_LOCAL), 'utf8'));
  } catch {
    return {};
  }
}

function gravarLocal(diretorioDados, estado) {
  const destino = path.join(diretorioDados, ARQUIVO_LOCAL);
  fs.writeFileSync(`${destino}.tmp`, JSON.stringify(estado, null, 2));
  fs.renameSync(`${destino}.tmp`, destino);
}

/** A pasta do espaço no Drive, criada por este app e guardada na base. */
async function pastaDoEspaco(base, slug, { diretorioDados, buscar } = {}) {
  if (!base.config) base.config = {};
  if (!base.config[CHAVE]) base.config[CHAVE] = {};
  const guardadas = base.config[CHAVE].pastas || (base.config[CHAVE].pastas = {});
  if (guardadas[slug] && guardadas[slug].id) return guardadas[slug];
  const nome = ESPACOS[slug] || slug;
  // O outro computador, na versão anterior, pode ter criado a pasta e o id ainda não ter chegado aqui.
  const antiga = await drive.acharPasta(diretorioDados, PASTA_RAIZ_ANTIGA, { paiId: 'root', buscar });
  const achada = antiga && await drive.acharPasta(diretorioDados, nome, { paiId: antiga.id, buscar });
  if (achada) {
    guardadas[slug] = { id: achada.id, url: drive.linkDaPasta(achada.id) };
    return guardadas[slug];
  }
  const raiz = await drive.garantirPasta(diretorioDados, PASTA_RAIZ, { paiId: 'root', buscar });
  const p = await drive.garantirPasta(diretorioDados, nome, { paiId: raiz.id, buscar });
  guardadas[slug] = { id: p.id, url: p.url };
  return guardadas[slug];
}

/**
 * Sem Google com escrita, não faz nada e diz por quê: no PC sem conta conectada, quem publica
 * é o Mac.
 */
async function publicar(base, { diretorioDados, em = new Date().toISOString(), buscar } = {}) {
  const r = { gravados: [], iguais: 0, tirados: [], erros: [], pastas: {} };
  if (!diretorioDados || !google.podeEscrever(diretorioDados)) return { ...r, pulado: 'sem conta do Google com escrita neste computador' };
  const local = lerLocal(diretorioDados);
  const quero = desejados(base, { em });
  // espaço que perdeu todas as peças (ou foi desligado) ainda tem a pasta para limpar
  for (const slug of Object.keys(pastasGuardadas(base))) if (!quero.has(slug)) quero.set(slug, new Map());

  for (const [slug, itens] of quero) {
    try {
      const pasta = await pastaDoEspaco(base, slug, { diretorioDados, buscar });
      r.pastas[slug] = pasta.url;
      const naPasta = new Map((await drive.listar(diretorioDados, pasta.id, { buscar }))
        .filter((f) => f.name.startsWith(PREFIXO) && f.name.endsWith('.json'))
        .map((f) => [f.name, f]));
      for (const [id, j] of itens) {
        const nome = `${id}.json`;
        const existente = naPasta.get(nome);
        naPasta.delete(nome);
        const marca = digital(j);
        if (existente && local[id] === marca) {
          r.iguais++;
          continue;
        }
        await drive.gravarTexto(diretorioDados, { pastaId: pasta.id, nome, conteudo: JSON.stringify(j, null, 2), arquivoId: existente ? existente.id : null, buscar });
        local[id] = marca;
        r.gravados.push(id);
      }
      // o que sobrou na pasta não existe mais aqui: peça apagada, que deixou de ser post, ou
      // marca desligada do espaço
      for (const [nome, f] of naPasta) {
        await drive.lixeira(diretorioDados, f.id, { buscar });
        delete local[nome.replace(/\.json$/, '')];
        r.tirados.push(nome);
      }
    } catch (erro) {
      r.erros.push(`${slug}: ${erro.message}`);
    }
  }
  gravarLocal(diretorioDados, local);
  return r;
}

module.exports = { CONTRATO, VERSAO, PREFIXO, ESPACOS, PASTA_RAIZ, definirEspaco, espacoDoProjeto, espacos, tipoDa, lerCards, montar, desejados, pastaDoEspaco, publicar };
