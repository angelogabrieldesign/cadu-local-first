'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const tempo = require('./tempo');

const PASTA = 'logos';
const LIMITE_BYTES = 2 * 1024 * 1024;
/** As formas que desenham — é o que o loop "traço" contorna e o que conta como "peça". */
const FORMAS = ['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon'];

const NS_SVG = 'http://www.w3.org/2000/svg';
const NS_XLINK = 'http://www.w3.org/1999/xlink';
const NS_XML = 'http://www.w3.org/XML/1998/namespace';

// ── as listas do permitido ─────────────────────────────────────────────────────────────

const FILTROS = ['feBlend', 'feColorMatrix', 'feComponentTransfer', 'feComposite', 'feConvolveMatrix', 'feDiffuseLighting', 'feDisplacementMap', 'feDistantLight', 'feDropShadow', 'feFlood', 'feFuncA', 'feFuncB', 'feFuncG', 'feFuncR', 'feGaussianBlur', 'feMerge', 'feMergeNode', 'feMorphology', 'feOffset', 'fePointLight', 'feSpecularLighting', 'feSpotLight', 'feTile', 'feTurbulence'];
/** Elementos SVG de desenho estático. Fora: script, foreignObject, animação (set/animate*), feImage, metadata… */
const ELEMENTOS = new Set(['svg', 'g', 'defs', 'symbol', 'use', ...FORMAS, 'text', 'tspan', 'textPath', 'linearGradient', 'radialGradient', 'stop', 'pattern', 'clipPath', 'mask', 'filter', 'marker', 'image', 'style', 'title', 'desc', ...FILTROS]);
/** Somem, mas o que está dentro fica: o link (`<a>`) e o `<switch>` que o Illustrator põe em volta da arte. */
const DESEMBRULHAR = new Set(['a', 'switch']);
/** Onde uma forma não é desenho (é molde de máscara, recorte, padrão…): o traço não a contorna. */
const MOLDES = new Set(['defs', 'clipPath', 'mask', 'pattern', 'marker', 'symbol', 'filter']);

const ATRIBUTOS = new Set(`id class style x y x1 y1 x2 y2 cx cy r rx ry fx fy fr width height d points pathLength transform viewBox preserveAspectRatio version
fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin stroke-miterlimit stroke-dasharray stroke-dashoffset
opacity color display visibility overflow clip-path clip-rule mask filter marker-start marker-mid marker-end stop-color stop-opacity
color-interpolation color-interpolation-filters flood-color flood-opacity lighting-color shape-rendering text-rendering image-rendering
vector-effect paint-order mix-blend-mode isolation transform-origin transform-box
font-family font-size font-weight font-style font-variant font-stretch letter-spacing word-spacing text-anchor dominant-baseline
alignment-baseline baseline-shift text-decoration writing-mode direction unicode-bidi dx dy rotate textLength lengthAdjust startOffset method spacing side
gradientUnits gradientTransform spreadMethod offset patternUnits patternContentUnits patternTransform clipPathUnits maskUnits maskContentUnits
filterUnits primitiveUnits markerUnits markerWidth markerHeight refX refY orient
in in2 result stdDeviation mode type values operator k1 k2 k3 k4 tableValues slope intercept amplitude exponent scale xChannelSelector
yChannelSelector radius baseFrequency numOctaves seed stitchTiles order kernelMatrix divisor bias targetX targetY edgeMode kernelUnitLength
preserveAlpha surfaceScale diffuseConstant specularConstant specularExponent azimuth elevation z pointsAtX pointsAtY pointsAtZ limitingConeAngle media`.split(/\s+/));

// ── referências de caractere e entidades ───────────────────────────────────────────────

const PREDEFINIDAS = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const LIMITE_ENTIDADE = 4096;
const LIMITE_EXPANSAO = 1024 * 1024;

/**
 * Decodifica `&#…;`, `&#x…;`, as cinco predefinidas e as entidades internas do DOCTYPE. Qualquer
 * outra `&` é erro: é o que o navegador faria (e o SVG não abriria).
 */
function decodificar(texto, contexto) {
  return texto.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[A-Za-z_][\w.-]*);|&/g, (todo, ref) => {
    if (!ref) throw new Error('não é um SVG válido: tem um "&" solto (escreva &amp;)');
    if (ref[0] === '#') {
      const n = ref[1] === 'x' ? Number.parseInt(ref.slice(2), 16) : Number.parseInt(ref.slice(1), 10);
      if (!(n > 0 && n <= 0x10ffff) || (n >= 0xd800 && n <= 0xdfff)) throw new Error(`não é um SVG válido: ${todo} não é um caractere`);
      return String.fromCodePoint(n);
    }
    if (ref in PREDEFINIDAS) return PREDEFINIDAS[ref];
    if (contexto.entidades.has(ref)) {
      const v = contexto.entidades.get(ref);
      contexto.expandido += v.length;
      if (contexto.expandido > LIMITE_EXPANSAO) throw new Error('o SVG usa as entidades do DOCTYPE vezes demais (expandiria mais de 1 MB) — exporte de novo sem DOCTYPE');
      return v;
    }
    throw new Error(`o SVG usa a entidade &${ref}; que não foi declarada`);
  });
}

/** Pula uma declaração `<!…>` do DOCTYPE, respeitando aspas. Devolve a posição depois do `>`. */
function fimDaDeclaracao(t, i) {
  let aspas = null;
  for (let k = i; k < t.length; k++) {
    const c = t[k];
    if (aspas) {
      if (c === aspas) aspas = null;
    } else if (c === '"' || c === "'") aspas = c;
    else if (c === '>') return k + 1;
  }
  throw new Error('não é um SVG válido: o DOCTYPE não fecha');
}

function lerDoctype(t, i, contexto) {
  let k = i + '<!DOCTYPE'.length;
  let aspas = null;
  for (; k < t.length; k++) {
    const c = t[k];
    if (aspas) {
      if (c === aspas) aspas = null;
    } else if (c === '"' || c === "'") aspas = c;
    else if (c === '>') return k + 1;
    else if (c === '[') break;
  }
  if (k >= t.length) throw new Error('não é um SVG válido: o DOCTYPE não fecha');
  k++;
  const ENTIDADE = /<!ENTITY\s+(%\s*)?([A-Za-z_][\w.-]*)\s+(?:(SYSTEM|PUBLIC)\b|"([^"]*)"|'([^']*)')/y;
  while (k < t.length) {
    const ws = /\s*/y;
    ws.lastIndex = k;
    ws.exec(t);
    k = ws.lastIndex;
    if (t[k] === ']') {
      const fim = /\]\s*>/y;
      fim.lastIndex = k;
      if (!fim.exec(t)) throw new Error('não é um SVG válido: o DOCTYPE não fecha');
      return fim.lastIndex;
    }
    if (t.startsWith('<!--', k)) {
      const f = t.indexOf('-->', k + 4);
      if (f < 0) throw new Error('não é um SVG válido: comentário sem fim');
      k = f + 3;
      continue;
    }
    if (t.startsWith('<?', k)) {
      const f = t.indexOf('?>', k + 2);
      if (f < 0) throw new Error('não é um SVG válido: instrução sem fim');
      k = f + 2;
      continue;
    }
    if (t.startsWith('<!ENTITY', k)) {
      ENTIDADE.lastIndex = k;
      const m = ENTIDADE.exec(t);
      if (!m) throw new Error('o DOCTYPE tem uma entidade que não sei ler — exporte de novo sem DOCTYPE');
      const [, parametro, nome, externa, v1, v2] = m;
      if (parametro) throw new Error(`o SVG declara a entidade de parâmetro %${nome}; e isso não é aceito — exporte de novo sem DOCTYPE`);
      if (externa) throw new Error(`o SVG declara a entidade externa &${nome}; (${externa}), que buscaria um arquivo de fora — recusado; exporte de novo sem DOCTYPE`);
      const valor = v1 ?? v2;
      if (/[&%<]/.test(valor)) throw new Error(`a entidade &${nome}; tem outra entidade ou marcação dentro — recusado; exporte de novo sem DOCTYPE`);
      if (valor.length > LIMITE_ENTIDADE) throw new Error(`a entidade &${nome}; é grande demais (mais de 4 KB)`);
      if (contexto.entidades.size >= 64) throw new Error('o DOCTYPE declara entidades demais');
      if (!contexto.entidades.has(nome)) contexto.entidades.set(nome, valor); // a primeira declaração vale (regra do XML)
      k = fimDaDeclaracao(t, ENTIDADE.lastIndex);
      continue;
    }
    if (/^<!(ELEMENT|ATTLIST|NOTATION)\b/.test(t.slice(k, k + 12))) {
      k = fimDaDeclaracao(t, k);
      continue;
    }
    throw new Error('o DOCTYPE tem algo que não sei ler — exporte de novo sem DOCTYPE');
  }
  throw new Error('não é um SVG válido: o DOCTYPE não fecha');
}

// ── o leitor de marcas ─────────────────────────────────────────────────────────────────

const INICIO = /<([A-Za-z_][\w:.-]*)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/y;
const FIM = /<\/([A-Za-z_][\w:.-]*)\s*>/y;
const ATRIBUTO = /\s+([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

/**
 * Lê o XML em marcas: `{ tipo: 'abre'|'fecha'|'texto', … }`, com os nomes já resolvidos para
 * `{ ns, local }` e os valores já decodificados. Confere que é bem formado (abre e fecha casados,
 * uma raiz só, sem atributo repetido, prefixo declarado) — um SVG quebrado vira erro claro aqui,
 * não uma logo em branco no meio da exportação.
 */
function lerMarcas(texto) {
  if (typeof texto !== 'string' || !texto.trim()) throw new Error('o arquivo está vazio');
  const t = texto.replace(/^﻿/, '');
  const contexto = { entidades: new Map(), expandido: 0 };
  const marcas = [];
  const pilha = []; // { nome, escopo }
  let raiz = null;
  let fechouRaiz = false;
  let i = 0;
  const escopoAtual = () => (pilha.length ? pilha[pilha.length - 1].escopo : { xml: NS_XML });
  while (i < t.length) {
    const lt = t.indexOf('<', i);
    const ate = lt < 0 ? t.length : lt;
    if (ate > i) {
      const bruto = t.slice(i, ate);
      if (!pilha.length) {
        if (bruto.trim()) throw new Error(raiz ? 'não é um SVG válido: há texto depois do fim do <svg>' : 'não é um SVG válido: há texto antes do <svg>');
      } else marcas.push({ tipo: 'texto', valor: decodificar(bruto, contexto) });
    }
    if (lt < 0) break;
    i = lt;
    if (t.startsWith('<!--', i)) {
      const f = t.indexOf('-->', i + 4);
      if (f < 0) throw new Error('não é um SVG válido: comentário sem fim');
      i = f + 3;
      continue;
    }
    if (t.startsWith('<![CDATA[', i)) {
      const f = t.indexOf(']]>', i + 9);
      if (f < 0) throw new Error('não é um SVG válido: CDATA sem fim');
      if (!pilha.length) throw new Error('não é um SVG válido: CDATA fora do <svg>');
      marcas.push({ tipo: 'texto', valor: t.slice(i + 9, f) });
      i = f + 3;
      continue;
    }
    if (t.startsWith('<?', i)) {
      const f = t.indexOf('?>', i + 2);
      if (f < 0) throw new Error('não é um SVG válido: instrução sem fim');
      i = f + 2;
      continue;
    }
    if (t.startsWith('<!DOCTYPE', i)) {
      if (raiz) throw new Error('não é um SVG válido: DOCTYPE depois do começo do <svg>');
      i = lerDoctype(t, i, contexto);
      continue;
    }
    FIM.lastIndex = i;
    const f = FIM.exec(t);
    if (f) {
      const aberta = pilha.pop();
      if (!aberta || aberta.nome !== f[1]) throw new Error(`não é um SVG válido: </${f[1]}> fecha ${aberta ? `<${aberta.nome}>` : 'nada'}`);
      marcas.push({ tipo: 'fecha' });
      if (!pilha.length) fechouRaiz = true;
      i = FIM.lastIndex;
      continue;
    }
    INICIO.lastIndex = i;
    const m = INICIO.exec(t);
    if (!m) throw new Error('não é um SVG válido: há uma marca "<" quebrada no arquivo');
    i = INICIO.lastIndex;
    const [, nome, bruto, sozinha] = m;
    if (!pilha.length && raiz) throw new Error('não é um SVG válido: tem mais de uma raiz');
    // atributos: decodificados, sem repetir, e os xmlns montando o escopo deste elemento
    const lidos = [];
    const vistos = new Set();
    const escopo = { ...escopoAtual() };
    for (const a of bruto.matchAll(ATRIBUTO)) {
      const qn = a[1];
      if (vistos.has(qn)) throw new Error(`não é um SVG válido: o atributo ${qn} aparece duas vezes em <${nome}>`);
      vistos.add(qn);
      const valor = decodificar(a[2] ?? a[3], contexto);
      if (qn === 'xmlns') escopo[''] = valor;
      else if (qn.startsWith('xmlns:')) escopo[qn.slice(6)] = valor;
      else lidos.push([qn, valor]);
    }
    const resolver = (qn, doElemento) => {
      const p = qn.indexOf(':');
      if (p < 0) return { ns: doElemento ? escopo[''] ?? null : null, local: qn };
      const prefixo = qn.slice(0, p);
      if (!(prefixo in escopo)) throw new Error(`não é um SVG válido: o prefixo "${prefixo}:" de ${qn} não foi declarado`);
      return { ns: escopo[prefixo], local: qn.slice(p + 1) };
    };
    const el = resolver(nome, true);
    const atributos = lidos.map(([qn, valor]) => ({ ...resolver(qn, false), valor }));
    if (!raiz) {
      raiz = el;
      if (el.local !== 'svg') throw new Error(`não é um SVG: a raiz é <${nome}>`);
      if (el.ns && el.ns !== NS_SVG) throw new Error(`não é um SVG: a raiz está no namespace ${el.ns}`);
    }
    marcas.push({ tipo: 'abre', ns: el.ns, local: el.local, atributos, sozinha: Boolean(sozinha) });
    if (sozinha) {
      marcas.push({ tipo: 'fecha' });
      if (!pilha.length) fechouRaiz = true;
    } else pilha.push({ nome, escopo });
  }
  if (!raiz) throw new Error('não é um SVG válido: não achei nenhuma marca');
  if (pilha.length) throw new Error(`não é um SVG válido: <${pilha[pilha.length - 1].nome}> abre e não fecha`);
  if (!fechouRaiz) throw new Error('não é um SVG válido: o <svg> não fecha');
  return marcas;
}

/** Confere que o texto é SVG bem formado (lança com o motivo). */
function conferirXml(texto) {
  lerMarcas(texto);
  return true;
}

// ── a peneira ──────────────────────────────────────────────────────────────────────────

/** Uma volta de escapes de CSS (`\69` é "i", `\72` é "r"). */
function umaVoltaDeEscapes(css) {
  return css.replace(/\\([0-9a-fA-F]{1,6})[ \t\n\r\f]?|\\\r?\n|\\([^\n])/g, (_t, hex, c) => {
    if (hex) {
      const n = Number.parseInt(hex, 16);
      return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : '�';
    }
    return c ?? '';
  });
}

function semEscapesCss(css) {
  let atual = String(css);
  for (let volta = 0; volta < 8; volta++) {
    const proximo = umaVoltaDeEscapes(atual);
    if (proximo === atual) break;
    atual = proximo;
  }
  return atual.replace(/\\/g, '');
}

/**
 * O CSS (de `<style>`, de `style=` e dos atributos de apresentação, que o Chromium lê como CSS)
 * sem escapes e sem comentários, sem `@import`, e com todo `url()` que não é `#id` trocado por
 * `none`: não busca nada de fora, e o que sai já não tem truque de escape para esconder.
 */
function limparCss(css) {
  let c = semEscapesCss(String(css)).replace(/\/\*[\s\S]*?\*\//g, '');
  c = c.replace(/@import[^;{}]*;?/gi, '');
  c = c.replace(/url\(\s*(['"]?)([^)]*?)\1\s*\)/gi, (todo, _a, alvo) => (/^#[\w.:-]+$/.test(alvo.trim()) ? `url(#${alvo.trim().slice(1)})` : 'none'));
  // o que sobrar de url( sem fechar, expression() e image-set() não tem uso numa logo
  return c.replace(/(url\s*\((?!#[\w.:-]+\))|(expression|image-set|-webkit-image-set)\s*\()/gi, 'none(');
}

/** Esquema perigoso, olhado sem espaço, controle nem maiúscula (`java\tscript:` também é). */
const esquemaPerigoso = (v) => /(javascript|vbscript|livescript):|data:(?!image\/(png|jpe?g|gif|webp);)/.test(v.toLowerCase().replace(/[\s\u0000-\u001f]/g, ''));
/** O href que fica: para dentro do arquivo, ou imagem raster embutida. */
const hrefPermitido = (v) => /^#[\w.:-]+$/.test(v.trim()) || /^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=\s]*$/i.test(v.trim());

const escaparAtributo = (v) => String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escaparTexto = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Os atributos de um elemento que passa: da lista, decodificados e reescritos. */
function atributosPermitidos(local, atributos) {
  const saida = [];
  for (const a of atributos) {
    let nome = null;
    if (a.local === 'href' && (a.ns === null || a.ns === NS_XLINK)) nome = 'href';
    else if (a.ns === NS_XML && (a.local === 'space' || a.local === 'lang')) nome = `xml:${a.local}`;
    else if (a.ns === null && ATRIBUTOS.has(a.local)) nome = a.local;
    if (!nome) continue; // fora da lista: on*, prefixo de outro programa (i:, sodipodi:), attributeName…
    if (nome === 'href') {
      if (hrefPermitido(a.valor)) saida.push([nome, a.valor.trim()]);
      continue;
    }
    if (esquemaPerigoso(a.valor)) continue;
    const valor = nome === 'id' || nome === 'class' ? a.valor : limparCss(a.valor);
    if (nome === 'style' && !valor.trim()) continue;
    saida.push([nome, valor]);
  }
  // <image> sem imagem embutida é uma imagem de fora: sai inteira
  if (local === 'image' && !saida.some(([n]) => n === 'href')) return null;
  return saida;
}

function limpar(svg) {
  const marcas = lerMarcas(String(svg));
  const partes = [];
  const pilha = []; // o que cada 'abre' virou: 'emitido' | 'desembrulhado' | 'fora'
  let fora = 0; // profundidade dentro de um elemento que não passou
  let dentroDeStyle = false;
  let primeiro = true;
  for (const m of marcas) {
    if (m.tipo === 'abre') {
      if (fora) {
        fora++;
        pilha.push('fora');
        continue;
      }
      const ehSvg = m.ns === NS_SVG || m.ns === null;
      if (ehSvg && DESEMBRULHAR.has(m.local) && !primeiro) {
        pilha.push('desembrulhado');
        continue;
      }
      const attrs = ehSvg && ELEMENTOS.has(m.local) ? atributosPermitidos(m.local, m.atributos) : null;
      if (!attrs) {
        fora = 1;
        pilha.push('fora');
        continue;
      }
      const cab = primeiro ? ` xmlns="${NS_SVG}" xmlns:xlink="${NS_XLINK}"` : '';
      primeiro = false;
      partes.push(`<${m.local}${cab}${attrs.map(([n, v]) => ` ${n}="${escaparAtributo(v)}"`).join('')}${m.sozinha ? '/>' : '>'}`);
      pilha.push(m.sozinha ? 'sozinha' : m.local);
      if (m.local === 'style') dentroDeStyle = true;
      continue;
    }
    if (m.tipo === 'fecha') {
      const era = pilha.pop();
      if (era === 'fora') fora--;
      else if (era !== 'desembrulhado' && era !== 'sozinha') {
        partes.push(`</${era}>`);
        if (era === 'style') dentroDeStyle = false;
      }
      continue;
    }
    if (fora) continue;
    partes.push(escaparTexto(dentroDeStyle ? limparCss(m.valor) : m.valor));
  }
  return partes.join('').trim();
}

// ── medidas, cores e avisos ────────────────────────────────────────────────────────────

/** A marca `<svg ...>` de abertura (a raiz). No SVG limpo ela é a primeira marca. */
function raizDe(svg) {
  const m = /<svg\b((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/i.exec(svg);
  if (!m) throw new Error('não achei a marca <svg> do arquivo');
  const atributos = {};
  for (const a of m[1].matchAll(/\s+([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) atributos[a[1]] = a[2] ?? a[3];
  return { inicio: m.index, fim: m.index + m[0].length, atributos, sozinha: Boolean(m[2]) };
}

const numero = (v) => {
  const n = Number.parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : null;
};

function medidas(svg) {
  const { atributos } = raizDe(svg);
  const vb = String(atributos.viewBox || '').trim().split(/[\s,]+/).map(Number);
  if (vb.length === 4 && vb.every(Number.isFinite) && vb[2] > 0 && vb[3] > 0) return { x: vb[0], y: vb[1], largura: vb[2], altura: vb[3] };
  const semPct = (v) => (/%/.test(String(v || '')) ? null : numero(v));
  const l = semPct(atributos.width);
  const a = semPct(atributos.height);
  if (l > 0 && a > 0) return { x: 0, y: 0, largura: l, altura: a };
  throw new Error('o SVG não diz o próprio tamanho (sem viewBox nem largura/altura) — exporte de novo do Figma');
}

/** `fill: x; stroke: y` → { fill: 'x', stroke: 'y' } (só as duas que interessam). */
function declaracoes(css) {
  const d = {};
  for (const parte of String(css || '').split(';')) {
    const m = /^\s*(fill|stroke)\s*:\s*(.+?)\s*(!important)?\s*$/i.exec(parte);
    if (m) d[m[1].toLowerCase()] = m[2];
  }
  return d;
}

/**
 * Devolve `[{ local, cor, contorno, molde }]`: `contorno` é o traço que a forma já tem (herdado
 * também); `molde` diz que a forma está dentro de defs/máscara/recorte e não é desenho.
 */
function formas(svgLimpo) {
  const marcas = lerMarcas(svgLimpo);
  const css = [];
  let emStyle = false;
  for (const m of marcas) {
    if (m.tipo === 'abre') emStyle = m.local === 'style';
    else if (m.tipo === 'texto' && emStyle) css.push(m.valor);
    else if (m.tipo === 'fecha') emStyle = false;
  }
  const porClasse = new Map();
  const porElemento = new Map();
  for (const r of css.join('\n').matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    const d = declaracoes(r[2]);
    if (!Object.keys(d).length) continue;
    for (const sel of r[1].split(',').map((s) => s.trim())) {
      const alvo = /^\.([\w-]+)$/.test(sel) ? [porClasse, sel.slice(1)] : /^[a-zA-Z]+$/.test(sel) ? [porElemento, sel] : null;
      if (alvo) alvo[0].set(alvo[1], { ...(alvo[0].get(alvo[1]) || {}), ...d });
    }
  }
  const saida = [];
  const pilha = [{ fill: '#000000', stroke: 'none', molde: false }];
  for (const m of marcas) {
    if (m.tipo === 'fecha') {
      pilha.pop();
      continue;
    }
    if (m.tipo !== 'abre') continue;
    const pai = pilha[pilha.length - 1];
    const attr = Object.fromEntries(m.atributos.filter((a) => a.ns === null).map((a) => [a.local, a.valor]));
    const regra = { ...(porElemento.get(m.local) || {}) };
    for (const c of String(attr.class || '').split(/\s+/).filter(Boolean)) Object.assign(regra, porClasse.get(c) || {});
    const emLinha = declaracoes(attr.style);
    const escolher = (k) => {
      const v = emLinha[k] ?? regra[k] ?? attr[k];
      return v === undefined || v === 'inherit' ? pai[k] : v;
    };
    const eu = { fill: escolher('fill'), stroke: escolher('stroke'), molde: pai.molde || MOLDES.has(m.local) };
    if (FORMAS.includes(m.local)) saida.push({ local: m.local, cor: eu.fill, contorno: /^none$/i.test(eu.stroke) ? null : eu.stroke, molde: eu.molde });
    pilha.push(eu);
    if (m.sozinha) {
      /* o 'fecha' da marca sozinha vem logo em seguida e tira este da pilha */
    }
  }
  return saida;
}

function avisos(svg) {
  const lista = [];
  if (/<text\b/.test(svg)) lista.push('tem texto que não virou contorno: no vídeo ele sai com a fonte do computador, não a da logo — no Figma, "Contornar texto" (Outline) antes de exportar');
  const pecas = formas(svg).filter((f) => !f.molde).length;
  if (pecas === 1) lista.push('a logo é um caminho só (achatada): os loops que animam peça por peça ficam pobres — exporte do Figma com as camadas separadas');
  if (pecas === 0 && !/<(image|use|text)\b/.test(svg)) lista.push('não achei nenhuma forma desenhável no SVG');
  return lista;
}

// ── guardar ────────────────────────────────────────────────────────────────────────────

const pastaDe = (dir) => path.join(dir, PASTA);
const ID = /^logo-[0-9a-f]{10}$/;

/** O caminho de uma logo guardada — id que não é do motor não vira caminho (sem `..`, sem barra). */
function caminhoDe(dir, id, ext) {
  if (!ID.test(String(id || ''))) throw new Error(`"${id}" não é um id de logo (logo seguido de 10 letras/números)`);
  return path.join(pastaDe(dir), `${id}.${ext}`);
}

function gravarInteiro(alvo, conteudo) {
  fs.mkdirSync(path.dirname(alvo), { recursive: true });
  const tmp = path.join(path.dirname(alvo), `.${path.basename(alvo)}.${process.pid}.tmp`);
  fs.writeFileSync(tmp, conteudo, { mode: 0o600 });
  fs.renameSync(tmp, alvo);
}

/** O tamanho, antes de ler: um SVG de 50 MB não chega nem a entrar na memória da peneira. */
function conferirTamanho(bytes) {
  if (bytes > LIMITE_BYTES) {
    const mb = (bytes / 1024 / 1024).toFixed(1).replace('.', ',');
    throw new Error(`o SVG tem ${mb} MB e o limite é 2 MB — quase sempre é uma imagem colada dentro; exporte a logo em vetor, sem a imagem`);
  }
}

/**
 * Tudo que pode dar errado é conferido ANTES de gravar: arquivo que não é SVG não deixa nada.
 */
function importar({ dir, texto, nome = 'logo', em = tempo.agora(), instante = Date.now() }) {
  if (!dir) throw new Error('faltou a pasta de dados');
  if (typeof texto !== 'string') throw new Error('o arquivo está vazio');
  conferirTamanho(Buffer.byteLength(texto));
  const svg = limpar(texto);
  conferirXml(svg);
  const caixa = medidas(svg);
  const id = `logo-${crypto.createHash('sha256').update(svg).digest('hex').slice(0, 10)}`;
  // eslint-disable-next-line no-control-regex
  const nomeLimpo = String(nome || 'logo').replace(/\.svg$/i, '').replace(/[\\/\u0000-\u001f]/g, '').trim().slice(0, 80) || 'logo';
  const meta = { id, nome: nomeLimpo, importadaEm: em, instante, largura: caixa.largura, altura: caixa.altura, avisos: avisos(svg) };
  const jaTinha = fs.existsSync(caminhoDe(dir, id, 'svg'));
  gravarInteiro(caminhoDe(dir, id, 'svg'), svg);
  gravarInteiro(caminhoDe(dir, id, 'json'), `${JSON.stringify(meta, null, 2)}\n`);
  return { ...meta, novo: !jaTinha };
}

/** As logos guardadas, da mais recente para a mais antiga. */
function listar(dir) {
  const pasta = pastaDe(dir);
  if (!fs.existsSync(pasta)) return [];
  return fs
    .readdirSync(pasta)
    .filter((f) => /^logo-[0-9a-f]{10}\.json$/.test(f))
    .map((f) => {
      try {
        const m = JSON.parse(fs.readFileSync(path.join(pasta, f), 'utf8'));
        // o registro pode ter vindo do outro computador: o id é o do nome do arquivo, e a lista
        // de avisos é lista de texto
        return m && typeof m === 'object' ? { ...m, id: f.slice(0, -5), avisos: Array.isArray(m.avisos) ? m.avisos.map(String) : [] } : null;
      } catch {
        return null; // registro quebrado não derruba a lista
      }
    })
    .filter((m) => m && fs.existsSync(caminhoDe(dir, m.id, 'svg')))
    .sort((a, b) => (Number(b.instante) || 0) - (Number(a.instante) || 0) || String(b.importadaEm).localeCompare(String(a.importadaEm)));
}

/** Uma logo com o SVG (passado de novo pela peneira: o arquivo pode ter sido trocado à mão). */
function buscar(dir, id) {
  const escolhido = id || (listar(dir)[0] || {}).id;
  if (!escolhido) throw new Error('nenhuma logo importada ainda — logo importar <arquivo.svg>');
  const arquivo = caminhoDe(dir, escolhido, 'svg');
  if (!fs.existsSync(arquivo)) throw new Error(`não achei a logo ${escolhido} — veja as que existem com: logo lista`);
  conferirTamanho(fs.statSync(arquivo).size);
  const meta = listar(dir).find((m) => m.id === escolhido) || { id: escolhido, nome: escolhido, avisos: [] };
  return { ...meta, svg: limpar(fs.readFileSync(arquivo, 'utf8')) };
}

module.exports = { PASTA, FORMAS, LIMITE_BYTES, conferirXml, conferirTamanho, lerMarcas, limpar, limparCss, medidas, formas, avisos, raizDe, importar, listar, buscar, caminhoDe, pastaDe };
