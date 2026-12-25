'use strict';

/**
 * A caixa de cada peça é APROXIMADA: a caixa dos pontos de controle do caminho, sem os
 * `transform` dos grupos. Ela só serve para ordenar as peças (da esquerda para a direita), dar a
 * direção de onde cada uma chega e medir a velocidade para o motion blur. O centro de giro e de
 * escala NÃO sai daqui: sai do Chromium (`transform-box: fill-box`), que é exato.
 */

const FORMAS = ['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon'];
const MOLDES = new Set(['defs', 'clipPath', 'mask', 'pattern', 'marker', 'symbol', 'filter']);

/** Uma peça no máximo com isto de subcaminhos juntados não se divide mais (logo de 300 letras). */
const MAXIMO_DE_PEDACOS = 60;

// ── o caminho ──────────────────────────────────────────────────────────────────────────

const NUMERO = /^[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/;
const ARGS = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };

function extremosDoArco(x1, y1, rx, ry, giro, grande, horario, x2, y2) {
  rx = Math.abs(rx);
  ry = Math.abs(ry);
  if (!rx || !ry || (x1 === x2 && y1 === y2)) return [];
  const fi = rad(giro % 360);
  const [cs, sn] = [Math.cos(fi), Math.sin(fi)];
  const dx = (x1 - x2) / 2;
  const dy = (y1 - y2) / 2;
  const x1l = cs * dx + sn * dy;
  const y1l = -sn * dx + cs * dy;
  const lambda = (x1l * x1l) / (rx * rx) + (y1l * y1l) / (ry * ry);
  if (lambda > 1) {
    rx *= Math.sqrt(lambda);
    ry *= Math.sqrt(lambda);
  }
  const num2 = rx * rx * ry * ry - rx * rx * y1l * y1l - ry * ry * x1l * x1l;
  const den = rx * rx * y1l * y1l + ry * ry * x1l * x1l;
  const coef = (grande !== horario ? 1 : -1) * Math.sqrt(Math.max(0, num2 / den));
  const cxl = (coef * rx * y1l) / ry;
  const cyl = (-coef * ry * x1l) / rx;
  const cx = cs * cxl - sn * cyl + (x1 + x2) / 2;
  const cy = sn * cxl + cs * cyl + (y1 + y2) / 2;
  const angulo = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const t1 = angulo(1, 0, (x1l - cxl) / rx, (y1l - cyl) / ry);
  let dt = angulo((x1l - cxl) / rx, (y1l - cyl) / ry, (-x1l - cxl) / rx, (-y1l - cyl) / ry);
  if (!horario && dt > 0) dt -= 2 * Math.PI;
  if (horario && dt < 0) dt += 2 * Math.PI;
  const volta = 2 * Math.PI;
  const noTrecho = (t) => (dt >= 0 ? (((t - t1) % volta) + volta) % volta <= dt : (((t1 - t) % volta) + volta) % volta <= -dt);
  const ponto = (t) => [cx + rx * cs * Math.cos(t) - ry * sn * Math.sin(t), cy + rx * sn * Math.cos(t) + ry * cs * Math.sin(t)];
  const tx = Math.atan2(-ry * sn, rx * cs);
  const ty = Math.atan2(ry * cs, rx * sn);
  return [tx, tx + Math.PI, ty, ty + Math.PI].filter(noTrecho).map(ponto);
}

function lerCaminho(d) {
  const s = String(d || '');
  let i = 0;
  const pular = () => {
    while (i < s.length && /[\s,]/.test(s[i])) i++;
  };
  const numero = () => {
    pular();
    const m = NUMERO.exec(s.slice(i));
    if (!m) return null;
    i += m[0].length;
    return Number(m[0]);
  };
  const bandeira = () => {
    pular();
    if (s[i] === '0' || s[i] === '1') return Number(s[i++]);
    return null;
  };
  const subcaminhos = [];
  let atual = null;
  let x = 0;
  let y = 0;
  let x0 = 0;
  let y0 = 0;
  let cmd = null;
  for (;;) {
    pular();
    if (i >= s.length) break;
    const inicioDoCmd = i;
    if (/[a-zA-Z]/.test(s[i])) {
      cmd = s[i++];
      if (!ARGS.hasOwnProperty(cmd.toUpperCase())) throw new Error(`caminho com comando desconhecido "${cmd}"`);
    } else if (!cmd) throw new Error('caminho sem comando no começo');
    else if (cmd === 'M') cmd = 'L';
    else if (cmd === 'm') cmd = 'l';
    const C = cmd.toUpperCase();
    const rel = cmd !== C;
    if (C === 'Z') {
      x = x0;
      y = y0;
      cmd = null;
      if (atual) atual.fim = i;
      continue;
    }
    const n = ARGS[C];
    const v = [];
    for (let k = 0; k < n; k++) {
      const lido = C === 'A' && (k === 3 || k === 4) ? bandeira() : numero();
      if (lido === null || !Number.isFinite(lido)) throw new Error('caminho com número quebrado');
      v.push(lido);
    }
    const bx = rel ? x : 0;
    const by = rel ? y : 0;
    const pts = [];
    if (C === 'M') {
      x = bx + v[0];
      y = by + v[1];
      x0 = x;
      y0 = y;
      atual = { inicio: inicioDoCmd, fim: i, x, y, pontos: [[x, y]], extremos: [], relativo: rel };
      subcaminhos.push(atual);
      // depois do M, pares soltos são L (ou l)
      cmd = rel ? 'l' : 'L';
      continue;
    }
    if (!atual) {
      atual = { inicio: inicioDoCmd, fim: i, x, y, pontos: [[x, y]], extremos: [], relativo: false };
      subcaminhos.push(atual);
    }
    if (C === 'L' || C === 'T') {
      x = bx + v[0];
      y = by + v[1];
    } else if (C === 'H') x = bx + v[0];
    else if (C === 'V') y = by + v[0];
    else if (C === 'C') {
      pts.push([bx + v[0], by + v[1]], [bx + v[2], by + v[3]]);
      x = bx + v[4];
      y = by + v[5];
    } else if (C === 'S' || C === 'Q') {
      pts.push([bx + v[0], by + v[1]]);
      x = bx + v[2];
      y = by + v[3];
    } else if (C === 'A') {
      const [xa, ya] = [x, y];
      x = bx + v[5];
      y = by + v[6];
      atual.extremos.push(...extremosDoArco(xa, ya, v[0], v[1], v[2], v[3], v[4], x, y));
    }
    pts.push([x, y]);
    atual.pontos.push(...pts);
    atual.fim = i;
  }
  return subcaminhos;
}

function caixaDosPontos(pontos) {
  let [x1, y1, x2, y2] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of pontos) {
    if (x < x1) x1 = x;
    if (y < y1) y1 = y;
    if (x > x2) x2 = x;
    if (y > y2) y2 = y;
  }
  return Number.isFinite(x1) ? { x: x1, y: y1, largura: x2 - x1, altura: y2 - y1 } : null;
}

const num = (v, padrao = 0) => {
  const n = Number.parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : padrao;
};

function meioTraco(a) {
  const doEstilo = (prop) => {
    const m = new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`).exec(String(a.style || ''));
    return m ? m[1].trim() : undefined;
  };
  const traco = doEstilo('stroke') ?? a.stroke;
  const largura = doEstilo('stroke-width') ?? a['stroke-width'];
  if (traco !== undefined && /^none$/i.test(String(traco).trim())) return 0;
  if (traco === undefined && largura === undefined) return 0;
  return Math.max(0, num(largura, 1)) / 2;
}

const crescer = (b, m) => (b && m ? { x: b.x - m, y: b.y - m, largura: b.largura + 2 * m, altura: b.altura + 2 * m } : b);

function caixaDaForma(local, a) {
  const b = caixaDaGeometria(local, a);
  return crescer(b, meioTraco(a));
}

function caixaDaGeometria(local, a) {
  try {
    if (local === 'rect') return { x: num(a.x), y: num(a.y), largura: num(a.width), altura: num(a.height) };
    if (local === 'circle') return { x: num(a.cx) - num(a.r), y: num(a.cy) - num(a.r), largura: 2 * num(a.r), altura: 2 * num(a.r) };
    if (local === 'ellipse') return { x: num(a.cx) - num(a.rx), y: num(a.cy) - num(a.ry), largura: 2 * num(a.rx), altura: 2 * num(a.ry) };
    if (local === 'line') return caixaDosPontos([[num(a.x1), num(a.y1)], [num(a.x2), num(a.y2)]]);
    if (local === 'polyline' || local === 'polygon') {
      const n = String(a.points || '').trim().split(/[\s,]+/).map(Number).filter(Number.isFinite);
      const pts = [];
      for (let k = 0; k + 1 < n.length; k += 2) pts.push([n[k], n[k + 1]]);
      return caixaDosPontos(pts);
    }
    if (local === 'path') return caixaDosPontos(lerCaminho(a.d).flatMap((s) => [...s.pontos, ...s.extremos]));
  } catch {
    return null;
  }
  return null;
}

/** Ponto dentro do polígono (par-ímpar, raio para a direita). */
function dentroDoPoligono([x, y], pontos) {
  let dentro = false;
  for (let i = 0, j = pontos.length - 1; i < pontos.length; j = i++) {
    const [xi, yi] = pontos[i];
    const [xj, yj] = pontos[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dentro = !dentro;
  }
  return dentro;
}

function ehBuracoDe(b, a) {
  const folga = 0.02 * Math.max(a.caixa.largura, a.caixa.altura);
  if (!cabe(b.caixa, a.caixa, folga)) return false;
  const amostra = [0, Math.floor(b.pontos.length / 3), Math.floor((2 * b.pontos.length) / 3)].map((k) => b.pontos[k]);
  return amostra.every((pt) => dentroDoPoligono(pt, a.pontos));
}

const cabe = (dentro, fora, folga) => dentro.x >= fora.x - folga && dentro.y >= fora.y - folga && dentro.x + dentro.largura <= fora.x + fora.largura + folga && dentro.y + dentro.altura <= fora.y + fora.altura + folga;
const tocam = (a, b) => a.x <= b.x + b.largura && b.x <= a.x + a.largura && a.y <= b.y + b.altura && b.y <= a.y + a.altura;

function dividirCaminho(d, { parImpar = false } = {}) {
  const subs = lerCaminho(d).filter((s) => s.pontos.length > 1);
  if (subs.length < 2) return null;
  const texto = String(d);
  const pedacos = subs.map((s) => {
    const cab = s.relativo ? `M${s.x} ${s.y}` : '';
    let corpo = texto.slice(s.inicio, s.fim);
    if (s.relativo) {
      // tira o "m dx dy" e põe o absoluto; o que sobra de pares soltos vira "l"
      const m = /^m[\s,]*[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?[\s,]*[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/.exec(corpo);
      corpo = m ? corpo.slice(m[0].length) : corpo;
      if (/^[\s,]*[-+.\d]/.test(corpo)) corpo = `l${corpo}`;
    }
    return { d: `${cab}${corpo}`.trim(), caixa: caixaDosPontos(s.pontos), caixaReal: caixaDosPontos([...s.pontos, ...s.extremos]), pontos: s.pontos };
  });
  // junta: união por "cabe dentro" (ou "encosta", no evenodd)
  const pai = pedacos.map((_x, k) => k);
  const raiz = (k) => (pai[k] === k ? k : (pai[k] = raiz(pai[k])));
  for (let a = 0; a < pedacos.length; a++) {
    for (let b = a + 1; b < pedacos.length; b++) {
      const A = pedacos[a];
      const B = pedacos[b];
      if (parImpar ? tocam(A.caixa, B.caixa) : ehBuracoDe(A, B) || ehBuracoDe(B, A)) pai[raiz(a)] = raiz(b);
    }
  }
  const grupos = new Map();
  pedacos.forEach((p, k) => {
    const r = raiz(k);
    if (!grupos.has(r)) grupos.set(r, []);
    grupos.get(r).push(p);
  });
  const saida = [...grupos.values()].map((g) => ({ d: g.map((p) => p.d).join(' '), caixa: caixaDosPontos(g.flatMap((p) => [[p.caixaReal.x, p.caixaReal.y], [p.caixaReal.x + p.caixaReal.largura, p.caixaReal.y + p.caixaReal.altura]])) }));
  return saida.length >= 2 && saida.length <= MAXIMO_DE_PEDACOS ? saida : null;
}

// ── o miolo com as peças embrulhadas ───────────────────────────────────────────────────

const MARCA = /<(\/?)([\w:.-]+)((?:\s+[^\s=/>]+="[^"]*")*)\s*(\/?)>/g;
const atributosDe = (bruto) => Object.fromEntries([...bruto.matchAll(/\s+([^\s=/>]+)="([^"]*)"/g)].map((a) => [a[1], a[2]]));
const desescapar = (v) => String(v).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

function recortesDaPrancheta(miolo, caixa) {
  const ids = new Map();
  for (const m of miolo.matchAll(/<clipPath\b[^>]*\sid="([^"]+)"[^>]*>(\s*<rect\b([^>]*)\/>\s*)<\/clipPath>/g)) {
    const a = atributosDe(m[3]);
    if (a.transform) continue;
    const r = { x: num(a.x), y: num(a.y), largura: num(a.width), altura: num(a.height) };
    const folga = 0.5;
    if (r.x <= caixa.x + folga && r.y <= caixa.y + folga && r.x + r.largura >= caixa.x + caixa.largura - folga && r.y + r.altura >= caixa.y + caixa.altura - folga) ids.set(m[1], r);
  }
  return ids;
}

const IDENTIDADE = Object.freeze([1, 0, 0, 1, 0, 0]);
/** m1 × m2 (matrizes SVG [a b c d e f]): aplica m2 e depois m1. */
const vezes = ([a, b, c, d, e, f], [A, B, C, D, E, F]) => [a * A + c * B, b * A + d * B, a * C + c * D, b * C + d * D, a * E + c * F + e, b * E + d * F + f];
const rad = (g) => (g * Math.PI) / 180;

/**
 * O atributo `transform` em matriz: translate, scale, rotate (com ou sem centro), skewX, skewY e
 * matrix — o que o Figma e o Illustrator exportam. `null` se tiver qualquer outra coisa (aí a
 * caixa da peça é incerta e o recorte da prancheta fica).
 */
function matrizDe(tr) {
  if (tr === undefined || tr === null) return IDENTIDADE;
  const texto = String(tr).trim();
  if (!texto) return IDENTIDADE;
  let m = IDENTIDADE;
  let resto = texto;
  const re = /^\s*,?\s*(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/;
  while (resto.trim()) {
    const p = re.exec(resto);
    if (!p) return null;
    resto = resto.slice(p[0].length);
    const v = p[2].trim().split(/[\s,]+/).filter(Boolean).map(Number);
    if (v.some((x) => !Number.isFinite(x))) return null;
    let t;
    if (p[1] === 'matrix' && v.length === 6) t = v;
    else if (p[1] === 'translate' && v.length >= 1 && v.length <= 2) t = [1, 0, 0, 1, v[0], v[1] || 0];
    else if (p[1] === 'scale' && v.length >= 1 && v.length <= 2) t = [v[0], 0, 0, v.length === 2 ? v[1] : v[0], 0, 0];
    else if (p[1] === 'rotate' && (v.length === 1 || v.length === 3)) {
      const [cs, sn] = [Math.cos(rad(v[0])), Math.sin(rad(v[0]))];
      const r = [cs, sn, -sn, cs, 0, 0];
      t = v.length === 3 ? vezes(vezes([1, 0, 0, 1, v[1], v[2]], r), [1, 0, 0, 1, -v[1], -v[2]]) : r;
    } else if (p[1] === 'skewX' && v.length === 1) t = [1, 0, Math.tan(rad(v[0])), 1, 0, 0];
    else if (p[1] === 'skewY' && v.length === 1) t = [1, Math.tan(rad(v[0])), 0, 1, 0, 0];
    else return null;
    m = vezes(m, t);
  }
  return m;
}

/** A caixa `b` levada pela matriz `m`: a caixa dos 4 cantos transformados. */
function caixaTransformada(b, m) {
  if (!b || !m) return b;
  const [a, bb, c, d, e, f] = m;
  const cantos = [[b.x, b.y], [b.x + b.largura, b.y], [b.x, b.y + b.altura], [b.x + b.largura, b.y + b.altura]].map(([x, y]) => [a * x + c * y + e, bb * x + d * y + f]);
  return caixaDosPontos(cantos);
}

function recortesQueSaem(miolo, candidatos, pecas, { incerta = false } = {}) {
  const sai = new Set();
  if (!candidatos.size || incerta || pecas.some((b) => !b)) return sai;
  // o grupo que leva o recorte não pode estar transformado: o retângulo do recorte fica no espaço
  // DELE, e as caixas das peças estão no espaço da logo
  const naoValem = new Set();
  const pilha = [false];
  for (const m of miolo.matchAll(MARCA)) {
    const [, fecha, , bruto, sozinha] = m;
    if (fecha) {
      pilha.pop();
      continue;
    }
    const transformado = pilha[pilha.length - 1] || /\stransform="/.test(bruto);
    const c = /\sclip-path="url\(#([^)"]+)\)"/.exec(bruto);
    if (c && transformado) naoValem.add(c[1]);
    if (!sozinha) pilha.push(transformado);
  }
  const folga = 0.5;
  for (const [id, r] of candidatos) {
    if (naoValem.has(id)) continue;
    if (pecas.every((b) => b.x >= r.x - folga && b.y >= r.y - folga && b.x + b.largura <= r.x + r.largura + folga && b.y + b.altura <= r.y + r.altura + folga)) sai.add(id);
  }
  return sai;
}

function separar(miolo, formas, caixaDaLogo) {
  const primeira = embrulhar(miolo, formas, new Set());
  if (!primeira.pecas.length) return { miolo: `<g data-agd-peca="0">${miolo}</g>`, pecas: [{ ...caixaDaLogo }], dividida: false, recorteTirado: false };
  const sai = recortesQueSaem(miolo, recortesDaPrancheta(miolo, caixaDaLogo), primeira.pecas, { incerta: primeira.incerta });
  if (!sai.size) return { ...primeira, recorteTirado: false };
  return { ...embrulhar(miolo, formas, sai), recorteTirado: true };
}

function embrulhar(miolo, formas, prancheta) {
  const desenho = formas.filter((f) => !f.molde).length;
  const pecas = [];
  let dividida = false;
  let k = 0; // índice em `formas` (conta moldes também)
  const pilha = []; // o que fecha cada marca aberta: '</g>' extra ou ''
  // a matriz acumulada dos grupos acima (`null` quando algum transform não se sabe calcular)
  const desloca = [IDENTIDADE];
  let incerta = false;
  let emMolde = 0;
  const somar = (acima, tr) => {
    if (tr === undefined) return acima;
    const m = matrizDe(tr);
    return acima && m ? vezes(acima, m) : null;
  };
  const noLugar = (b, tr) => {
    const m = somar(desloca[desloca.length - 1], tr);
    if (!m) {
      incerta = true;
      return b; // aproximada (serve para ordenar e mirar), mas não para decidir o recorte
    }
    return caixaTransformada(b, m);
  };
  const saida = miolo.replace(MARCA, (todo, fecha, nome, bruto, sozinha) => {
    if (fecha) {
      const extra = pilha.pop() || '';
      desloca.pop();
      if (MOLDES.has(nome)) emMolde--;
      return todo + extra;
    }
    if (!sozinha) desloca.push(somar(desloca[desloca.length - 1], atributosDe(bruto).transform));
    let tag = todo;
    // o recorte da prancheta sai do grupo (não do <clipPath>, que continua lá sem uso)
    if (!emMolde && prancheta.size) {
      const c = /\sclip-path="url\(#([^)"]+)\)"/.exec(bruto);
      if (c && prancheta.has(c[1])) tag = todo.replace(c[0], '');
    }
    if (MOLDES.has(nome) && !sozinha) emMolde++;
    if (!FORMAS.includes(nome)) {
      if (!sozinha) pilha.push('');
      return tag;
    }
    const f = formas[k++];
    if (!f || f.molde || emMolde) {
      if (!sozinha) pilha.push('');
      return tag;
    }
    const a = atributosDe(bruto);
    // logo achatada: o caminho único vira um pedaço por grupo de subcaminhos
    if (desenho === 1 && nome === 'path' && sozinha) {
      const partes = dividirCaminho(desescapar(a.d || ''), { parImpar: /evenodd/.test(`${a['fill-rule'] || ''} ${a.style || ''}`) });
      if (partes) {
        dividida = true;
        return partes.map((p, j) => {
          const i = pecas.length;
          pecas.push(noLugar(crescer(p.caixa, meioTraco(Object.fromEntries(Object.entries(a).map(([x, v]) => [x, desescapar(v)])))), a.transform));
          const attrs = tag.replace(/\sd="[^"]*"/, ` d="${p.d.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"`).replace(j ? /\sid="[^"]*"/ : /$^/, '');
          return `<g data-agd-peca="${i}">${attrs}</g>`;
        }).join('');
      }
    }
    const i = pecas.length;
    const propria = sozinha ? a.transform : undefined;
    pecas.push(noLugar(caixaDaForma(nome, Object.fromEntries(Object.entries(a).map(([x, v]) => [x, desescapar(v)]))), propria));
    if (sozinha) return `<g data-agd-peca="${i}">${tag}</g>`;
    pilha.push('</g>');
    return `<g data-agd-peca="${i}">${tag}`;
  });
  return { miolo: saida, pecas, dividida, incerta };
}

/**
 * O caminho reescrito em comandos ABSOLUTOS com os números arredondados a `passo` (uma potência
 * de 10). Arredondar o relativo acumularia o erro ao longo do caminho; no absoluto, cada ponto
 * erra no máximo meio passo. `null` se o caminho não se lê (aí fica o original).
 */
function quantizarCaminho(d, passo) {
  const s = String(d || '');
  const casas = Math.max(0, -Math.floor(Math.log10(passo) + 1e-9));
  const q = (v) => {
    const r = Math.round(v / passo) * passo;
    const t = r.toFixed(casas);
    return (casas ? t.replace(/\.?0+$/, '') : t).replace(/^-0$/, '0');
  };
  let i = 0;
  const pular = () => {
    while (i < s.length && /[\s,]/.test(s[i])) i++;
  };
  const numero = () => {
    pular();
    const m = NUMERO.exec(s.slice(i));
    if (!m) return null;
    i += m[0].length;
    return Number(m[0]);
  };
  const bandeira = () => {
    pular();
    return s[i] === '0' || s[i] === '1' ? Number(s[i++]) : null;
  };
  const saida = [];
  let x = 0;
  let y = 0;
  let x0 = 0;
  let y0 = 0;
  let cmd = null;
  for (;;) {
    pular();
    if (i >= s.length) break;
    if (/[a-zA-Z]/.test(s[i])) {
      cmd = s[i++];
      if (!ARGS.hasOwnProperty(cmd.toUpperCase())) return null;
    } else if (!cmd) return null;
    else if (cmd === 'M') cmd = 'L';
    else if (cmd === 'm') cmd = 'l';
    const C = cmd.toUpperCase();
    const rel = cmd !== C;
    if (C === 'Z') {
      saida.push('Z');
      x = x0;
      y = y0;
      cmd = null;
      continue;
    }
    const v = [];
    for (let k = 0; k < ARGS[C]; k++) {
      const lido = C === 'A' && (k === 3 || k === 4) ? bandeira() : numero();
      if (lido === null || !Number.isFinite(lido)) return null;
      v.push(lido);
    }
    const bx = rel ? x : 0;
    const by = rel ? y : 0;
    if (C === 'H') {
      x = bx + v[0];
      saida.push(`H${q(x)}`);
    } else if (C === 'V') {
      y = by + v[0];
      saida.push(`V${q(y)}`);
    } else if (C === 'A') {
      x = bx + v[5];
      y = by + v[6];
      saida.push(`A${q(v[0])} ${q(v[1])} ${q(v[2])} ${v[3]} ${v[4]} ${q(x)} ${q(y)}`);
    } else {
      const pts = [];
      for (let k = 0; k < v.length; k += 2) pts.push([bx + v[k], by + v[k + 1]]);
      [x, y] = pts[pts.length - 1];
      if (C === 'M') {
        x0 = x;
        y0 = y;
      }
      saida.push(`${C}${pts.map(([a, b]) => `${q(a)} ${q(b)}`).join(' ')}`);
    }
  }
  return saida.join('');
}

/** O SVG limpo com todo `d` quantizado (o que não se lê fica como estava). */
function quantizarSvg(svg, passo) {
  return String(svg).replace(/(<path\b[^>]*?\sd=")([^"]*)(")/g, (todo, a, d, b) => {
    const novo = quantizarCaminho(desescapar(d), passo);
    return novo === null ? todo : `${a}${novo}${b}`;
  });
}

/** Limites da expansão: logo de componente do Figma tem poucos; isto só barra o absurdo. */
const MAXIMO_DE_USES = 200;
const PROFUNDIDADE_DE_USES = 4;
const TETO_BYTES_USES = 2 * 1024 * 1024;

/** `[inicio, fim)` do elemento com `id` no texto (a marca de abertura até a de fechamento). */
function elementoPorId(texto, id) {
  const re = new RegExp(MARCA.source, 'g');
  let m;
  while ((m = re.exec(texto))) {
    const [todo, fecha, nome, bruto, sozinha] = m;
    if (fecha || atributosDe(bruto).id !== id) continue;
    if (sozinha) return { inicio: m.index, fim: m.index + todo.length, nome };
    let fundo = 1;
    let n;
    while ((n = re.exec(texto))) {
      if (n[1]) fundo--;
      else if (!n[4]) fundo++;
      if (!fundo) return { inicio: m.index, fim: n.index + n[0].length, nome };
    }
    return null;
  }
  return null;
}

function expandirUses(miolo, { teto = TETO_BYTES_USES } = {}) {
  let texto = miolo;
  let abertos = 0;
  let naoAbertos = 0;
  let tamanho = miolo.length;
  let estourou = false;
  for (let volta = 0; volta < PROFUNDIDADE_DE_USES && !estourou; volta++) {
    let mudou = false;
    naoAbertos = 0;
    let emMolde = 0;
    const origem = texto;
    const achados = new Map();
    const porId = (id) => {
      if (!achados.has(id)) achados.set(id, elementoPorId(origem, id));
      return achados.get(id);
    };
    texto = origem.replace(MARCA, (todo, fecha, nome, bruto, sozinha) => {
      if (fecha) {
        if (MOLDES.has(nome)) emMolde--;
        return todo;
      }
      if (MOLDES.has(nome) && !sozinha) emMolde++;
      if (nome !== 'use' || !sozinha || emMolde || estourou) return todo;
      const a = atributosDe(bruto);
      const alvo = /^#([\w.:-]+)$/.exec(String(a.href || '').trim());
      const el = alvo && abertos < MAXIMO_DE_USES ? porId(alvo[1]) : null;
      if (!el) {
        naoAbertos++;
        return todo;
      }
      let copia = origem.slice(el.inicio, el.fim);
      if (el.nome === 'svg' || (el.nome === 'symbol' && /\s(viewBox|width|height)="/.test(copia.slice(0, copia.indexOf('>'))))) {
        naoAbertos++;
        return todo;
      }
      if (el.nome === 'symbol') copia = copia.replace(/^<symbol\b/, '<g').replace(/<\/symbol>$/, '</g>');
      copia = copia.replace(/\sid="[^"]*"/g, '');
      const resto = Object.entries(a).filter(([k]) => !['href', 'x', 'y', 'width', 'height', 'id', 'transform'].includes(k)).map(([k, v]) => ` ${k}="${v}"`).join('');
      const tr = [a.transform, a.x || a.y ? `translate(${num(a.x)} ${num(a.y)})` : ''].filter(Boolean).join(' ');
      const saida = `<g${tr ? ` transform="${tr}"` : ''}${resto}>${copia}</g>`;
      tamanho += saida.length - todo.length;
      if (tamanho > teto) {
        estourou = true;
        return todo;
      }
      abertos++;
      mudou = true;
      return saida;
    });
    if (!mudou) break;
  }
  // passou do teto: nada fica aberto (meia logo aberta seria pior que nenhuma)
  if (estourou) return { miolo, abertos: 0, naoAbertos: Math.max(1, naoAbertos), estourou: true };
  return { miolo: texto, abertos, naoAbertos, estourou: false };
}

module.exports = { lerCaminho, caixaDaForma, dividirCaminho, separar, recortesDaPrancheta, recortesQueSaem, expandirUses, matrizDe, caixaTransformada, quantizarCaminho, quantizarSvg, MAXIMO_DE_PEDACOS, MAXIMO_DE_USES, TETO_BYTES_USES };
