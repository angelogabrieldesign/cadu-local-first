'use strict';

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ffmpeg = require('../src/core/ffmpeg');
const videoLogo = require('../src/core/video-logo');

const CLI = path.join(__dirname, '..', 'src', 'cli', 'index.js');
const criadas = [];
const temp = (n) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), `design-9-1-formatos-${n}-`));
  criadas.push(d);
  return d;
};
after(() => { for (const d of criadas) fs.rmSync(d, { recursive: true, force: true }); });
const CASA = temp('casa');
const TEM_FFMPEG = fs.existsSync(ffmpeg.NO_MAC) && fs.existsSync('/opt/homebrew/bin/ffprobe');
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><rect x="10" y="10" width="80" height="80" fill="#e4572e"/><circle cx="150" cy="50" r="38" fill="#17bebb"/></svg>';

const cli = (args, env) => execFileSync(process.execPath, [CLI, ...args], { encoding: 'utf8', stdio: 'pipe', timeout: 110000, env: { ...process.env, HOME: CASA, ...env } });
function comLogo(svg = SVG) {
  const dados = temp('dados');
  const f = path.join(temp('svg'), 'marca.svg');
  fs.writeFileSync(f, svg);
  const env = { DESIGN_DIR_DADOS: dados };
  cli(['logo', 'importar', f], env);
  return env;
}
function sonda(arquivo) {
  const s = execFileSync('/opt/homebrew/bin/ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name,pix_fmt,width,height,r_frame_rate,nb_frames:stream_tags=alpha_mode', '-of', 'json', arquivo], { encoding: 'utf8', timeout: 60000 });
  return JSON.parse(s).streams[0];
}
/** Um quadro decodificado em RGBA. No WebM, pelo libvpx-vp9: o decodificador nativo ignora o alfa. */
function alfa(arquivo, largura, { vp9 = false, n = 0 } = {}) {
  const args = ['-v', 'error', ...(vp9 ? ['-c:v', 'libvpx-vp9'] : []), '-i', arquivo, '-vf', `select=eq(n\\,${n})`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'];
  const raw = execFileSync(ffmpeg.NO_MAC, args, { timeout: 60000, maxBuffer: 64 * 1024 * 1024 });
  return (x, y) => raw[(y * largura + x) * 4 + 3];
}

test('os 4 formatos, cada um com a linha do "para que serve"', () => {
  assert.deepEqual(Object.keys(videoLogo.FORMATOS), ['prores', 'mp4', 'webm', 'gif']);
  for (const f of Object.values(videoLogo.FORMATOS)) assert.ok(f.uso.length > 10);
  const a = ffmpeg.argumentos('webm', { pasta: '/q', fps: 30, saida: '/s.webm' }).join(' ');
  assert.match(a, /-c:v libvpx-vp9 -pix_fmt yuva420p .*-auto-alt-ref 0/);
  const g = ffmpeg.argumentos('gif', { pasta: '/q', fps: 15, saida: '/s.gif' }).join(' ');
  assert.match(g, /palettegen=reserve_transparent=1.*paletteuse=alpha_threshold=128/);
  assert.equal(videoLogo.nomeSugerido('Marca', 'brilho', 'gif'), 'Marca-brilho.gif');
});

test('decisão 2: WebM VP9 com alfa de verdade (alpha_mode=1 e canto transparente)', { skip: !TEM_FFMPEG && 'sem ffmpeg', timeout: 120000 }, () => {
  const env = comLogo();
  const f = path.join(temp('webm'), 'x.webm');
  cli(['logo', 'exportar', '--loop', 'pulso', '--formato', 'webm', '--saida', f], { ...env, DESIGN_QUADROS_DE_TESTE: '1' });
  const s = sonda(f);
  assert.equal(s.codec_name, 'vp9');
  assert.equal(s.width, 1080);
  assert.equal(s.tags.alpha_mode, '1');
  const a = alfa(f, 1080, { vp9: true });
  assert.equal(a(3, 3), 0);
  assert.equal(a(540, 540), 255);
});

test('decisão 3: GIF transparente, 600 px, 15 fps, com paleta — só alfa 0 ou 255', { skip: !TEM_FFMPEG && 'sem ffmpeg', timeout: 120000 }, () => {
  const env = comLogo();
  const f = path.join(temp('gif'), 'x.gif');
  const saida = cli(['logo', 'exportar', '--loop', 'traco', '--formato', 'gif', '--saida', f], { ...env, DESIGN_QUADROS_DE_TESTE: '1' });
  assert.match(saida, /600×600 · 15 fps · 45 quadros/);
  const s = sonda(f);
  assert.equal(s.codec_name, 'gif');
  assert.equal(s.pix_fmt, 'bgra');
  assert.equal(s.width, 600);
  assert.equal(s.r_frame_rate, '15/1');
  const a = alfa(f, 600, { n: 10 });
  assert.equal(a(2, 2), 0);
  assert.equal(a(300, 300), 255);
});

test('QA L-5: sem --sobrescrever, o arquivo que existe fica e o novo vira "nome (2)"', { skip: !TEM_FFMPEG && 'sem ffmpeg', timeout: 120000 }, () => {
  const env = { ...comLogo(), DESIGN_QUADROS_DE_TESTE: '1' };
  const pasta = temp('l5');
  const f = path.join(pasta, 'marca.mp4');
  fs.writeFileSync(f, 'o vídeo de ontem');
  cli(['logo', 'exportar', '--loop', 'pulso', '--formato', 'mp4', '--saida', f], env);
  cli(['logo', 'exportar', '--loop', 'pulso', '--formato', 'mp4', '--saida', f], env);
  assert.equal(fs.readFileSync(f, 'utf8'), 'o vídeo de ontem');
  assert.deepEqual(fs.readdirSync(pasta).sort(), ['marca (2).mp4', 'marca (3).mp4', 'marca.mp4']);
  cli(['logo', 'exportar', '--loop', 'pulso', '--formato', 'mp4', '--saida', f, '--sobrescrever'], env);
  assert.notEqual(fs.readFileSync(f, 'utf8'), 'o vídeo de ontem');
  // sem --saida vai para Downloads, com a mesma regra
  fs.mkdirSync(path.join(CASA, 'Downloads'), { recursive: true });
  cli(['logo', 'exportar', '--loop', 'pulso', '--formato', 'mp4'], env);
  cli(['logo', 'exportar', '--loop', 'pulso', '--formato', 'mp4'], env);
  assert.deepEqual(fs.readdirSync(path.join(CASA, 'Downloads')).sort(), ['marca-pulso (2).mp4', 'marca-pulso.mp4']);
});

test('destinoLivre: numeração e o limite', () => {
  const tem = new Set(['/a/x.mov', '/a/x (2).mov']);
  assert.equal(videoLogo.destinoLivre('/a/x.mov', { existe: (f) => tem.has(f) }), '/a/x (3).mov');
  assert.equal(videoLogo.destinoLivre('/a/x.mov', { sobrescrever: true, existe: () => true }), '/a/x.mov');
  assert.equal(videoLogo.destinoLivre('/a/y.mov', { existe: (f) => tem.has(f) }), '/a/y.mov');
  assert.throws(() => videoLogo.destinoLivre('/a/z.gif', { existe: () => true }), /999 cópias/);
});

// ── Electron de verdade: só com DESIGN_TESTE_ELECTRON=1 (abre o Electron sem janela) ──────

const COM_ELECTRON = process.env.DESIGN_TESTE_ELECTRON === '1' && TEM_FFMPEG;
const ILLUSTRATOR = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd" [
	<!ENTITY ns_ai "http://ns.adobe.com/AdobeIllustrator/10.0/">
	<!ENTITY ns_svg "http://www.w3.org/2000/svg">
	<!ENTITY ns_xlink "http://www.w3.org/1999/xlink">
]>
<svg version="1.1" xmlns:i="&ns_ai;" xmlns="&ns_svg;" xmlns:xlink="&ns_xlink;" x="0px" y="0px" width="200px" height="100px" viewBox="0 0 200 100" xml:space="preserve">
<switch><foreignObject requiredExtensions="&ns_ai;" x="0" y="0" width="1" height="1"><i:pgfRef xlink:href="#adobe_illustrator_pgf"></i:pgfRef></foreignObject>
<g i:extraneous="self"><style type="text/css">.st0{fill:#E4572E;}</style><rect x="10" y="10" class="st0" width="80" height="80"/></g></switch>
<i:pgf id="adobe_illustrator_pgf"><![CDATA[ eJzsvVmT ]]></i:pgf></svg>`;

test('QA M-1 de ponta a ponta: o SVG do Illustrator vira MOV no Electron de verdade', { skip: !COM_ELECTRON && 'só com DESIGN_TESTE_ELECTRON=1', timeout: 120000 }, () => {
  const env = comLogo(ILLUSTRATOR);
  const f = path.join(temp('ai'), 'ai.mov');
  cli(['logo', 'exportar', '--loop', 'pulso', '--formato', 'prores', '--saida', f], env);
  const s = sonda(f);
  assert.equal(s.codec_name, 'prores');
  assert.equal(s.nb_frames, '90');
  const a = alfa(f, 1080);
  assert.equal(a(3, 3), 0);
  assert.equal(a(300, 540), 255, 'o retângulo laranja da classe .st0 foi desenhado');
});
