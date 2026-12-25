'use strict';

const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

/**
 * O servidor local que mostra a proposta como o cliente vai ver — o da CLI e o da tela.
 *
 * A tela também tira daqui as imagens do portfólio: um projeto importado agora mora em
 * `site/img/portfolio` do projeto, não dentro do aplicativo empacotado.
 *
 * `paginaDe(caminho)` devolve o HTML de uma rota ou `null`; o resto é arquivo de `site/`.
 */

const TIPOS = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp', '.js': 'text/javascript; charset=utf-8' };

function criar({ raiz, paginaDe }) {
  const site = path.join(raiz, 'site');
  return http.createServer((req, res) => {
    let caminho;
    try {
      caminho = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    } catch {
      res.writeHead(400);
      res.end();
      return;
    }
    let pronta;
    try {
      pronta = paginaDe(caminho);
    } catch (erro) {
      res.writeHead(/não encontrad|não existe/i.test(erro.message) ? 404 : 500, { 'content-type': 'text/plain; charset=utf-8' });
      res.end(erro.message);
      return;
    }
    if (pronta) {
      res.writeHead(200, { 'content-type': pronta.tipo || 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      // Remonta a cada acesso: mudou a página ou uma imagem, é só recarregar.
      res.end(pronta.corpo);
      return;
    }
    const arquivo = path.normalize(path.join(site, caminho));
    // Nada fora de site/: `/../../base.json` não pode sair por aqui.
    if (!arquivo.startsWith(site + path.sep) || !fs.existsSync(arquivo) || !fs.statSync(arquivo).isFile()) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, { 'content-type': TIPOS[path.extname(arquivo).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(arquivo).pipe(res);
  });
}

module.exports = { criar };
