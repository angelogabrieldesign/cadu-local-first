'use strict';

/**
 * Nenhum formato fica preso a um sistema: ProRes e MP4 saem do mesmo ffmpeg nos dois.
 *
 * `DESIGN_FFMPEG` troca o caminho — é como o teste prova a falha "sem ffmpeg" num Mac que tem.
 */

const fs = require('node:fs');
const path = require('node:path');

/** Onde o Homebrew instala: Mac com chip Apple e Mac com Intel. */
const NO_MAC = '/opt/homebrew/bin/ffmpeg';
const NO_MAC_INTEL = '/usr/local/bin/ffmpeg';

/**
 * A pasta `resources` do pacote. No app, o Electron diz (`process.resourcesPath`); na CLI rodando
 * pelo .exe como Node (`ELECTRON_RUN_AS_NODE`), ela é vizinha do executável.
 */
function recursosDoPacote({ recursos = process.resourcesPath, execPath = process.execPath } = {}) {
  return recursos || path.join(path.dirname(execPath), 'resources');
}

function caminho({ plataforma = process.platform, env = process.env, recursos, execPath, existe = fs.existsSync } = {}) {
  if (env.DESIGN_FFMPEG) return env.DESIGN_FFMPEG;
  if (plataforma === 'win32') return path.win32.join(recursosDoPacote({ recursos, execPath }), 'ffmpeg', 'ffmpeg.exe');
  if (plataforma === 'darwin') return !existe(NO_MAC) && existe(NO_MAC_INTEL) ? NO_MAC_INTEL : NO_MAC;
  return null;
}

/** O caminho, ou um erro que diz o que fazer — nunca um arquivo de vídeo vazio (regra do `video.js`). */
function exigir(opcoes = {}) {
  const plataforma = opcoes.plataforma || process.platform;
  const c = caminho(opcoes);
  const existe = opcoes.existe || fs.existsSync;
  if (c && existe(c)) return c;
  if (plataforma === 'win32') throw new Error('falta o ffmpeg neste pacote do Windows — gere o zip de novo no Mac (npm run empacotar:windows); sem ele não sai o vídeo');
  if (plataforma === 'darwin') throw new Error(`falta o ffmpeg (${c}) — instale com: brew install ffmpeg; sem ele não sai o vídeo`);
  throw new Error(`falta o ffmpeg: o animador de logo só sabe onde ele mora no Mac e no Windows (sistema ${plataforma})`);
}

/**
 * Os argumentos de cada formato, a partir de `q00000.png…` a `fps`.
 */
function argumentos(formato, { pasta, fps, saida }) {
  const entrada = ['-hide_banner', '-loglevel', 'error', '-y', '-framerate', String(fps), '-start_number', '0', '-i', path.join(pasta, 'q%05d.png')];
  if (formato === 'prores') return [...entrada, '-c:v', 'prores_ks', '-profile:v', '4444', '-pix_fmt', 'yuva444p10le', '-vendor', 'apl0', '-alpha_bits', '16', '-an', saida];
  if (formato === 'mp4') return [...entrada, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'medium', '-movflags', '+faststart', '-an', saida];
  // VP9 com alfa: `yuva420p`; sem `-auto-alt-ref 0` o libvpx descarta o alfa em silêncio.
  if (formato === 'webm') return [...entrada, '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '0', '-crf', '30', '-auto-alt-ref', '0', '-row-mt', '1', '-an', saida];
  // GIF: paleta feita da própria animação (uma cor reservada para a transparência); pixel com
  // alfa abaixo de 128 vira transparente, o resto opaco — é a borda serrilhada do formato.
  if (formato === 'gif') return [...entrada, '-filter_complex', 'split[a][b];[a]palettegen=reserve_transparent=1:stats_mode=full[p];[b][p]paletteuse=alpha_threshold=128:dither=bayer:bayer_scale=4', '-loop', '0', saida];
  throw new Error(`formato desconhecido: "${formato}" — use prores, mp4, webm ou gif`);
}

module.exports = { NO_MAC, caminho, exigir, argumentos, recursosDoPacote };
