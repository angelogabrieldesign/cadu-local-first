'use strict';

const { test, after } = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const videoLogo = require('../src/core/video-logo');
const assert = require('node:assert/strict');

const loops = require('../src/core/loops');
const logo = require('../src/core/logo');

const MULTI = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><style>.az{fill:#1f6feb}</style>'
  + '<defs><mask id="m"><rect width="200" height="100" fill="#fff"/></mask></defs>'
  + '<rect x="10" y="10" width="80" height="80" fill="#e4572e"/><circle class="az" cx="150" cy="50" r="38"/>'
  + '<g fill="#f2c230"><path d="M100 20 L130 80 L70 80 Z"/></g><path d="M0 0h5" stroke="#000" fill="none"/></svg>';

const logoDoQuadro = (q) => /<svg id="agd-logo"[\s\S]*?<\/svg>/.exec(q)[0];

test('M-4: cada peça contorna com a cor DELA (atributo, classe, herança do grupo), e o molde não', () => {
  const q = loops.quadro('traco', 0.2, { svg: MULTI });
  const traco = /<svg id="agd-traco"[\s\S]*?<\/svg>/.exec(q)[0];
  assert.match(traco, /<rect x="10"[^>]*style="stroke:#e4572e !important"/);
  assert.match(traco, /<circle class="az"[^>]*style="stroke:#1f6feb !important"/);
  assert.match(traco, /<path d="M100 20[^>]*style="stroke:#f2c230 !important"/);
  assert.match(traco, /<path d="M0 0h5" stroke="#000" fill="none" pathLength="1" data-agd-forma=""\/>/);
  // o retângulo da máscara é molde: nem contorno, nem tracejado
  assert.match(traco, /<mask id="m"><rect width="200" height="100" fill="#fff"\/><\/mask>/);
});

test('M-4: o contorno some enquanto o preenchimento entra, e no repouso a logo é a original', () => {
  const [a, b, c] = [0.45, 0.55, 0.65].map((t) => loops.estado('traco', t).contorno);
  assert.ok(a === 1 && b < 1 && b > 0 && c === 0, `${a} ${b} ${c}`);
  for (const t of [0.66, 0.7, 0.79]) {
    const q = loops.quadro('traco', t, { svg: MULTI });
    assert.doesNotMatch(q, /agd-traco|opacity=|<style>#agd/, `t=${t}`);
    // a logo do repouso é a mesma de qualquer outro loop parado
    assert.equal(logoDoQuadro(q), logoDoQuadro(loops.quadro('pulso', 0, { svg: MULTI })));
  }
});

test('decisão 1: MP4 com fundo pela logo — clara → preto, escura → branco', () => {
  const svg = (...cores) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1">${cores.map((c) => `<rect width="1" height="1" fill="${c}"/>`).join('')}</svg>`;
  const fundo = (s) => loops.fundoAutomatico(logo.limpar(s));
  assert.equal(fundo(svg('white')), '#000000', 'a assinatura branca dele');
  assert.equal(fundo(svg('#ffffff', '#f2f2f2')), '#000000');
  assert.equal(fundo(svg('#111111')), '#ffffff');
  assert.equal(fundo(svg('#2e282a', '#000')), '#ffffff');
  // ponderada por peça: duas peças escuras e uma clara dão escura
  assert.equal(fundo(svg('#000', '#000', '#fff')), '#000000'); // (0+0+1)/3 = 0,33 > 0,179: clara
  assert.equal(fundo(svg('#000', '#000', '#000', '#000', '#000', '#fff')), '#ffffff'); // 0,167
  // gradiente conta pela média das paradas
  const grad = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><defs><linearGradient id="g"><stop offset="0" stop-color="#fff"/><stop offset="1" style="stop-color:#eee"/></linearGradient></defs><rect width="1" height="1" fill="url(#g)"/></svg>';
  assert.equal(fundo(grad), '#000000');
  // a classe do <style> do Illustrator vale
  assert.equal(fundo('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><style>.st0{fill:#FFFFFF;}</style><path class="st0" d="M0 0h1v1z"/></svg>'), '#000000');
  // sem cor nenhuma: tinta preta do SVG → branco
  assert.equal(fundo('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><path d="M0 0h1v1z"/></svg>'), '#ffffff');
  assert.equal(loops.preparar(svg('white')).fundo, '#000000');
});

test('M-3: a prévia da tela tem teto de bytes — logo pesada vem com menos quadros, a leve com todos', () => {
  const leve = loops.previa('pulso', { svg: MULTI });
  assert.equal(leve.quadros.length, 90);
  assert.equal(leve.fps, 30);
  assert.equal(leve.reduzida, false);
  const pesada = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1"/><desc>${'a'.repeat(1.5 * 1024 * 1024)}</desc></svg>`;
  const p = loops.previa('traco', { svg: pesada });
  const bytes = p.quadros.reduce((n, q) => n + Buffer.byteLength(q), 0);
  assert.ok(p.reduzida);
  assert.ok(p.quadros.length >= 6 && p.quadros.length < 90, String(p.quadros.length));
  // dentro do teto, ou no piso de 6 quadros (menos que isso a prévia vira foto parada)
  assert.ok(bytes <= loops.orcamentoDaPrevia('traco') * 1.1 || p.quadros.length === 6, `${bytes} bytes em ${p.quadros.length} quadros`);
  const semTeto = 90 * Buffer.byteLength(p.quadros[0]);
  assert.ok(bytes < semTeto / 10, 'pelo menos 10 vezes menos que sem o teto');
  // a prévia é a mesma volta amostrada: o primeiro quadro é o de t=0
  assert.equal(p.quadros[0], loops.quadro('traco', 0, { svg: loops.logoDaPrevia(loops.preparar(pesada)), largura: 480, altura: 480 }));
  assert.equal(p.fps, Math.round((p.quadros.length / 3) * 1e4) / 1e4);
});

test('decisão 1 na exportação: o MP4 de uma logo branca sai com o fundo preto nos quadros; o ProRes, sem fundo', async () => {
  const branca = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0h10v10z" fill="#fff"/><path d="M1 1h2v2z" fill="#fafafa"/></svg>';
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'design-9-1-fundo-'));
  after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const vistos = {};
  for (const formato of ['mp4', 'prores']) {
    await assert.rejects(videoLogo.exportar({
      svg: branca, loop: 'pulso', formato, saida: path.join(dir, `x.${formato}`), pastaTemp: dir,
      ffmpegOpcoes: { env: { DESIGN_FFMPEG: process.execPath } }, opcoes: { fps: 2, duracao: 1 },
      rasterizar: async ({ pasta }) => {
        vistos[formato] = fs.readFileSync(path.join(pasta, 'q00000.svg'), 'utf8');
        throw new Error('parei aqui');
      },
    }), /parei aqui/);
  }
  assert.match(vistos.mp4, /<rect x="0" y="0" width="1080" height="1080" fill="#000000"\/>/);
  assert.doesNotMatch(vistos.prores, /width="1080" height="1080" fill=/);
});

test('a prévia da logo branca vem com fundo escuro (a mesma regra do MP4), a escura com fundo claro', () => {
  const svg = (cor) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1" fill="${cor}"/><rect width="1" height="1" fill="${cor}"/></svg>`;
  assert.equal(loops.previa('pulso', { svg: svg('#ffffff') }).fundo, 'escuro');
  assert.equal(loops.previa('brilho', { svg: svg('#1a1a1a') }).fundo, 'claro');
  // e o quadro continua transparente: o fundo é só da tela
  assert.doesNotMatch(loops.previa('pulso', { svg: svg('#ffffff') }).quadros[0], /width="1080" height="1080" fill=/);
});
