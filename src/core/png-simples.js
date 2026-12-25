'use strict';

const zlib = require('node:zlib');

const TABELA = Array.from({ length: 256 }, (_x, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = TABELA[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function bloco(tipo, dados) {
  const t = Buffer.from(tipo, 'ascii');
  const tam = Buffer.alloc(4);
  tam.writeUInt32BE(dados.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, dados])));
  return Buffer.concat([tam, t, dados, crc]);
}

/** `rgba`: largura × altura × 4 bytes, linha a linha. */
function codificar(largura, altura, rgba) {
  const cab = Buffer.alloc(13);
  cab.writeUInt32BE(largura, 0);
  cab.writeUInt32BE(altura, 4);
  cab[8] = 8; // 8 bits por canal
  cab[9] = 6; // RGBA
  const linhas = Buffer.alloc((largura * 4 + 1) * altura);
  for (let y = 0; y < altura; y++) rgba.copy(linhas, y * (largura * 4 + 1) + 1, y * largura * 4, (y + 1) * largura * 4);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), bloco('IHDR', cab), bloco('IDAT', zlib.deflateSync(linhas)), bloco('IEND', Buffer.alloc(0))]);
}

/** Um quadrado opaco no meio de um fundo transparente; o lado muda com `fracao` (0 a 1). */
function quadradoTransparente(largura, altura, fracao, cor = [20, 20, 20]) {
  const rgba = Buffer.alloc(largura * altura * 4); // tudo zero: transparente
  const lado = Math.max(2, Math.round(Math.min(largura, altura) * (0.3 + 0.4 * fracao)));
  const x0 = Math.floor((largura - lado) / 2);
  const y0 = Math.floor((altura - lado) / 2);
  for (let y = y0; y < y0 + lado; y++) {
    for (let x = x0; x < x0 + lado; x++) {
      const i = (y * largura + x) * 4;
      rgba[i] = cor[0];
      rgba[i + 1] = cor[1];
      rgba[i + 2] = cor[2];
      rgba[i + 3] = 255;
    }
  }
  return codificar(largura, altura, rgba);
}

module.exports = { codificar, quadradoTransparente, crc32 };
