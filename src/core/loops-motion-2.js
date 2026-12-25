'use strict';

/**
 *   logo inteira:        elastico · impacto · neon · pixelar
 *   por peça / forma:    contorno · eco · fatias · explosao
 */

const c = require('./curvas');
const m = require('./loops-motion');

const { pose, parada, sumida, transformar, matrizDeLuz, andou, regraDaPeca, fracao, SUMIDA } = m;

/** 4 casas e sem `-0` (o mesmo `r4` dos outros loops): t=0 e t=1 saem com o mesmo texto. */
const r4 = (x) => {
  const v = Math.round(x * 1e4) / 1e4;
  return Object.is(v, -0) ? 0 : v;
};
const fmt = (x) => String(r4(x));
const seg = (t, a, b) => (t - a) / (b - a);
const limitar = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

const LOOPS_MOTION_2 = Object.freeze([
  { id: 'elastico', nome: 'Elástico', porPeca: false, ocupa: 0.62, borrao: true, resumo: 'estica e balança como gelatina até assentar' },
  { id: 'impacto', nome: 'Impacto', porPeca: false, ocupa: 0.66, borrao: true, resumo: 'entra crescendo rápido, bate com tremor de câmera e um clarão' },
  { id: 'neon', nome: 'Neon piscando', porPeca: false, ocupa: 0.7, borrao: false, resumo: 'contorno brilhante que falha e acende, como letreiro' },
  { id: 'pixelar', nome: 'Pixelar e voltar', porPeca: false, ocupa: 0.7, borrao: false, resumo: 'vira blocos grandes de pixel e se refaz nítida' },
  { id: 'contorno', nome: 'Contorno e preenche', porPeca: true, ocupa: 0.7, borrao: false, resumo: 'só o contorno, depois a cor enche, peça por peça' },
  { id: 'eco', nome: 'Eco', porPeca: false, ocupa: 0.62, borrao: true, resumo: 'cópias coloridas saem de trás da logo e voltam, em camadas' },
  { id: 'fatias', nome: 'Fatias', porPeca: false, ocupa: 0.66, borrao: true, resumo: 'a logo é cortada em faixas que deslizam e se encaixam' },
  { id: 'explosao', nome: 'Explosão e volta', porPeca: true, ocupa: 0.56, borrao: true, resumo: 'as peças se espalham do centro e voltam passando do ponto' },
].map(Object.freeze));
const IDS_MOTION_2 = LOOPS_MOTION_2.map((l) => l.id);
const doLoop = (id) => LOOPS_MOTION_2.find((l) => l.id === id);

// ── cores ──────────────────────────────────────────────────────────────────────────────

const hexParaRgb = (hex) => {
  const v = /^#([0-9a-f]{6})$/i.exec(String(hex || ''));
  return v ? [0, 2, 4].map((i) => Number.parseInt(v[1].slice(i, i + 2), 16)) : null;
};
const rgbParaHex = (v) => `#${v.map((x) => Math.round(limitar(x, 0, 255)).toString(16).padStart(2, '0')).join('')}`;
const misturarCor = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);
/** Escura: o canal mais forte abaixo de 40%. Preto, grafite, marinho muito fechado. */
const escura = (v) => Math.max(...v) / 255 < 0.4;

function corDoBrilho(cor) {
  const v = hexParaRgb(cor);
  if (!v || escura(v)) return '#ffffff';
  return rgbParaHex(v);
}

/**
 * As três tintas das cópias do eco: a cor principal e duas variações DELA (mais clara e mais
 * escura) — nenhuma cor de fora da logo. Na logo escura, a "mais escura" sumiria no próprio preto:
 * as duas variações vão para o claro.
 */
function tonsDoEco(cor) {
  const v = hexParaRgb(cor) || [0, 0, 0];
  const branco = [255, 255, 255];
  if (escura(v)) return [rgbParaHex(v), rgbParaHex(misturarCor(v, branco, 0.35)), rgbParaHex(misturarCor(v, branco, 0.6))];
  return [rgbParaHex(v), rgbParaHex(misturarCor(v, branco, 0.4)), rgbParaHex(misturarCor(v, [0, 0, 0], 0.3))];
}

// ── o estado de cada loop ──────────────────────────────────────────────────────────────

/**
 * ELÁSTICO: a logo parada se encolhe um fio (pega impulso), estica na vertical (o volume fica: sx
 * é o inverso de sy), solta e balança em squash/stretch numa mola amortecida até assentar em 1
 * EXATO. A escala é em volta do CENTRO — o `quicar` é que prende na base.
 */
function elastico(t) {
  if (t < 0.08 || t >= 0.86) return {};
  let sy;
  if (t < 0.16) sy = 1 - 0.07 * Math.sin(Math.PI * c.sai(seg(t, 0.08, 0.16), 2) / 2);
  else if (t < 0.3) sy = c.misturar(0.93, 1.3, c.suave(seg(t, 0.16, 0.3)));
  else sy = 1 + 0.3 * (1 - c.mola(seg(t, 0.3, 0.86), { oscilacoes: 5, amortecimento: 5 }));
  return { sy, sx: 1 / sy };
}

/**
 * IMPACTO: começa invisível; a logo entra grande (2,2×) e transparente, encolhe ACELERANDO e bate
 * no tamanho final sem voltar; na batida o quadro treme (deslocamento curto que morre, frequências
 * e fases de semente fixa) e dá um clarão (a pose `luz`, o mesmo filtro da moeda). Fica, e sai
 * rápido encolhendo. t=0 e t=1: invisível.
 */
const BATIDA = 0.16;
const FIM_DO_TREMOR = 0.28;
const FIM_DO_CLARAO = 0.24;
const TREMOR = (() => {
  const s = c.sorteio(0x1a9ac70);
  return { fx: 21 + s() * 6, fy: 17 + s() * 6, px: s() * 2 * Math.PI, py: s() * 2 * Math.PI };
})();
function impacto(t, lado) {
  if (t < 0.04 || t >= 0.93) return SUMIDA;
  if (t < BATIDA) {
    const p = seg(t, 0.04, BATIDA);
    const s = 2.2 - 1.2 * c.entra(p, 2);
    return { sx: s, sy: s, op: c.sai(Math.min(1, p / 0.45), 2) };
  }
  if (t >= 0.84) {
    const p = seg(t, 0.84, 0.93);
    const s = 1 - 0.55 * c.entra(p, 2);
    return { sx: s, sy: s, op: 1 - c.entra(p, 2) };
  }
  const o = {};
  if (t < FIM_DO_TREMOR) {
    const q = seg(t, BATIDA, FIM_DO_TREMOR);
    const amp = 0.04 * lado * (1 - q) ** 2;
    o.dx = amp * Math.sin(2 * Math.PI * TREMOR.fx * (t - BATIDA) + TREMOR.px);
    o.dy = amp * Math.sin(2 * Math.PI * TREMOR.fy * (t - BATIDA) + TREMOR.py);
  }
  if (t < FIM_DO_CLARAO) o.luz = 0.75 * (1 - c.sai(seg(t, BATIDA, FIM_DO_CLARAO), 2));
  return o;
}

/**
 * NEON: logo parada → apaga (o miolo escurece e só o tubo da borda brilha fraco) → falha (piscadas
 * irregulares, de semente fixa) → acende pleno, com halo, e a cor volta ao miolo → o brilho morre
 * devagar e a logo volta a ser a original. `brilho` (0 a 1) é a força do tubo e do halo; `apagado`
 * (0 a 1) é quanto o miolo escureceu.
 */
const PISCADAS = (() => {
  const s = c.sorteio(0x4e0a5);
  const lista = [];
  let x = 0.17;
  for (let k = 0; k < 4; k++) {
    const inicio = x + 0.012 + s() * 0.035;
    const fim = inicio + 0.008 + s() * 0.028;
    lista.push([r4(inicio), r4(fim), r4(0.65 + 0.35 * s())]);
    x = fim;
  }
  return Object.freeze(lista.map(Object.freeze));
})();
function neon(t) {
  if (t < 0.06 || t >= 0.8) return { brilho: 0, apagado: 0 };
  if (t < 0.16) {
    const p = c.suave(seg(t, 0.06, 0.16));
    return { brilho: 0.28 * p, apagado: p };
  }
  if (t < 0.46) {
    const piscada = PISCADAS.find(([a, b]) => t >= a && t < b);
    return { brilho: piscada ? piscada[2] : 0.28, apagado: 1 };
  }
  if (t < 0.56) return { brilho: 1, apagado: 1 - c.sai(seg(t, 0.46, 0.56), 2) };
  if (t < 0.66) return { brilho: 1, apagado: 0 };
  return { brilho: 1 - c.suave(seg(t, 0.66, 0.8)), apagado: 0 };
}

const BLOCO_MAXIMO = 0.06;
function pixelar(t) {
  if (t < 0.12 || t >= 0.86) return 0;
  if (t < 0.4) return BLOCO_MAXIMO * c.entra(seg(t, 0.12, 0.4), 2);
  if (t < 0.5) return BLOCO_MAXIMO;
  return BLOCO_MAXIMO * (1 - c.suave(seg(t, 0.5, 0.86)));
}

function contorno(t, geo) {
  return Array.from({ length: geo.n }, (_x, i) => {
    const f = fracao(geo, i);
    const a = 0.06 + 0.3 * f;
    if (t < a + 0.14) {
      const p = seg(t, a, a + 0.14);
      if (p <= 0) return SUMIDA;
      const sc = 1 + 0.07 * Math.sin(Math.PI * p);
      return { sx: sc, sy: sc, op: c.sai(p, 2) };
    }
    const b = 0.64 + 0.2 * f;
    if (t < b) return {};
    const q = Math.min(1, seg(t, b, b + 0.12));
    return { op: 1 - c.entra(q, 2) };
  });
}

const LEQUE = Object.freeze([
  Object.freeze({ angulo: -90, atraso: 0, op: 0.85, alcance: 1 }),
  Object.freeze({ angulo: -150, atraso: 0.06, op: 0.6, alcance: 0.9 }),
  Object.freeze({ angulo: -30, atraso: 0.12, op: 0.4, alcance: 0.8 }),
]);
function eco(t, lado) {
  const D = 0.2 * lado;
  const copias = LEQUE.map((k, i) => {
    const a = 0.08 + k.atraso;
    const b = 0.54 + k.atraso;
    let v = 0;
    if (t >= a && t < a + 0.2) v = c.saiVolta(seg(t, a, a + 0.2), 1.6);
    else if (t >= a + 0.2 && t < b) v = 1;
    else if (t >= b && t < b + 0.22) v = 1 - c.entraSaiVolta(seg(t, b, b + 0.22), 1.2);
    if (!v) return null;
    const ang = (k.angulo * Math.PI) / 180;
    const s = 1 + 0.05 * v;
    return { k: i, op: k.op, pose: pose({ dx: Math.cos(ang) * D * k.alcance * v, dy: Math.sin(ang) * D * k.alcance * v, sx: s, sy: s }) };
  }).filter(Boolean);
  const recuo = t >= 0.08 && t < 0.24 ? 1 - 0.035 * Math.sin(Math.PI * seg(t, 0.08, 0.24)) : 1;
  return { logo: { sx: recuo, sy: recuo }, copias };
}

/**
 * FATIAS: a logo cortada em 8 faixas horizontais iguais; cada faixa entra de fora do quadro, uma
 * pela esquerda e a seguinte pela direita, escalonadas, passa um pouco do lugar e encaixa; a logo
 * fica; e as faixas saem do mesmo jeito, recuando antes de disparar. `fatias` é o deslocamento de
 * cada faixa em larguras de quadro (±1: fora); parada, a lista é vazia e o quadro é a logo original.
 */
const FAIXAS = 8;
function fatias(t) {
  const x = Array.from({ length: FAIXAS }, (_z, k) => {
    const lado = k % 2 ? 1 : -1;
    const a = 0.03 + 0.025 * k;
    if (t < a + 0.17) {
      const p = seg(t, a, a + 0.17);
      if (p <= 0) return lado;
      return lado * (1 - c.saiVolta(p, 1.4));
    }
    const b = 0.62 + 0.025 * k;
    if (t < b) return 0;
    return lado * c.entraVolta(Math.min(1, seg(t, b, b + 0.17)), 1.4);
  });
  return x.every((v) => v === 0) ? [] : x.map(r4);
}

function explosao(t, geo, D) {
  let v = 0;
  if (t >= 0.08 && t < 0.13) v = -0.06 * Math.sin(Math.PI * seg(t, 0.08, 0.13));
  else if (t >= 0.13 && t < 0.3) v = c.saiExpo(seg(t, 0.13, 0.3));
  else if (t >= 0.3 && t < 0.36) v = 1;
  else if (t >= 0.36 && t < 0.64) v = 1 - c.saiVolta(seg(t, 0.36, 0.64), 2);
  if (geo.n === 1) {
    const s = 1 + 0.3 * v;
    return [{ sx: s, sy: s }];
  }
  return Array.from({ length: geo.n }, (_x, i) => {
    const [ux, uy] = geo.direcoes[i];
    const alcance = D * (0.8 + 0.2 * (((i * 7) % 4) / 3));
    const giro = (i % 2 ? 1 : -1) * (16 + ((i * 29) % 18));
    return { dx: ux * alcance * v, dy: uy * alcance * v, rot: giro * v };
  });
}

/**
 * O estado do instante `t` (0 a 1). `medidas`: `{ largura, altura, geo }` do quadro — sem elas,
 * vale o quadro padrão de 1080 e uma peça só.
 */
function estado(loop, t, medidas = {}) {
  const largura = medidas.largura || 1080;
  const altura = medidas.altura || 1080;
  const menor = Math.min(largura, altura);
  const lado = menor * doLoop(loop).ocupa;
  const geo = medidas.geo || m.geometria();
  if (loop === 'elastico') return { logo: pose(elastico(t)) };
  if (loop === 'impacto') return { logo: pose(impacto(t, lado)) };
  if (loop === 'neon') {
    const n = neon(t);
    return { logo: pose(), brilho: r4(n.brilho), apagado: r4(n.apagado) };
  }
  if (loop === 'pixelar') return { logo: pose(), bloco: r4(pixelar(t)) };
  if (loop === 'contorno') return { logo: pose(), pecas: contorno(t, geo).map(pose) };
  if (loop === 'eco') {
    const e = eco(t, lado);
    return { logo: pose(e.logo), copias: e.copias };
  }
  if (loop === 'fatias') return { logo: pose(), fatias: fatias(t) };
  // explosao
  return { logo: pose(), pecas: explosao(t, geo, 0.2 * menor).map(pose) };
}

// ── o desenho ──────────────────────────────────────────────────────────────────────────

/**
 * O lado do bloco do pixelar, em pixels do quadro: ímpar (o ponto amostrado fica no meio e a
 * dilatação cobre o bloco exato, sem sobrar costura de 1 px), e 1 quando não há mosaico.
 */
function ladoDoBloco(bloco, q) {
  const b = Math.round(bloco * Math.max(q.w, q.hh));
  if (b <= 1) return 1;
  return b % 2 ? b : b + 1;
}

/**
 * As faixas do `fatias` no quadro: `y`/`h` de cada uma. As de dentro dividem a caixa da logo em
 * partes iguais; a primeira começa no topo do quadro e a última vai até o pé, para não cortar
 * traço que passa da caixa. Sem buraco e sem sobreposição: a soma das alturas é a do quadro.
 */
function faixas(q, n = FAIXAS) {
  const cortes = [0, ...Array.from({ length: n - 1 }, (_x, k) => r4(q.y0 + ((k + 1) * q.hh) / n)), q.altura];
  return Array.from({ length: n }, (_x, k) => ({ y: cortes[k], h: r4(cortes[k + 1] - cortes[k]) }));
}

function filtroNeon(e, q) {
  const k = fmt(1 - 0.85 * e.apagado);
  const L = Math.min(q.largura, q.altura);
  return `<filter id="agd-neon" filterUnits="userSpaceOnUse" x="0" y="0" width="${q.largura}" height="${q.altura}" color-interpolation-filters="sRGB">`
    + `<feColorMatrix in="SourceGraphic" type="matrix" values="${k} 0 0 0 0  0 ${k} 0 0 0  0 0 ${k} 0 0  0 0 0 1 0" result="miolo"/>`
    + `<feMorphology in="SourceAlpha" operator="erode" radius="${fmt(Math.max(1, L / 360))}" result="dentro"/>`
    + '<feComposite in="SourceAlpha" in2="dentro" operator="out" result="borda"/>'
    + `<feGaussianBlur in="borda" stdDeviation="${fmt(L / 270)}" result="perto"/>`
    + `<feGaussianBlur in="borda" stdDeviation="${fmt(L / 60)}" result="longe"/>`
    + '<feMerge result="halo"><feMergeNode in="longe"/><feMergeNode in="longe"/><feMergeNode in="longe"/><feMergeNode in="longe"/><feMergeNode in="longe"/><feMergeNode in="perto"/><feMergeNode in="perto"/><feMergeNode in="borda"/></feMerge>'
    + `<feFlood flood-color="${q.brilho}" flood-opacity="${fmt(e.brilho)}" result="cor"/>`
    + '<feComposite in="cor" in2="halo" operator="in" result="brilho"/>'
    + '<feComposite in="cor" in2="borda" operator="in" result="tubo"/>'
    + '<feMerge><feMergeNode in="brilho"/><feMergeNode in="miolo"/><feMergeNode in="tubo"/></feMerge></filter>';
}

/**
 * O filtro do pixelar: a média da logo (desfoque do tamanho do bloco, empilhado três vezes para o
 * traço fino não virar névoa — o mesmo reforço sem conta no alfa do neon) é amostrada num ponto por bloco (`feTile` de um ponto) e cada ponto
 * cresce até cobrir o bloco (`feMorphology dilate`). É a receita clássica de mosaico em SVG, com a
 * média antes da amostra — sem ela, o traço fino da assinatura caía entre os pontos e sumia.
 */
function filtroPixelar(B, q) {
  const meio = (B - 1) / 2;
  return `<filter id="agd-pixelar" filterUnits="userSpaceOnUse" x="0" y="0" width="${q.largura}" height="${q.altura}" color-interpolation-filters="sRGB">`
    + `<feGaussianBlur in="SourceGraphic" stdDeviation="${fmt(B / 3)}" result="borrada"/>`
    + '<feMerge result="media"><feMergeNode in="borrada"/><feMergeNode in="borrada"/><feMergeNode in="borrada"/></feMerge>'
    + `<feFlood x="${meio}" y="${meio}" width="1" height="1" flood-color="#000" result="ponto"/>`
    + `<feComposite in="ponto" x="0" y="0" width="${B}" height="${B}" result="celula"/>`
    + '<feTile in="celula" result="grade"/>'
    + '<feComposite in="media" in2="grade" operator="in" result="amostra"/>'
    + `<feMorphology in="amostra" operator="dilate" radius="${meio}"/></filter>`;
}

/** A tinta de uma cópia (a do glitch): a cor chapada onde a logo tem alfa. */
const tinta = (id, cor) => `<filter id="${id}" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB"><feFlood flood-color="${cor}"/><feComposite in2="SourceAlpha" operator="in"/></filter>`;

/**
 * As partes do quadro, no formato do `loops-motion.desenhar` (`{ estilo, defs[], antes, grupo,
 * logo, depois }`). `q` traz também `brilho` (a cor do neon), `tons` (as do eco) e `logoContorno`
 * (a logo das peças só com os contornos).
 */
function desenhar(loop, e, q) {
  const saida = { estilo: '', defs: [], antes: '', grupo: '', logo: q.logoOriginal, depois: '' };
  const tr = transformar(e.logo, q.cx, q.cy);
  if (tr) saida.grupo = ` transform="${tr}"`;
  if (!sumida(e.logo) && e.logo.op < 1) saida.grupo += ` opacity="${fmt(e.logo.op)}"`;
  if (sumida(e.logo)) saida.grupo += ' opacity="0"';
  if (e.logo.luz) {
    saida.defs.push(`<filter id="agd-luz" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${matrizDeLuz(e.logo.luz)}"/></filter>`);
    saida.grupo += ' filter="url(#agd-luz)"';
  }
  if (loop === 'neon' && (e.brilho > 0 || e.apagado > 0)) {
    saida.defs.push(filtroNeon(e, q));
    saida.grupo += ' filter="url(#agd-neon)"';
  }
  if (loop === 'pixelar') {
    const B = ladoDoBloco(e.bloco, q);
    if (B > 1) {
      saida.defs.push(filtroPixelar(B, q));
      saida.grupo += ' filter="url(#agd-pixelar)"';
    }
  }
  if (loop === 'contorno' && !e.pecas.every(parada)) {
    // duas camadas, como o `traco`: embaixo a logo das peças, cada uma tão cheia quanto `op`; em
    // cima a mesma logo só de contornos, cada peça com o que falta (1 - op). Peça cheia = original.
    saida.logo = q.logoPecas;
    const largura = fmt(Math.max(2, q.largura / 360) / q.s);
    const regras = e.pecas.map((p, i) => {
      const sel = (camada) => `#${camada} [data-agd-peca="${i}"]`;
      const escala = p.sx !== undefined && (p.sx !== 1 || p.sy !== 1) ? `transform:scale(${fmt(p.sx)},${fmt(p.sy)});` : '';
      const cheia = sumida(p) ? 0 : p.op;
      const r = [];
      if (cheia < 1 || escala) r.push(`${sel('agd-logo')}{${escala}opacity:${fmt(cheia)}}`);
      if (cheia < 1) r.push(`${sel('agd-contorno')}{${escala}opacity:${fmt(1 - cheia)}}`);
      else r.push(`${sel('agd-contorno')}{opacity:0}`);
      return r.join('');
    });
    saida.estilo = `<style>#agd-logo [data-agd-peca],#agd-contorno [data-agd-peca]{transform-box:fill-box;transform-origin:50% 50%}#agd-contorno [data-agd-forma]{fill:none!important}#agd-contorno [data-agd-traco]{stroke-width:${largura}!important}#agd-contorno text,#agd-contorno image,#agd-contorno use{visibility:hidden}${regras.join('')}</style>`;
    saida.depois = q.logoContorno;
  }
  if (loop === 'eco' && e.copias.length) {
    // as cópias por baixo, da mais apagada (a última a sair) à mais forte; `<use>`, nunca o texto
    const usadas = [...new Set(e.copias.map((p) => p.k))];
    for (const k of usadas) saida.defs.push(tinta(`agd-eco-${k}`, q.tons[k]));
    saida.antes = [...e.copias].reverse().map((p) => {
      const t2 = transformar(p.pose, q.cx, q.cy);
      return `<use href="#agd-logo" filter="url(#agd-eco-${p.k})" opacity="${fmt(p.op)}"${t2 ? ` transform="${t2}"` : ''}/>`;
    }).join('');
  }
  if (loop === 'fatias' && e.fatias.length) {
    // a logo some (fica só para o `<use>` das faixas) e cada faixa é a logo recortada e deslocada
    saida.grupo += ' opacity="0"';
    const fx = faixas(q);
    const partes = [];
    e.fatias.forEach((x, k) => {
      if (Math.abs(x) >= 1) return; // fora do quadro: nem entra no texto
      saida.defs.push(`<clipPath id="agd-faixa-${k}" clipPathUnits="userSpaceOnUse"><rect x="0" y="${fx[k].y}" width="${q.largura}" height="${fx[k].h}"/></clipPath>`);
      const dx = r4(x * q.largura);
      partes.push(`<g${dx ? ` transform="translate(${dx} 0)"` : ''}><use href="#agd-logo" clip-path="url(#agd-faixa-${k})"/></g>`);
    });
    saida.depois = partes.join('');
  }
  if (loop === 'explosao') {
    const regras = e.pecas.map((p, i) => regraDaPeca(i, p, q.s)).filter(Boolean);
    if (regras.length) {
      saida.logo = q.logoPecas;
      saida.estilo = `<style>#agd-logo [data-agd-peca]{transform-box:fill-box;transform-origin:50% 50%}${regras.join('')}</style>`;
    }
  }
  return saida;
}

// ── velocidade (para o motion blur) ────────────────────────────────────────────────────

/** Quantos pixels a coisa mais rápida do quadro andou entre os estados `a` e `b`. */
function deslocamento(loop, a, b, q) {
  const caixa = { x: q.x0, y: q.y0, largura: q.w, altura: q.hh };
  if (loop === 'explosao') return Math.max(0, ...a.pecas.map((p, i) => andou(p, b.pecas[i], (q.pecas && q.pecas[i]) || caixa)));
  if (loop === 'fatias') {
    const xa = a.fatias.length ? a.fatias : new Array(FAIXAS).fill(0);
    const xb = b.fatias.length ? b.fatias : new Array(FAIXAS).fill(0);
    return Math.max(...xa.map((x, k) => Math.abs(x - xb[k]))) * q.largura;
  }
  let maior = andou(a.logo, b.logo, caixa, q.cx, q.cy);
  if (loop === 'eco') {
    for (let k = 0; k < LEQUE.length; k++) {
      const pa = (a.copias.find((p) => p.k === k) || { pose: pose() }).pose;
      const pb = (b.copias.find((p) => p.k === k) || { pose: pose() }).pose;
      maior = Math.max(maior, andou(pa, pb, caixa, q.cx, q.cy));
    }
  }
  return maior;
}

module.exports = { LOOPS_MOTION_2, IDS_MOTION_2, estado, desenhar, deslocamento, corDoBrilho, tonsDoEco, ladoDoBloco, faixas, PISCADAS, LEQUE, FAIXAS, BLOCO_MAXIMO, BATIDA, FIM_DO_TREMOR, FIM_DO_CLARAO };
