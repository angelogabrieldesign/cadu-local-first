'use strict';

/**
 * Entra no Electron do teste da tela (`NODE_OPTIONS=--require`). O que sairia do app (navegador, WhatsApp,
 * arquivo aberto, área de transferência, caixa de escolher arquivo) vira uma linha em `mundo.log`, na pasta
 * de dados temporária: o teste clica de verdade e confere para onde iria, sem abrir nada na máquina.
 */
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');

const anotar = (o_que, valor) => fs.appendFileSync(path.join(process.env.DESIGN_DIR_DADOS, 'mundo.log'), `${JSON.stringify([o_que, valor])}\n`);
// A publicação compara a validade com o relógio da máquina: ele anda junto com o `DESIGN_HOJE` do teste.
const relogio = Date.now;
const recuo = relogio() - Date.parse(`${process.env.DESIGN_HOJE.slice(0, 10)}T15:00:00Z`);
Date.now = () => relogio() - recuo;

const carregar = Module._load;
let trocado = false;
Module._load = function (pedido, ...resto) {
  const modulo = carregar.call(this, pedido, ...resto);
  if (pedido === 'electron' && !trocado && modulo && modulo.shell) {
    trocado = true;
    modulo.shell.openExternal = async (url) => { anotar('link', url); };
    modulo.shell.openPath = async (arquivo) => { anotar('arquivo', arquivo); return ''; };
    modulo.shell.showItemInFolder = (arquivo) => { anotar('pasta', arquivo); };
    modulo.clipboard.writeText = (texto) => { anotar('copiado', texto); };
    let janelas = 0;
    modulo.app.on('browser-window-created', (_e, w) => {
      if ((janelas += 1) === 1) return;
      // A janela sem tela é a que imprime o PDF: ela trabalha de verdade.
      if (w.webContents.isOffscreen()) return;
      w.hide();
      w.webContents.once('did-finish-load', () => { anotar('janela', new URL(w.webContents.getURL()).pathname); w.destroy(); });
    });
    modulo.dialog.showOpenDialog = async () => { anotar('escolher', ''); return { canceled: true, filePaths: [] }; };
  }
  return modulo;
};
