'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

/**
 * O defeito nasceu assim: o tema escuro listava ~20 seletores à mão e o CSS tinha 44 `#fff` e uns
 * 30 cinzas escritos direto. Cada tela nova com fundo claro fixo virava um cartão branco aceso no
 * escuro, e cada rótulo com cinza-escuro fixo sumia nele (816 falhas na reauditoria). Esta trava
 * fecha as portas por onde isso volta:
 *   1. fundo, borda, sombra ou contorno CLARO escrito direto (em qualquer notação de cor);
 *   2. cor de TEXTO escrita direto — só passa quem está na lista comentada abaixo;
 *   3. regra de tema nova (`body.escuro`, `.escuro .x`, `html.escuro`…) fora do bloco de tokens.
 */
const ARQ = path.join(__dirname, '..', 'src', 'ui', 'render', 'estilo.css');
const CSS = fs.readFileSync(ARQ, 'utf8');

// ── cores ─────────────────────────────────────────────────────────────────────
const NOMES = {
  white: [255, 255, 255], snow: [255, 250, 250], ivory: [255, 255, 240], whitesmoke: [245, 245, 245],
  ghostwhite: [248, 248, 255], gainsboro: [220, 220, 220], lightgray: [211, 211, 211], lightgrey: [211, 211, 211],
  silver: [192, 192, 192], gray: [128, 128, 128], grey: [128, 128, 128], darkgray: [169, 169, 169],
  dimgray: [105, 105, 105], black: [0, 0, 0], red: [255, 0, 0], green: [0, 128, 0], blue: [0, 0, 255],
  yellow: [255, 255, 0], orange: [255, 165, 0], beige: [245, 245, 220], linen: [250, 240, 230],
  seashell: [255, 245, 238], aliceblue: [240, 248, 255], honeydew: [240, 255, 240], mintcream: [245, 255, 250],
  azure: [240, 255, 255], lavender: [230, 230, 250], cornsilk: [255, 248, 220], oldlace: [253, 245, 230],
  floralwhite: [255, 250, 240], antiquewhite: [250, 235, 215], navy: [0, 0, 128], maroon: [128, 0, 0],
};
const RE_COR = new RegExp(`#[0-9a-fA-F]{3,8}\\b|\\b(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb|color)\\([^)]*\\)|\\b(?:${Object.keys(NOMES).join('|')})\\b`, 'gi');

function hsl2rgb(h, s, l) {
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0), f(8), f(4)].map((v) => v * 255);
}

const gama = (v) => 255 * Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
function lab2rgb(L, a, b) {
  const fy = (L + 16) / 116;
  const fx = fy + a / 500;
  const fz = fy - b / 200;
  const inv = (t) => (t ** 3 > 0.008856 ? t ** 3 : (116 * t - 16) / 903.3);
  const [X, Y, Z] = [0.96422 * inv(fx), L > 8 ? fy ** 3 : L / 903.3, 0.82521 * inv(fz)];
  return [
    3.1338561 * X - 1.6168667 * Y - 0.4906146 * Z,
    -0.9787684 * X + 1.9161415 * Y + 0.033454 * Z,
    0.0719453 * X - 0.2289914 * Y + 1.4052427 * Z,
  ].map(gama);
}
/** OKLab → sRGB 0–255. */
function oklab2rgb(L, a, b) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const k = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * k,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * k,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * k,
  ].map(gama);
}

/** Uma cor CSS literal → { rgb, a }; null se não for cor. */
function cor(txt) {
  const t = txt.trim().toLowerCase();
  if (t[0] === '#') {
    let h = t.slice(1);
    if (![3, 4, 6, 8].includes(h.length)) return null;
    if (h.length <= 4) h = h.split('').map((c) => c + c).join('');
    const v = [0, 2, 4, 6].map((i) => parseInt(h.slice(i, i + 2) || 'ff', 16));
    return { rgb: v.slice(0, 3), a: v[3] / 255 };
  }
  if (NOMES[t]) return { rgb: NOMES[t], a: 1 };
  const m = t.match(/^(rgba?|hsla?|oklch|oklab|lab|lch|hwb|color)\((.*)\)$/);
  if (!m) return null;
  // o alfa vem depois da "/" (sintaxe nova) ou como 4º valor (rgba/hsla com vírgulas)
  const [antes, alfa] = m[2].split('/');
  const p = antes.split(/[\s,]+/).filter(Boolean);
  const num = (x, max) => (x === 'none' ? 0 : x.endsWith('%') ? (parseFloat(x) / 100) * max : parseFloat(x));
  const aBruto = alfa !== undefined ? alfa.trim() : /^(rgb|hsl)/.test(m[1]) ? p[3] : undefined;
  const a = aBruto !== undefined ? num(aBruto, 1) : 1;
  const rad = (g) => (parseFloat(g) * Math.PI) / 180;
  if (m[1].startsWith('rgb')) return { rgb: p.slice(0, 3).map((x) => num(x, 255)), a };
  if (m[1].startsWith('hsl')) return { rgb: hsl2rgb(parseFloat(p[0]), num(p[1], 1), num(p[2], 1)), a };
  if (m[1] === 'hwb') {
    let [w, k] = [num(p[1], 1), num(p[2], 1)];
    if (w + k > 1) [w, k] = [w / (w + k), k / (w + k)];
    return { rgb: hsl2rgb(parseFloat(p[0]), 1, 0.5).map((v) => v * (1 - w - k) + 255 * w), a };
  }
  if (m[1] === 'lab') return { rgb: lab2rgb(num(p[0], 100), num(p[1], 125), num(p[2], 125)), a };
  if (m[1] === 'lch') return { rgb: lab2rgb(num(p[0], 100), num(p[1], 150) * Math.cos(rad(p[2])), num(p[1], 150) * Math.sin(rad(p[2]))), a };
  if (m[1] === 'oklab') return { rgb: oklab2rgb(num(p[0], 1), num(p[1], 0.4), num(p[2], 0.4)), a };
  if (m[1] === 'oklch') return { rgb: oklab2rgb(num(p[0], 1), num(p[1], 0.4) * Math.cos(rad(p[2])), num(p[1], 0.4) * Math.sin(rad(p[2]))), a };
  // color(srgb r g b): os canais de 0 a 1; outro espaço (display-p3…) é lido como se fosse sRGB — perto o bastante para "é claro?"
  return { rgb: p.slice(1, 4).map((x) => num(x, 1) * 255), a };
}

const luminancia = ([r, g, b]) => {
  const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};

// ── regras ────────────────────────────────────────────────────────────────────
/** Toda regra folha, inclusive as de dentro de `@media` (o seletor é o texto logo antes da `{`). */
function regras(css) {
  const limpo = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const out = [];
  for (const m of limpo.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const seletor = m[1].replace(/\s+/g, ' ').trim();
    if (seletor.startsWith('@') || /^(from|to|\d+%)/.test(seletor)) continue; // @font-face e quadros de @keyframes
    const decl = m[2].split(';').map((d) => d.trim()).filter(Boolean).map((d) => {
      const i = d.indexOf(':');
      return { prop: d.slice(0, i).trim().toLowerCase(), valor: d.slice(i + 1).trim() };
    });
    out.push({ seletor, partes: seletor.split(',').map((x) => x.trim()), decl });
  }
  return out;
}

/** O tema: só estes seletores podem falar de `.escuro`. Comparação EXATA. */
const TEMA = new Set([
  ':root',
  'body.escuro',
  'body.escuro main', // a grade da área clara é imagem
  'body.escuro input[type="date"]', 'body.escuro input[type="month"]', 'body.escuro input[type="search"]', // background desliga o visual nativo no claro
]);
const ehTema = (r) => r.partes.every((p) => TEMA.has(p));

/**
 * Claros fixos DE PROPÓSITO, nos dois temas (comparação exata por parte do seletor):
 * o xadrez/fundos da prévia do logo mostram o transparente; as pílulas das redes têm as cores das redes.
 */
const CLARO_PERMITIDO = new Set(['.palco-logo', '.palco-logo[data-fundo="claro"]', '.rede', '.rede.instagram']);

/**
 * Texto com cor fixa: só em superfícies que NÃO mudam com o tema (lateral e topo da gaveta são
 * sempre grafite; selo, aviso e figcaption têm fundo próprio escuro/colorido; as redes têm a cor da
 * rede; a miniatura escreve sobre foto). Qualquer outro `color:` tem que ser token.
 */
const TEXTO_FIXO_PERMITIDO = new Set([
  '.lateral', '.marca span', 'nav button', 'nav button:hover', '.sincronizar', '.arroba',
  '.submenu button', '.submenu button:hover', '.submenu button.ativo', '.troca-tema',
  '.gaveta .topo-gaveta', '.gaveta .topo-gaveta small', '.gaveta .topo-gaveta p', '.gaveta .topo-gaveta > .fechar', '.gaveta .fechar:hover',
  '.selo', '.aviso', '.botao.escuro', '.bloco-form > h3 i', '.projeto .ordem', '.arte-carta figcaption', '.cr-selo',
  '.rede.instagram', '.rede i', '.miniatura span',
]);

const PROPS_SUPERFICIE = /^(background(-color|-image)?|border(-(top|right|bottom|left|block|inline)(-(start|end))?)?(-color)?|border-image(-source)?|box-shadow|text-shadow|outline(-[a-z]+)?|column-rule(-color)?|accent-color|scrollbar-color|stop-color)$/;
const PROPS_TEXTO = /^(color|-webkit-text-fill-color|-webkit-text-stroke(-color)?|fill|stroke|caret-color|text-decoration-color)$/;
const VALOR_NEUTRO = /^(inherit|currentcolor|transparent|initial|unset|revert|none)$/i;

const EFEITO_PERMITIDO = new Set([]);

const TEMA_POR_ATRIBUTO = /\[[^\]=]*[~*^$|]?=\s*["']?[^\]]*escuro|:(?:is|where|has|not)\([^)]*\.escuro(?![\w-])/i;
// "escuro" em atributo que NÃO é o tema: o fundo da prévia do logo (escolha do fundo do vídeo, igual nos dois temas)
const ATRIBUTO_ESCURO_PERMITIDO = new Set(['.palco-logo[data-fundo="escuro"]']);
const TEMA_DO_SISTEMA = /@media[^{]*prefers-color-scheme/i;

function violacoes(css) {
  const achados = [];
  if (TEMA_DO_SISTEMA.test(css.replace(/\/\*[\s\S]*?\*\//g, ''))) achados.push('tema fora do bloco de tokens: @media (prefers-color-scheme)');
  for (const r of regras(css)) {
    // 3. regra de tema fora do lugar: `.escuro` como primeira classe de um composto (body.escuro, .escuro .x, html.escuro),
    //    ou por atributo (`body[class~="escuro"]`, `[class*=escuro]`)
    const temaFora = r.partes.filter((p) => (/(^|[\s>+~])[a-z]*\.escuro(?![\w-])/i.test(p) || (TEMA_POR_ATRIBUTO.test(p) && !ATRIBUTO_ESCURO_PERMITIDO.has(p))) && !TEMA.has(p));
    if (temaFora.length) achados.push(`tema fora do bloco de tokens: ${temaFora.join(', ')}`);
    if (ehTema(r)) continue;
    for (const { prop, valor } of r.decl) {
      const clareia = [...valor.matchAll(/brightness\(\s*([\d.]+)(%?)\s*\)/gi)].some((m) => parseFloat(m[1]) / (m[2] ? 100 : 1) > 1);
      const efeito = (/^(-webkit-)?(backdrop-)?filter$/.test(prop) && (/invert\(/i.test(valor) || clareia)) || (prop === 'mix-blend-mode' && !/^normal$/i.test(valor));
      if (efeito && !r.partes.every((p) => EFEITO_PERMITIDO.has(p))) achados.push(`${r.seletor} → ${prop}: ${valor} (troca a cor por fora dos tokens)`);
      const local = prop.startsWith('--');
      // 1. superfície clara fixa (sobreposições brancas de até 20% passam: são brilho sobre a lateral escura)
      if ((PROPS_SUPERFICIE.test(prop) || local) && !r.partes.every((p) => CLARO_PERMITIDO.has(p))) {
        for (const lit of valor.match(RE_COR) || []) {
          const c = cor(lit);
          if (c && c.a > 0.2 && luminancia(c.rgb) > 0.5) achados.push(`${r.seletor} → ${prop}: ${lit}`);
        }
      }
      // 2. cor de texto fixa
      if ((PROPS_TEXTO.test(prop) || local) && !VALOR_NEUTRO.test(valor) && !r.partes.every((p) => TEXTO_FIXO_PERMITIDO.has(p))) {
        const semVar = valor.replace(/var\(--[\w-]+\)/g, '');
        if ((semVar.match(RE_COR) || []).length) achados.push(`${r.seletor} → ${prop}: ${valor} (texto fixo; use um token)`);
      }
    }
  }
  return achados;
}

test('11.1: nenhuma cor fixa fora dos tokens — superfície clara, texto fixo ou regra de tema avulsa', () => {
  assert.deepEqual(violacoes(CSS), [], 'use um token de papel (--superficie, --rotulo, --verde-texto…)');
});

test('11.1: o tema escuro é só o bloco de tokens (+ main e os campos nativos)', () => {
  const escuros = regras(CSS).map((r) => r.seletor).filter((s) => /\.escuro(?![\w-])/.test(s) && !/\.botao\.escuro/.test(s));
  assert.deepEqual(escuros, [
    'body.escuro',
    'body.escuro main',
    'body.escuro input[type="date"], body.escuro input[type="month"], body.escuro input[type="search"]',
  ]);
});

test('11.1 C7: texto escuro no verde (decisão dele, 01/10/2026) — botão e item ativo', () => {
  const corpo = (sel) => (regras(CSS).find((r) => r.seletor === sel) || { decl: [] }).decl.map((d) => `${d.prop}: ${d.valor}`).join('; ');
  assert.match(corpo('.botao'), /color: var\(--verde-tinta\)/);
  assert.match(corpo('nav button.ativo'), /color: var\(--verde-tinta\)/);
  assert.match(CSS, /--verde-tinta:\s*#0f2a18/);
});

test('11.1 M-1: o selecionado usa os tokens --ativo-* (aba, fundo da prévia, formato principal)', () => {
  const corpo = (sel) => (regras(CSS).find((r) => r.seletor === sel) || { decl: [] }).decl.map((d) => `${d.prop}: ${d.valor}`).join('; ');
  for (const sel of ['.abas button.ativo', '.fundo-previa button.ativo', '.baixar-formato.principal']) {
    assert.match(corpo(sel), /background: var\(--ativo-fundo\)/, sel);
    assert.match(corpo(sel), /color: var\(--ativo-texto\)/, sel);
  }
});

test('11.2 AC 12: o nome sobre a foto do portfólio tem o degradê escuro por baixo (texto sobre imagem)', () => {
  const corpo = (sel) => (regras(CSS).find((r) => r.seletor === sel) || { decl: [] }).decl.map((d) => `${d.prop}: ${d.valor}`).join('; ');
  assert.match(corpo('.miniatura::after'), /background: linear-gradient\(to top, rgba\(0, 0, 0, \.55\), rgba\(0, 0, 0, \.4\) 35%, rgba\(0, 0, 0, 0\)\)/);
  assert.match(corpo('.miniatura::after'), /pointer-events: none/, 'o clique continua marcando a miniatura');
  assert.match(corpo('.miniatura span'), /z-index: 1/, 'o nome fica por cima do degradê');
  assert.ok(TEXTO_FIXO_PERMITIDO.has('.miniatura span'), 'continua texto sobre foto');
});

const MUTACOES = [
  ['#fff novo num cartão', (c) => c.replace('.cartao-contrato { background: var(--superficie);', '.cartao-contrato { background: #fff;')],
  ['body.escuro avulso', (c) => `${c}\nbody.escuro .cartao { background: #1c1d20; }\n`],
  ['#fafafa dentro de @media', (c) => `${c}\n@media (max-width: 900px) { .tabela-clientes th { background: #fafafa; } }\n`],
  ['var(--x, #fff)', (c) => c.replace('.caixa { background: var(--superficie);', '.caixa { background: var(--sem-token, #fff);')],
  ['.cartao de volta a #fff', (c) => c.replace('.cartao { background: var(--superficie);', '.cartao { background: #fff;')],
  ['background: white', (c) => c.replace('.caixa { background: var(--superficie);', '.caixa { background: white;')],
  ['rgb(255,255,255)', (c) => c.replace('.caixa { background: var(--superficie);', '.caixa { background: rgb(255,255,255);')],
  ['hsl(0 0% 98%)', (c) => c.replace('.caixa { background: var(--superficie);', '.caixa { background: hsl(0 0% 98%);')],
  ['#ffffffff', (c) => c.replace('.caixa { background: var(--superficie);', '.caixa { background: #ffffffff;')],
  ['box-shadow claro', (c) => `${c}\n.cartao-novo { box-shadow: 0 0 0 2px #f0f0f0; }\n`],
  ['outline claro', (c) => `${c}\n.cartao-novo { outline: 1px solid #eee; }\n`],
  ['color: #4a4a4f (C3)', (c) => c.replace('font-size: 12px; font-weight: 700; color: var(--rotulo); }', 'font-size: 12px; font-weight: 700; color: #4a4a4f; }')],
  ['color: #c8413b (C4)', (c) => c.replace('.perigo-texto { color: var(--perigo-texto);', '.perigo-texto { color: #c8413b;')],
  ['.escuro .x sem body', (c) => `${c}\n.escuro .cartao { background: #1c1d20; }\n`],
  ['.redemoinho (começa com .rede)', (c) => `${c}\n.redemoinho { background: #fff; }\n`],
  ['.palco-logo .painel-novo', (c) => `${c}\n.palco-logo .painel-novo { background: #fafafa; }\n`],
  ['N-1: --fundo local #fff', (c) => `${c}\n.novo { --fundo: #fff; background: var(--fundo); }\n`],
  ['N-1: --tx local de texto escuro', (c) => `${c}\n.novo { --tx: #222; color: var(--tx); }\n`],
  ['N-1: --fundo local em @media', (c) => `${c}\n@media (max-width: 900px) { .novo { --fundo: rgb(250 250 250); } }\n`],
  ['N-2: oklch claro', (c) => c.replace('.caixa { background: var(--superficie);', '.caixa { background: oklch(98% 0 0);')],
  ['N-2: oklab claro', (c) => c.replace('.caixa { background: var(--superficie);', '.caixa { background: oklab(0.98 0 0);')],
  ['N-2: lab claro', (c) => c.replace('.caixa { background: var(--superficie);', '.caixa { background: lab(98 0 0);')],
  ['N-2: lch claro', (c) => c.replace('.caixa { background: var(--superficie);', '.caixa { background: lch(98% 0 0);')],
  ['N-2: hwb claro', (c) => c.replace('.caixa { background: var(--superficie);', '.caixa { background: hwb(0 95% 0%);')],
  ['N-2: color(srgb) claro', (c) => c.replace('.caixa { background: var(--superficie);', '.caixa { background: color(srgb 1 1 1);')],
  ['N-2: texto em oklch', (c) => c.replace('.perigo-texto { color: var(--perigo-texto);', '.perigo-texto { color: oklch(55% 0.18 28);')],
  ['N-2: filter: invert', (c) => `${c}\n.novo { filter: invert(1); }\n`],
  ['N-2: mix-blend-mode', (c) => `${c}\n.novo { mix-blend-mode: difference; }\n`],
  ['N-2: border-block-start-color claro', (c) => `${c}\n.novo { border-block-start-color: #fff; }\n`],
  ['N-2: border-inline claro', (c) => `${c}\n.novo { border-inline: 1px solid #fafafa; }\n`],
  ['N-2: outline-color claro (já pegava: fica como regressão)', (c) => `${c}\n.novo { outline-color: #eee; }\n`],
  ['N-2: text-shadow claro', (c) => `${c}\n.novo { text-shadow: 0 0 2px #fff; }\n`],
  ['N-2: body[class~="escuro"]', (c) => `${c}\nbody[class~="escuro"] .cartao { background: #1c1d20; }\n`],
  ['N-2: [class*=escuro]', (c) => `${c}\n[class*=escuro] .cartao { background: #1c1d20; }\n`],
  ['N-2: @media (prefers-color-scheme: dark)', (c) => `${c}\n@media (prefers-color-scheme: dark) { .cartao { background: #1c1d20; } }\n`],
  ['L-3: body:is(.escuro)', (c) => `${c}\nbody:is(.escuro) .cartao { background: #1c1d20; }\n`],
  ['L-3: :where(.escuro)', (c) => `${c}\n:where(.escuro) .cartao { background: #1c1d20; }\n`],
  ['L-3: html:has(body.escuro)', (c) => `${c}\nhtml:has(body.escuro) .cartao { background: #1c1d20; }\n`],
  ['L-3: [data-tema="escuro"]', (c) => `${c}\n[data-tema="escuro"] .cartao { background: #1c1d20; }\n`],
  ['L-3: column-rule claro', (c) => `${c}\n.novo { column-rule: 1px solid #fff; }\n`],
  ['L-3: accent-color claro', (c) => `${c}\n.novo { accent-color: #fff; }\n`],
  ['L-3: scrollbar-color claro', (c) => `${c}\n.novo { scrollbar-color: #fff #eee; }\n`],
  ['L-3: stop-color claro', (c) => `${c}\n.novo { stop-color: #fff; }\n`],
  ['L-3: border-image claro', (c) => `${c}\n.novo { border-image: linear-gradient(#fff, #fff) 1; }\n`],
  ['L-3: -webkit-text-stroke-color fixo', (c) => `${c}\n.novo { -webkit-text-stroke-color: #222; }\n`],
  ['L-3: filter: brightness(3)', (c) => `${c}\n.novo { filter: brightness(3); }\n`],
];

test('11.1 M-2 + 11.2 AC 11 + QA L-3: as 16 mutações do QA, as 19 das portas N-1/N-2 e as 11 da L-3 reprovam todas', () => {
  const vivas = [];
  for (const [nome, mutar] of MUTACOES) {
    const mutado = mutar(CSS);
    assert.notEqual(mutado, CSS, `a mutação "${nome}" encontrou onde aplicar`);
    const pegou = violacoes(mutado).length > 0 || regras(mutado).some((r) => r.partes.some((p) => /(^|[\s>+~])[a-z]*\.escuro(?![\w-])/i.test(p) && !TEMA.has(p)));
    if (!pegou) vivas.push(nome);
  }
  assert.deepEqual(vivas, [], 'mutações que a trava deixou passar');
});
