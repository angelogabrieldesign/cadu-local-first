'use strict';

/**
 * O `main.js` de verdade carregado num processo à parte com um Electron falso: os canais da tela
 * são chamados como a janela chamaria e têm que dar o MESMO resultado das funções da CLI. E a
 * janela: item no menu, tela registrada, e a galeria desenhando o que vem do núcleo.
 */

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const loops = require('../src/core/loops');

const RAIZ = path.join(__dirname, '..');
const ui = (f) => fs.readFileSync(path.join(RAIZ, 'src', 'ui', f), 'utf8');
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" onload="x()"><script>x()</script><rect width="4" height="4" fill="#123456"/><circle cx="7" cy="7" r="2"/></svg>';

function chamarCanais(dados, chamadas) {
  const script = `
    const Module = require('node:module');
    const handlers = {};
    const falso = {
      app: { isPackaged: false, getPath: () => ${JSON.stringify(dados)}, setPath() {}, setName() {}, on() {}, whenReady: () => new Promise(() => {}), setAppUserModelId() {} },
      ipcMain: { handle: (n, f) => { handlers[n] = f; } },
      BrowserWindow: class { static getAllWindows() { return []; } },
      dialog: { showOpenDialog: async () => ({ canceled: true }), showSaveDialog: async () => ({ canceled: true }) },
      shell: {}, clipboard: {}, nativeTheme: {}, Notification: class {},
    };
    const carregar = Module._load;
    Module._load = function (pedido, ...resto) { return pedido === 'electron' ? falso : carregar.call(this, pedido, ...resto); };
    global.setInterval = () => 0;
    require(${JSON.stringify(path.join(RAIZ, 'src', 'ui', 'main.js'))});
    (async () => {
      const saida = [];
      for (const [canal, arg] of ${JSON.stringify(chamadas)}) saida.push(await handlers[canal]({}, arg));
      process.stdout.write(JSON.stringify(saida), () => process.exit(0));
    })();
  `;
  const env = { ...process.env, DESIGN_DIR_DADOS: dados, DESIGN_RAIZ_PROJETO: dados };
  return JSON.parse(execFileSync(process.execPath, ['-e', script], { encoding: 'utf8', env, timeout: 30000, maxBuffer: 64 * 1024 * 1024 }));
}

test('AC 9/11/12: os canais da tela usam o mesmo núcleo da CLI', () => {
  const dados = fs.mkdtempSync(path.join(os.tmpdir(), 'design-9-1-tela-'));
  after(() => fs.rmSync(dados, { recursive: true, force: true }));
  const [importada, lista, galeria, semLoop, cancelado, dialogo] = chamarCanais(dados, [
    ['logoImportar', { texto: SVG, nome: 'marca.svg' }],
    ['logos', {}],
    ['logoQuadros', { loop: 'traco' }],
    ['logoQuadros', { loop: 'girar' }],
    ['logoExportar', { loop: 'pulso', formato: 'prores' }],
    ['logoImportar', {}],
  ]);
  assert.equal(importada.ok, true);
  assert.match(importada.dados.id, /^logo-[0-9a-f]{10}$/);
  // guardado limpo, no mesmo lugar da CLI
  const guardado = fs.readFileSync(path.join(dados, 'logos', `${importada.dados.id}.svg`), 'utf8');
  assert.doesNotMatch(guardado, /script|onload/);
  assert.deepEqual(lista.dados.loops.map((l) => l.id), loops.IDS);
  assert.equal(lista.dados.loops.length, 20);
  assert.deepEqual(Object.entries(lista.dados.formatos).map(([k, f]) => [k, f.botao]), [['prores', 'MOV (Premiere)'], ['mp4', 'MP4'], ['webm', 'WebM'], ['gif', 'GIF']]);
  for (const f of Object.values(lista.dados.formatos)) assert.ok(f.linha && f.linha.length < 45, f.linha);
  assert.equal(galeria.dados.reduzida, false);
  assert.equal(galeria.dados.fundo, 'claro'); // a logo de teste é escura
  assert.equal(lista.dados.lista[0].id, importada.dados.id);
  assert.equal(galeria.dados.fps, 30);
  assert.deepEqual(galeria.dados.quadros, loops.quadros('traco', { svg: loops.logoDaPrevia(loops.preparar(guardado)), largura: 480, altura: 480 }));
  assert.equal(semLoop.ok, false);
  assert.match(semLoop.erro, /loop desconhecido/);
  // diálogo cancelado não exporta nem importa nada
  assert.deepEqual(cancelado, { ok: true, dados: null });
  assert.deepEqual(dialogo, { ok: true, dados: null });
});

test('AC 10/11/12: item "Animar logo" no menu, tela registrada, ponte com os canais', () => {
  const html = ui('render/index.html');
  assert.match(html, /<button data-tela="logo">[\s\S]*?Animar logo<\/button>/);
  const app = ui('render/app.js');
  assert.match(app, /logo: telaLogo \}/);
  for (const c of ['logos', 'logoImportar', 'logoQuadros', 'logoExportar']) {
    assert.match(ui('preload.js'), new RegExp(`'${c}'`), `${c} na ponte`);
    assert.match(ui('main.js'), new RegExp(`\\n  ${c}: `), `${c} no processo principal`);
  }
  const tela = app.slice(app.indexOf('async function telaLogo('), app.indexOf('\n}\n', app.indexOf('async function telaLogo(')));
  // a galeria mostra os quadros do núcleo; nada de motor de animação próprio na janela
  assert.match(tela, /chamar\('logoQuadros'/);
  assert.doesNotMatch(tela, /@keyframes|\.animate\(|scale\(/);
  assert.match(tela, /addEventListener\('drop'/);
  assert.match(tela, /arquivo\.text\(\)/);
  assert.match(tela, /chamar\('logoExportar', \{ id: atual\.id, loop: loop\.id, formato \}\)/);
  // os 4 formatos saem da lista do núcleo, cada um com a linha de para que serve
  assert.match(tela, /Object\.keys\(d\.formatos\)\.map\(baixar\)/);
  assert.match(tela, /h\('strong', \{\}, f\.botao\), h\('span', \{\}, f\.linha\)/);
  assert.match(tela, /if \(reduzida\) avisos\.push/);
  assert.match(tela, /rodape\.append\(\.\.\.avisos\)/);
  // o fundo da prévia: padrão pela logo, seletor com três opções, lembrado na sessão, fora da exportação
  assert.match(app, /let fundoDaPrevia = null;/);
  assert.match(app, /FUNDOS_DA_PREVIA = \[\['claro', 'Claro'\], \['escuro', 'Escuro'\], \['xadrez', 'Transparente'\]\]/);
  assert.match(tela, /pintar\(fundoDaPrevia \|\| fundoDaLogo \|\| 'claro'\)/);
  assert.match(tela, /new IntersectionObserver/);
  assert.doesNotMatch(tela, /Promise\.all\(d\.loops/, 'as 20 prévias não são pedidas de uma vez');
  assert.match(tela, /if \(achatada\) avisos\.push/);
  assert.match(tela, /onclick: \(\) => \{ fundoDaPrevia = modo; pintar\(modo\); \}/);
  assert.doesNotMatch(tela, /localStorage/, 'vale na sessão, não fica gravado');
  assert.doesNotMatch(tela.slice(tela.indexOf("chamar('logoExportar'")).split('\n')[0], /fundo/, 'a exportação não recebe o fundo da tela');
  const css = ui('render/estilo.css');
  for (const m of ['claro', 'escuro']) assert.match(css, new RegExp(`\\.palco-logo\\[data-fundo="${m}"\\]`));
});
