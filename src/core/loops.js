'use strict';

/**
 * A mesma função serve à galeria da tela (que mostra os quadros como imagem) e à exportação (que
 * rasteriza os quadros no Chromium e manda para o ffmpeg). Nada de motor duplicado na janela.
 */

const logo = require('./logo');
const motion = require('./loops-motion');
const motion2 = require('./loops-motion-2');
const pecas = require('./pecas');

const moduloDe = (loop) => (motion.IDS_MOTION.includes(loop) ? motion : motion2.IDS_MOTION_2.includes(loop) ? motion2 : null);
const declaracaoMotion = (loop) => motion.LOOPS_MOTION.find((l) => l.id === loop) || motion2.LOOPS_MOTION_2.find((l) => l.id === loop);

const PADRAO = Object.freeze({ largura: 1080, altura: 1080, fps: 30, duracao: 3 });

/** A logo ocupa esta fração do lado menor do quadro: sobra ar para o pulso crescer sem cortar. */
const OCUPA = 0.72;

const LOOPS = Object.freeze([
  { id: 'pulso', nome: 'Pulso', porPeca: false, ocupa: OCUPA, resumo: 'cresce e volta, como respiração' },
  { id: 'mascara', nome: 'Máscara revelando', porPeca: false, ocupa: OCUPA, resumo: 'uma cortina revela a logo e esconde de novo' },
  { id: 'brilho', nome: 'Brilho passando', porPeca: false, ocupa: OCUPA, resumo: 'uma faixa de luz passa por cima da logo parada' },
  { id: 'traco', nome: 'Traço desenhando', porPeca: false, ocupa: OCUPA, resumo: 'o contorno se desenha e o preenchimento entra' },
  ...motion.LOOPS_MOTION.map(({ id, nome, porPeca, ocupa, resumo }) => ({ id, nome, porPeca, ocupa, resumo })),
  ...motion2.LOOPS_MOTION_2.map(({ id, nome, porPeca, ocupa, resumo }) => ({ id, nome, porPeca, ocupa, resumo })),
].map(Object.freeze));
const IDS = LOOPS.map((l) => l.id);

// ── contas ─────────────────────────────────────────────────────────────────────────────

/** 4 casas e sem `-0`: é o que faz o quadro de t=0 e o de t=1 saírem com o MESMO texto. */
const r4 = (x) => {
  const v = Math.round(x * 1e4) / 1e4;
  return Object.is(v, -0) ? 0 : v;
};
const limitar = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const suave = (x) => {
  const v = limitar(x);
  return v < 0.5 ? 4 * v * v * v : 1 - (-2 * v + 2) ** 3 / 2;
};
/** De 0 a 1 entre `a` e `b` (com suavização), 0 antes e 1 depois. */
const trecho = (t, a, b) => suave((t - a) / (b - a));
const seno = (x) => (1 - Math.cos(Math.PI * limitar(x))) / 2;
const noPeriodo = (x, p) => {
  const P = Math.round(p * 1e4);
  const m = (((Math.round(x * 1e4) + P / 2) % P) + P) % P;
  return (m - P / 2) / 1e4;
};

function conferirT(t) {
  if (typeof t !== 'number' || !Number.isFinite(t) || t < 0 || t > 1) throw new Error(`o instante do loop vai de 0 a 1 (veio ${t})`);
  return t;
}

function conferirLoop(loop) {
  if (!IDS.includes(loop)) throw new Error(`loop desconhecido: "${loop}" — use ${IDS.join(', ')}`);
  return loop;
}

// ── o estado de cada loop no instante t ──────────────────────────────────────────────────

/**
 * Os parâmetros do instante — é o que os testes conferem (varia com t; t=0 igual a t=1).
 */
function estado(loop, t, medidas) {
  conferirLoop(loop);
  conferirT(t);
  const mod = moduloDe(loop);
  if (mod) return mod.estado(loop, t, medidas);
  if (loop === 'pulso') return { escala: r4(1 + 0.08 * ((1 - Math.cos(2 * Math.PI * t)) / 2)) };
  if (loop === 'mascara') {
    const x = t < 0.5 ? -1 + trecho(t, 0, 0.4) : trecho(t, 0.6, 1);
    return { x: r4(noPeriodo(x, 2)) };
  }
  if (loop === 'brilho') {
    const x = -0.2 + 1.4 * seno((t - 0.05) / 0.7);
    return { x: r4(noPeriodo(x - 0.5, 1.4) + 0.5) };
  }
  // traco
  const tracado = t < 0.8 ? 1 - trecho(t, 0, 0.45) : -trecho(t, 0.8, 1);
  const contorno = t < 0.8 ? 1 - trecho(t, 0.45, 0.65) : trecho(t, 0.8, 0.86);
  const preenchimento = t < 0.8 ? trecho(t, 0.35, 0.6) : 1 - trecho(t, 0.8, 1);
  return { tracado: r4(noPeriodo(tracado, 2)), contorno: r4(contorno), preenchimento: r4(preenchimento) };
}

// ── o quadro ───────────────────────────────────────────────────────────────────────────

function preparar(svg) {
  const limpo = logo.limpar(svg);
  const caixa = logo.medidas(limpo);
  const raiz = logo.raizDe(limpo);
  const fora = new Set(['width', 'height', 'x', 'y', 'viewBox', 'preserveAspectRatio', 'id', 'xmlns', 'xmlns:xlink']);
  const atributos = Object.entries(raiz.atributos)
    .filter(([k]) => !fora.has(k))
    .map(([k, v]) => ` ${k}="${v}"`) // já vem escapado da peneira
    .join('');
  const fecha = limpo.lastIndexOf('</svg');
  const miolo = raiz.sozinha ? '' : limpo.slice(raiz.fim, fecha < 0 ? undefined : fecha);
  const formas = logo.formas(limpo);
  const mioloTraco = marcarTraco(miolo, formas);
  const aberto = pecas.expandirUses(miolo);
  const formasDasPecas = aberto.abertos ? logo.formas(`${limpo.slice(raiz.inicio, raiz.fim)}${aberto.miolo}</svg>`) : formas;
  const separada = pecas.separar(aberto.miolo, formasDasPecas, caixa);
  const desenhos = formasDasPecas.filter((f) => !f.molde).length;
  const cor = corPrincipal(formasDasPecas, fundoAutomatico(limpo, formas));
  let contornoDasPecas = null;
  return {
    caixa,
    atributos,
    miolo,
    mioloTraco,
    mioloPecas: separada.miolo,
    pecas: separada.pecas,
    dividida: separada.dividida,
    achatada: desenhos <= 1,
    avisoPecas: desenhos > 1 ? null : aberto.estourou ? 'a logo repete <use> demais para abrir em peças (passaria de 2 MB): ela anima inteira — exporte do Figma com as camadas soltas' : aberto.naoAbertos ? 'a logo é montada com <use> que não deu para abrir em peças: exporte do Figma com as camadas soltas (sem componentes)' : 'logo achatada: exporte com camadas para estes ficarem melhores',
    geo: motion.geometria(separada.pecas.length ? separada.pecas : [null], caixa),
    cor,
    brilho: motion2.corDoBrilho(cor),
    tons: motion2.tonsDoEco(cor),
    get mioloPecasTraco() {
      if (contornoDasPecas === null) contornoDasPecas = marcarTraco(separada.miolo, logo.formas(`${limpo.slice(raiz.inicio, raiz.fim)}${separada.miolo}</svg>`));
      return contornoDasPecas;
    },
    formas,
    limpo,
    fundo: fundoAutomatico(limpo, formas),
  };
}

function corPrincipal(formas, fundo) {
  const conta = new Map();
  for (const f of formas) {
    if (f.molde) continue;
    const v = rgb(f.cor);
    if (!v) continue;
    const hex = `#${v.map((x) => Math.round(x).toString(16).padStart(2, '0')).join('')}`;
    conta.set(hex, (conta.get(hex) || 0) + 1);
  }
  let melhor = null;
  for (const [cor, n] of conta) if (!melhor || n > melhor[1]) melhor = [cor, n];
  return melhor ? melhor[0] : fundo === '#000000' ? '#ffffff' : '#000000';
}

function marcarTraco(miolo, formas) {
  let k = 0;
  return miolo.replace(new RegExp(`<(${logo.FORMAS.join('|')})((?:\\s+[^\\s=/>]+="[^"]*")*)(\\s*/?)>`, 'g'), (todo, nome, attrs, fim) => {
    const f = formas[k++];
    if (!f || f.molde) return todo;
    const resto = attrs.replace(/\s+pathLength="[^"]*"/, '');
    let extra = ' pathLength="1" data-agd-forma=""';
    if (!f.contorno && !/^none$/i.test(f.cor)) extra += ` data-agd-traco="" style="${semAspas(estiloSemTraco(resto))}stroke:${escaparAtributo(f.cor)} !important"`;
    const semStyle = !f.contorno && !/^none$/i.test(f.cor) ? resto.replace(/\s+style="[^"]*"/, '') : resto;
    return `<${nome}${semStyle}${extra}${fim}>`;
  });
}

function estiloSemTraco(attrs) {
  const m = /\s+style="([^"]*)"/.exec(attrs);
  if (!m) return '';
  const v = m[1].trim();
  return v && !v.endsWith(';') ? `${v};` : v;
}
const semAspas = (v) => String(v).replace(/"/g, '&quot;');

const NOMES = { white: '#ffffff', black: '#000000', red: '#ff0000', green: '#008000', lime: '#00ff00', blue: '#0000ff', yellow: '#ffff00', orange: '#ffa500', purple: '#800080', gray: '#808080', grey: '#808080', silver: '#c0c0c0', navy: '#000080', teal: '#008080', maroon: '#800000', olive: '#808000', aqua: '#00ffff', cyan: '#00ffff', fuchsia: '#ff00ff', magenta: '#ff00ff', pink: '#ffc0cb', gold: '#ffd700', beige: '#f5f5dc', ivory: '#fffff0' };

/** A cor em RGB 0–255, ou null se não é cor que se saiba ler (gradiente é tratado à parte). */
function rgb(cor) {
  const c = String(cor || '').trim().toLowerCase();
  const n = NOMES[c] || c;
  let m = /^#([0-9a-f]{3,4})$/.exec(n);
  if (m) return m[1].slice(0, 3).split('').map((x) => Number.parseInt(x + x, 16));
  m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/.exec(n);
  if (m) return [0, 2, 4].map((i) => Number.parseInt(m[1].slice(i, i + 2), 16));
  m = /^rgba?\(\s*([\d.]+%?)[\s,]+([\d.]+%?)[\s,]+([\d.]+%?)/.exec(n);
  if (m) return m.slice(1, 4).map((v) => (v.endsWith('%') ? Math.round(Number.parseFloat(v) * 2.55) : Math.min(255, Number(v))));
  return null;
}

/** Luminância relativa (WCAG): o sRGB volta a linear antes de pesar os canais. */
function luminancia([r, g, b]) {
  const lin = (v) => {
    const x = v / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** As cores de parada de um gradiente (`url(#g)`), seguindo um `href` para o gradiente-base. */
function coresDoGradiente(svg, id, fundo = 0) {
  const m = new RegExp(`<(linearGradient|radialGradient)\\b([^>]*\\sid="${id.replace(/[^\w.:-]/g, '')}"[^>]*?)(/?)>([\\s\\S]*?)(?:</\\1>|$)`).exec(svg);
  if (!m) return [];
  const paradas = [...(m[3] ? '' : m[4]).matchAll(/<stop\b[^>]*>/g)].map((p) => (/stop-color:\s*([^;"]+)/.exec(p[0]) || /stop-color="([^"]+)"/.exec(p[0]) || [])[1]).filter(Boolean);
  if (paradas.length || fundo > 2) return paradas;
  const base = /\shref="#([\w.:-]+)"/.exec(m[2]);
  return base ? coresDoGradiente(svg, base[1], fundo + 1) : [];
}

function fundoAutomatico(svgLimpo, formas = logo.formas(svgLimpo)) {
  const lums = [];
  for (const f of formas) {
    if (f.molde) continue;
    const g = /^url\(#([\w.:-]+)\)$/.exec(String(f.cor).trim());
    const cores = g ? coresDoGradiente(svgLimpo, g[1]) : [f.cor];
    const ls = cores.map(rgb).filter(Boolean).map(luminancia);
    if (ls.length) lums.push(ls.reduce((a, b) => a + b, 0) / ls.length);
  }
  if (!lums.length) return '#ffffff'; // sem cor legível: tinta preta por padrão (o do SVG)
  const media = lums.reduce((a, b) => a + b, 0) / lums.length;
  return media > 0.179 ? '#000000' : '#ffffff';
}

const escaparAtributo = (v) => String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/**
 * `opcoes.fundo`: cor sólida por trás (o MP4); sem ela, o fundo é transparente (o ProRes).
 * `opcoes.svg` pode ser o texto da logo ou o que `preparar` devolveu (a exportação prepara uma vez
 * e desenha 90 quadros).
 */
function medidasDoQuadro(loop, p, largura, altura) {
  const ocupa = LOOPS.find((l) => l.id === loop).ocupa;
  const lado = Math.min(largura, altura) * ocupa;
  const s = Math.min(lado / p.caixa.largura, lado / p.caixa.altura);
  const w = r4(p.caixa.largura * s);
  const hh = r4(p.caixa.altura * s);
  const x0 = r4((largura - w) / 2);
  const y0 = r4((altura - hh) / 2);
  const vb = [p.caixa.x, p.caixa.y, p.caixa.largura, p.caixa.altura].join(' ');
  const svgDa = (miolo) => `<svg id="agd-logo" x="${x0}" y="${y0}" width="${w}" height="${hh}" viewBox="${vb}" preserveAspectRatio="xMidYMid meet" overflow="visible"${p.atributos}>${miolo}</svg>`;
  // a caixa de cada peça em pixels do quadro (para medir a velocidade no motion blur)
  const noQuadro = (b) => (b ? { x: x0 + (b.x - p.caixa.x) * s, y: y0 + (b.y - p.caixa.y) * s, largura: b.largura * s, altura: b.altura * s } : null);
  return {
    largura, altura, s, w, hh, x0, y0, vb, cx: r4(largura / 2), cy: r4(altura / 2),
    logoOriginal: svgDa(p.miolo),
    get logoPecas() { return svgDa(p.mioloPecas); },
    get logoContorno() { return `<svg id="agd-contorno" x="${x0}" y="${y0}" width="${w}" height="${hh}" viewBox="${vb}" preserveAspectRatio="xMidYMid meet" overflow="visible"${p.atributos}>${p.mioloPecasTraco}</svg>`; },
    pecas: (p.pecas || []).map(noQuadro),
    cor: escaparAtributo(p.cor || '#000000'),
    brilho: escaparAtributo(p.brilho || '#ffffff'),
    tons: (p.tons || ['#000000', '#000000', '#000000']).map(escaparAtributo),
  };
}

const medidasDoEstado = (p, largura, altura) => ({ largura, altura, geo: p.geo });

function quadro(loop, t, opcoes = {}) {
  const largura = opcoes.largura || PADRAO.largura;
  const altura = opcoes.altura || PADRAO.altura;
  if (!opcoes.svg) throw new Error('faltou a logo para desenhar o quadro');
  conferirLoop(loop);
  const p = typeof opcoes.svg === 'string' ? preparar(opcoes.svg) : opcoes.svg;
  const e = estado(loop, t, medidasDoEstado(p, largura, altura));
  const q = medidasDoQuadro(loop, p, largura, altura);
  const fundo = opcoes.fundo ? `<rect x="0" y="0" width="${largura}" height="${altura}" fill="${escaparAtributo(opcoes.fundo)}"/>` : '';
  if (moduloDe(loop)) {
    const d = moduloDe(loop).desenhar(loop, e, q);
    return [
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${largura}" height="${altura}" viewBox="0 0 ${largura} ${altura}">`,
      d.estilo,
      d.defs.length ? `<defs>${d.defs.join('')}</defs>` : '',
      fundo,
      d.antes,
      `<g${d.grupo}>${d.logo}</g>`,
      d.depois,
      '</svg>',
    ].join('');
  }
  const { s, w, hh, x0, y0, cx, cy, vb } = q;
  const aLogo = q.logoOriginal;

  const defs = [];
  let grupo = '';
  let depois = '';
  let estilo = '';
  if (loop === 'pulso') {
    grupo = ` transform="translate(${cx} ${cy}) scale(${e.escala}) translate(${-cx} ${-cy})"`;
  } else if (loop === 'mascara') {
    defs.push(`<mask id="agd-cortina" maskUnits="userSpaceOnUse" x="0" y="0" width="${largura}" height="${altura}"><rect x="${r4(e.x * largura)}" y="0" width="${largura}" height="${altura}" fill="#fff"/></mask>`);
    grupo = ' mask="url(#agd-cortina)"';
  } else if (loop === 'brilho') {
    // A faixa só existe onde a logo existe: a própria logo, pintada de branco, é a máscara.
    const meio = r4(e.x * largura);
    const meia = r4(largura * 0.18);
    defs.push(
      '<filter id="agd-branco" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1 0"/></filter>',
      `<mask id="agd-forma" maskUnits="userSpaceOnUse" x="0" y="0" width="${largura}" height="${altura}"><use href="#agd-logo" filter="url(#agd-branco)"/></mask>`,
      `<linearGradient id="agd-faixa" gradientUnits="userSpaceOnUse" x1="${r4(meio - meia)}" y1="0" x2="${r4(meio + meia)}" y2="0" gradientTransform="rotate(-20 ${cx} ${cy})"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="0.5" stop-color="#fff" stop-opacity="0.75"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`,
    );
    depois = `<rect x="0" y="0" width="${largura}" height="${altura}" fill="url(#agd-faixa)" mask="url(#agd-forma)"/>`;
  } else {
    if (e.preenchimento < 1) grupo = ` opacity="${e.preenchimento}"`;
    if (e.contorno > 0) {
      estilo = `<style>#agd-traco [data-agd-forma]{fill:none!important;stroke-dasharray:1 1!important;stroke-dashoffset:${e.tracado}!important}#agd-traco [data-agd-traco]{stroke-width:${r4(Math.max(2, largura / 360) / s)}!important}#agd-traco text,#agd-traco image,#agd-traco use{visibility:hidden}</style>`;
      depois = `<g${e.contorno < 1 ? ` opacity="${e.contorno}"` : ''}><svg id="agd-traco" x="${x0}" y="${y0}" width="${w}" height="${hh}" viewBox="${vb}" preserveAspectRatio="xMidYMid meet" overflow="visible"${p.atributos}>${p.mioloTraco}</svg></g>`;
    }
  }
  const miolo = aLogo;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${largura}" height="${altura}" viewBox="0 0 ${largura} ${altura}">`,
    estilo,
    defs.length ? `<defs>${defs.join('')}</defs>` : '',
    fundo,
    `<g${grupo}>${miolo}</g>`,
    depois,
    '</svg>',
  ].join('');
}

const ORCAMENTO_PREVIA = 4 * 1024 * 1024;
const MINIMO_PREVIA = 6;

const TAMANHO_PREVIA = 480;
const orcamentoDaPrevia = (loop) => ORCAMENTO_PREVIA * (loop === 'traco' || loop === 'contorno' ? 2 : 1);

function logoDaPrevia(base) {
  const lado = TAMANHO_PREVIA * OCUPA;
  const s = Math.min(lado / base.caixa.largura, lado / base.caixa.altura);
  const passo = 10 ** Math.floor(Math.log10(0.25 / s));
  return preparar(pecas.quantizarSvg(base.limpo, passo));
}

function previa(loop, opcoes = {}) {
  conferirLoop(loop);
  const base = typeof opcoes.svg === 'string' ? preparar(opcoes.svg) : opcoes.svg;
  const p = logoDaPrevia(base);
  const duracao = opcoes.duracao || PADRAO.duracao;
  const cheio = totalDeQuadros({ fps: opcoes.fps || PADRAO.fps, duracao });
  const tamanho = { largura: TAMANHO_PREVIA, altura: TAMANHO_PREVIA };
  const todos = quadros(loop, { ...opcoes, ...tamanho, svg: p, fps: cheio / duracao, duracao });
  const peso = todos.reduce((soma, q) => soma + Buffer.byteLength(q), 0);
  if (peso <= orcamentoDaPrevia(loop)) {
    const porPeca = LOOPS.find((l) => l.id === loop).porPeca;
    return { fps: r4(cheio / duracao), quadros: todos, reduzida: false, fundo: p.fundo === '#000000' ? 'escuro' : 'claro', porPeca, achatada: porPeca && p.achatada, avisoPecas: porPeca ? p.avisoPecas : null, largura: TAMANHO_PREVIA };
  }
  const n = Math.max(MINIMO_PREVIA, Math.min(cheio, Math.floor((cheio * orcamentoDaPrevia(loop)) / peso)));
  const fundo = p.fundo === '#000000' ? 'escuro' : 'claro';
  const porPeca = LOOPS.find((l) => l.id === loop).porPeca;
  return { fps: r4(n / duracao), quadros: quadros(loop, { ...opcoes, ...tamanho, svg: p, fps: n / duracao, duracao }), reduzida: n < cheio, fundo, porPeca, achatada: porPeca && p.achatada, avisoPecas: porPeca ? p.avisoPecas : null, largura: TAMANHO_PREVIA };
}

/** Quantos quadros tem uma volta. */
const totalDeQuadros = ({ fps = PADRAO.fps, duracao = PADRAO.duracao } = {}) => Math.max(2, Math.round(fps * duracao));

/**
 * O borrão de movimento é a MÉDIA de sub-quadros: o instante do quadro e vizinhos dentro do tempo
 * em que o "obturador" fica aberto — meio intervalo entre quadros (os 180° do cinema). Quem faz a
 * média é o desenho no Chromium (`video-logo`), com o alfa pré-multiplicado, para a borda não
 * ganhar halo escuro.
 */
const LIMITE_BORRAO = 4;
const OBTURADOR = 0.5;
const MAXIMO_DE_AMOSTRAS = 15;
const PASSO_DAS_AMOSTRAS = 3;
const BORRAO_9_1 = new Set(['mascara']);

/** O instante reduzido à volta [0, 1): a amostra antes do quadro 0 é o fim do loop. */
const naVolta = (t) => ((t % 1) + 1) % 1;

/** Quantos pixels a coisa mais rápida andou entre os instantes `ta` e `tb`. */
function andouEntre(loop, ta, tb, p, q) {
  const med = medidasDoEstado(p, q.largura, q.altura);
  const a = estado(loop, naVolta(ta), med);
  const b = estado(loop, naVolta(tb), med);
  if (loop === 'mascara') {
    const d = Math.abs(a.x - b.x);
    return Math.min(d, 2 - d) * q.largura;
  }
  return moduloDe(loop).deslocamento(loop, a, b, q);
}

function amostras(loop, i, n, opcoes = {}) {
  conferirLoop(loop);
  const t = i / n;
  const liga = BORRAO_9_1.has(loop) || Boolean(moduloDe(loop) && declaracaoMotion(loop).borrao);
  if (!liga || opcoes.semBorrao) return [t];
  const p = typeof opcoes.svg === 'string' ? preparar(opcoes.svg) : opcoes.svg;
  const q = medidasDoQuadro(loop, p, opcoes.largura || PADRAO.largura, opcoes.altura || PADRAO.altura);
  const abre = OBTURADOR / n;
  const px = andouEntre(loop, t - abre / 2, t + abre / 2, p, q);
  const limite = (LIMITE_BORRAO * Math.min(q.largura, q.altura)) / 1080;
  if (px <= limite) return [t];
  let m = Math.min(MAXIMO_DE_AMOSTRAS, Math.max(3, Math.ceil(px / ((PASSO_DAS_AMOSTRAS * Math.min(q.largura, q.altura)) / 1080)) + 1));
  if (m % 2 === 0) m += 1;
  if (m > MAXIMO_DE_AMOSTRAS) m = MAXIMO_DE_AMOSTRAS;
  // o do meio é o próprio t (exato): é o mesmo quadro que sai sem borrão
  return Array.from({ length: m }, (_x, k) => (2 * k === m - 1 ? t : naVolta(t + (k / (m - 1) - 0.5) * abre)));
}

function quadros(loop, opcoes = {}) {
  conferirLoop(loop);
  const p = typeof opcoes.svg === 'string' ? preparar(opcoes.svg) : opcoes.svg;
  const n = totalDeQuadros(opcoes);
  return Array.from({ length: n }, (_x, i) => quadro(loop, i / n, { ...opcoes, svg: p }));
}

module.exports = { PADRAO, LOOPS, IDS, ORCAMENTO_PREVIA, TAMANHO_PREVIA, logoDaPrevia, orcamentoDaPrevia, LIMITE_BORRAO, OBTURADOR, MAXIMO_DE_AMOSTRAS, estado, quadro, quadros, amostras, previa, preparar, totalDeQuadros, fundoAutomatico, luminancia, rgb, conferirLoop, corPrincipal };
