'use strict';

/**
 *   logo inteira:     quicar · moeda · glitch · flutuar
 *   peça por peça:    sequencia · monta · revela · rastro
 *
 * Três regras que valem para os 8:
 *  - t=0 e t=1 dão o MESMO estado (loop sem emenda);
 *  - no trecho parado, a pose é a identidade e o quadro sai com a logo ORIGINAL (o mesmo texto do
 *    SVG de qualquer loop parado — nem os grupos das peças entram);
 *  - peça invisível tem uma pose só (`{ op: 0 }`): invisível na entrada e na saída é o mesmo
 *    quadro, mesmo que ela tenha sumido por lados diferentes.
 */

const c = require('./curvas');

/** 4 casas e sem `-0` (o mesmo `r4` do `loops.js`): t=0 e t=1 saem com o mesmo texto. */
const r4 = (x) => {
  const v = Math.round(x * 1e4) / 1e4;
  return Object.is(v, -0) ? 0 : v;
};

const LOOPS_MOTION = Object.freeze([
  { id: 'quicar', nome: 'Quicar', porPeca: false, ocupa: 0.56, borrao: true, resumo: 'cai, esmaga no chão, quica e assenta balançando' },
  { id: 'moeda', nome: 'Moeda girando', porPeca: false, ocupa: 0.7, borrao: true, resumo: 'gira 360° como moeda, com o verso escuro e um clarão de perfil' },
  { id: 'glitch', nome: 'Glitch', porPeca: false, ocupa: 0.7, borrao: false, resumo: 'rajadas de falha digital: vermelho/ciano e fatias deslocadas' },
  { id: 'flutuar', nome: 'Flutuar', porPeca: false, ocupa: 0.62, borrao: true, resumo: 'sobe e desce devagar com a sombra respirando (marca d\'água)' },
  { id: 'sequencia', nome: 'Peças em sequência', porPeca: true, ocupa: 0.66, borrao: true, resumo: 'cada peça entra na sua vez, passando do tamanho' },
  { id: 'monta', nome: 'Monta e desmonta', porPeca: true, ocupa: 0.66, borrao: true, resumo: 'as peças chegam de fora, encaixam e saem pelo mesmo caminho' },
  { id: 'revela', nome: 'Revelação em círculo', porPeca: false, ocupa: 0.66, borrao: true, resumo: 'um anel na cor da logo abre e o círculo revela a logo' },
  { id: 'rastro', nome: 'Rastro', porPeca: false, ocupa: 0.5, borrao: true, resumo: 'arrancadas de um lado ao outro com cópias atrasadas atrás' },
].map(Object.freeze));
const IDS_MOTION = LOOPS_MOTION.map((l) => l.id);
const doLoop = (id) => LOOPS_MOTION.find((l) => l.id === id);

// ── a pose ─────────────────────────────────────────────────────────────────────────────

/** dx/dy em pixels do quadro; rot/skx/sky em graus; op de 0 a 1; luz de -1 (escurece) a 1 (clareia). */
const PARADA = Object.freeze({ dx: 0, dy: 0, sx: 1, sy: 1, rot: 0, skx: 0, sky: 0, op: 1, luz: 0 });
const SUMIDA = Object.freeze({ op: 0 });

function pose(p = {}) {
  const o = { ...PARADA, ...p };
  const v = Object.fromEntries(Object.entries(o).map(([k, x]) => [k, r4(x)]));
  v.op = Math.min(1, Math.max(0, v.op));
  return v.op <= 0 ? { ...SUMIDA } : v;
}
const parada = (p) => p.op === 1 && Object.keys(PARADA).every((k) => p[k] === PARADA[k]);
const sumida = (p) => p.op === 0;

// ── as peças: ordem e direção ──────────────────────────────────────────────────────────

/**
 * A geometria que os loops por peça usam: a ordem (da esquerda para a direita, de cima para baixo
 * no empate — é como se lê uma logo) e a direção de cada peça a partir do centro da logo. Peça
 * sem caixa conhecida cai na ordem do arquivo e numa direção do ângulo de ouro (espalha sem
 * repetir).
 */
function geometria(pecas = [null], caixa = null) {
  const n = Math.max(1, pecas.length);
  const centro = (b) => (b ? [b.x + b.largura / 2, b.y + b.altura / 2] : null);
  const cLogo = caixa ? [caixa.x + caixa.largura / 2, caixa.y + caixa.altura / 2] : null;
  const idx = Array.from({ length: n }, (_x, i) => i);
  const chave = (i) => {
    const m = centro(pecas[i]);
    const b = pecas[i];
    return m ? b.x + b.y * 1e-3 : i * 1e9;
  };
  const ordenados = pecas.every(Boolean) ? [...idx].sort((a, b) => chave(a) - chave(b) || a - b) : idx;
  const ordem = new Array(n);
  ordenados.forEach((i, pos) => { ordem[i] = pos; });
  const direcoes = idx.map((i) => {
    const m = centro(pecas[i]);
    if (m && cLogo) {
      const dx = m[0] - cLogo[0];
      const dy = m[1] - cLogo[1];
      const len = Math.hypot(dx, dy);
      if (len > 1e-6 * Math.max(caixa.largura, caixa.altura)) return [dx / len, dy / len];
    }
    const a = ((i * 137.508 + 200) * Math.PI) / 180;
    return [Math.cos(a), Math.sin(a)];
  });
  return { n, ordem, direcoes };
}

const fracao = (geo, i) => (geo.n > 1 ? geo.ordem[i] / (geo.n - 1) : 0);

// ── o estado de cada loop ──────────────────────────────────────────────────────────────

/**
 * QUICAR: a logo cai do alto (gravidade: acelera), esmaga no chão (squash), sobe esticada
 * (stretch), quica duas vezes cada vez menor, assenta balançando como gelatina (mola), para, e
 * pega impulso agachando (antecipação) para subir de volta ao alto — onde t=1 encontra t=0, no
 * topo do pulo, parada. A escala é presa na BASE da logo (o chão), não no centro.
 */
function quicar(t, alt) {
  const H = 0.17 * alt;
  const seg = (a, b) => (t - a) / (b - a);
  if (t < 0.22) {
    const p = seg(0, 0.22);
    return { dy: -H * (1 - p * p), sy: 1 + 0.1 * p * p, sx: 1 - 0.05 * p * p };
  }
  if (t < 0.29) {
    const q = Math.sin(Math.PI * seg(0.22, 0.29));
    return { sy: 1 - 0.22 * q, sx: 1 + 0.15 * q };
  }
  if (t < 0.42) {
    const p = seg(0.29, 0.42);
    return { dy: -0.3 * H * 4 * p * (1 - p) };
  }
  if (t < 0.46) {
    const q = Math.sin(Math.PI * seg(0.42, 0.46));
    return { sy: 1 - 0.09 * q, sx: 1 + 0.06 * q };
  }
  if (t < 0.53) {
    const p = seg(0.46, 0.53);
    return { dy: -0.07 * H * 4 * p * (1 - p) };
  }
  if (t < 0.7) {
    // assenta: a gelatina balança e morre (mola amortecida; termina em 0 exato)
    const p = seg(0.53, 0.7);
    const a = 0.06 * Math.exp(-4 * p) * Math.sin(3 * Math.PI * p);
    return { sy: 1 - a, sx: 1 + 0.7 * a };
  }
  if (t < 0.78) return {};
  if (t < 0.85) {
    // antecipação: agacha antes de pular
    const q = c.sai(seg(0.78, 0.85), 2);
    return { sy: 1 - 0.14 * q, sx: 1 + 0.09 * q };
  }
  // o pulo: desacelera até o topo (velocidade zero, igual ao t=0), estica e volta ao normal
  const p = seg(0.85, 1);
  const solta = c.sai(Math.min(1, p * 3.5), 2);
  const sy = c.misturar(0.86, 1, solta) + 0.12 * Math.sin(Math.PI * Math.min(1, p * 1.4)) * (1 - p);
  return { dy: -H * (1 - (1 - p) ** 2), sy, sx: 1 + (1 - sy) * 0.6 };
}

/**
 * MOEDA: um giro de 360° no eixo vertical com antecipação (volta um pouco antes de girar) e
 * overshoot (passa e volta). A perspectiva é a escala X pelo cosseno do ângulo mais um leve skew;
 * de costas (cosseno negativo) a logo sai espelhada — de graça, pela escala negativa — e mais
 * escura; de perfil, um clarão (o brilho da moeda virando).
 */
function moeda(t) {
  const giro = c.trecho(t, 0.06, 0.8, (p) => c.entraSaiVolta(p, 1.1));
  const th = 2 * Math.PI * giro;
  const cs = Math.cos(th);
  const sn = Math.sin(th);
  const flash = 0.7 * Math.exp(-((cs / 0.45) ** 2));
  const escuro = cs < 0 ? 0.45 * Math.min(1, -cs * 1.4) : 0;
  const parado = giro === 0 || giro === 1;
  if (parado) return {};
  return { sx: cs, sy: 1 + 0.05 * Math.abs(sn), sky: 9 * sn, luz: flash > 0.004 ? flash - escuro : -escuro };
}

/**
 * GLITCH: três rajadas curtas (a do meio é a menor); fora delas a logo é a original. Dentro, a cada
 * ~2 quadros um sorteio de SEMENTE FIXA decide a tremida, a separação vermelho/ciano e as fatias
 * deslocadas — o mesmo `t` dá sempre o mesmo quadro (na prévia, no vídeo, na segunda exportação).
 */
const RAJADAS = [[0.12, 0.22], [0.47, 0.515], [0.74, 0.86]];
const SEMENTE = 0x9e3779b1;
function glitch(t, lado) {
  const r = RAJADAS.find(([a, b]) => t >= a && t < b);
  if (!r) return { logo: {}, fatias: [], separa: 0 };
  const passo = Math.floor(t * 48);
  const s = c.sorteio((SEMENTE ^ Math.imul(passo + 1, 2654435761)) >>> 0);
  // a rajada começa e termina forte (é um corte), com um respiro no meio
  const forca = 0.55 + 0.45 * s();
  const fatias = [];
  const quantas = 1 + Math.floor(s() * 4);
  for (let k = 0; k < quantas; k++) {
    const y = s() * 0.9;
    fatias.push({ y: r4(y), h: r4(0.05 + s() * 0.15), dx: r4((s() - 0.5) * 0.24 * lado * forca) });
  }
  const separa = r4((0.008 + s() * 0.022) * lado * forca);
  const logo = { dx: (s() - 0.5) * 0.05 * lado * forca, dy: (s() - 0.5) * 0.015 * lado * forca, sx: s() < 0.25 ? 1 + (s() - 0.5) * 0.12 : 1 };
  return { logo, fatias, separa };
}

/**
 * FLUTUAR (marca d'água): sobe e desce em seno, gira de leve ATRASADA em relação à subida (ação
 * sobreposta: é o que tira o ar de "mecânico"), e a sombra no chão encolhe e clareia quando a logo
 * sobe. Nunca para: é o loop para ficar num canto do vídeo.
 */
function flutuar(t, alt) {
  const sobe = Math.sin(2 * Math.PI * t);
  const altura = (1 + sobe) / 2; // 0 embaixo, 1 no alto
  return { logo: { dy: -0.035 * alt * sobe - 0.03 * alt, rot: 2.2 * Math.sin(2 * Math.PI * t - 1.1) }, sombra: { escala: 1 - 0.22 * altura, op: 0.4 - 0.18 * altura } };
}

/**
 * PEÇAS EM SEQUÊNCIA (stagger): da esquerda para a direita, cada peça sobe e cresce passando do
 * tamanho (overshoot) com um leve giro; fica; e sai na mesma ordem, crescendo um pouco antes de
 * encolher (antecipação).
 */
function sequencia(t, geo, lado) {
  return Array.from({ length: geo.n }, (_x, i) => {
    const f = fracao(geo, i);
    const lado1 = i % 2 ? 1 : -1;
    const a = 0.02 + 0.22 * f;
    if (t < a + 0.24) {
      const p = (t - a) / 0.24;
      const sc = c.saiVolta(p, 2.2);
      return { sx: sc, sy: sc, dy: (1 - c.sai(p, 3)) * 0.1 * lado, rot: lado1 * 14 * (1 - c.saiVolta(p, 1.7)), op: c.sai(Math.min(1, p / 0.35), 2) };
    }
    const b = 0.7 + 0.12 * f;
    if (t < b) return {};
    const q = Math.min(1, (t - b) / 0.16);
    const sc = 1 - c.entraVolta(q, 2);
    return { sx: sc, sy: sc, dy: -c.entra(q, 2) * 0.06 * lado, op: 1 - c.entra(Math.max(0, (q - 0.55) / 0.45), 2) };
  });
}

function monta(t, geo, dist) {
  return Array.from({ length: geo.n }, (_x, i) => {
    const f = fracao(geo, i);
    const [ux, uy] = geo.direcoes[i];
    const giro = (i % 2 ? 1 : -1) * (45 + ((i * 53) % 40));
    const a = 0.16 * f;
    if (t < a + 0.3) {
      const p = (t - a) / 0.3;
      if (p <= 0) return SUMIDA;
      const falta = 1 - c.saiVolta(p, 1.5);
      return { dx: ux * dist * falta, dy: uy * dist * falta, rot: giro * falta, op: c.sai(Math.min(1, p / 0.18), 2) };
    }
    const b = 0.66 + 0.1 * f;
    if (t < b) return {};
    const q = Math.min(1, (t - b) / 0.22);
    const vai = c.entraVolta(q, 1.8);
    return { dx: ux * dist * vai, dy: uy * dist * vai, rot: giro * c.entra(q, 2), op: 1 - c.entra(Math.max(0, (q - 0.7) / 0.3), 2) };
  });
}

function revela(t) {
  let ponto = 0;
  if (t >= 0.02 && t < 0.16) {
    const p = (t - 0.02) / 0.14;
    ponto = c.saiVolta(Math.min(1, p / 0.55), 2.5) * (1 - c.entra(Math.max(0, (p - 0.55) / 0.45), 2));
  }
  if (t < 0.74) {
    // o anel abre rápido e some ENQUANTO assenta (antes ficava um aro fino rondando a logo)
    const p = (t - 0.08) / 0.3;
    const anel = p > 0 && p < 1 ? c.saiExpo(p) * 1.12 : 0;
    const opAnel = p > 0 && p < 1 ? 1 - c.suave((p - 0.25) / 0.5) : 0;
    // o círculo que revela vem colado atrás do anel
    const raio = t < 0.1 ? 0 : c.sai(Math.min(1, (t - 0.1) / 0.3), 4);
    return { raio, anel, opAnel, ponto };
  }
  const q = Math.min(1, (t - 0.74) / 0.23);
  const raio = Math.max(0, 1 - c.entraVolta(q, 1.4));
  const opAnel = raio > 0 ? Math.sin(Math.PI * q) : 0;
  return { raio, anel: raio > 0 ? raio + 0.02 : 0, opAnel, ponto: 0 };
}

/**
 * RASTRO: a logo dá três arrancadas (centro → direita → esquerda → centro), cada uma com
 * antecipação e overshoot, inclinando para trás na velocidade (como quem corre). Cópias ATRASADAS
 * e cada vez mais transparentes seguem o mesmo caminho: é o eco. Parada, a cópia fica exatamente
 * embaixo da logo e não entra no quadro (senão engrossaria a borda da logo).
 */
const ECOS = [[0.045, 0.4], [0.09, 0.22], [0.135, 0.1]];
function xDoRastro(t, A) {
  const v = (p) => c.entraSaiVolta(p, 1.3);
  if (t < 0.1) return 0;
  if (t < 0.34) return A * v((t - 0.1) / 0.24);
  if (t < 0.44) return A;
  if (t < 0.72) return A - 2 * A * v((t - 0.44) / 0.28);
  if (t < 0.8) return -A;
  if (t < 0.98) return -A + A * v((t - 0.8) / 0.18);
  return 0;
}
function poseDoRastro(t, larg) {
  const A = 0.2 * larg;
  const x = xDoRastro(t, A);
  const e = 1e-3;
  const vel = (xDoRastro(Math.min(1, t + e), A) - xDoRastro(Math.max(0, t - e), A)) / (Math.min(1, t + e) - Math.max(0, t - e));
  const inclina = Math.max(-10, Math.min(10, (-10 * vel) / (10 * A)));
  return { dx: x, skx: Math.abs(inclina) < 0.05 ? 0 : inclina };
}

/**
 * O estado do instante `t` (0 a 1). `medidas`: `{ largura, altura, geo }` do quadro — sem elas,
 * vale o quadro padrão de 1080 e uma peça só (é o que os testes de emenda usam).
 */
function estado(loop, t, medidas = {}) {
  const largura = medidas.largura || 1080;
  const altura = medidas.altura || 1080;
  const menor = Math.min(largura, altura);
  const lado = menor * doLoop(loop).ocupa;
  const geo = medidas.geo || geometria();
  if (loop === 'quicar') return { logo: pose(quicar(t, altura)) };
  if (loop === 'moeda') return { logo: pose(moeda(t)) };
  if (loop === 'glitch') {
    const g = glitch(t, lado);
    return { logo: pose(g.logo), fatias: g.fatias, separa: g.separa };
  }
  if (loop === 'flutuar') {
    const f = flutuar(t, altura);
    return { logo: pose(f.logo), sombra: { escala: r4(f.sombra.escala), op: r4(f.sombra.op) } };
  }
  if (loop === 'sequencia') return { logo: pose(), pecas: sequencia(t, geo, lado).map(pose) };
  if (loop === 'monta') return { logo: pose(), pecas: monta(t, geo, 0.9 * Math.max(largura, altura)).map(pose) };
  if (loop === 'revela') {
    const r = revela(t);
    return { logo: pose(), raio: r4(r.raio), anel: r4(r.anel), opAnel: r4(r.opAnel), ponto: r4(r.ponto) };
  }
  // rastro
  const ecos = ECOS.map(([atraso, op]) => ({ pose: pose(poseDoRastro((((t - atraso) % 1) + 1) % 1, largura)), op }));
  const logo = pose(poseDoRastro(t, largura));
  return { logo, ecos: ecos.filter((e) => JSON.stringify(e.pose) !== JSON.stringify(logo)).map((e) => ({ ...e.pose, eco: e.op })) };
}

// ── o desenho ──────────────────────────────────────────────────────────────────────────

const fmt = (x) => String(r4(x));

/** O `transform` do grupo para a pose, em volta do ponto (ox, oy) do quadro. Vazio se parada. */
function transformar(p, ox, oy) {
  if (sumida(p) || parada({ ...p, op: 1, luz: 0 })) return '';
  const partes = [`translate(${fmt(ox + p.dx)} ${fmt(oy + p.dy)})`];
  if (p.rot) partes.push(`rotate(${fmt(p.rot)})`);
  if (p.skx) partes.push(`skewX(${fmt(p.skx)})`);
  if (p.sky) partes.push(`skewY(${fmt(p.sky)})`);
  if (p.sx !== 1 || p.sy !== 1) partes.push(`scale(${fmt(p.sx)} ${fmt(p.sy)})`);
  partes.push(`translate(${fmt(-ox)} ${fmt(-oy)})`);
  return partes.join(' ');
}

/** A regra de CSS de uma peça: gira e escala em volta do PRÓPRIO centro (fill-box, exato no Chromium). */
function regraDaPeca(i, p, s) {
  if (sumida(p)) return `#agd-logo [data-agd-peca="${i}"]{opacity:0}`;
  const t = [];
  if (p.dx || p.dy) t.push(`translate(${fmt(p.dx / s)}px,${fmt(p.dy / s)}px)`);
  if (p.rot) t.push(`rotate(${fmt(p.rot)}deg)`);
  if (p.sx !== 1 || p.sy !== 1) t.push(`scale(${fmt(p.sx)},${fmt(p.sy)})`);
  const partes = [];
  if (t.length) partes.push(`transform:${t.join(' ')}`);
  if (p.op < 1) partes.push(`opacity:${fmt(p.op)}`);
  return partes.length ? `#agd-logo [data-agd-peca="${i}"]{${partes.join(';')}}` : '';
}

/** A matriz de cor da luz: clareia misturando com branco (luz > 0), escurece multiplicando (< 0). */
function matrizDeLuz(luz) {
  const b = Math.max(0, luz);
  const k = (1 - b) * (1 - Math.max(0, -luz));
  return `${fmt(k)} 0 0 0 ${fmt(b)}  0 ${fmt(k)} 0 0 ${fmt(b)}  0 0 ${fmt(k)} 0 ${fmt(b)}  0 0 0 1 0`;
}

function desenhar(loop, e, q) {
  const saida = { estilo: '', defs: [], antes: '', grupo: '', logo: q.logoOriginal, depois: '' };
  const base = { x: q.cx, y: q.cy };
  if (loop === 'quicar') base.y = q.y0 + q.hh; // esmaga contra o chão
  const tr = transformar(e.logo, base.x, base.y);
  if (tr) saida.grupo = ` transform="${tr}"`;
  if (e.logo.luz) {
    saida.defs.push(`<filter id="agd-luz" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${matrizDeLuz(e.logo.luz)}"/></filter>`);
    saida.grupo += ' filter="url(#agd-luz)"';
  }
  if (loop === 'flutuar') {
    const rx = r4(q.w * 0.42 * e.sombra.escala);
    const ry = r4(Math.max(3, rx / 9));
    const cy = r4(q.y0 + q.hh + 0.035 * q.altura);
    saida.defs.push('<radialGradient id="agd-sombra"><stop offset="0" stop-color="#000" stop-opacity="1"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>');
    saida.antes = `<ellipse cx="${fmt(q.cx)}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#agd-sombra)" opacity="${fmt(e.sombra.op)}"/>`;
  }
  if (loop === 'glitch' && e.separa) {
    // as duas cópias tingidas por baixo (vermelho para um lado, ciano para o outro)
    const tinta = (id, cor) => `<filter id="${id}" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB"><feFlood flood-color="${cor}"/><feComposite in2="SourceAlpha" operator="in"/></filter>`;
    saida.defs.push(tinta('agd-vermelho', '#ff2a55'), tinta('agd-ciano', '#19e3ff'));
    const g = tr ? ` transform="${tr}"` : '';
    saida.antes = `<g${g}><use href="#agd-logo" filter="url(#agd-vermelho)" transform="translate(${fmt(-e.separa)} 0)" opacity="0.9"/><use href="#agd-logo" filter="url(#agd-ciano)" transform="translate(${fmt(e.separa)} 0)" opacity="0.9"/></g>`;
    // as fatias: some da logo (máscara) e reaparece deslocada (cópia recortada)
    const faixas = e.fatias.map((f) => ({ y: r4(q.y0 + f.y * q.hh), h: r4(f.h * q.hh), dx: f.dx }));
    const buracos = faixas.map((f) => `<rect x="0" y="${f.y}" width="${q.largura}" height="${f.h}" fill="#000"/>`).join('');
    saida.defs.push(`<mask id="agd-sem-fatias" maskUnits="userSpaceOnUse" x="0" y="0" width="${q.largura}" height="${q.altura}"><rect x="0" y="0" width="${q.largura}" height="${q.altura}" fill="#fff"/>${buracos}</mask>`);
    faixas.forEach((f, k) => saida.defs.push(`<clipPath id="agd-fatia-${k}" clipPathUnits="userSpaceOnUse"><rect x="0" y="${f.y}" width="${q.largura}" height="${f.h}"/></clipPath>`));
    saida.grupo = `${saida.grupo} mask="url(#agd-sem-fatias)"`;
    saida.depois = `<g${g}>${faixas.map((f, k) => `<g transform="translate(${fmt(f.dx)} 0)"><use href="#agd-logo" clip-path="url(#agd-fatia-${k})"/></g>`).join('')}</g>`;
  }
  if (loop === 'sequencia' || loop === 'monta') {
    const regras = e.pecas.map((p, i) => regraDaPeca(i, p, q.s)).filter(Boolean);
    if (regras.length) {
      saida.logo = q.logoPecas;
      saida.estilo = `<style>#agd-logo [data-agd-peca]{transform-box:fill-box;transform-origin:50% 50%}${regras.join('')}</style>`;
    }
  }
  if (loop === 'revela') {
    const R = Math.hypot(q.w, q.hh) / 2 * 1.04;
    const espessura = Math.max(2, 0.012 * Math.min(q.largura, q.altura));
    if (e.raio < 1) {
      saida.defs.push(`<mask id="agd-circulo" maskUnits="userSpaceOnUse" x="0" y="0" width="${q.largura}" height="${q.altura}"><circle cx="${fmt(q.cx)}" cy="${fmt(q.cy)}" r="${fmt(R * e.raio)}" fill="#fff"/></mask>`);
      saida.grupo += ' mask="url(#agd-circulo)"';
    }
    const extra = [];
    if (e.anel > 0 && e.opAnel > 0) extra.push(`<circle cx="${fmt(q.cx)}" cy="${fmt(q.cy)}" r="${fmt(R * e.anel)}" fill="none" stroke="${q.cor}" stroke-width="${fmt(espessura * (0.5 + 0.5 * e.opAnel))}" opacity="${fmt(e.opAnel)}"/>`);
    if (e.ponto > 0) extra.push(`<circle cx="${fmt(q.cx)}" cy="${fmt(q.cy)}" r="${fmt(0.03 * Math.min(q.largura, q.altura) * e.ponto)}" fill="${q.cor}"/>`);
    saida.depois = extra.join('');
  }
  if (loop === 'rastro' && e.ecos.length) {
    // os ecos por baixo, do mais velho (mais apagado) ao mais novo
    saida.antes = [...e.ecos].reverse().map((p) => {
      const t2 = transformar(p, q.cx, q.cy);
      return `<g opacity="${fmt(p.eco)}"${t2 ? ` transform="${t2}"` : ''}><use href="#agd-logo"/></g>`;
    }).join('');
  }
  return saida;
}

// ── velocidade (para o motion blur) ────────────────────────────────────────────────────

/** Onde o ponto (x, y) vai parar com a pose `p` em volta de (ox, oy). */
function aplicar(p, ox, oy, x, y) {
  let u = (x - ox) * p.sx;
  let v = (y - oy) * p.sy;
  const ty = Math.tan((p.sky * Math.PI) / 180);
  v += u * ty;
  const tx = Math.tan((p.skx * Math.PI) / 180);
  u += v * tx;
  const a = (p.rot * Math.PI) / 180;
  return [ox + p.dx + u * Math.cos(a) - v * Math.sin(a), oy + p.dy + u * Math.sin(a) + v * Math.cos(a)];
}

/** O maior deslocamento, em pixels, de um canto da caixa `b` (do quadro) entre as poses `p` e `r`. */
function andou(p, r, b, ox = b.x + b.largura / 2, oy = b.y + b.altura / 2) {
  if (sumida(p) && sumida(r)) return 0;
  const P = sumida(p) ? r : p;
  const Q = sumida(r) ? p : r;
  let maior = 0;
  for (const [x, y] of [[b.x, b.y], [b.x + b.largura, b.y], [b.x, b.y + b.altura], [b.x + b.largura, b.y + b.altura]]) {
    const [x1, y1] = aplicar({ ...PARADA, ...P }, ox, oy, x, y);
    const [x2, y2] = aplicar({ ...PARADA, ...Q }, ox, oy, x, y);
    maior = Math.max(maior, Math.hypot(x2 - x1, y2 - y1));
  }
  return maior;
}

function deslocamento(loop, a, b, q) {
  const caixa = { x: q.x0, y: q.y0, largura: q.w, altura: q.hh };
  if (loop === 'sequencia' || loop === 'monta') return Math.max(0, ...a.pecas.map((p, i) => andou(p, b.pecas[i], (q.pecas && q.pecas[i]) || caixa)));
  if (loop === 'revela') {
    const R = Math.hypot(q.w, q.hh) / 2 * 1.04;
    return Math.max(Math.abs(a.raio - b.raio), Math.abs(a.anel - b.anel)) * R;
  }
  const oy = loop === 'quicar' ? q.y0 + q.hh : q.cy;
  return andou(a.logo, b.logo, caixa, q.cx, oy);
}

module.exports = { LOOPS_MOTION, IDS_MOTION, PARADA, SUMIDA, estado, desenhar, deslocamento, geometria, pose, parada, sumida, transformar, regraDaPeca, matrizDeLuz, aplicar, andou, fracao, RAJADAS, ECOS, SEMENTE };
