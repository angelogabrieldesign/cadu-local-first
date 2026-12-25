'use strict';

const path = require('node:path');

const RAIZ = path.join(__dirname, '..', '..');
let pasta = null;
try {
  pasta = require('../core/versoes').pastaParaCarregar(RAIZ);
} catch (erro) {
  console.error('[versão] não consegui ler as versões baixadas:', erro.message);
}
if (pasta) {
  try {
    require(path.join(pasta, 'src', 'ui', 'main.js'));
  } catch (erro) {
    console.error('[versão] a versão baixada falhou ao abrir; voltando para a do zip:', erro.message);
    require('./main.js');
  }
} else {
  require('./main.js');
}
