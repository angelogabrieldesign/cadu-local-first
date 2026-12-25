'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

/**
 * Copia uma imagem para dentro de `site/img/` e devolve o caminho relativo que a página usa.
 *
 * Reduz para no máximo 1600 px com o `sips` do macOS: a foto que sai da câmera tem 5 MB e o
 * cliente abre pelo 4G. PNG continua PNG (logo e mockup costumam ter transparência).
 */
function importar(origem, destinoSemExtensao, { raiz }) {
  if (!origem || origem === true) throw new Error('faltou o arquivo da imagem');
  const de = path.resolve(String(origem));
  if (!fs.existsSync(de)) throw new Error(`imagem não encontrada: ${de}`);
  const ext = path.extname(de).toLowerCase();
  if (!['.png', '.jpg', '.jpeg', '.webp', '.heic'].includes(ext)) throw new Error(`formato não aceito: ${ext} (use PNG ou JPG)`);
  const saidaExt = ext === '.png' ? '.png' : '.jpg';
  const relativo = `${destinoSemExtensao}${saidaExt}`;
  const para = path.join(raiz, 'site', relativo);
  fs.mkdirSync(path.dirname(para), { recursive: true });
  const formato = saidaExt === '.png' ? 'png' : 'jpeg';
  try {
    conversor(de, para, { formato, maior: 1600 });
  } catch (erro) {
    throw new Error(`não consegui converter a imagem ${de}: ${(erro.stderr || erro.message).toString().trim()}`);
  }
  return relativo;
}

/** O do Mac: o `sips`. */
function converterComSips(de, para, { formato, maior: limite }) {
  if (process.platform !== 'darwin') {
    // no terminal do Windows não há conversor: PNG e JPG entram como estão; a janela converte e reduz
    if (path.extname(de).toLowerCase() === '.png' ? formato === 'png' : /\.jpe?g$/i.test(de)) return void fs.copyFileSync(de, para);
    throw new Error('fora do Mac, pelo terminal, use PNG ou JPG; pela janela do app os outros formatos também entram');
  }
  const medidas = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', de], { encoding: 'utf8' });
  const maior = Math.max(...[...medidas.matchAll(/pixel(?:Width|Height): (\d+)/g)].map((m) => Number(m[1])));
  const reduzir = maior > limite ? ['-Z', String(limite)] : [];
  execFileSync('sips', [...reduzir, '-s', 'format', formato, de, '--out', para], { stdio: 'pipe' });
}

function converterComElectron(nativeImage) {
  return (de, para, { formato, maior: limite }) => {
    let img = nativeImage.createFromPath(de);
    if (img.isEmpty()) throw new Error(path.extname(de).toLowerCase() === '.heic' ? 'HEIC não abre no PC — exporte a foto em JPG' : 'o arquivo não abriu como imagem');
    const { width, height } = img.getSize();
    const maior = Math.max(width, height);
    if (maior > limite) img = img.resize(width >= height ? { width: limite, quality: 'best' } : { height: limite, quality: 'best' });
    fs.writeFileSync(para, formato === 'png' ? img.toPNG() : img.toJPEG(85));
  };
}

let conversor = converterComSips;
/** A tela escolhe o conversor (no PC, o do Electron). Devolve o anterior — o teste restaura. */
function usarConversor(fn) {
  const antes = conversor;
  conversor = fn || converterComSips;
  return antes;
}

module.exports = { importar, usarConversor, converterComElectron, converterComSips };
