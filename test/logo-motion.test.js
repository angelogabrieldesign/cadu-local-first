'use strict';

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const curvas = require('../src/core/curvas');
const loops = require('../src/core/loops');
const motion = require('../src/core/loops-motion');
const pecas = require('../src/core/pecas');
const videoLogo = require('../src/core/video-logo');
const ffmpeg = require('../src/core/ffmpeg');
const png = require('../src/core/png-simples');

const CLI = path.join(__dirname, '..', 'src', 'cli', 'index.js');
const criadas = [];
const temp = (n) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), `design-9-3-${n}-`));
  criadas.push(d);
  return d;
};
after(() => { for (const d of criadas) fs.rmSync(d, { recursive: true, force: true }); });
const CASA = temp('casa');
const TEM_FFMPEG = fs.existsSync(ffmpeg.NO_MAC) && fs.existsSync('/opt/homebrew/bin/ffprobe');
const COM_ELECTRON = process.env.DESIGN_TESTE_ELECTRON === '1';

const NOVOS = ['quicar', 'moeda', 'glitch', 'flutuar', 'sequencia', 'monta', 'revela', 'rastro'];

/** Uma logo de várias peças no jeito do Figma: tudo dentro do recorte da prancheta. */
const MULTI = '<svg width="400" height="160" viewBox="0 0 400 160" fill="none" xmlns="http://www.w3.org/2000/svg"><g clip-path="url(#clip0_1_2)">'
  + '<circle cx="70" cy="80" r="56" fill="#E4572E"/><path d="M70 44 L102 104 L38 104 Z" fill="#2E282A"/>'
  + '<rect x="150" y="40" width="26" height="80" fill="#1F6FEB"/><rect x="186" y="60" width="26" height="60" fill="#1F6FEB"/>'
  + '<path d="M262 120 L290 40 L318 120 Z" fill="#F2C230"/></g>'
  + '<defs><clipPath id="clip0_1_2"><rect width="400" height="160" fill="white"/></clipPath></defs></svg>';
/** Achatada: um caminho só, com três subcaminhos — um quadrado COM BURACO e outro quadrado. */
const ACHATADA = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 20"><path d="M0 0h10v10h-10z M3 3v4h4v-4z m20 0h8v8h-8z" fill="#123456"/></svg>';
/** Achatada de verdade: um subcaminho só (não tem como dividir). */
const UM_SO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M1 1h8v8h-8z" fill="#123456"/></svg>';
const ASSINATURA = fs.readFileSync(path.join(__dirname, 'apoio', 'assinatura.svg'), 'utf8');

/** A logo como entra no quadro: `<svg id="agd-logo" ...>miolo</svg>`. */
const logoDoQuadro = (q) => /<svg id="agd-logo"[\s\S]*?<\/svg>(?=<\/g>)/.exec(q)[0];

// ── as curvas ──────────────────────────────────────────────────────────────────────────

test('curvas: 0 e 1 EXATOS nas pontas (é o que fecha o loop e deixa o parado idêntico)', () => {
  for (const [nome, f] of Object.entries(curvas.CURVAS)) {
    assert.equal(f(0), 0, `${nome}(0)`);
    assert.equal(f(1), 1, `${nome}(1)`);
    // e sem degrau chegando no fim (a mola "crua" pararia 0,25% longe do 1)
    assert.ok(Math.abs(f(1 - 1e-6) - 1) < 1e-4, `${nome} salta no fim: ${f(1 - 1e-6)}`);
    // fora de [0,1], trava nas pontas
    assert.equal(f(-0.3), 0, `${nome}(-0.3)`);
    assert.equal(f(1.7), 1, `${nome}(1.7)`);
  }
});

test('curvas: overshoot, antecipação e mola onde devem existir — e só onde devem', () => {
  const amostra = (f) => Array.from({ length: 201 }, (_x, i) => f(i / 200));
  const max = (f) => Math.max(...amostra(f));
  const min = (f) => Math.min(...amostra(f));
  // passa do ponto (~10% com a força padrão)
  assert.ok(max(curvas.saiVolta) > 1.08 && max(curvas.saiVolta) < 1.12, String(max(curvas.saiVolta)));
  assert.ok(max((p) => curvas.saiVolta(p, 3)) > max(curvas.saiVolta), 'mais força, mais passa');
  // antecipa: vai para trás antes de ir
  assert.ok(min(curvas.entraVolta) < -0.08, String(min(curvas.entraVolta)));
  assert.ok(min(curvas.entraSaiVolta) < -0.05 && max(curvas.entraSaiVolta) > 1.05);
  // a mola passa, volta e passa de novo (cruza o 1 pelo menos duas vezes)
  const m = amostra(curvas.mola);
  let cruzou = 0;
  for (let i = 1; i < m.length; i++) if ((m[i - 1] - 1) * (m[i] - 1) < 0) cruzou++;
  assert.ok(cruzou >= 2, `a mola cruzou o 1 ${cruzou} vezes`);
  // as sem overshoot ficam em [0,1] e só sobem
  for (const f of [curvas.suave, curvas.seno, curvas.entra, curvas.sai, curvas.saiExpo]) {
    const a = amostra(f);
    assert.ok(a.every((v, i) => v >= 0 && v <= 1 && (i === 0 || v >= a[i - 1] - 1e-12)));
  }
});

test('sorteio: a mesma semente dá a mesma sequência (o glitch é determinístico)', () => {
  const a = curvas.sorteio(42);
  const b = curvas.sorteio(42);
  const c = curvas.sorteio(43);
  const sa = [a(), a(), a()];
  assert.deepEqual(sa, [b(), b(), b()]);
  assert.notDeepEqual(sa, [c(), c(), c()]);
  assert.ok(sa.every((v) => v >= 0 && v < 1));
});

// ── os 8 loops ─────────────────────────────────────────────────────────────────────────

test('AC 1: 20 loops — os 4 da 9.1 na frente, os 8 da 9.3 e os 8 da 9.5, com nome e resumo em português', () => {
  assert.equal(loops.LOOPS.length, 20);
  assert.deepEqual(loops.IDS.slice(0, 12), ['pulso', 'mascara', 'brilho', 'traco', ...NOVOS]);
  for (const l of loops.LOOPS) {
    assert.ok(l.nome && l.resumo, l.id);
    assert.ok(l.ocupa > 0.4 && l.ocupa <= 0.72, l.id);
  }
  assert.deepEqual(loops.LOOPS.filter((l) => l.porPeca).map((l) => l.id), ['sequencia', 'monta', 'contorno', 'explosao']);
});

test('AC 1/8: loop sem emenda — t=0 e t=1 dão o mesmo estado e o mesmo quadro, nos 8, com várias logos', () => {
  for (const svg of [MULTI, ACHATADA, UM_SO, ASSINATURA]) {
    const p = loops.preparar(svg);
    const med = { largura: 1080, altura: 1080, geo: p.geo };
    for (const loop of NOVOS) {
      assert.deepEqual(loops.estado(loop, 1, med), loops.estado(loop, 0, med), loop);
      assert.equal(loops.quadro(loop, 1, { svg: p }), loops.quadro(loop, 0, { svg: p }), loop);
      // a volta se mexe (não é uma foto parada)
      const q = loops.quadros(loop, { svg: p, fps: 20, duracao: 1 });
      assert.ok(new Set(q).size > 4, `${loop}: quase não se mexe`);
      for (const x of q.filter((_z, i) => i % 5 === 0)) assert.doesNotMatch(x, /NaN|Infinity|undefined/, loop);
    }
  }
});

test('AC 1/8: determinístico — o mesmo t dá o mesmo quadro, também no glitch e com a logo preparada de novo', () => {
  for (const loop of NOVOS) {
    for (const t of [0.13, 0.5, 0.77]) assert.equal(loops.quadro(loop, t, { svg: MULTI }), loops.quadro(loop, t, { svg: loops.preparar(MULTI) }), `${loop} ${t}`);
  }
  // o glitch mexe de verdade dentro da rajada (e sorteia diferente em passos diferentes)
  const a = loops.estado('glitch', 0.15);
  const b = loops.estado('glitch', 0.19);
  assert.ok(a.fatias.length >= 1 && a.separa > 0);
  assert.notDeepEqual(a, b);
  assert.match(loops.quadro('glitch', 0.15, { svg: MULTI }), /id="agd-vermelho"[\s\S]*id="agd-ciano"[\s\S]*clip-path="url\(#agd-fatia-0\)"/);
});

// Um instante parado de cada loop que tem trecho parado (o flutuar nunca para: é marca d'água).
const PARADOS = { quicar: 0.74, moeda: 0.9, glitch: 0.3, sequencia: 0.6, monta: 0.55, revela: 0.6 };

test('AC 3/8: no trecho parado, o quadro é a logo ORIGINAL — sem pose, sem máscara, sem estilo, sem borrão', () => {
  for (const svg of [MULTI, ASSINATURA]) {
    const p = loops.preparar(svg);
    for (const [loop, t] of Object.entries(PARADOS)) {
      const q = loops.quadro(loop, t, { svg: p });
      assert.doesNotMatch(q.replace(logoDoQuadro(q), ''), /<style>|<defs>|transform=|mask=|filter=|opacity=|<use|<ellipse|<circle/, `${loop} em ${t}`);
      assert.doesNotMatch(q, /data-agd-peca/, `${loop} em ${t}`);
      assert.match(q, /<g><svg id="agd-logo"/, loop);
      // a logo é a mesma do SVG limpo, sem nada embrulhado
      assert.ok(logoDoQuadro(q).endsWith(`>${p.miolo}</svg>`), loop);
      // e o quadro parado sai com UMA amostra só (sem motion blur)
      assert.deepEqual(loops.amostras(loop, Math.round(t * 90), 90, { svg: p }), [Math.round(t * 90) / 90], loop);
    }
  }
});

test('AC 1: cada loop mexe no que diz mexer', () => {
  const p = loops.preparar(MULTI);
  const med = { largura: 1080, altura: 1080, geo: p.geo };
  // quicar: no alto em t=0, esmagado (mais largo que alto) no chão logo depois da queda
  assert.ok(loops.estado('quicar', 0).logo.dy < -150);
  const esmaga = loops.estado('quicar', 0.255).logo;
  assert.ok(esmaga.sy < 0.85 && esmaga.sx > 1.1 && esmaga.dy === 0, JSON.stringify(esmaga));
  // esmaga contra o CHÃO: a escala é presa na base da logo (y0 + altura = 419,04 + 241,92), não no centro
  assert.match(loops.quadro('quicar', 0.255, { svg: p }), /<g transform="translate\(540 660\.96\) scale\([^)]*\) translate\(-540 -660\.96\)">/);
  // antecipação: agacha antes de pular
  assert.ok(loops.estado('quicar', 0.84).logo.sy < 0.9);
  // moeda: de costas, espelhada e mais escura; de perfil, clarão
  const giro = [...Array(200).keys()].map((i) => loops.estado('moeda', i / 200).logo);
  assert.ok(giro.some((e) => e.sx < -0.9 && e.luz < -0.3), 'verso espelhado e escuro');
  assert.ok(giro.some((e) => Math.abs(e.sx) < 0.3 && e.luz > 0.4), 'clarão de perfil');
  assert.ok(giro.some((e) => e.sx > 0 && e.sx < 1 && e.sky < 0), 'antecipação: volta um pouco antes de girar');
  const costas = [...Array(200).keys()].map((i) => i / 200).find((t) => loops.estado('moeda', t).logo.sx < -0.9);
  assert.match(loops.quadro('moeda', costas, { svg: p }), /<filter id="agd-luz"[^>]*><feColorMatrix type="matrix" values="0\.\d+ 0 0 0 0 [^"]*"\/><\/filter>[\s\S]*<g transform="[^"]*scale\(-0\.9\d*[^"]*" filter="url\(#agd-luz\)">/);
  // flutuar: sobe e desce e a sombra respira
  const f = [0, 0.25, 0.5, 0.75].map((t) => loops.estado('flutuar', t));
  assert.ok(f[1].logo.dy < f[3].logo.dy && f[1].sombra.escala < f[3].sombra.escala && f[1].sombra.op < f[3].sombra.op);
  assert.match(loops.quadro('flutuar', 0.25, { svg: p }), /<ellipse [^>]*fill="url\(#agd-sombra\)"/);
  // sequência: da esquerda para a direita, cada peça passa do tamanho (overshoot)
  const ordem = p.geo.ordem;
  assert.deepEqual(ordem, [0, 1, 2, 3, 4]); // círculo (borda esquerda 14) antes do triângulo de dentro (38)
  const escalas = [...Array(90).keys()].map((i) => loops.estado('sequencia', i / 90, med).pecas[4]).filter((x) => x.op > 0).map((x) => x.sx);
  assert.ok(Math.max(...escalas) > 1.1, 'a última peça passa do tamanho');
  const t02 = loops.estado('sequencia', 0.1, med).pecas;
  assert.ok(t02[0].op > 0 && t02[4].op === 0, 'a da esquerda entra antes da da direita');
  const longe = loops.estado('monta', 0.02, med).pecas[0];
  assert.ok(longe.op > 0 && longe.dx < -300, JSON.stringify(longe)); // o círculo fica à esquerda: vem da esquerda
  assert.ok(Math.abs(longe.rot) > 20, 'chega girando');
  assert.match(loops.quadro('monta', 0.02, { svg: p }), /\[data-agd-peca="0"\]\{transform:translate\([^)]*px,[^)]*px\) rotate\(-?\d/);
  assert.ok(loops.estado('monta', 0.02, med).pecas[4].op === 0);
  // revela: ponto, anel e círculo na cor principal da logo
  assert.equal(p.cor, '#1f6feb');
  assert.match(loops.quadro('revela', 0.15, { svg: p }), /<mask id="agd-circulo"[\s\S]*stroke="#1f6feb"/);
  // rastro: ecos atrás na arrancada, nenhum eco com a logo parada no centro
  assert.ok(loops.estado('rastro', 0.22).ecos.length >= 2);
  assert.equal(loops.estado('rastro', 0.06 + 0.14).ecos.length > 0, true);
  assert.deepEqual(loops.estado('rastro', 0.99).ecos.filter((e) => e.dx === 0), []);
});

test('rastro: parado, o eco que caiu embaixo da logo não entra (senão engrossaria a borda)', () => {
  // em t=0.43 a logo está parada na direita há 0,09 da volta: o 1º e o 2º eco já chegaram
  const e = loops.estado('rastro', 0.43);
  assert.ok(e.ecos.every((x) => x.dx !== e.logo.dx || x.skx !== e.logo.skx));
  assert.ok(e.ecos.length < motion.ECOS.length);
});

// ── motion blur ────────────────────────────────────────────────────────────────────────

test('AC 3: motion blur liga no trecho rápido, com amostras ímpares em volta do instante, e nunca no glitch nem no flutuar', () => {
  const p = loops.preparar(MULTI);
  const n = 90;
  const conta = (loop) => [...Array(n).keys()].map((i) => loops.amostras(loop, i, n, { svg: p }));
  for (const loop of ['quicar', 'moeda', 'sequencia', 'monta', 'revela', 'rastro', 'mascara']) {
    const a = conta(loop);
    const borrados = a.filter((x) => x.length > 1);
    assert.ok(borrados.length >= 3, `${loop}: ${borrados.length} quadros com borrão`);
    assert.ok(borrados.length < n, `${loop}: tem trecho sem borrão`);
    for (const [i, x] of a.entries()) {
      assert.ok(x.length % 2 === 1 && x.length <= loops.MAXIMO_DE_AMOSTRAS, `${loop} ${i}: ${x.length}`);
      assert.equal(x[(x.length - 1) / 2], i / n, `${loop} ${i}: o do meio é o próprio quadro`);
    }
  }
  for (const loop of ['glitch', 'flutuar', 'pulso', 'brilho', 'traco']) assert.ok(conta(loop).every((x) => x.length === 1), loop);
  // mais rápido, mais amostras: o monta na chegada pede mais que o limite mínimo
  assert.ok(Math.max(...conta('monta').map((x) => x.length)) >= 9);
  // os instantes dão a volta: o quadro 0 do rastro (em movimento) pega amostras do fim do loop
  const r0 = loops.amostras('rastro', 0, n, { svg: p });
  if (r0.length > 1) assert.ok(r0[0] > 0.99, String(r0));
  assert.deepEqual(loops.amostras('monta', 30, n, { svg: p, semBorrao: true }), [30 / n]);
});

test('AC 3: a média das amostras pesa pelo alfa — sem halo escuro na borda, e igual quando nada se mexe', () => {
  const soma = new Float64Array(8);
  // pixel 1: coberto nas duas amostras; pixel 2: coberto numa, transparente (preto zerado) na outra
  videoLogo.somarAmostra(soma, Uint8ClampedArray.from([228, 87, 46, 255, 228, 87, 46, 255]));
  videoLogo.somarAmostra(soma, Uint8ClampedArray.from([228, 87, 46, 255, 0, 0, 0, 0]));
  const saida = videoLogo.mediaDasAmostras(soma, 2, new Uint8ClampedArray(8));
  assert.deepEqual([...saida.slice(0, 4)], [228, 87, 46, 255], 'coberto nas duas: o mesmo pixel');
  // a média crua daria (114, 44, 23) — laranja escurecido: é o halo que o Premiere mostraria
  assert.deepEqual([...saida.slice(4)], [228, 87, 46, 128], 'meio coberto: a MESMA cor, com metade do alfa');
  // alfa parcial nas duas: vermelho opaco + azul a 20% → a cor pesa pelo alfa (o azul fraco pesa pouco)
  const mista = new Float64Array(4);
  videoLogo.somarAmostra(mista, Uint8ClampedArray.from([0, 0, 255, 255]));
  videoLogo.somarAmostra(mista, Uint8ClampedArray.from([255, 0, 0, 51]));
  assert.deepEqual([...videoLogo.mediaDasAmostras(mista, 2, new Uint8ClampedArray(4))], [43, 0, 213, 153]);
  const vazio = videoLogo.mediaDasAmostras(new Float64Array(4), 5, new Uint8ClampedArray(4));
  assert.deepEqual([...vazio], [0, 0, 0, 0]);
  // a função vai como texto para a janela: o texto tem que ser a mesma função
  assert.ok(videoLogo.DESENHAR_MEDIA_NA_JANELA.includes(videoLogo.mediaDasAmostras.toString()));
  assert.ok(videoLogo.DESENHAR_MEDIA_NA_JANELA.includes(videoLogo.somarAmostra.toString()));
});

test('AC 3: a exportação manda para quem desenha a logo e os instantes dos quadros borrados — e quem desenha faz a média deles', async () => {
  const pastaTemp = temp('tmp');
  const saida = path.join(temp('saida'), 'x.mov');
  let visto = null;
  const r = await videoLogo.exportar({
    svg: MULTI,
    loop: 'monta',
    formato: 'prores',
    saida,
    pastaTemp,
    ffmpegOpcoes: { env: { DESIGN_FFMPEG: process.execPath } },
    opcoes: { fps: 10, duracao: 1, largura: 200, altura: 200 },
    rasterizar: async ({ pasta, total }) => {
      visto = { arquivos: fs.readdirSync(pasta), borrao: videoLogo.lerBorrao(pasta) };
      for (let i = 0; i < total; i++) fs.writeFileSync(path.join(pasta, videoLogo.nomeDoQuadro(i, 'png')), png.quadradoTransparente(8, 8, 0));
    },
    executar: async (_b, args) => fs.writeFileSync(args[args.length - 1], 'video'),
  });
  assert.ok(visto.arquivos.includes(videoLogo.ARQUIVO_BORRAO) && visto.arquivos.includes(videoLogo.ARQUIVO_LOGO));
  // nenhum sub-quadro vai para o disco: só os quadros e os instantes
  assert.equal(visto.arquivos.filter((a) => a.endsWith('.svg')).length, 10 + 1);
  const quadrosBorrados = Object.keys(visto.borrao.quadros).map(Number);
  assert.ok(quadrosBorrados.length >= 2 && r.borrados === quadrosBorrados.length);
  assert.equal(visto.borrao.loop, 'monta');
  let semBorrao = null;
  await videoLogo.exportar({
    svg: MULTI, loop: 'glitch', formato: 'prores', saida: path.join(temp('saida'), 'g.mov'), pastaTemp, ffmpegOpcoes: { env: { DESIGN_FFMPEG: process.execPath } }, opcoes: { fps: 10, duracao: 1, largura: 200, altura: 200 },
    rasterizar: async ({ pasta, total }) => {
      semBorrao = fs.readdirSync(pasta);
      for (let i = 0; i < total; i++) fs.writeFileSync(path.join(pasta, videoLogo.nomeDoQuadro(i, 'png')), png.quadradoTransparente(8, 8, 0));
    },
    executar: async (_b, args) => fs.writeFileSync(args[args.length - 1], 'video'),
  });
  assert.ok(!semBorrao.includes(videoLogo.ARQUIVO_BORRAO));
  assert.deepEqual(fs.readdirSync(pastaTemp), []);
});

test('AC 3: no desenho, o quadro borrado vai pela média das amostras; o parado, pelo desenho simples', async () => {
  const pasta = temp('quadros');
  const p = loops.preparar(MULTI);
  const opcoes = { svg: p, largura: 200, altura: 200 };
  const ts = loops.amostras('monta', 1, 10, opcoes);
  assert.ok(ts.length > 1);
  for (let i = 0; i < 2; i++) fs.writeFileSync(path.join(pasta, videoLogo.nomeDoQuadro(i, 'svg')), loops.quadro('monta', i / 10, opcoes));
  fs.writeFileSync(path.join(pasta, videoLogo.ARQUIVO_LOGO), MULTI);
  fs.writeFileSync(path.join(pasta, videoLogo.ARQUIVO_BORRAO), JSON.stringify({ loop: 'monta', largura: 200, altura: 200, quadros: { 1: ts } }));
  const pedidos = [];
  const janela = () => ({
    isDestroyed: () => false,
    destroy() {},
    loadURL: async () => {},
    webContents: {
      setWindowOpenHandler() {},
      on() {},
      session: { webRequest: { onBeforeRequest() {} } },
      executeJavaScript: async (codigo) => {
        pedidos.push(codigo);
        return { png: Buffer.from('png').toString('base64') };
      },
    },
  });
  await videoLogo.rasterizarNoChromium({ pasta, total: 2, largura: 200, altura: 200, criarJanela: janela });
  assert.ok(pedidos[0].startsWith(`(${videoLogo.DESENHAR_NA_JANELA})`), 'quadro 0: parado, desenho simples');
  assert.ok(pedidos[1].startsWith(`(${videoLogo.DESENHAR_MEDIA_NA_JANELA})`), 'quadro 1: borrado, média');
  // e as amostras mandadas são os quadros do motor nesses instantes
  const lista = JSON.parse(pedidos[1].slice(`(${videoLogo.DESENHAR_MEDIA_NA_JANELA})(`.length, pedidos[1].lastIndexOf(', 200, 200)')));
  assert.deepEqual(lista, ts.map((t) => loops.quadro('monta', t, opcoes)));
});

// ── as peças ───────────────────────────────────────────────────────────────────────────

test('AC 2: cada forma que desenha vai para o seu grupo; o molde não; o recorte da prancheta do Figma sai', () => {
  const p = loops.preparar(MULTI);
  assert.equal(p.pecas.length, 5);
  assert.equal((p.mioloPecas.match(/<g data-agd-peca="\d+">/g) || []).length, 5);
  // o retângulo do clipPath é molde: fica sem grupo
  assert.match(p.mioloPecas, /<clipPath id="clip0_1_2"><rect width="400" height="160" fill="white"\/><\/clipPath>/);
  assert.doesNotMatch(p.mioloPecas, /<g clip-path=/);
  assert.match(p.miolo, /<g clip-path="url\(#clip0_1_2\)">/, 'na logo original ele continua');
  // recorte que corta de verdade (menor que a arte) fica
  const cortado = MULTI.replace('<rect width="400" height="160" fill="white"/>', '<rect width="200" height="160" fill="white"/>');
  assert.match(loops.preparar(cortado).mioloPecas, /<g clip-path="url\(#clip0_1_2\)">/);
  // as caixas aproximadas
  assert.deepEqual(p.pecas[0], { x: 14, y: 24, largura: 112, altura: 112 });
  assert.deepEqual(p.pecas[4], { x: 262, y: 40, largura: 56, altura: 80 });
});

test('AC 2: logo achatada — o caminho se divide nos subcaminhos, sem separar o buraco do contorno', () => {
  const partes = pecas.dividirCaminho('M0 0h10v10h-10z M3 3v4h4v-4z m20 0h8v8h-8z');
  assert.equal(partes.length, 2, 'o quadrado com buraco é UMA peça; o outro quadrado, outra');
  assert.equal(partes[0].d, 'M0 0h10v10h-10z M3 3v4h4v-4z');
  assert.equal(partes[1].d, 'M23 3h8v8h-8z');
  // pares soltos depois do "m" continuam relativos (são "l")
  assert.equal(pecas.dividirCaminho('M0 0h1v1z m5 5 1 0 0 1z')[1].d, 'M5 5l 1 0 0 1z');
  // dois quadrados que se sobrepõem sem um estar dentro do outro: no nonzero, a união é a mesma
  // separados; no evenodd a sobreposição fura — então lá, encostou, fica junto
  assert.equal(pecas.dividirCaminho('M0 0h10v10h-10z M8 8h10v10h-10z').length, 2);
  assert.equal(pecas.dividirCaminho('M0 0h10v10h-10z M8 8h10v10h-10z', { parImpar: true }), null);
  // um subcaminho só: não divide
  assert.equal(pecas.dividirCaminho('M1 1h8v8h-8z'), null);
  const p = loops.preparar(ACHATADA);
  assert.ok(p.achatada && p.dividida);
  assert.equal(p.pecas.length, 2);
  assert.equal((p.mioloPecas.match(/<path /g) || []).length, 2);
  const a = loops.preparar(ASSINATURA);
  assert.ok(a.achatada && a.dividida && a.pecas.length >= 3, String(a.pecas.length));
});

test('AC 2: o caminho que não dá para ler vira peça sem caixa — o loop continua, pela ordem do arquivo', () => {
  assert.equal(pecas.caixaDaForma('path', { d: 'M0 0 L 1 x' }), null);
  assert.throws(() => pecas.lerCaminho('X0 0'), /comando desconhecido/);
  assert.deepEqual(pecas.caixaDaForma('path', { d: 'M0 0a5 5 0 0010 0' }), { x: 0, y: 0, largura: 10, altura: 5 });
  const geo = motion.geometria([null, { x: 0, y: 0, largura: 1, altura: 1 }], { x: 0, y: 0, largura: 2, altura: 2 });
  assert.deepEqual(geo.ordem, [0, 1]);
  assert.equal(geo.direcoes.length, 2);
});

test('AC 2/4: a prévia dos loops por peça avisa a logo achatada; os outros e a logo em camadas, não', () => {
  const um = loops.previa('sequencia', { svg: UM_SO });
  assert.equal(um.achatada, true);
  assert.equal(um.porPeca, true);
  assert.equal(loops.previa('monta', { svg: ASSINATURA }).achatada, true, 'dividida ainda avisa: é uma divisão aproximada');
  assert.equal(loops.previa('pulso', { svg: UM_SO }).achatada, false);
  assert.equal(loops.previa('sequencia', { svg: MULTI }).achatada, false);
  // com uma peça só, os loops por peça tratam a logo inteira como a peça
  const q = loops.quadro('sequencia', 0.1, { svg: UM_SO });
  assert.match(q, /\[data-agd-peca="0"\]\{transform:/);
});

test('AC 4: o teto por loop continua 4 MB (9.5: com 20 cards, 80 MB no pior caso — [DECISÃO 2] dele)', () => {
  assert.equal(loops.ORCAMENTO_PREVIA, 4 * 1024 * 1024);
  assert.equal(loops.ORCAMENTO_PREVIA * loops.LOOPS.length, 80 * 1024 * 1024);
  const pesada = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1"/><desc>${'a'.repeat(400 * 1024)}</desc></svg>`;
  const p = loops.previa('monta', { svg: pesada });
  assert.ok(p.reduzida);
  const bytes = p.quadros.reduce((n, x) => n + Buffer.byteLength(x), 0);
  assert.ok(bytes <= loops.ORCAMENTO_PREVIA * 1.1, String(bytes));
});

// ── CLI e formatos ─────────────────────────────────────────────────────────────────────

const cli = (args, env = {}) => execFileSync(process.execPath, [CLI, ...args], { encoding: 'utf8', stdio: 'pipe', timeout: 110000, env: { ...process.env, HOME: CASA, ...env } });

test('AC 5: logo loops lista os 20 com o que cada um faz; logo exportar recusa loop que não existe dizendo os 20', () => {
  const saida = cli(['logo', 'loops']);
  assert.match(saida, /20 loops/);
  for (const l of loops.LOOPS) assert.match(saida, new RegExp(`${l.id}\\s+${l.nome} — `));
  assert.equal((saida.match(/·  peça por peça/g) || []).length, 4);
  let erro = '';
  try {
    cli(['logo', 'exportar', '--loop', 'girar', '--formato', 'prores'], { DESIGN_DIR_DADOS: temp('d') });
  } catch (e) {
    erro = String(e.stderr);
  }
  assert.match(erro, /loop desconhecido: "girar" — use pulso, mascara, brilho, traco, quicar, moeda, glitch, flutuar, sequencia, monta, revela, rastro, elastico, impacto, neon, pixelar, contorno, eco, fatias, explosao/);
});

test('AC 5/6: pela CLI, os 8 novos exportam (ffmpeg real, quadros de teste)', { skip: !TEM_FFMPEG && 'sem ffmpeg', timeout: 120000 }, () => {
  const dados = temp('dados');
  const svg = path.join(temp('svg'), 'multi.svg');
  fs.writeFileSync(svg, MULTI);
  const env = { DESIGN_DIR_DADOS: dados, DESIGN_QUADROS_DE_TESTE: '1' };
  cli(['logo', 'importar', svg], env);
  const pasta = temp('saidas');
  for (const loop of NOVOS) {
    const f = path.join(pasta, `${loop}.mov`);
    assert.match(cli(['logo', 'exportar', '--loop', loop, '--formato', 'prores', '--saida', f], env), /✓ .* 90 quadros/, loop);
    assert.ok(fs.statSync(f).size > 1000, loop);
  }
  assert.deepEqual(fs.readdirSync(path.join(CASA)).filter((x) => x === 'Downloads'), []);
});

// ── Electron de verdade (DESIGN_TESTE_ELECTRON=1) ──────────────────────────────────────

function quadroRgba(arquivo, n, largura) {
  const raw = execFileSync(ffmpeg.NO_MAC, ['-v', 'error', '-i', arquivo, '-vf', `select=eq(n\\,${n})`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { timeout: 60000, maxBuffer: 64 * 1024 * 1024 });
  return (x, y) => [...raw.slice((y * largura + x) * 4, (y * largura + x) * 4 + 4)];
}

test('AC 3/6: ProRes de verdade com motion blur — a borda borrada tem a cor da logo, sem halo escuro no alfa', { skip: !COM_ELECTRON && 'só com DESIGN_TESTE_ELECTRON=1', timeout: 120000 }, () => {
  // logo de UMA cor: todo pixel com alfa tem que ter essa cor; halo seria cor mais escura na borda
  const uma = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><rect x="10" y="10" width="80" height="80" fill="#e4572e"/><circle cx="150" cy="50" r="38" fill="#e4572e"/></svg>';
  const dados = temp('dados-e');
  const svg = path.join(temp('svg-e'), 'uma.svg');
  fs.writeFileSync(svg, uma);
  const env = { DESIGN_DIR_DADOS: dados };
  cli(['logo', 'importar', svg], env);
  const f = path.join(temp('saida-e'), 'monta.mov');
  cli(['logo', 'exportar', '--loop', 'monta', '--formato', 'prores', '--saida', f], env);
  const p = loops.preparar(uma);
  // um quadro da chegada com as peças já visíveis e ainda rápidas (o de mais amostras entre 12 e 40)
  const borrado = [...Array(29).keys()].map((k) => k + 12).sort((a, b) => loops.amostras('monta', b, 90, { svg: p }).length - loops.amostras('monta', a, 90, { svg: p }).length)[0];
  const px = quadroRgba(f, borrado, 1080);
  let parciais = 0;
  let pior = 0;
  for (let y = 0; y < 1080; y += 3) {
    for (let x = 0; x < 1080; x += 3) {
      const [r, g, b, a] = px(x, y);
      if (a < 24) continue;
      if (a < 250) parciais++;
      pior = Math.max(pior, Math.abs(r - 0xe4), Math.abs(g - 0x57), Math.abs(b - 0x2e));
    }
  }
  assert.ok(parciais > 200, `o quadro ${borrado} tem borrão (${parciais} pixels parcialmente transparentes)`);
  assert.ok(pior <= 6, `a cor na borda se afastou ${pior} da cor da logo (halo)`);
});

const VAZADA = '<svg width="200" height="100" viewBox="0 0 200 100" fill="none" xmlns="http://www.w3.org/2000/svg"><g clip-path="url(#clip0_9_9)">'
  + '<rect x="10" y="20" width="60" height="60" fill="#1F6FEB"/><circle cx="170" cy="50" r="45" fill="#F2C230"/>'
  + '<rect x="230" y="20" width="40" height="60" fill="#E4572E"/></g>'
  + '<defs><clipPath id="clip0_9_9"><rect width="200" height="100" fill="white"/></clipPath></defs></svg>';

test('QA M-1: o recorte da prancheta só sai se todas as peças cabem nele — na vazada ele fica', () => {
  const v = loops.preparar(VAZADA);
  assert.match(v.mioloPecas, /<g clip-path="url\(#clip0_9_9\)">/, 'a vazada mantém o recorte');
  // em TODO quadro em movimento a logo das peças continua recortada como a parada
  for (const loop of ['sequencia', 'monta']) {
    for (let i = 0; i < 90; i++) {
      const q = loops.quadro(loop, i / 90, { svg: v });
      if (/data-agd-peca/.test(q)) assert.match(q, /<g clip-path="url\(#clip0_9_9\)">/, `${loop} ${i}`);
    }
  }
  // a que cabe continua sem o recorte (a peça que chega de fora aparece inteira)
  assert.doesNotMatch(loops.preparar(MULTI).mioloPecas, /<g clip-path=/);
  // transform que não se sabe calcular: na dúvida, o recorte fica
  const estranha = MULTI.replace('<rect x="150"', '<rect transform="rotate(30deg)" x="150"');
  assert.match(loops.preparar(estranha).mioloPecas, /<g clip-path="url\(#clip0_1_2\)">/);
});

test('QA M-1: pixel a pixel (Electron real) — nenhum salto quando a logo vazada assenta', { skip: !COM_ELECTRON && 'só com DESIGN_TESTE_ELECTRON=1', timeout: 120000 }, () => {
  const dados = temp('dados-vazada');
  const svg = path.join(temp('svg-vazada'), 'vazada.svg');
  fs.writeFileSync(svg, VAZADA);
  const env = { DESIGN_DIR_DADOS: dados };
  cli(['logo', 'importar', svg], env);
  const f = path.join(temp('saida-vazada'), 'monta.mov');
  cli(['logo', 'exportar', '--loop', 'monta', '--formato', 'prores', '--saida', f], env);
  const p = loops.preparar(VAZADA);
  const med = { largura: 1080, altura: 1080, geo: p.geo };
  // o primeiro quadro parado depois da chegada
  const assenta = [...Array(90).keys()].find((i) => i > 5 && loops.estado('monta', i / 90, med).pecas.every(motion.parada));
  const alfa = (n) => execFileSync(ffmpeg.NO_MAC, ['-v', 'error', '-i', f, '-vf', `select=eq(n\\,${n})`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'gray', '-vf', `select=eq(n\\,${n}),alphaextract`, '-'], { maxBuffer: 64 << 20 });
  const media = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;
  const salto = media(alfa(assenta - 1), alfa(assenta));
  if (process.env.DESIGN_MOSTRAR_SALTO) console.log(`salto no alfa ao assentar: ${salto.toFixed(3)} (quadro ${assenta})`);
  assert.ok(salto < 2, `salto de ${salto.toFixed(2)} no alfa ao assentar (quadro ${assenta})`);
});

test('QA L-2: a assinatura dele cabe na prévia com os 90 quadros nos 20 cards (prévia a 480 px)', () => {
  const p = loops.preparar(ASSINATURA);
  for (const loop of loops.IDS) {
    const r = loops.previa(loop, { svg: p });
    assert.equal(r.quadros.length, 90, loop);
    assert.equal(r.reduzida, false, loop);
    assert.match(r.quadros[0], /^<svg [^>]*width="480" height="480"/, loop);
  }
  // arredondar não entorta: cada ponto do caminho fica a no máximo meio passo do original
  const lp = loops.logoDaPrevia(p);
  const d0 = /<path d="([^"]*)"/.exec(p.limpo)[1];
  const d1 = /<path d="([^"]*)"/.exec(lp.limpo)[1];
  const a = pecas.lerCaminho(d0).flatMap((s) => s.pontos);
  const b = pecas.lerCaminho(d1).flatMap((s) => s.pontos);
  assert.equal(a.length, b.length);
  const pior = Math.max(...a.map(([x, y], i) => Math.max(Math.abs(x - b[i][0]), Math.abs(y - b[i][1]))));
  assert.ok(pior <= 0.5 + 1e-9, `desvio ${pior}`);
  assert.ok(d1.length < d0.length * 0.6, 'o caminho encolhe');
  // relativo vira absoluto: o erro não acumula ao longo do caminho
  assert.equal(pecas.quantizarCaminho('M0 0l0.4 0l0.4 0l0.4 0l0.4 0', 1), 'M0 0L0 0L1 0L1 0L2 0');
});

test('QA L-3: logo de <use> internos vira peças; <use> que não abre avisa o motivo certo', () => {
  const USES = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 300 100"><defs><circle id="bola" cx="0" cy="0" r="30" fill="#e4572e"/><rect id="barra" width="20" height="80" fill="#1f6feb"/></defs>'
    + '<use href="#bola" x="50" y="50"/><use xlink:href="#barra" x="120" y="10"/><use href="#bola" x="230" y="50"/></svg>';
  const p = loops.preparar(USES);
  assert.equal(p.pecas.length, 3);
  assert.equal(p.achatada, false);
  assert.equal(p.avisoPecas, null);
  assert.deepEqual(p.pecas[1], { x: 120, y: 10, largura: 20, altura: 80 }, 'a caixa vem no lugar do <use>');
  // e o translate da própria forma também conta
  const movida = loops.preparar('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="10" height="10" transform="translate(40 30)"/><rect width="5" height="5"/></svg>');
  assert.deepEqual(movida.pecas[0], { x: 40, y: 30, largura: 10, altura: 10 });
  // o sequencia mexe (antes: 90 quadros iguais)
  assert.ok(new Set(loops.quadros('sequencia', { svg: p, fps: 10, duracao: 1 })).size > 4);
  const ciclo = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><defs><g id="a"><rect width="2" height="2"/><use href="#a" x="3"/></g></defs><use href="#a"/></svg>';
  assert.ok(pecas.expandirUses(loops.preparar(ciclo).miolo).abertos <= 4, 'um por volta, até a profundidade');
  // limite de quantidade
  const muitos = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><defs><rect id="r" width="1" height="1"/></defs>${'<use href="#r"/>'.repeat(pecas.MAXIMO_DE_USES + 20)}</svg>`;
  assert.equal(pecas.expandirUses(loops.preparar(muitos).miolo).abertos, pecas.MAXIMO_DE_USES);
  // símbolo com viewBox (reescala) não abre: o aviso diz que é <use>, não "achatada"
  const simbolo = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><defs><symbol id="s" viewBox="0 0 1 1"><rect width="1" height="1"/></symbol></defs><use href="#s" width="5" height="5"/></svg>';
  const ps = loops.preparar(simbolo);
  assert.equal(ps.achatada, true);
  assert.match(ps.avisoPecas, /<use> que não deu para abrir/);
  assert.match(loops.previa('sequencia', { svg: ps }).avisoPecas, /<use>/);
  // sem nenhuma forma fora dos moldes, a logo inteira é a peça 0 (e se mexe)
  assert.match(ps.mioloPecas, /^<g data-agd-peca="0">/);
  assert.ok(new Set(loops.quadros('sequencia', { svg: ps, fps: 10, duracao: 1 })).size > 4);
});

test('QA L-1: a galeria de 12 cards em três colunas iguais, depois duas e uma', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'render', 'app.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'render', 'estilo.css'), 'utf8');
  assert.match(app, /h\('div', \{ class: 'grade galeria-logo' \}, cartoes\)/);
  assert.doesNotMatch(app, /grade duas galeria-logo/, 'a .grade.duas (1,4fr 1fr) ganhava da galeria');
  const regra = css.indexOf('.grade.galeria-logo { grid-template-columns: repeat(3, minmax(0, 1fr)); }');
  assert.ok(regra > css.indexOf('.grade.duas {'), 'depois das grades comuns, com a mesma especificidade');
  assert.match(css, /@media \(max-width: 1000px\) \{ \.grade\.galeria-logo \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); \} \}/);
  assert.match(css, /@media \(max-width: 640px\) \{ \.grade\.galeria-logo \{ grid-template-columns: minmax\(0, 1fr\); \} \}/);
});

test('QA L-4: a prévia de cada card só é pedida quando ele aparece, uma vez', async () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'render', 'app.js'), 'utf8');
  const trecho = app.slice(app.indexOf('// ── ANIMAR LOGO'), app.indexOf('async function telaServicos'));
  assert.ok(trecho.includes('async function telaLogo('));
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
    if (canal === 'logoQuadros') return { fps: 30, quadros: ['<svg/>'], fundo: 'claro', reduzida: false, achatada: false };
    return null;
  };
  const observadores = [];
  class IntersectionObserver {
    constructor(cb) { Object.assign(this, { cb, vistos: [] }); observadores.push(this); }
    observe(el) { this.vistos.push(el); }
    unobserve(el) { this.vistos = this.vistos.filter((x) => x !== el); }
    // como o de verdade: só avisa de quem ainda está sendo observado
    mostrar(els) { this.cb(els.filter((el) => this.vistos.includes(el)).map((target) => ({ target, isIntersecting: true }))); }
  }
  const nomes = ['chamar', 'h', 'cabeca', 'icone', 'aviso', 'executar', 'recarregar', 'IntersectionObserver', 'Event', 'requestAnimationFrame', 'performance', 'document'];
  const telaLogo = new Function(...nomes, `${trecho}\nreturn telaLogo;`)(
    chamar, h, (t) => h('header', {}, t), () => null, () => {}, async (_b, fn) => fn(), () => {}, IntersectionObserver,
    class { constructor(type) { this.type = type; } }, () => {}, { now: () => 0 }, { addEventListener() {} },
  );
  const tela = await telaLogo();
  const previas = () => pedidos.filter(([c]) => c === 'logoQuadros').map(([, d]) => d.loop);
  assert.ok(tela);
  assert.deepEqual(previas(), [], 'abrir a tela não pede as 20 prévias');
  const obs = observadores[0];
  assert.equal(obs.vistos.length, 20, 'os 20 cards ficam de olho');
  const [a, b] = obs.vistos;
  obs.mostrar([a, b]);
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(previas(), ['pulso', 'mascara']);
  obs.mostrar([a]);
  a.dispatchEvent({ type: 'aparece' });
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(previas(), ['pulso', 'mascara']);
  assert.equal(obs.vistos.length, 20);
});

function grandeDeUses() {
  const pontos = [];
  for (let i = 0; pontos.join('').length < 1.2e6; i++) pontos.push(`L${((i * 7) % 100) + 0.123456} ${((i * 13) % 100) + 0.654321}`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><path id="g" d="M0 0${pontos.join('')}" fill="#123456"/></defs>${'<use href="#g"/>'.repeat(200)}</svg>`;
}

test('re-QA M-2: <use> que multiplicaria a logo além de 2 MB não abre — a logo anima inteira, leve, com o aviso certo', () => {
  const svg = grandeDeUses();
  assert.ok(svg.length > 1.1e6 && svg.length < 2 * 1024 * 1024);
  let t = Date.now();
  const p = loops.preparar(svg);
  assert.ok(Date.now() - t < 1500, `preparar levou ${Date.now() - t} ms`);
  assert.ok(p.mioloPecas.length < 1.5e6, `${p.mioloPecas.length} bytes`);
  assert.equal(p.pecas.length, 1);
  assert.match(p.avisoPecas, /<use> demais/);
  const antes = process.memoryUsage().heapUsed;
  for (const loop of ['pulso', 'sequencia']) {
    t = Date.now();
    const r = loops.previa(loop, { svg: p });
    assert.ok(Date.now() - t < 3000, `${loop}: ${Date.now() - t} ms`);
    assert.ok(r.quadros.length >= 6);
  }
  assert.ok(process.memoryUsage().heapUsed - antes < 400e6, 'a prévia fica em dezenas de MB, não em GB');
  // o teto é por bytes, não por quantidade: com teto baixo, 3 <use> pequenos também param — e nada fica meio aberto
  const tres = loops.preparar('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><defs><rect id="r" width="1" height="1"/></defs><use href="#r"/><use href="#r" x="2"/><use href="#r" x="4"/></svg>');
  const cheio = pecas.expandirUses(tres.miolo);
  assert.equal(cheio.abertos, 3);
  const baixo = pecas.expandirUses(tres.miolo, { teto: tres.miolo.length + 60 });
  assert.equal(baixo.estourou, true);
  assert.equal(baixo.abertos, 0);
  assert.equal(baixo.miolo, tres.miolo);
  assert.equal(pecas.TETO_BYTES_USES, require('../src/core/logo').LIMITE_BYTES);
});

test('re-QA L-5: a caixa da peça leva o transform — girada que cabe tira o recorte, girada que sangra o mantém', () => {
  // o retângulo de 26×80 girado 30° no próprio centro cabe folgado na prancheta de 400×160
  const cabe = MULTI.replace('<rect x="150"', '<rect transform="rotate(30 163 80)" x="150"');
  const p = loops.preparar(cabe);
  assert.doesNotMatch(p.mioloPecas, /<g clip-path=/, 'girada que cabe: as peças do monta entram sem corte');
  const b = p.pecas[2];
  assert.ok(Math.abs(b.largura - (26 * Math.cos(Math.PI / 6) + 80 * Math.sin(Math.PI / 6))) < 1e-6 && Math.abs(b.x + b.largura / 2 - 163) < 1e-6, JSON.stringify(b));
  for (let i = 0; i < 90; i++) {
    const q = loops.quadro('monta', i / 90, { svg: p });
    if (/data-agd-peca/.test(q)) assert.doesNotMatch(q, /<g clip-path=/, `monta ${i}`);
  }
  // girada 45° encostada na borda direita: a caixa girada passa do frame, o recorte fica
  const sangra = MULTI.replace('<path d="M262 120 L290 40 L318 120 Z" fill="#F2C230"/>', '<rect x="360" y="40" width="26" height="80" transform="rotate(45 373 80)" fill="#F2C230"/>');
  assert.match(loops.preparar(sangra).mioloPecas, /<g clip-path="url\(#clip0_1_2\)">/);
  // o mesmo retângulo sem girar cabe (é o giro que faz passar)
  assert.doesNotMatch(loops.preparar(sangra.replace(' transform="rotate(45 373 80)"', '')).mioloPecas, /<g clip-path=/);
  // translate/scale/matrix do grupo também contam
  const escala = MULTI.replace('<g clip-path="url(#clip0_1_2)">', '<g clip-path="url(#clip0_1_2)"><g transform="matrix(2 0 0 2 0 0)">').replace('</g><defs>', '</g></g><defs>');
  assert.match(loops.preparar(escala).mioloPecas, /<g clip-path="url\(#clip0_1_2\)">/, 'dobrada de tamanho, passa da prancheta');
  const menor = MULTI.replace('<g clip-path="url(#clip0_1_2)">', '<g clip-path="url(#clip0_1_2)"><g transform="translate(20 10) scale(0.5)">').replace('</g><defs>', '</g></g><defs>');
  assert.doesNotMatch(loops.preparar(menor).mioloPecas, /<g clip-path=/);
  const recorteGirado = MULTI.replace('<g clip-path="url(#clip0_1_2)">', '<g transform="rotate(1 200 80)" clip-path="url(#clip0_1_2)">');
  assert.match(loops.preparar(recorteGirado).mioloPecas, /clip-path="url\(#clip0_1_2\)"/);
  // a matriz
  assert.deepEqual(pecas.matrizDe('translate(5) scale(2)'), [2, 0, 0, 2, 5, 0]);
  assert.equal(pecas.matrizDe('perspective(2)'), null);
  assert.deepEqual(pecas.matrizDe('rotate(90 10 10)').map((x) => Math.round(x * 1e9) / 1e9), [0, 1, -1, 0, 20, 0]);
});

/** A prancheta do MULTI (400×160) com uma forma a mais, no lugar do triângulo amarelo. */
const comForma = (forma) => MULTI.replace('<path d="M262 120 L290 40 L318 120 Z" fill="#F2C230"/>', forma);

test('11.2 AC 6: a caixa do arco conta a barriga (ponto-final → centro), absoluto e relativo', () => {
  // meia-volta de raio 40 entre (300,100) e (380,100), no sentido que sobe: o topo vai a y=60
  assert.deepEqual(pecas.caixaDaForma('path', { d: 'M300 100 A40 40 0 0 1 380 100' }), { x: 300, y: 60, largura: 80, altura: 40 });
  assert.deepEqual(pecas.caixaDaForma('path', { d: 'M300 100 a40 40 0 0 1 80 0' }), { x: 300, y: 60, largura: 80, altura: 40 });
  // o outro sentido desce
  const desce = pecas.caixaDaForma('path', { d: 'M300 100 A40 40 0 0 0 380 100' });
  assert.ok(Math.abs(desce.y - 100) < 1e-9 && Math.abs(desce.altura - 40) < 1e-9);
  // elipse girada 90°: o raio x (20) fica em pé; de (0,-20) a (0,20) é meia elipse com barriga de 10 em x
  const c = pecas.caixaDaForma('path', { d: 'M0 -20 A20 10 90 0 1 0 20' });
  assert.ok(Math.abs(c.largura - 10) < 1e-9 && Math.abs(c.altura - 40) < 1e-9 && Math.abs(c.y + 20) < 1e-9, JSON.stringify(c));
  const r = pecas.caixaDaForma('path', { d: 'M0 0 A1 1 0 0 1 10 0' });
  assert.ok(Math.abs(r.altura - 5) < 1e-9 && Math.abs(r.y + 5) < 1e-9, JSON.stringify(r));
  // raio zero é reta: a caixa é a das pontas
  assert.deepEqual(pecas.caixaDaForma('path', { d: 'M0 0 A0 5 0 0 1 10 0' }), { x: 0, y: 0, largura: 10, altura: 0 });
});

test('11.2 AC 6: meio stroke-width entra na caixa (atributo e style); sem traço ou stroke="none", não', () => {
  const r = { x: '10', y: '10', width: '20', height: '20' };
  assert.deepEqual(pecas.caixaDaForma('rect', { ...r, stroke: '#000', 'stroke-width': '6' }), { x: 7, y: 7, largura: 26, altura: 26 });
  assert.deepEqual(pecas.caixaDaForma('rect', { ...r, style: 'fill:red; stroke: #000; stroke-width: 4' }), { x: 8, y: 8, largura: 24, altura: 24 });
  assert.deepEqual(pecas.caixaDaForma('rect', { ...r, stroke: '#000' }), { x: 9.5, y: 9.5, largura: 21, altura: 21 }, 'sem largura, 1');
  assert.deepEqual(pecas.caixaDaForma('rect', { ...r, 'stroke-width': '8' }), { x: 6, y: 6, largura: 28, altura: 28 }, 'largura sem stroke: o traço pode vir do grupo');
  assert.deepEqual(pecas.caixaDaForma('rect', { ...r, stroke: 'none', 'stroke-width': '8' }), { x: 10, y: 10, largura: 20, altura: 20 });
  assert.deepEqual(pecas.caixaDaForma('rect', r), { x: 10, y: 10, largura: 20, altura: 20 });
});

test('11.2 AC 6: arco que sangra e traço grosso na borda MANTÊM o recorte; os que cabem o tiram', () => {
  const mantem = /<g clip-path="url\(#clip0_1_2\)">/;
  assert.match(loops.preparar(comForma('<path d="M300 30 A40 40 0 0 1 380 30" fill="#F2C230"/>')).mioloPecas, mantem, 'arco sangrando');
  assert.match(loops.preparar(comForma('<path d="M300 30 a40 40 0 0 1 80 0" fill="#F2C230"/>')).mioloPecas, mantem, 'arco relativo sangrando');
  // retângulo encostado na borda esquerda com traço de 10: metade do traço sai
  assert.match(loops.preparar(comForma('<rect x="0" y="40" width="20" height="40" fill="#F2C230" stroke="#000" stroke-width="10"/>')).mioloPecas, mantem, 'traço na borda');
  assert.match(loops.preparar(comForma('<path d="M300 120 L380 120" style="stroke:#000;stroke-width:90"/>')).mioloPecas, mantem, 'traço no style');
  // os que cabem: o recorte sai como hoje
  assert.doesNotMatch(loops.preparar(comForma('<path d="M300 100 A40 40 0 0 1 380 100" fill="#F2C230"/>')).mioloPecas, /<g clip-path=/, 'arco que cabe');
  assert.doesNotMatch(loops.preparar(comForma('<rect x="20" y="40" width="20" height="40" fill="#F2C230" stroke="#000" stroke-width="10"/>')).mioloPecas, /<g clip-path=/, 'traço que cabe');
});

test('11.2 AC 6: a logo achatada com arco — a caixa do pedaço leva a barriga', () => {
  // um quadrado e um arco fechado que sangra pelo topo de uma prancheta 0..100
  const svg = '<svg width="100" height="100" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg"><g clip-path="url(#clip0_5_5)">'
    + '<path d="M10 40h20v20h-20z M60 10 A20 20 0 0 1 100 10 Z" fill="#123456"/></g>'
    + '<defs><clipPath id="clip0_5_5"><rect width="100" height="100" fill="white"/></clipPath></defs></svg>';
  const p = loops.preparar(svg);
  assert.match(p.mioloPecas, /<g clip-path="url\(#clip0_5_5\)">/, 'o arco sobe a y=-10: o recorte fica');
  assert.match(loops.preparar(svg.replace('M60 10 A20 20 0 0 1 100 10 Z', 'M60 50 A20 20 0 0 1 99 50 Z')).mioloPecas, /data-agd-peca="1"/);
});
