'use strict';

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const loops = require('../src/core/loops');
const motion2 = require('../src/core/loops-motion-2');
const ffmpeg = require('../src/core/ffmpeg');
const videoLogo = require('../src/core/video-logo');

const CLI = path.join(__dirname, '..', 'src', 'cli', 'index.js');
const criadas = [];
const temp = (n) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), `design-9-5-${n}-`));
  criadas.push(d);
  return d;
};
after(() => { for (const d of criadas) fs.rmSync(d, { recursive: true, force: true }); });
const CASA = temp('casa');
const TEM_FFMPEG = fs.existsSync(ffmpeg.NO_MAC) && fs.existsSync('/opt/homebrew/bin/ffprobe');
const COM_ELECTRON = process.env.DESIGN_TESTE_ELECTRON === '1';

const NOVOS = ['elastico', 'impacto', 'neon', 'pixelar', 'contorno', 'eco', 'fatias', 'explosao'];

const MULTI = '<svg width="400" height="160" viewBox="0 0 400 160" fill="none" xmlns="http://www.w3.org/2000/svg"><g clip-path="url(#clip0_1_2)">'
  + '<circle cx="70" cy="80" r="56" fill="#E4572E"/><path d="M70 44 L102 104 L38 104 Z" fill="#2E282A"/>'
  + '<rect x="150" y="40" width="26" height="80" fill="#1F6FEB"/><rect x="186" y="60" width="26" height="60" fill="#1F6FEB"/>'
  + '<path d="M262 120 L290 40 L318 120 Z" fill="#F2C230"/></g>'
  + '<defs><clipPath id="clip0_1_2"><rect width="400" height="160" fill="white"/></clipPath></defs></svg>';
const ACHATADA = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 20"><path d="M0 0h10v10h-10z M3 3v4h4v-4z m20 0h8v8h-8z" fill="#123456"/></svg>';
const UM_SO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M1 1h8v8h-8z" fill="#123456"/></svg>';
const USES = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 300 100"><defs><circle id="bola" cx="0" cy="0" r="30" fill="#e4572e"/><rect id="barra" width="20" height="80" fill="#1f6feb"/></defs>'
  + '<use href="#bola" x="50" y="50"/><use xlink:href="#barra" x="120" y="10"/><use href="#bola" x="230" y="50"/></svg>';
const VAZADA = '<svg width="200" height="100" viewBox="0 0 200 100" fill="none" xmlns="http://www.w3.org/2000/svg"><g clip-path="url(#clip0_9_9)">'
  + '<rect x="10" y="20" width="60" height="60" fill="#1F6FEB"/><circle cx="170" cy="50" r="45" fill="#F2C230"/>'
  + '<rect x="230" y="20" width="40" height="60" fill="#E4572E"/></g>'
  + '<defs><clipPath id="clip0_9_9"><rect width="200" height="100" fill="white"/></clipPath></defs></svg>';
const UMA_COR = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><rect x="10" y="10" width="80" height="80" fill="#e4572e"/><circle cx="150" cy="50" r="38" fill="#e4572e"/></svg>';
const ASSINATURA = fs.readFileSync(path.join(__dirname, 'apoio', 'assinatura.svg'), 'utf8');
const LOGOS = { MULTI, ACHATADA, UM_SO, USES, VAZADA, ASSINATURA };

/** A logo como entra no quadro: `<svg id="agd-logo" ...>miolo</svg>`. */
const logoDoQuadro = (q) => /<svg id="agd-logo"[\s\S]*?<\/svg>(?=<\/g>)/.exec(q)[0];
const medidas = (p, lado = 1080) => ({ largura: lado, altura: lado, geo: p.geo });
const ts = (n = 90) => Array.from({ length: n + 1 }, (_x, i) => i / n);

/** Um instante parado de cada loop novo (todos têm trecho parado). */
const PARADOS = { elastico: 0.92, impacto: 0.5, neon: 0.9, pixelar: 0.05, contorno: 0.6, eco: 0.95, fatias: 0.5, explosao: 0.8 };

// ── o contrato ─────────────────────────────────────────────────────────────────────────

test('AC 1: os 8 novos depois dos 12, na ordem da tabela, com o contrato inteiro', () => {
  assert.equal(loops.LOOPS.length, 20);
  assert.deepEqual(loops.IDS.slice(12), NOVOS);
  const tabela = {
    elastico: ['Elástico', false, 0.62, true], impacto: ['Impacto', false, 0.66, true], neon: ['Neon piscando', false, 0.7, false], pixelar: ['Pixelar e voltar', false, 0.7, false],
    contorno: ['Contorno e preenche', true, 0.7, false], eco: ['Eco', false, 0.62, true], fatias: ['Fatias', false, 0.66, true], explosao: ['Explosão e volta', true, 0.56, true],
  };
  for (const l of motion2.LOOPS_MOTION_2) {
    const [nome, porPeca, ocupa, borrao] = tabela[l.id];
    assert.deepEqual([l.nome, l.porPeca, l.ocupa, l.borrao], [nome, porPeca, ocupa, borrao], l.id);
    assert.match(l.id, /^[a-z]+$/);
    assert.ok(l.resumo.length > 20, l.id);
    // a lista da galeria e da CLI leva o mesmo
    assert.deepEqual(loops.LOOPS.find((x) => x.id === l.id), { id: l.id, nome, porPeca, ocupa, resumo: l.resumo });
  }
});

test('AC 1/10: loop sem emenda — t=0 e t=1 dão o mesmo estado e o mesmo texto de quadro, nas 6 logos', () => {
  for (const svg of Object.values(LOGOS)) {
    const p = loops.preparar(svg);
    for (const loop of NOVOS) {
      assert.deepEqual(loops.estado(loop, 1, medidas(p)), loops.estado(loop, 0, medidas(p)), loop);
      assert.equal(loops.quadro(loop, 1, { svg: p }), loops.quadro(loop, 0, { svg: p }), loop);
      const q = loops.quadros(loop, { svg: p, fps: 20, duracao: 1 });
      assert.ok(new Set(q).size > 4, `${loop}: quase não se mexe`);
      for (const x of q) assert.doesNotMatch(x, /NaN|Infinity|undefined|null/, loop);
    }
  }
});

test('AC 1/10: determinístico — o mesmo t dá o mesmo quadro, com a logo preparada de novo; nada de Math.random', () => {
  for (const loop of NOVOS) {
    for (const t of [0.13, 0.2, 0.31, 0.5, 0.77]) assert.equal(loops.quadro(loop, t, { svg: MULTI }), loops.quadro(loop, t, { svg: loops.preparar(MULTI) }), `${loop} ${t}`);
  }
  // no código (fora dos comentários, que explicam justamente por que não)
  const fonte = fs.readFileSync(path.join(__dirname, '..', 'src', 'core', 'loops-motion-2.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(fonte, /Math\.random|Date\.now|new Date/);
});

test('AC 1/10: no trecho parado, o quadro é a logo ORIGINAL — sem filtro, máscara, estilo, cópia nem borrão', () => {
  for (const svg of [MULTI, ASSINATURA, VAZADA, ACHATADA]) {
    const p = loops.preparar(svg);
    for (const [loop, t] of Object.entries(PARADOS)) {
      const q = loops.quadro(loop, t, { svg: p });
      assert.doesNotMatch(q.replace(logoDoQuadro(q), ''), /<style|<defs>|<filter|<mask|<clipPath|transform=|filter=|mask=|opacity=|<use/, `${loop} em ${t}`);
      assert.doesNotMatch(q, /data-agd-peca|agd-contorno/, `${loop} em ${t}`);
      assert.match(q, /<g><svg id="agd-logo"/, loop);
      assert.ok(logoDoQuadro(q).endsWith(`>${p.miolo}</svg>`), loop);
      // e o borrão não liga: uma amostra só, o próprio instante
      const i = Math.round(t * 90);
      assert.deepEqual(loops.amostras(loop, i, 90, { svg: p }), [i / 90], `${loop} ${i}`);
    }
  }
});

// ── cada loop ──────────────────────────────────────────────────────────────────────────

test('elastico: estica e esmaga em volta do centro, com o volume parecido, e assenta em 1 exato', () => {
  const e = ts(300).map((t) => loops.estado('elastico', t).logo);
  assert.ok(e.some((p) => p.sy > 1.2), 'esticou');
  assert.ok(e.some((p) => p.sy < 0.95), 'esmagou');
  assert.ok(e.some((p) => p.sx > 1.05), 'alargou ao esmagar');
  for (const p of e) assert.ok(p.sx * p.sy > 0.9 && p.sx * p.sy < 1.1, JSON.stringify(p));
  for (const t of [0, 0.05, 0.87, 0.95, 1]) assert.deepEqual(loops.estado('elastico', t).logo, { dx: 0, dy: 0, sx: 1, sy: 1, rot: 0, skx: 0, sky: 0, op: 1, luz: 0 }, String(t));
  // a escala é em volta do centro do quadro (o quicar é que prende na base)
  assert.match(loops.quadro('elastico', 0.25, { svg: MULTI }), /<g transform="translate\(540 540\) scale\([\d.]+ [\d.]+\) translate\(-540 -540\)">/);
});

test('impacto: começa e termina invisível, bate sem voltar, e o tremor e o clarão só existem na batida', () => {
  const e0 = loops.estado('impacto', 0).logo;
  assert.deepEqual(e0, { op: 0 });
  assert.match(loops.quadro('impacto', 0, { svg: MULTI }), /<g opacity="0"><svg id="agd-logo"/);
  const lista = ts(900).map((t) => [t, loops.estado('impacto', t).logo]);
  const escalas = lista.filter(([t]) => t < motion2.BATIDA).map(([, p]) => p.sx).filter((x) => x !== undefined);
  assert.ok(Math.max(...escalas) > 2, 'entra muito maior');
  // da entrada até a batida a escala só desce (sem voltar)
  for (let i = 1; i < escalas.length; i++) assert.ok(escalas[i] <= escalas[i - 1] + 1e-9);
  for (const [t, p] of lista) {
    const naBatida = t >= motion2.BATIDA && t < motion2.FIM_DO_TREMOR;
    if (!naBatida && p.op !== 0) assert.ok(p.dx === 0 && p.dy === 0, `tremor fora da batida em ${t}`);
    if (p.luz) assert.ok(t >= motion2.BATIDA && t < motion2.FIM_DO_CLARAO, `clarão fora da batida em ${t}`);
  }
  assert.ok(lista.some(([, p]) => Math.abs(p.dx) > 5), 'treme de verdade');
  assert.ok(lista.some(([, p]) => p.luz > 0.5), 'clarão de verdade');
  assert.match(loops.quadro('impacto', motion2.BATIDA + 0.01, { svg: MULTI }), /<filter id="agd-luz"[\s\S]*feColorMatrix/);
});

test('neon: apaga, falha de 3 a 5 vezes (semente fixa), acende com halo; filtro só de primitivas permitidas, sem caixa cortando o halo', () => {
  assert.ok(motion2.PISCADAS.length >= 3 && motion2.PISCADAS.length <= 5);
  const brilhos = ts(900).map((t) => loops.estado('neon', t).brilho);
  let subidas = 0;
  for (let i = 1; i < brilhos.length; i++) if (brilhos[i] - brilhos[i - 1] > 0.2) subidas++;
  assert.ok(subidas >= 4, `${subidas} acendidas secas`);
  assert.ok(brilhos.some((b) => b === 1));
  const q = loops.quadro('neon', 0.6, { svg: MULTI });
  const filtro = /<filter id="agd-neon"[\s\S]*?<\/filter>/.exec(q)[0];
  // a região do filtro é o quadro inteiro: o halo nunca é cortado por uma caixa reta
  assert.match(filtro, /filterUnits="userSpaceOnUse" x="0" y="0" width="1080" height="1080"/);
  const usados = [...filtro.matchAll(/<(fe\w+)/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(usados)].sort(), ['feColorMatrix', 'feComposite', 'feFlood', 'feGaussianBlur', 'feMerge', 'feMergeNode', 'feMorphology']);
  assert.doesNotMatch(q, /feImage|<image|<foreignObject|<canvas/);
  assert.match(filtro, /flood-color="#1f6feb"/);
  assert.match(q, /<g filter="url\(#agd-neon\)"><svg id="agd-logo"/);
});

test('[DECISÃO 1] neon: logo escura brilha branco; clara ou colorida brilha na própria cor; a cor vai escapada', () => {
  assert.equal(motion2.corDoBrilho('#e4572e'), '#e4572e');
  assert.equal(motion2.corDoBrilho('#ffffff'), '#ffffff');
  assert.equal(motion2.corDoBrilho('#1f6feb'), '#1f6feb');
  assert.equal(motion2.corDoBrilho('#000000'), '#ffffff');
  assert.equal(motion2.corDoBrilho('#123456'), '#ffffff');
  assert.equal(motion2.corDoBrilho('#2e282a'), '#ffffff');
  assert.equal(motion2.corDoBrilho('lixo"><script>'), '#ffffff');
  assert.match(loops.quadro('neon', 0.6, { svg: UM_SO }), /flood-color="#ffffff"/);
  assert.match(loops.quadro('neon', 0.6, { svg: ASSINATURA }), /flood-color="#ffffff"/);
  assert.match(loops.quadro('neon', 0.6, { svg: UMA_COR }), /flood-color="#e4572e"/);
});

test('pixelar: bloco 1 é a logo sem filtro; o bloco é ímpar, proporcional ao tamanho desenhado e de no máximo 6% do lado', () => {
  for (const svg of [MULTI, ASSINATURA]) {
    const p = loops.preparar(svg);
    const blocos = (lado) => ts(90).map((t) => {
      const q = loops.quadro('pixelar', t, { svg: p, largura: lado, altura: lado });
      const m = /<feComposite in="ponto" x="0" y="0" width="(\d+)"/.exec(q);
      if (!m) assert.doesNotMatch(q, /<filter/, `sem mosaico e com filtro em ${t}`);
      return m ? Number(m[1]) : 1;
    });
    const grande = blocos(1080);
    const pequeno = blocos(480);
    const maior = Math.max(...grande);
    assert.ok(maior > 20, `bloco máximo ${maior}`);
    assert.ok(grande.every((b) => b % 2 === 1), 'ímpar');
    const ladoDaLogo = 1080 * 0.7;
    assert.ok(maior <= ladoDaLogo * motion2.BLOCO_MAXIMO + 2, `${maior} passa de 6% do lado`);
    // na prévia de 480 o bloco ocupa a mesma fração da logo (±1 px do arredondamento ímpar)
    assert.ok(Math.abs(Math.max(...pequeno) - (maior * 480) / 1080) <= 2, `${Math.max(...pequeno)} × ${maior}`);
    assert.equal(grande[0], 1);
  }
  assert.equal(motion2.ladoDoBloco(0, { w: 700, hh: 200 }), 1);
  assert.equal(motion2.ladoDoBloco(0.06, { w: 700, hh: 200 }), 43);
});

test('contorno: só contorno → a cor enche peça por peça na ordem da esquerda → cheia (original) → esvazia na mesma ordem', () => {
  const p = loops.preparar(MULTI);
  const lista = ts(900).map((t) => [t, loops.estado('contorno', t, medidas(p)).pecas]);
  const n = p.geo.n;
  assert.equal(n, 5);
  // t=0: tudo só contorno
  assert.ok(lista[0][1].every((x) => x.op === 0));
  // cada peça: fora da sua janela, ou vazia (0) ou cheia (1) — nunca "pela metade"
  const comeco = new Array(n).fill(null);
  const fim = new Array(n).fill(null);
  for (const [t, pecas] of lista) {
    pecas.forEach((x, i) => {
      if (x.op > 0 && comeco[i] === null) comeco[i] = t;
      if (x.op > 0 && x.op < 1 && t > 0.62 && fim[i] === null) fim[i] = t;
    });
  }
  for (let k = 1; k < n; k++) {
    const i = p.geo.ordem.indexOf(k);
    const antes = p.geo.ordem.indexOf(k - 1);
    assert.ok(comeco[i] > comeco[antes], `a peça ${i} encheu antes da ${antes}`);
    assert.ok(fim[i] > fim[antes], `a peça ${i} esvaziou antes da ${antes}`);
  }
  for (const [t, pecas] of lista) {
    pecas.forEach((x, i) => {
      const f = p.geo.n > 1 ? p.geo.ordem[i] / (n - 1) : 0;
      const janela = (t > 0.06 + 0.3 * f && t < 0.2 + 0.3 * f) || (t > 0.64 + 0.2 * f && t < 0.76 + 0.2 * f);
      if (!janela) assert.ok(x.op === 0 || x.op === 1, `peça ${i} pela metade em ${t}: ${x.op}`);
    });
  }
  const invertida = loops.preparar(MULTI.replace('<circle cx="70" cy="80" r="56" fill="#E4572E"/>', '').replace('</g><defs>', '<circle cx="70" cy="80" r="56" fill="#E4572E"/></g><defs>'));
  const ultimaPeca = invertida.pecas.length - 1; // o círculo, agora o último no arquivo e o primeiro da esquerda
  const quandoEnche = (i) => ts(900).find((tt) => loops.estado('contorno', tt, medidas(invertida)).pecas[i].op > 0);
  assert.ok(quandoEnche(ultimaPeca) < quandoEnche(0), 'o círculo da esquerda enche antes, mesmo sendo o último no arquivo');
  const q = loops.quadro('contorno', 0.2, { svg: p });
  assert.match(q, /<svg id="agd-contorno"[^>]*>[\s\S]*data-agd-traco=""[^>]*stroke:#E4572E !important/);
  assert.match(q, /#agd-contorno \[data-agd-forma\]\{fill:none!important\}/);
  // uma peça só: enche a logo inteira de uma vez
  const um = loops.preparar(UM_SO);
  assert.equal(um.geo.n, 1);
  assert.ok(ts(90).some((t) => { const e = loops.estado('contorno', t, medidas(um)).pecas[0]; return e.op > 0 && e.op < 1; }));
});

test('eco: cópias tingidas abrem em leque (direções diferentes) e voltam; parado, nenhuma cópia; cores só da logo', () => {
  const p = loops.preparar(MULTI);
  const pico = ts(900).map((t) => [t, loops.estado('eco', t, medidas(p))]).find(([, e]) => e.copias.length === 3);
  assert.ok(pico, 'as 3 cópias abrem juntas em algum instante');
  const [t, e] = pico;
  const angulos = e.copias.map((c) => Math.round((Math.atan2(c.pose.dy, c.pose.dx) * 180) / Math.PI));
  assert.equal(new Set(angulos).size, 3, `leque: ${angulos}`);
  // atraso crescente, opacidade decrescente
  assert.deepEqual(e.copias.map((c) => c.op), [...e.copias.map((c) => c.op)].sort((a, b) => b - a));
  const q = loops.quadro('eco', t, { svg: p });
  assert.equal((q.match(/<use href="#agd-logo"/g) || []).length, 3);
  const tons = motion2.tonsDoEco(p.cor);
  assert.equal(tons[0], p.cor);
  for (const cor of tons) assert.match(q, new RegExp(`flood-color="${cor}"`));
  // diferente do rastro: a logo não anda (só recua um fio), e as cópias se espalham em x E em y
  for (const tt of ts(90)) {
    const lg = loops.estado('eco', tt, medidas(p)).logo;
    assert.ok(lg.dx === 0 && lg.dy === 0 && lg.sx >= 0.96, `a logo andou em ${tt}`);
  }
  // cada cópia, no ponto mais aberto: uma para cima, uma para a esquerda, uma para a direita
  const aberta = (k) => ts(300).map((tt) => loops.estado('eco', tt, medidas(p)).copias.find((c) => c.k === k)).filter(Boolean).reduce((a, c) => (Math.hypot(c.pose.dx, c.pose.dy) > Math.hypot(a.dx, a.dy) ? c.pose : a), { dx: 0, dy: 0 });
  const [cima, esquerda, direita] = [0, 1, 2].map(aberta);
  assert.ok(cima.dy < -40 && Math.abs(cima.dx) < 1, JSON.stringify(cima));
  assert.ok(esquerda.dx < -40 && direita.dx > 40, `${JSON.stringify(esquerda)} ${JSON.stringify(direita)}`);
  assert.deepEqual(loops.estado('eco', 0.95, medidas(p)).copias, []);
  // logo escura: as variações vão para o claro (a "mais escura" sumiria no preto)
  const escuro = motion2.tonsDoEco('#000000');
  assert.equal(escuro[0], '#000000');
  assert.ok(escuro.slice(1).every((c) => c !== '#000000'));
});

test('fatias: 8 faixas cobrem o quadro sem buraco e sem sobreposição; parado, 0 faixas; cada faixa é <use> recortado', () => {
  const p = loops.preparar(MULTI);
  const q0 = { y0: 300, hh: 400, altura: 1080 };
  const fx = motion2.faixas(q0);
  assert.equal(fx.length, 8);
  assert.equal(fx[0].y, 0);
  for (let k = 1; k < fx.length; k++) assert.equal(fx[k].y, Math.round((fx[k - 1].y + fx[k - 1].h) * 1e4) / 1e4, `buraco ou sobreposição na faixa ${k}`);
  assert.equal(Math.round(fx.reduce((s, f) => s + f.h, 0) * 1e4) / 1e4, 1080);
  for (const f of fx.slice(1, -1)) assert.ok(Math.abs(f.h - 50) < 1e-3 && f.h >= 0.05 * q0.hh);
  assert.deepEqual(loops.estado('fatias', 0.5).fatias, []);
  const pico = ts(900).find((t) => loops.estado('fatias', t).fatias.filter((x) => Math.abs(x) < 1).length === 8);
  const q = loops.quadro('fatias', pico, { svg: p });
  assert.equal((q.match(/<use href="#agd-logo" clip-path="url\(#agd-faixa-\d\)"\/>/g) || []).length, 8);
  // a logo do grupo fica invisível (só serve ao <use>)
  assert.match(q, /<g opacity="0"><svg id="agd-logo"/);
  // alterna os lados na entrada
  const entrada = loops.estado('fatias', 0.05).fatias;
  assert.ok(entrada[0] < 0 && entrada[1] > 0);
});

test('explosao: as peças saem do centro pela direção delas, cabem no quadro e voltam passando do lugar; uma peça só vira escala', () => {
  for (const svg of [MULTI, ASSINATURA, ACHATADA]) {
    const p = loops.preparar(svg);
    const ocupa = 0.56;
    const lado = 1080 * ocupa;
    const s = Math.min(lado / p.caixa.largura, lado / p.caixa.altura);
    const x0 = (1080 - p.caixa.largura * s) / 2;
    const y0 = (1080 - p.caixa.altura * s) / 2;
    let voltouDoOutroLado = false;
    for (const t of ts(300)) {
      const e = loops.estado('explosao', t, medidas(p));
      e.pecas.forEach((x, i) => {
        const b = p.pecas[i];
        const cx = x0 + (b.x + b.largura / 2 - p.caixa.x) * s + x.dx;
        const cy = y0 + (b.y + b.altura / 2 - p.caixa.y) * s + x.dy;
        const a = ((x.rot || 0) * Math.PI) / 180;
        for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          const ux = (u * b.largura * s * (x.sx || 1)) / 2;
          const vy = (v * b.altura * s * (x.sy || 1)) / 2;
          const px = cx + ux * Math.cos(a) - vy * Math.sin(a);
          const py = cy + ux * Math.sin(a) + vy * Math.cos(a);
          assert.ok(px > -1 && px < 1081 && py > -1 && py < 1081, `peça ${i} sai do quadro em ${t}: ${px.toFixed(0)},${py.toFixed(0)}`);
        }
        const [ux, uy] = p.geo.direcoes[i];
        if (t > 0.4 && t < 0.64 && x.dx * ux + x.dy * uy < -1) voltouDoOutroLado = true;
      });
    }
    if (p.geo.n > 1) assert.ok(voltouDoOutroLado, 'passa do lugar na volta');
  }
  const um = loops.preparar(UM_SO);
  const poses = ts(90).map((t) => loops.estado('explosao', t, medidas(um)).pecas[0]);
  assert.ok(poses.every((x) => x.op === 0 || (x.dx === 0 && x.dy === 0)), 'uma peça só não anda');
  assert.ok(poses.some((x) => x.sx > 1.2) && poses.some((x) => x.sx < 1), 'cresce e volta passando do tamanho');
});

test('AC 2: contorno e explosao avisam a logo achatada com o motivo certo; os outros 6 não avisam nada', () => {
  const casos = [[ACHATADA, /logo achatada/], [UM_SO, /logo achatada/], [USES, null], [ASSINATURA, /logo achatada/]];
  for (const [svg, aviso] of casos) {
    const p = loops.preparar(svg);
    for (const loop of NOVOS) {
      const r = loops.previa(loop, { svg: p });
      if (loop === 'contorno' || loop === 'explosao') {
        if (aviso) assert.match(String(r.avisoPecas), aviso, loop);
        else assert.equal(r.avisoPecas, null, loop);
      } else {
        assert.equal(r.avisoPecas, null, loop);
        assert.equal(Boolean(r.achatada), false, loop);
      }
    }
  }
  // a assinatura vira 5 peças; os 3 <use> viram 3; o caminho único, 1
  assert.equal(loops.preparar(ASSINATURA).geo.n, 5);
  assert.equal(loops.preparar(USES).geo.n, 3);
  assert.equal(loops.preparar(UM_SO).geo.n, 1);
  // e com 3 <use> as peças se mexem de verdade
  assert.ok(new Set(loops.quadros('explosao', { svg: loops.preparar(USES), fps: 10, duracao: 1 })).size > 4);
});

test('AC 3: na vazada, contorno e explosao mantêm o recorte da prancheta em todo quadro; os outros não tocam no recorte', () => {
  const v = loops.preparar(VAZADA);
  for (const loop of ['contorno', 'explosao']) {
    for (let i = 0; i < 90; i++) {
      const q = loops.quadro(loop, i / 90, { svg: v });
      if (/data-agd-peca/.test(q)) {
        assert.match(logoDoQuadro(q), /<g clip-path="url\(#clip0_9_9\)">/, `${loop} ${i}`);
        if (loop === 'contorno') assert.match(q, /<svg id="agd-contorno"[^>]*><g clip-path="url\(#clip0_9_9\)">/, `${loop} ${i}`);
      }
    }
  }
  for (const loop of NOVOS.filter((l) => l !== 'contorno' && l !== 'explosao')) {
    for (let i = 0; i < 90; i += 7) assert.ok(logoDoQuadro(loops.quadro(loop, i / 90, { svg: v })).endsWith(`>${v.miolo}</svg>`), `${loop} ${i}`);
  }
});

test('AC 4: o borrão liga nos trechos rápidos dos 5 que têm borrão e nunca no neon, pixelar e contorno', () => {
  for (const svg of [MULTI, ASSINATURA, VAZADA]) {
    const p = loops.preparar(svg);
    for (const loop of NOVOS) {
      const n = Array.from({ length: 90 }, (_x, i) => loops.amostras(loop, i, 90, { svg: p }).length);
      if (['neon', 'pixelar', 'contorno'].includes(loop)) assert.ok(n.every((x) => x === 1), loop);
      else assert.ok(Math.max(...n) >= 3, `${loop}: sem borrão (${Math.max(...n)})`);
    }
  }
});

test('AC 7: eco (3 cópias) e fatias (8 faixas) não multiplicam a logo de 1 MB; contorno tem o teto em dobro', () => {
  const grande = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"><rect width="40" height="40" fill="#e4572e"/><circle cx="70" cy="25" r="20" fill="#1f6feb"/><desc>${'a'.repeat(1024 * 1024)}</desc></svg>`;
  const p = loops.preparar(grande);
  const logo = Buffer.byteLength(loops.quadro('elastico', 0.95, { svg: p }));
  const FIXO = 16 * 1024;
  const ecoPico = ts(900).find((t) => loops.estado('eco', t, medidas(p)).copias.length === 3);
  const fatiasPico = ts(900).find((t) => loops.estado('fatias', t).fatias.filter((x) => Math.abs(x) < 1).length === 8);
  for (const [loop, t] of [['eco', ecoPico], ['fatias', fatiasPico]]) {
    const b = Buffer.byteLength(loops.quadro(loop, t, { svg: p }));
    assert.ok(b <= 1.1 * logo + FIXO, `${loop}: ${b} bytes para uma logo de ${logo}`);
  }
  assert.equal(loops.orcamentoDaPrevia('contorno'), 2 * loops.ORCAMENTO_PREVIA);
  assert.equal(loops.orcamentoDaPrevia('eco'), loops.ORCAMENTO_PREVIA);
  // a camada de contornos só é montada quando algum quadro pede
  const desc = Object.getOwnPropertyDescriptor(p, 'mioloPecasTraco');
  assert.equal(typeof desc.get, 'function');
});

const cli = (args, env = {}) => execFileSync(process.execPath, [CLI, ...args], { encoding: 'utf8', stdio: 'pipe', timeout: 110000, env: { ...process.env, HOME: CASA, ...env } });

test('AC 8: pela CLI, os 8 novos exportam (ffmpeg real, quadros de teste)', { skip: !TEM_FFMPEG && 'sem ffmpeg', timeout: 120000 }, () => {
  const dados = temp('dados');
  const svg = path.join(temp('svg'), 'multi.svg');
  fs.writeFileSync(svg, MULTI);
  const env = { DESIGN_DIR_DADOS: dados, DESIGN_QUADROS_DE_TESTE: '1' };
  cli(['logo', 'importar', svg], env);
  const pasta = temp('saidas');
  for (const loop of NOVOS) {
    const f = path.join(pasta, `${loop}.mov`);
    assert.match(cli(['logo', 'exportar', '--loop', loop, '--formato', 'prores', '--saida', f], env), /✓ .* 90 quadros/, loop);
  }
  assert.deepEqual(fs.readdirSync(CASA).filter((x) => x === 'Downloads'), []);
  // sem --loop: a mensagem de uso lista os 20
  let erro = '';
  try {
    cli(['logo', 'exportar', '--formato', 'prores'], env);
  } catch (e) {
    erro = String(e.stderr);
  }
  assert.match(erro, new RegExp(`--loop ${loops.IDS.join('\\|')} `));
});

function montarGaleria({ teto, bytesPorPrevia }) {
  const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'render', 'app.js'), 'utf8');
  let trecho = app.slice(app.indexOf('// ── ANIMAR LOGO'), app.indexOf('async function telaServicos'));
  assert.ok(trecho.includes('const TETO_DA_GALERIA = 120 * 1024 * 1024;'));
  trecho = trecho.replace('const TETO_DA_GALERIA = 120 * 1024 * 1024;', `const TETO_DA_GALERIA = ${teto};`);
  class El {
    constructor(tag) { Object.assign(this, { tag, filhos: [], dataset: {}, ouvintes: {}, classList: { toggle() {}, add() {}, remove() {} }, isConnected: false }); }
    addEventListener(t, f, o) {
      const lista = (this.ouvintes[t] = this.ouvintes[t] || []);
      const g = o && o.once ? (e) => { lista.splice(lista.indexOf(g), 1); f(e); } : f;
      lista.push(g);
    }
    dispatchEvent(e) { for (const f of [...(this.ouvintes[e.type] || [])]) f(e); }
    append(...c) { this.filhos.push(...c); }
    replaceChildren(...c) { this.filhos = c; }
    querySelectorAll() { return []; }
    remove() { this.removido = true; }
  }
  const h = (tag, props = {}, ...filhos) => {
    const el = new El(tag);
    el.props = props || {};
    if (props && props.dados) Object.assign(el.dataset, props.dados);
    el.filhos = filhos.flat(Infinity).filter((x) => x !== null && x !== undefined);
    return el;
  };
  const pedidos = [];
  const chamar = async (canal, dados) => {
    pedidos.push([canal, dados]);
    if (canal === 'logos') return { lista: [{ id: 'logo-0123456789', nome: 'marca', avisos: [] }], loops: loops.LOOPS, padrao: loops.PADRAO, formatos: videoLogo.FORMATOS };
    if (canal === 'logoQuadros') return { fps: 30, quadros: [`<svg>${'x'.repeat(bytesPorPrevia)}</svg>`], fundo: 'claro', reduzida: false, achatada: dados.loop === 'contorno', avisoPecas: 'logo achatada: exporte com camadas' };
    return null;
  };
  const observadores = [];
  class IntersectionObserver {
    constructor(cb) { Object.assign(this, { cb, vistos: [] }); observadores.push(this); }
    observe(el) { this.vistos.push(el); }
    unobserve(el) { this.vistos = this.vistos.filter((x) => x !== el); }
    mostrar(els, sim = true) { this.cb(els.filter((el) => this.vistos.includes(el)).map((target) => ({ target, isIntersecting: sim }))); }
  }
  const nomes = ['chamar', 'h', 'cabeca', 'icone', 'aviso', 'executar', 'recarregar', 'IntersectionObserver', 'Event', 'requestAnimationFrame', 'performance', 'document'];
  const telaLogo = new Function(...nomes, `${trecho}\nreturn telaLogo;`)(
    chamar, h, (t) => h('header', {}, t), () => null, () => {}, async (_b, fn) => fn(), () => {}, IntersectionObserver,
    class { constructor(type) { this.type = type; } }, () => {}, { now: () => 0 }, { addEventListener() {} },
  );
  const previas = () => pedidos.filter(([c]) => c === 'logoQuadros').map(([, d]) => d.loop);
  return { telaLogo, observadores, previas };
}
const esperar = () => new Promise((r) => setImmediate(r));

test('AC 8: a galeria com 20 — abrir não pede prévia; os 8 novos pedem a deles só ao aparecer, uma vez', async () => {
  const g = montarGaleria({ teto: 120 * 1024 * 1024, bytesPorPrevia: 10 });
  await g.telaLogo();
  assert.deepEqual(g.previas(), []);
  const obs = g.observadores[0];
  assert.equal(obs.vistos.length, 20);
  const novos = obs.vistos.slice(12);
  obs.mostrar(novos.slice(0, 3));
  await esperar();
  assert.deepEqual(g.previas(), ['elastico', 'impacto', 'neon']);
  // rolar para longe e voltar não pede de novo (a prévia está guardada, abaixo do teto)
  obs.mostrar(novos.slice(0, 3), false);
  obs.mostrar(novos.slice(0, 3));
  novos[0].dispatchEvent({ type: 'aparece' });
  await esperar();
  assert.deepEqual(g.previas(), ['elastico', 'impacto', 'neon']);
  obs.mostrar(novos.slice(3));
  await esperar();
  assert.deepEqual(g.previas(), NOVOS);
});

test('[DECISÃO 2] acima do teto, a galeria solta a prévia dos cards fora da tela — e ela volta quando o card aparece', async () => {
  // cada prévia guarda ~1000 caracteres; o teto cabe duas
  const g = montarGaleria({ teto: 2500, bytesPorPrevia: 900 });
  await g.telaLogo();
  const obs = g.observadores[0];
  const [a, b, c] = obs.vistos;
  const palco = (cartao) => cartao.filhos[0];
  obs.mostrar([a, b]);
  await esperar();
  assert.equal(palco(a).filhos.length, 1, 'a prévia de a está na tela');
  // a sai da tela; c aparece: passou do teto, a (fora da tela) é solta; b (na tela) fica
  obs.mostrar([a], false);
  obs.mostrar([c]);
  await esperar();
  assert.deepEqual(g.previas(), ['pulso', 'mascara', 'brilho']);
  assert.equal(palco(a).filhos.length, 0, 'a prévia de a foi solta');
  assert.equal(palco(b).filhos.length, 1, 'b está na tela: fica');
  assert.equal(palco(c).filhos.length, 1);
  // a volta: pede de novo
  obs.mostrar([b], false);
  obs.mostrar([a]);
  await esperar();
  assert.deepEqual(g.previas(), ['pulso', 'mascara', 'brilho', 'pulso']);
  assert.equal(palco(a).filhos.length, 1);
  assert.equal(palco(b).filhos.length, 0, 'b saiu e foi solta');
  // quem está na tela nunca é solto, mesmo sendo o mais antigo
  const g2 = montarGaleria({ teto: 2500, bytesPorPrevia: 900 });
  await g2.telaLogo();
  const o3 = g2.observadores[0];
  const [x, y, z] = o3.vistos;
  o3.mostrar([x, y]);
  await esperar();
  o3.mostrar([y], false);
  o3.mostrar([z]);
  await esperar();
  assert.equal(palco(x).filhos.length, 1, 'x está na tela: fica');
  assert.equal(palco(y).filhos.length, 0, 'y saiu: é solta');
  // o aviso de logo achatada não se repete ao recarregar
  const d = montarGaleria({ teto: 10, bytesPorPrevia: 900 });
  await d.telaLogo();
  const o2 = d.observadores[0];
  const cont = o2.vistos[16];
  for (let k = 0; k < 2; k++) {
    o2.mostrar([cont]);
    await esperar();
    o2.mostrar([cont], false);
    o2.mostrar([o2.vistos[0]]);
    await esperar();
    o2.mostrar([o2.vistos[0]], false);
  }
  const rodape = cont.filhos[1];
  assert.equal(rodape.filhos.filter((x) => x.props && x.props.class === 'dica aviso-pecas' && !x.removido).length, 0);
});

// ── Electron de verdade (DESIGN_TESTE_ELECTRON=1) ──────────────────────────────────────

function exportar(svg, loop, formato) {
  const dados = temp(`dados-${loop}`);
  const arq = path.join(temp(`svg-${loop}`), 'logo.svg');
  fs.writeFileSync(arq, svg);
  const env = { DESIGN_DIR_DADOS: dados };
  cli(['logo', 'importar', arq], env);
  const ext = videoLogo.FORMATOS[formato].ext;
  const f = path.join(temp(`saida-${loop}`), `${loop}.${ext}`);
  cli(['logo', 'exportar', '--loop', loop, '--formato', formato, '--saida', f], env);
  return f;
}
function rgba(arquivo, n, { vp9 = false } = {}) {
  const pre = vp9 ? ['-c:v', 'libvpx-vp9'] : [];
  return execFileSync(ffmpeg.NO_MAC, ['-v', 'error', ...pre, '-i', arquivo, '-vf', `select=eq(n\\,${n})`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { timeout: 60000, maxBuffer: 64 * 1024 * 1024 });
}
const ffprobe = (f) => JSON.parse(execFileSync('/opt/homebrew/bin/ffprobe', ['-v', 'error', '-count_frames', '-show_streams', '-of', 'json', f], { encoding: 'utf8' })).streams[0];

test('AC 5: neon, pixelar e contorno nos 4 formatos (Electron e ffmpeg reais)', { skip: !COM_ELECTRON && 'só com DESIGN_TESTE_ELECTRON=1', timeout: 600000 }, () => {
  for (const loop of ['neon', 'pixelar', 'contorno']) {
    const mov = exportar(MULTI, loop, 'prores');
    const s = ffprobe(mov);
    assert.deepEqual([s.codec_name, s.profile, s.codec_tag_string, s.pix_fmt, s.width, s.height, s.r_frame_rate, s.nb_read_frames], ['prores', '4444', 'ap4h', 'yuva444p12le', 1080, 1080, '30/1', '90'], loop);
    assert.equal(rgba(mov, 45)[3], 0, `${loop}: canto do MOV com alfa`);
    const mp4 = ffprobe(exportar(MULTI, loop, 'mp4'));
    assert.deepEqual([mp4.codec_name, mp4.profile, mp4.pix_fmt], ['h264', 'High', 'yuv420p'], loop);
    const webm = exportar(MULTI, loop, 'webm');
    const w = ffprobe(webm);
    assert.equal(w.codec_name, 'vp9');
    assert.equal(w.tags && (w.tags.alpha_mode || w.tags.ALPHA_MODE), '1');
    assert.equal(rgba(webm, 45, { vp9: true })[3], 0, `${loop}: canto do WebM com alfa`);
    const gif = exportar(MULTI, loop, 'gif');
    const gs = ffprobe(gif);
    assert.deepEqual([gs.width, gs.height, gs.r_frame_rate, gs.nb_read_frames], [600, 600, '15/1', '45'], loop);
    const px = rgba(gif, 25);
    for (let i = 3; i < px.length; i += 4) assert.ok(px[i] === 0 || px[i] === 255, `${loop}: GIF com alfa ${px[i]}`);
  }
});

const COR = [0xe4, 0x57, 0x2e];
function pior(px, cores) {
  let maior = 0;
  let parciais = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 24) continue;
    if (px[i + 3] < 250) parciais++;
    const d = Math.min(...cores.map((c) => Math.max(Math.abs(px[i] - c[0]), Math.abs(px[i + 1] - c[1]), Math.abs(px[i + 2] - c[2]))));
    maior = Math.max(maior, d);
  }
  return { maior, parciais };
}

test('AC 6: sem contorno escuro — halo do neon, cópias do eco e bordas do pixelar na cor da logo (ProRes decodificado)', { skip: !COM_ELECTRON && 'só com DESIGN_TESTE_ELECTRON=1', timeout: 300000 }, () => {
  const p = loops.preparar(UMA_COR);
  // neon: o quadro de maior brilho (aceso pleno, miolo com a cor de volta)
  const neon = exportar(UMA_COR, 'neon', 'prores');
  const iNeon = [...Array(90).keys()].find((i) => { const e = loops.estado('neon', i / 90, medidas(p)); return e.brilho === 1 && e.apagado === 0; });
  const rn = pior(rgba(neon, iNeon), [COR]);
  if (process.env.DESIGN_MOSTRAR_MEDIDAS) console.log('neon', iNeon, rn);
  assert.ok(rn.parciais > 2000, `o halo existe (${rn.parciais} pixels parciais)`);
  assert.ok(rn.maior <= 12, `neon: a cor se afastou ${rn.maior}/255 da cor do brilho`);
  // eco: o quadro com as 3 cópias abertas (o de maior sobreposição)
  const eco = exportar(UMA_COR, 'eco', 'prores');
  const iEco = [...Array(90).keys()].find((i) => loops.estado('eco', i / 90, medidas(p)).copias.length === 3 && loops.amostras('eco', i, 90, { svg: p }).length === 1);
  const px = rgba(eco, iEco);
  const lum = (c) => loops.luminancia(c);
  const minimo = Math.min(...motion2.tonsDoEco(p.cor).map((c) => lum(loops.rgb(c))));
  let escuros = 0;
  for (let i = 0; i < px.length; i += 4) if (px[i + 3] >= 24 && lum([px[i], px[i + 1], px[i + 2]]) < minimo / 2) escuros++;
  if (process.env.DESIGN_MOSTRAR_MEDIDAS) console.log('eco', iEco, escuros);
  assert.equal(escuros, 0, `eco: ${escuros} pixels escuros na borda das cópias`);
  // pixelar: o bloco máximo
  const pix = exportar(UMA_COR, 'pixelar', 'prores');
  const iPix = [...Array(90).keys()].find((i) => loops.estado('pixelar', i / 90).bloco === motion2.BLOCO_MAXIMO);
  const rp = pior(rgba(pix, iPix), [COR]);
  if (process.env.DESIGN_MOSTRAR_MEDIDAS) console.log('pixelar', iPix, rp);
  assert.ok(rp.maior <= 12, `pixelar: a borda do bloco se afastou ${rp.maior}/255 da cor da logo`);
});

test('AC 3: pixel a pixel na vazada — contorno e explosao não saltam no alfa quando a logo assenta', { skip: !COM_ELECTRON && 'só com DESIGN_TESTE_ELECTRON=1', timeout: 300000 }, () => {
  const p = loops.preparar(VAZADA);
  for (const loop of ['contorno', 'explosao']) {
    const f = exportar(VAZADA, loop, 'prores');
    const parado = (i) => loops.estado(loop, i / 90, medidas(p)).pecas.every((x) => x.op === 1 && x.dx === 0 && x.dy === 0 && x.sx === 1 && x.rot === 0);
    const assenta = [...Array(90).keys()].find((i) => i > 5 && parado(i) && !parado(i - 1));
    const alfa = (n) => execFileSync(ffmpeg.NO_MAC, ['-v', 'error', '-i', f, '-vf', `select=eq(n\\,${n}),alphaextract`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 64 << 20 });
    const media = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;
    const salto = media(alfa(assenta - 1), alfa(assenta));
    if (process.env.DESIGN_MOSTRAR_MEDIDAS) console.log(loop, 'salto', salto.toFixed(3), assenta);
    assert.ok(salto < 2, `${loop}: salto de ${salto.toFixed(2)} no alfa ao assentar (quadro ${assenta})`);
  }
});
