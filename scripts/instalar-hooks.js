#!/usr/bin/env node
'use strict';

/** Liga o hook que barra dado de cliente no git. Roda sozinho no `npm install`. */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const raiz = path.join(__dirname, '..');
// quem baixou o zip não tem git: não há commit para proteger
if (!fs.existsSync(path.join(raiz, '.git'))) process.exit(0);
try {
  execFileSync('git', ['config', 'core.hooksPath', 'scripts/hooks'], { cwd: raiz });
  console.log('✓ hook de proteção de dados ligado');
} catch (erro) {
  console.error(`não consegui ligar o hook de proteção de dados: ${erro.message}`);
}
