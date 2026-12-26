#!/usr/bin/env node
'use strict';

/**
 * O wrangler do teste da tela (`DESIGN_WRANGLER` aponta para cá). Guarda o KV num arquivo da pasta de
 * dados temporária e nunca fala com a rede: é o que deixa clicar em Publicar, Renovar e Recebi de verdade.
 */
const fs = require('node:fs');
const path = require('node:path');

const args = process.argv.slice(2).filter((x) => !/wrangler-de-mentira/.test(x));
const arquivo = path.join(process.env.DESIGN_DIR_DADOS, 'kv-de-mentira.json');
const kv = fs.existsSync(arquivo) ? JSON.parse(fs.readFileSync(arquivo, 'utf8')) : { chaves: {}, chamadas: [] };
const valor = (nome) => args[args.indexOf(nome) + 1];
const chave = args.slice(3).filter((x, i, a) => !x.startsWith('--') && !['--binding', '--expiration', '--path'].includes(a[i - 1])).at(-1);
const acao = args[0] === 'kv' ? args[2] : args[0];
kv.chamadas.push([acao, chave].filter(Boolean).join(' '));

let saida = '';
let codigo = 0;
if (acao === 'whoami') saida = 'conta de teste';
else if (acao === 'put') kv.chaves[chave] = JSON.parse(fs.readFileSync(valor('--path'), 'utf8'));
else if (acao === 'delete') delete kv.chaves[chave];
else if (acao === 'get' && chave in kv.chaves) saida = JSON.stringify(kv.chaves[chave]);
else if (acao === 'get') { console.error('404: not found'); codigo = 1; }
fs.writeFileSync(arquivo, JSON.stringify(kv));
if (saida) console.log(saida);
process.exitCode = codigo;
