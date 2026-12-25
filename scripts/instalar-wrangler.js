#!/usr/bin/env node
'use strict';

/**
 * Instala o wrangler FORA do iCloud, junto dos dados do app.
 *
 *   npm run wrangler:instalar
 *
 * A versão é a mesma do package.json: o que foi testado no projeto é o que vai rodar.
 */

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const nuvem = require('../src/core/nuvem');

const versao = String(require('../package.json').devDependencies.wrangler).replace(/^[\^~]/, '');
const pasta = nuvem.pastaFerramentas();
fs.mkdirSync(pasta, { recursive: true });
console.log(`\n  instalando wrangler ${versao} em ${pasta.replace(require('node:os').homedir(), '~')}`);
execFileSync('npm', ['install', '--no-audit', '--no-fund', '--prefix', pasta, `wrangler@${versao}`], { stdio: 'inherit' });
console.log(`\n  ✓ ${path.join(pasta, 'node_modules', 'wrangler')}\n`);
