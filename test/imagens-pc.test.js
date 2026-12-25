'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const imagens = require('../src/core/imagens');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'imagens-pc-'));
process.on('exit', () => fs.rmSync(TMP, { recursive: true, force: true }));

function falso({ w, h, vazio = false }) {
  const pedidos = [];
  const img = (tam) => ({
    isEmpty: () => vazio,
    getSize: () => tam,
    resize(o) { pedidos.push(o); return img({ width: o.width || Math.round((tam.width * o.height) / tam.height), height: o.height || Math.round((tam.height * o.width) / tam.width) }); },
    toPNG: () => Buffer.from(`PNG ${tam.width}x${tam.height}`),
    toJPEG: (q) => Buffer.from(`JPG${q} ${tam.width}x${tam.height}`),
  });
  return { pedidos, nativeImage: { createFromPath: () => img({ width: w, height: h }) } };
}
const origem = (nome) => { const f = path.join(TMP, nome); fs.writeFileSync(f, 'x'); return f; };

test('foto grande de câmera: reduz o lado maior para 1600 e sai JPG', () => {
  const f = falso({ w: 4000, h: 3000 });
  const antes = imagens.usarConversor(imagens.converterComElectron(f.nativeImage));
  try {
    const rel = imagens.importar(origem('camera.jpg'), 'img/portfolio/camera', { raiz: TMP });
    assert.equal(rel, 'img/portfolio/camera.jpg');
    assert.equal(fs.readFileSync(path.join(TMP, 'site', rel), 'utf8'), 'JPG85 1600x1200');
  } finally {
    imagens.usarConversor(antes);
  }
});

test('mockup pequeno em PNG: não aumenta e continua PNG', () => {
  const f = falso({ w: 634, h: 900 });
  const antes = imagens.usarConversor(imagens.converterComElectron(f.nativeImage));
  try {
    const rel = imagens.importar(origem('mockup.png'), 'landing/mockup', { raiz: TMP });
    assert.equal(fs.readFileSync(path.join(TMP, 'site', rel), 'utf8'), 'PNG 634x900');
    assert.deepEqual(f.pedidos, []);
  } finally {
    imagens.usarConversor(antes);
  }
});

test('HEIC no PC: diz para exportar em JPG', () => {
  const f = falso({ w: 1, h: 1, vazio: true });
  const antes = imagens.usarConversor(imagens.converterComElectron(f.nativeImage));
  try {
    assert.throws(() => imagens.importar(origem('iphone.heic'), 'img/x', { raiz: TMP }), /HEIC não abre no PC/);
  } finally {
    imagens.usarConversor(antes);
  }
});
