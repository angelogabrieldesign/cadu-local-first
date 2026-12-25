'use strict';

/**
 * Entra antes de cada arquivo de teste (`node --test --require`). Duas garantias: os testes usam uma
 * marca inventada, nunca o `marca.local.json` de quem roda; e a pasta de dados é temporária, nunca a
 * de verdade, mesmo num teste que esqueça de apontar a sua.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

process.env.DESIGN_MARCA = path.join(__dirname, 'marca-de-teste.json');
if (!process.env.DESIGN_DIR_DADOS) process.env.DESIGN_DIR_DADOS = fs.mkdtempSync(path.join(os.tmpdir(), 'design-teste-'));
