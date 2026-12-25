'use strict';

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const ffw = require('../scripts/ffmpeg-windows');

const criadas = [];
const temp = (n) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), `design-ffw-${n}-`));
  criadas.push(d);
  return d;
};
after(() => { for (const d of criadas) fs.rmSync(d, { recursive: true, force: true }); });
const CONTEUDO = 'zip de mentira';
const fonte = {
  ...ffw.FFMPEG_WINDOWS,
  sha256: crypto.createHash('sha256').update(CONTEUDO).digest('hex'),
};
const quieto = () => {};

test('a fonte fixa: versão, endereço com tag por versão e sha256 de 64 hex', () => {
  const f = ffw.FFMPEG_WINDOWS;
  assert.match(f.sha256, /^[0-9a-f]{64}$/);
  assert.equal(f.url, `https://github.com/GyanD/codexffmpeg/releases/download/${f.versao}/${f.arquivo}`);
  assert.ok(f.binario.endsWith('/bin/ffmpeg.exe'));
  const pkg = require('../package.json');
  assert.deepEqual(Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).sort(), ['electron', 'wrangler']);
});

test('baixa uma vez, confere, e na segunda usa o cache', () => {
  const cache = temp('cache');
  let downloads = 0;
  const baixar = (url, destino) => {
    downloads++;
    assert.equal(url, fonte.url);
    fs.writeFileSync(destino, CONTEUDO);
  };
  const zip = ffw.garantirZip({ cache, fonte, baixar, avisar: quieto });
  assert.equal(zip, path.join(cache, fonte.arquivo));
  ffw.garantirZip({ cache, fonte, baixar, avisar: quieto });
  assert.equal(downloads, 1);
});

test('baixado que não confere com o sha256 é apagado e o empacotamento para', () => {
  const cache = temp('ruim');
  assert.throws(
    () => ffw.garantirZip({ cache, fonte, baixar: (_u, d) => fs.writeFileSync(d, 'adulterado'), avisar: quieto }),
    /não confere com o sha256 fixo — apaguei e parei/,
  );
  assert.deepEqual(fs.readdirSync(cache), []);
  // cache estragado (download interrompido) é trocado, não aproveitado
  fs.writeFileSync(path.join(cache, fonte.arquivo), 'metade');
  let baixou = false;
  ffw.garantirZip({ cache, fonte, baixar: (_u, d) => { baixou = true; fs.writeFileSync(d, CONTEUDO); }, avisar: quieto });
  assert.ok(baixou);
});

test('põe ffmpeg.exe e LICENSE em resources/ffmpeg, onde o app procura no PC', () => {
  const recursos = temp('recursos');
  const pedidos = [];
  const extrair = (zip, arquivos, destino) => {
    pedidos.push({ zip, arquivos });
    fs.writeFileSync(path.join(destino, 'ffmpeg.exe'), 'MZ');
    fs.writeFileSync(path.join(destino, 'LICENSE'), 'GPL');
  };
  const exe = ffw.porNoPacote({ zip: '/c/x.zip', recursos, extrair });
  assert.equal(exe, path.join(recursos, 'ffmpeg', 'ffmpeg.exe'));
  assert.deepEqual(pedidos[0].arquivos, [ffw.FFMPEG_WINDOWS.binario, ffw.FFMPEG_WINDOWS.licenca, ffw.FFMPEG_WINDOWS.leiame]);
  const aviso = fs.readFileSync(path.join(recursos, 'ffmpeg', 'FONTE-DO-CODIGO.txt'), 'utf8');
  assert.match(aviso, /GPL versão 3/);
  assert.match(aviso, /https:\/\/github\.com\/FFmpeg\/FFmpeg\/commit\/946fcce07b/);
  assert.match(aviso, /https:\/\/ffmpeg\.org\/releases\/ffmpeg-9\.0\.2\.tar\.xz/);
  assert.match(aviso, new RegExp(ffw.FFMPEG_WINDOWS.sha256));
  // sem o LICENSE, o binário GPL não vai
  assert.throws(() => ffw.porNoPacote({ zip: '/c/x.zip', recursos: temp('sem-licenca'), extrair: (_z, _a, d) => fs.writeFileSync(path.join(d, 'ffmpeg.exe'), 'MZ') }), /LICENSE/);
  // o mesmo lugar que o resolvedor do app usa no Windows
  const ffmpeg = require('../src/core/ffmpeg');
  assert.equal(ffmpeg.caminho({ plataforma: 'win32', env: {}, recursos: 'R' }), path.win32.join('R', 'ffmpeg', 'ffmpeg.exe'));
  assert.throws(() => ffw.porNoPacote({ zip: '/c/x.zip', recursos: temp('vazio'), extrair: () => {} }), /não saiu do zip/);
});

test('o empacotador do Windows confere o ffmpeg antes de montar e o põe nos recursos', () => {
  const s = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'empacotar-windows.js'), 'utf8');
  const garantir = s.indexOf('ffmpegWindows.garantirZip({ cache: CACHE })');
  const oficina = s.indexOf("const oficina = fs.mkdtempSync");
  const por = s.indexOf('ffmpegWindows.porNoPacote({ zip: zipFfmpeg, recursos })');
  assert.ok(garantir > 0 && oficina > garantir, 'o ffmpeg é conferido antes de abrir a oficina');
  assert.ok(por > oficina);
});

const ZIP_REAL = process.env.DESIGN_ZIP_FFMPEG_WINDOWS;
test('o zip de verdade confere e dá um ffmpeg.exe', { skip: !(ZIP_REAL && fs.existsSync(ZIP_REAL)) && 'sem o zip real (DESIGN_ZIP_FFMPEG_WINDOWS)', timeout: 120000 }, () => {
  const cache = path.dirname(ZIP_REAL);
  const zip = ffw.garantirZip({ cache, baixar: () => { throw new Error('não devia baixar'); }, avisar: quieto });
  const exe = ffw.porNoPacote({ zip, recursos: temp('real') });
  assert.equal(fs.readFileSync(exe).subarray(0, 2).toString(), 'MZ');
  assert.ok(fs.existsSync(path.join(path.dirname(exe), 'LICENSE')));
  assert.match(fs.readFileSync(path.join(path.dirname(exe), 'README.txt'), 'utf8'), /Source Code: https:\/\/github\.com\/FFmpeg\/FFmpeg\/commit\/946fcce07b/);
});
