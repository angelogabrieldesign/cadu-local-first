'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

const FFMPEG_WINDOWS = Object.freeze({
  versao: '9.0.2',
  arquivo: 'ffmpeg-9.0.2-essentials_build.zip',
  url: 'https://github.com/GyanD/codexffmpeg/releases/download/9.0.2/ffmpeg-9.0.2-essentials_build.zip',
  sha256: '60f467265b1e312373dbcd92200c2618a74850f98d3d078e94296bb3fa2047ba',
  /** Dentro do zip. */
  binario: 'ffmpeg-9.0.2-essentials_build/bin/ffmpeg.exe',
  licenca: 'ffmpeg-9.0.2-essentials_build/LICENSE',
  leiame: 'ffmpeg-9.0.2-essentials_build/README.txt',
  fonte: [
    'https://github.com/FFmpeg/FFmpeg/commit/946fcce07b',
    'https://ffmpeg.org/releases/ffmpeg-9.0.2.tar.xz',
    'https://www.gyan.dev/ffmpeg/builds/',
  ],
});

/** O aviso que vai junto do binário, em `resources/ffmpeg/FONTE-DO-CODIGO.txt`. */
function avisoDaFonte(fonte = FFMPEG_WINDOWS) {
  return [
    `ffmpeg ${fonte.versao} — build "essentials" de www.gyan.dev, sob a licença GPL versão 3 (arquivo LICENSE nesta pasta).`,
    '',
    'O código-fonte desta versão:',
    `  ${fonte.fonte[0]}   (o commit declarado no README.txt do build)`,
    `  ${fonte.fonte[1]}   (a versão oficial)`,
    `A configuração do build e as bibliotecas usadas: README.txt desta pasta e ${fonte.fonte[2]}`,
    '',
    `Binário baixado de ${fonte.url}`,
    `sha256 do zip: ${fonte.sha256}`,
    '',
  ].join('\r\n');
}

const sha256De = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const baixarComCurl = (url, destino) => execFileSync('curl', ['-sSLf', '-o', destino, url], { stdio: 'inherit' });

/**
 * O zip no cache, conferido. Se já está lá e bate, não baixa de novo (são ~110 MB). Se baixou e
 * não bate, APAGA e para — o mesmo desenho do Electron em `empacotar-windows.js`.
 */
function garantirZip({ cache, fonte = FFMPEG_WINDOWS, baixar = baixarComCurl, avisar = console.log } = {}) {
  if (!/^[0-9a-f]{64}$/.test(fonte.sha256)) throw new Error('o sha256 fixo do ffmpeg do Windows não é um sha256');
  fs.mkdirSync(cache, { recursive: true });
  const zip = path.join(cache, fonte.arquivo);
  if (fs.existsSync(zip) && sha256De(zip) === fonte.sha256) return zip;
  avisar(`  baixando o ffmpeg ${fonte.versao} para Windows (~110 MB, só na primeira vez)…`);
  fs.rmSync(zip, { force: true });
  baixar(fonte.url, zip);
  if (!fs.existsSync(zip) || sha256De(zip) !== fonte.sha256) {
    fs.rmSync(zip, { force: true });
    throw new Error('o ffmpeg baixado não confere com o sha256 fixo — apaguei e parei');
  }
  return zip;
}

/**
 * Põe `ffmpeg.exe` e o LICENSE em `<recursos>/ffmpeg/` — é onde `src/core/ffmpeg.js` procura no
 * PC (`process.resourcesPath/ffmpeg/ffmpeg.exe`). Fora de `resources/app` de propósito: a
 * atualização sozinha troca só o código, e o binário de 100 MB não viaja a cada versão.
 */
function porNoPacote({ zip, recursos, fonte = FFMPEG_WINDOWS, extrair = extrairComUnzip }) {
  const destino = path.join(recursos, 'ffmpeg');
  fs.mkdirSync(destino, { recursive: true });
  extrair(zip, [fonte.binario, fonte.licenca, fonte.leiame].filter(Boolean), destino);
  const exe = path.join(destino, 'ffmpeg.exe');
  if (!fs.existsSync(exe) || fs.statSync(exe).size === 0) throw new Error('o ffmpeg.exe não saiu do zip');
  if (!fs.existsSync(path.join(destino, 'LICENSE'))) throw new Error('o LICENSE do ffmpeg não saiu do zip — o binário GPL não vai sem ele');
  fs.writeFileSync(path.join(destino, 'FONTE-DO-CODIGO.txt'), avisoDaFonte(fonte));
  return exe;
}

/** `unzip -j`: só os dois arquivos, sem as pastas de dentro do zip. */
function extrairComUnzip(zip, arquivos, destino) {
  execFileSync('unzip', ['-o', '-q', '-j', zip, ...arquivos, '-d', destino]);
}

module.exports = { FFMPEG_WINDOWS, garantirZip, porNoPacote, avisoDaFonte, sha256De };
