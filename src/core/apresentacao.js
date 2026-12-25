'use strict';

const tempo = require('./tempo');
const projetos = require('./projetos');
const briefing = require('./briefing');

/**
 * `daBriefing` diz de qual resposta o slide se alimenta; `opcional` marca o que some quando
 * não há conteúdo — slide vazio numa apresentação de marca é pior que um slide a menos.
 */
const SLIDES = [
  { id: 'capa', titulo: 'Capa', daBriefing: ['marca'], opcional: false },
  { id: 'conceito', titulo: 'O conceito', daBriefing: ['significado', 'oque', 'diferente'], opcional: false },
  { id: 'publico', titulo: 'Para quem fala', daBriefing: ['quem', 'fala_com'], opcional: true },
  { id: 'personalidade', titulo: 'A personalidade da marca', daBriefing: ['personalidade', 'palavras', 'tom'], opcional: false },
  { id: 'logo', titulo: 'A marca', daBriefing: [], opcional: false },
  { id: 'construcao', titulo: 'Construção', daBriefing: [], opcional: true },
  { id: 'versoes', titulo: 'Versões', daBriefing: [], opcional: false },
  { id: 'usos', titulo: 'Respiro e usos proibidos', daBriefing: [], opcional: true },
  { id: 'cores', titulo: 'Paleta de cores', daBriefing: ['cores_sim', 'cores_nao'], opcional: false },
  { id: 'tipografia', titulo: 'Tipografia', daBriefing: [], opcional: false },
  { id: 'grafismos', titulo: 'Grafismos', daBriefing: [], opcional: true },
  { id: 'aplicacoes', titulo: 'Aplicações', daBriefing: ['aplicacoes'], opcional: false },
  { id: 'posts', titulo: 'A marca nas redes', daBriefing: [], opcional: true },
  { id: 'fim', titulo: 'Obrigado', daBriefing: [], opcional: false },
];

const texto = (t) => String(t ?? '').trim();

function garantir(base) {
  if (!Array.isArray(base.apresentacoes)) base.apresentacoes = [];
  return base.apresentacoes;
}

function buscar(base, id) {
  const a = garantir(base).find((x) => x.id === id);
  if (!a) throw new Error(`apresentação "${id}" não encontrada — veja com: apresentacao lista`);
  return a;
}

function proximoId(base) {
  const nums = garantir(base).map((a) => Number(String(a.id).replace(/^ap-/, ''))).filter(Number.isFinite);
  return `ap-${nums.length ? Math.max(...nums) + 1 : 1}`;
}

/** Uma resposta do briefing, já limpa. Lista vira lista; o resto vira texto. */
function resposta(b, id) {
  const v = b && b.respostas ? b.respostas[id] : undefined;
  if (v === undefined || v === null) return null;
  if (Array.isArray(v)) return v.filter(Boolean);
  if (typeof v === 'object') return v;
  return texto(v) || null;
}

/**
 * O perfil da marca, lido do briefing que a cliente respondeu.
 *
 * É o `client_profile` do plugin, com os campos do briefing DELE. Nada aqui é inventado: o
 * que a cliente não respondeu fica `null`, e quem apresenta decide se pergunta ou se corta o
 * slide — um deck que preenche sozinho o que não foi dito apresenta a marca errada.
 */
function perfilDaMarca(base, projeto) {
  const doProjeto = typeof projeto === 'string' ? briefing.garantir(base).filter((x) => x.propostaNumero === projeto) : briefing.briefingsDoProjeto(base, projeto);
  const b = doProjeto.find((x) => x.respondidoEm && x.servico === 'identidade-visual') || doProjeto.find((x) => x.respondidoEm) || doProjeto[0];
  if (!b) return null;
  return {
    briefingId: b.id,
    respondido: Boolean(b.respondidoEm),
    respostas: (b.respostas && { ...b.respostas }) || {},
    // Quem respondeu: é o nome que abre a carta ("Prezada Ana,").
    responde: resposta(b, 'responde'),
    marca: resposta(b, 'marca'),
    significado: resposta(b, 'significado'),
    oQueFaz: resposta(b, 'oque'),
    produtos: resposta(b, 'produtos'),
    slogan: resposta(b, 'slogan'),
    publico: resposta(b, 'quem'),
    falaCom: resposta(b, 'fala_com'),
    personalidade: resposta(b, 'personalidade') || [],
    tresPalavras: resposta(b, 'palavras'),
    tom: resposta(b, 'tom'),
    diferencial: resposta(b, 'diferente'),
    coresQuer: resposta(b, 'cores_sim'),
    coresNao: resposta(b, 'cores_nao'),
    naoQuer: resposta(b, 'nao_quer'),
    aplicacoes: resposta(b, 'aplicacoes') || [],
    concorrentes: resposta(b, 'concorrentes') || [],
    admira: resposta(b, 'admira') || [],
  };
}

/**
 * Abre a apresentação de um projeto.
 */
function criar(base, projetoId, { em = tempo.agora(), mesmoSemBriefing = false } = {}) {
  const projeto = projetos.buscar(base, projetoId);
  const jaTem = garantir(base).find((a) => a.projetoId === projetoId);
  if (jaTem) return jaTem;

  const perfil = perfilDaMarca(base, projeto);
  if (!mesmoSemBriefing && (!perfil || !perfil.respondido)) {
    throw new Error('o briefing ainda não voltou — a apresentação se defende com o que a cliente contou, não com o que a gente supõe');
  }

  const a = {
    id: proximoId(base),
    projetoId,
    clienteId: projeto.clienteId,
    marcaId: projeto.marcaId,
    titulo: perfil && perfil.marca ? perfil.marca : projeto.nome,
    perfil,
    paleta: [],
    tipografia: { display: null, texto: null, notasDisplay: '', notasTexto: '' },
    fontesEmbutidas: [],
    conceito: '',
    // As imagens de cada slide: `{ [slideId]: [{ arquivo, legenda }] }`. Vazio = o slide
    // opcional some, e o obrigatório aparece pedindo a arte.
    artes: {},
    posts: [],
    slidesFora: [],
    criadoEm: em,
    publicacao: null,
  };
  garantir(base).push(a);
  return a;
}

/**
 * A paleta: de 3 a 6 cores, cada uma com nome e onde se usa.
 */
function definirPaleta(base, id, cores) {
  const a = buscar(base, id);
  const lista = [].concat(cores || []).map((c) => ({
    hex: texto(c.hex).toUpperCase(),
    nome: texto(c.nome),
    uso: texto(c.uso),
  }));
  if (lista.length < 3 || lista.length > 6) throw new Error('a paleta tem de 3 a 6 cores — mais que isso ninguém aplica direito');
  for (const c of lista) {
    if (!/^#[0-9A-F]{6}$/.test(c.hex)) throw new Error(`cor inválida: "${c.hex}". Use #RRGGBB.`);
    if (!c.nome) throw new Error('cada cor precisa de um nome — é por ele que o cliente pede depois');
  }
  a.paleta = lista;
  return a;
}

/**
 * Qual das cores é A cor da marca.
 */
function corPrincipal(paleta) {
  const marcada = (paleta || []).find((c) => c.principal);
  if (marcada) return marcada;
  const lista = (paleta || []).filter((c) => /^#[0-9A-F]{6}$/i.test(c.hex));
  if (!lista.length) return { hex: '#141416', nome: 'Preto' };

  const medir = (hex) => {
    const h = hex.replace('#', '');
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    return { saturacao: max === 0 ? 0 : (max - min) / max, luz: (max + min) / 2 };
  };

  const coloridas = lista.filter((c) => medir(c.hex).saturacao > 0.25);
  if (coloridas.length) return coloridas.sort((a, b) => medir(b.hex).saturacao - medir(a.hex).saturacao)[0];
  return lista.sort((a, b) => medir(a.hex).luz - medir(b.hex).luz)[0];
}

/**
 * As duas fontes, com o parágrafo que explica cada uma.
 */
function definirTipografia(base, id, { display, texto: corpo, notasDisplay = '', notasTexto = '' }) {
  const a = buscar(base, id);
  if (!texto(display) || !texto(corpo)) throw new Error('a tipografia precisa da fonte de título e da de texto');
  a.tipografia = { display: texto(display), texto: texto(corpo), notasDisplay: texto(notasDisplay), notasTexto: texto(notasTexto) };
  return a;
}

function embutirFonte(base, id, { familia, arquivo }) {
  const a = buscar(base, id);
  if (!texto(familia) || !texto(arquivo)) throw new Error('a fonte precisa da família e do arquivo');
  if (!Array.isArray(a.fontesEmbutidas)) a.fontesEmbutidas = [];
  a.fontesEmbutidas = [...a.fontesEmbutidas.filter((f) => f.familia !== texto(familia)), { familia: texto(familia), arquivo: texto(arquivo) }];
  return a.fontesEmbutidas;
}

function definirConceito(base, id, conceito) {
  const a = buscar(base, id);
  a.conceito = texto(conceito);
  return a;
}

/**
 * Uma arte num slide (a logo, uma aplicação, um grafismo).
 *
 * `arquivo` é o caminho relativo dentro de `site/`, como no portfólio e na aprovação: o deck
 * é HTML, e HTML aponta para imagem — não guarda imagem.
 */
function adicionarArte(base, id, slideId, { arquivo, legenda = '' }) {
  const a = buscar(base, id);
  if (!SLIDES.some((s) => s.id === slideId)) throw new Error(`slide desconhecido: "${slideId}"`);
  if (!texto(arquivo)) throw new Error('a arte precisa do arquivo');
  if (!a.artes[slideId]) a.artes[slideId] = [];
  a.artes[slideId].push({ arquivo: texto(arquivo), legenda: texto(legenda) });
  return a.artes[slideId];
}

function adicionarPost(base, id, { arquivo, legenda = '' }) {
  const a = buscar(base, id);
  if (!texto(arquivo)) throw new Error('o post precisa do arquivo da arte');
  a.posts.push({ arquivo: texto(arquivo), legenda: texto(legenda) });
  return a.posts;
}

/** Tira (ou devolve) um slide opcional. Obrigatório não sai: é o esqueleto da defesa. */
function alternarSlide(base, id, slideId, { dentro = null } = {}) {
  const a = buscar(base, id);
  const slide = SLIDES.find((s) => s.id === slideId);
  if (!slide) throw new Error(`slide desconhecido: "${slideId}"`);
  if (!slide.opcional) throw new Error(`"${slide.titulo}" é parte fixa da apresentação`);
  const fora = a.slidesFora.includes(slideId);
  const querDentro = dentro === null ? fora : dentro;
  a.slidesFora = querDentro ? a.slidesFora.filter((x) => x !== slideId) : [...new Set([...a.slidesFora, slideId])];
  return a.slidesFora;
}

/**
 * Os slides que vão para o deck, na ordem, com o que falta em cada um.
 *
 * `pronto` é o que permite dizer "faltam 3 slides" antes de mandar para o cliente, em vez de
 * descobrir no meio da apresentação que a página de aplicações está vazia.
 */
function montar(base, id) {
  const a = buscar(base, id);
  const perfil = a.perfil || {};
  return SLIDES.filter((s) => !a.slidesFora.includes(s.id))
    .map((s) => {
      const artes = a.artes[s.id] || [];
      const falta = [];
      if (s.id === 'cores' && a.paleta.length < 3) falta.push('a paleta');
      if (s.id === 'tipografia' && !a.tipografia.display) falta.push('as fontes');
      if (s.id === 'conceito' && !a.conceito) falta.push('o texto do conceito');
      if (['logo', 'versoes', 'aplicacoes', 'construcao', 'usos', 'grafismos'].includes(s.id) && !artes.length) falta.push('a arte');
      if (s.id === 'posts' && !a.posts.length) falta.push('os posts');
      return {
        ...s,
        artes,
        falta,
        pronto: falta.length === 0,
        vazioPodeSair: s.opcional && falta.length > 0,
      };
    })
    .filter((s) => !(s.id === 'posts' && !a.posts.length))
    .map((s) => ({ ...s, perfil: s.daBriefing.length ? Object.fromEntries(s.daBriefing.map((k) => [k, (perfil.respostas || {})[k] ?? null])) : null }));
}

/** O resumo para a tela e para a CLI: quantos slides, quantos prontos, o que falta. */
function estado(base, id) {
  const a = buscar(base, id);
  const slides = montar(base, id);
  const faltando = slides.filter((s) => !s.pronto);
  return {
    id: a.id,
    titulo: a.titulo,
    total: slides.length,
    prontos: slides.length - faltando.length,
    falta: faltando.map((s) => ({ id: s.id, titulo: s.titulo, o: s.falta.join(' e '), opcional: s.opcional })),
    temPosts: a.posts.length > 0,
    noAr: Boolean(a.publicacao && !a.publicacao.retiradaEm),
  };
}

/**
 * O que a página do deck precisa — junta o cadastro com os slides já montados.
 *
 * A página não conhece a base: recebe isto e desenha. É a mesma separação da proposta e do
 * briefing, e é o que permite testar o HTML sem inventar uma base inteira.
 */
function paraPagina(base, id) {
  const a = buscar(base, id);
  return {
    titulo: a.titulo,
    corDaMarca: corPrincipal(a.paleta),
    subtitulo: a.perfil && a.perfil.oQueFaz ? a.perfil.oQueFaz : '',
    conceito: a.conceito,
    perfil: a.perfil,
    paleta: a.paleta,
    tipografia: a.tipografia,
    fontesEmbutidas: a.fontesEmbutidas || [],
    artes: a.artes,
    posts: a.posts,
    slides: montar(base, id),
  };
}

function listar(base, { projetoId = null } = {}) {
  return garantir(base)
    .filter((a) => projetoId === null || a.projetoId === projetoId)
    .map((a) => ({ ...a, ...estado(base, a.id) }));
}

/**
 * Sem trava: a apresentação é um documento que se refaz do projeto quando precisar.
 */
function apagar(base, id) {
  const a = buscar(base, id);
  base.apresentacoes = garantir(base).filter((x) => x !== a);
  return a;
}

module.exports = {
  SLIDES,
  apagar,
  garantir,
  buscar,
  perfilDaMarca,
  criar,
  definirPaleta,
  corPrincipal,
  definirTipografia,
  embutirFonte,
  definirConceito,
  paraPagina,
  adicionarArte,
  adicionarPost,
  alternarSlide,
  montar,
  estado,
  listar,
};
