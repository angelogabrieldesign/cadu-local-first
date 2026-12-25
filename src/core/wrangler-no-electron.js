'use strict';

/**
 *   Electron (ELECTRON_RUN_AS_NODE=1) wrangler-no-electron.js <wrangler-dist/cli.js> <args...>
 *
 * O app gráfico não tem Node no PATH, então roda o wrangler com o próprio Electron. Dois
 * detalhes quebravam isso, e este arquivo existe só por eles:
 */
Object.defineProperty(process, 'defaultApp', { value: true });
const cli = process.argv[2];
process.argv = [process.argv[0], cli, ...process.argv.slice(3)];
require('node:module').runMain(cli);
