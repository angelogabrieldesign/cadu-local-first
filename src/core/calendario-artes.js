'use strict';

const tempo = require('./tempo');
const drive = require('./drive');
const google = require('./google');
const calendario = require('./calendario');
const { PREFIXO } = require('./biel');

const PASTA_DO_POST = /^(\d{4}-\d{2}-\d{2}) (.+)$/;
const ARTE = /\.(jpe?g|png|webp|mp4|mov)$/i;
/** O Biel aberto grava o nome antigo, que o Cadu já publicado também lê. */
const CONTRATOS_DA_ARTE = ['biel-origem', 'angeloia-origem'];
const PASTA_POSTS = 'Posts';
const AREA_CRIATIVOS = '2. Criativos';

const semAcento = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

function garantir(base) {
  if (!base.calendario || typeof base.calendario !== 'object') base.calendario = {};
  if (!base.calendario.sugestoes || typeof base.calendario.sugestoes !== 'object') base.calendario.sugestoes = {};
  if (!Array.isArray(base.calendario.dispensadas)) base.calendario.dispensadas = [];
  return base.calendario;
}

const pastaGuardada = (base) => (base.config && base.config.calendario && base.config.calendario.postsPasta) || null;

function definirPasta(base, link) {
  const m = /\/folders\/([\w-]+)/.exec(String(link || '')) || /[?&]id=([\w-]+)/.exec(String(link || ''));
  if (!m) throw new Error('não é um link de pasta do Drive (https://drive.google.com/drive/folders/…)');
  if (!base.config) base.config = {};
  base.config.calendario = { ...(base.config.calendario || {}), postsPasta: { id: m[1], url: drive.linkDaPasta(m[1]) } };
  return base.config.calendario.postsPasta;
}

async function criarPasta(base, { diretorioDados, buscar } = {}) {
  google.exigirEscrita(diretorioDados);
  const acoes = require('./acoes');
  const projeto = calendario.projetoDoCalendario(base);
  const pastas = await acoes.pastasDe(base, projeto.clienteId, { diretorioDados, marcaId: projeto.marcaId });
  const criativos = pastas.areas && pastas.areas[AREA_CRIATIVOS];
  const pai = criativos ? criativos : await drive.garantirPasta(diretorioDados, AREA_CRIATIVOS, { paiId: pastas.pastaId, buscar });
  const posts = await drive.garantirPasta(diretorioDados, PASTA_POSTS, { paiId: pai.id, buscar });
  if (!base.config) base.config = {};
  base.config.calendario = {
    ...(base.config.calendario || {}),
    postsPasta: { id: posts.id, url: drive.linkDaPasta(posts.id) },
    pastaDoEspaco: { id: pai.id, url: drive.linkDaPasta(pai.id) },
  };
  return base.config.calendario;
}

const instrucaoDoEspaco = (cfg) => (cfg && cfg.pastaDoEspaco
  ? `No Biel, abra Editar espaços, escolha o seu espaço e cole este link em "Link da pasta do Drive". É a pasta "2. Criativos", e a "Posts" já está dentro dela: ${cfg.pastaDoEspaco.url}`
  : null);

async function baixarJson(diretorioDados, id, buscar = fetch) {
  const chave = await google.token(diretorioDados);
  const r = await buscar(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?alt=media`, { headers: { authorization: `Bearer ${chave}` } });
  if (!r.ok) return null;
  try {
    return JSON.parse(await r.text());
  } catch {
    return null;
  }
}

/** Lê a "Posts" (a parte que demora). Não mexe na base. */
async function ler(base, { diretorioDados, buscar } = {}) {
  const pasta = pastaGuardada(base);
  if (!pasta) throw new Error('falta a pasta "Posts" — rode: calendario posts-pasta --criar (ou cole o link da que você já tem)');
  const filhas = (await drive.listar(diretorioDados, pasta.id, { buscar })).filter((f) => f.mimeType === drive.PASTA && PASTA_DO_POST.test(f.name));
  const ja = new Set(garantir(base).dispensadas);
  const pastas = [];
  for (const f of filhas) {
    if (ja.has(f.id)) continue;
    const arquivos = await drive.listar(diretorioDados, f.id, { buscar });
    const json = arquivos.find((a) => a.name === 'origem.json');
    pastas.push({ id: f.id, name: f.name, arquivos: arquivos.filter((a) => a.name !== 'origem.json'), origem: json ? await baixarJson(diretorioDados, json.id, buscar) : null });
  }
  return { pastas };
}

function casar(projeto, pasta, data, titulo) {
  const o = pasta.origem;
  if (o && CONTRATOS_DA_ARTE.includes(o.contrato) && Number(o.versao) === 1 && o.demanda && o.demanda.id) {
    // Compara o id inteiro: o projeto do Instagram tem hífen no id (pj-instagram-…).
    const d = projeto.demandas.find((x) => String(o.demanda.id) === `${PREFIXO}${projeto.id}-${x.id}`);
    if (d) return { demandaId: d.id, via: 'origem' };
  }
  if (o && Number(o.versao) === 1 && o.demanda === null) return { demandaId: null, via: null };
  const t = semAcento(titulo);
  const d = projeto.demandas.find((x) => x.prazo === data && semAcento(x.titulo) === t);
  return d ? { demandaId: d.id, via: 'data-titulo' } : { demandaId: null, via: null };
}

function emOrdem(pasta) {
  const so = pasta.arquivos.filter((a) => ARTE.test(a.name));
  const cards = pasta.origem && Array.isArray(pasta.origem.cards) ? pasta.origem.cards : null;
  if (cards) {
    const ordem = new Map(cards.map((c) => [c.arquivo, Number(c.n)]));
    return so.slice().sort((x, y) => (ordem.get(x.name) ?? 999) - (ordem.get(y.name) ?? 999) || x.name.localeCompare(y.name, 'pt-BR', { numeric: true }));
  }
  return so.slice().sort((x, y) => x.name.localeCompare(y.name, 'pt-BR', { numeric: true }));
}

/** Aplica a leitura na base (a fresca). Não grava: devolve o que fez. */
function receber(base, { pastas }, { em = tempo.agora() } = {}) {
  const cal = garantir(base);
  const projeto = calendario.projetoDoCalendario(base);
  const juntadas = new Set(projeto.demandas.map((d) => d.artes && d.artes.pastaId).filter(Boolean));
  const r = { novas: [], atualizadas: [] };
  for (const pasta of pastas) {
    if (cal.dispensadas.includes(pasta.id) || juntadas.has(pasta.id)) continue;
    const [, data, titulo] = PASTA_DO_POST.exec(pasta.name) || [];
    if (!data) continue;
    const arquivos = emOrdem(pasta).map((a) => ({ id: a.id, nome: a.name }));
    if (!arquivos.length) continue; // o envio ainda não terminou
    const { demandaId, via } = casar(projeto, pasta, data, titulo);
    const antes = cal.sugestoes[pasta.id];
    cal.sugestoes[pasta.id] = {
      pastaId: pasta.id,
      link: drive.linkDaPasta(pasta.id),
      data,
      titulo: (pasta.origem && pasta.origem.titulo) || titulo,
      formato: (pasta.origem && pasta.origem.formato) || (arquivos.length > 1 ? 'carrossel' : 'estatico'),
      arquivos,
      demandaId,
      via,
      em: antes ? antes.em : em,
    };
    (antes ? r.atualizadas : r.novas).push(pasta.id);
  }
  return r;
}

const sugestoes = (base) => Object.values(garantir(base).sugestoes).sort((a, b) => a.data.localeCompare(b.data));

function juntar(base, pastaId, demandaId = null, { em = tempo.agora() } = {}) {
  const cal = garantir(base);
  const s = cal.sugestoes[pastaId];
  if (!s) throw new Error(`não há sugestão da pasta ${pastaId}`);
  const alvo = demandaId || s.demandaId;
  if (!alvo) throw new Error(`a arte "${s.titulo}" (${s.data}) não tem par — diga a peça: calendario juntar ${pastaId} <peça>`);
  const projeto = calendario.projetoDoCalendario(base);
  const peca = projeto.demandas.find((d) => d.id === alvo);
  if (!peca) throw new Error(`a peça "${alvo}" não está no projeto Instagram (${projeto.id})`);
  peca.artes = { pastaId: s.pastaId, link: s.link, arquivos: s.arquivos, em };
  peca.historico.push({ texto: `a arte chegou do Biel (${s.arquivos.length} ${s.arquivos.length === 1 ? 'arquivo' : 'arquivos'})`, em });
  delete cal.sugestoes[pastaId];
  return { peca, sugestao: s };
}

function dispensar(base, pastaId) {
  const cal = garantir(base);
  if (!cal.dispensadas.includes(pastaId)) cal.dispensadas.push(pastaId);
  delete cal.sugestoes[pastaId];
  return cal.dispensadas.length;
}

/** O passo inteiro, igual na tela e na CLI: lê o Drive, aplica na base carregada DEPOIS, grava se mudou. */
async function buscar({ carregar, salvar, diretorioDados, buscar: busca } = {}) {
  const leitura = await ler(carregar(), { diretorioDados, buscar: busca });
  const fresca = carregar();
  const r = receber(fresca, leitura);
  if (r.novas.length || r.atualizadas.length) salvar(fresca);
  return r;
}

module.exports = { PASTA_POSTS, AREA_CRIATIVOS, definirPasta, criarPasta, instrucaoDoEspaco, ler, receber, sugestoes, juntar, dispensar, buscar };
