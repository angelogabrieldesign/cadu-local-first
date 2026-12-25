'use strict';

const { esc, fmt } = require('./pagina');

/**
 * Documento interno leva uma tarja: um resumo com custo e margem não pode ser confundido com
 * o que vai ao cliente por descuido de anexo.
 */

const CSS = `
@page { size: A4; margin: 18mm 16mm 16mm; }
* { box-sizing: border-box; }
body { margin: 0; background: #fff; color: #1B1B1D; font-family: 'Montserrat', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 12.5px; line-height: 1.6; }
.folha { max-width: 178mm; margin: 0 auto; padding: 16mm 0; }
.cabeca { display: flex; align-items: flex-start; justify-content: space-between; gap: 24px; border-bottom: 2px solid #1B1B1D; padding-bottom: 14px; }
.cabeca h1 { font-size: 26px; margin: 0 0 2px; letter-spacing: -.01em; }
.cabeca p { margin: 0; color: #55555c; }
.assina { text-align: right; font-size: 11px; color: #55555c; line-height: 1.5; }
.assina b { display: block; color: #1B1B1D; font-size: 13px; }
.para { margin: 18px 0 0; font-size: 13px; }
.para b { display: block; font-size: 16px; }
h2 { font-size: 13px; letter-spacing: .1em; text-transform: uppercase; color: #55555c; margin: 22px 0 8px; }
ul { margin: 0; padding-left: 18px; }
li { margin-bottom: 5px; }
p.texto { margin: 0; }
.tarja { display: inline-block; background: #1B1B1D; color: #fff; font-size: 11px; letter-spacing: .12em; text-transform: uppercase; padding: 4px 10px; border-radius: 0 8px 0 8px; margin-bottom: 10px; }
.pe { margin-top: 30px; border-top: 1px solid #d9d9de; padding-top: 12px; font-size: 11px; color: #6a6a72; display: flex; justify-content: space-between; gap: 16px; }
@media screen { body { background: #ebebed; } .folha { background: #fff; padding: 18mm 16mm; margin: 24px auto; box-shadow: 0 10px 40px rgba(0,0,0,.12); } }
`;

function bloco(b) {
  const miolo = b.itens ? `<ul>${b.itens.map((i) => `<li>${fmt(i)}</li>`).join('')}</ul>` : `<p class="texto">${fmt(b.texto || '')}</p>`;
  return `<section><h2>${esc(b.titulo)}</h2>${miolo}</section>`;
}

/**
 * `doc` é o que `documentos.montar` devolve — dados, nunca HTML. A página só desenha.
 */
function html(doc, { marca, hoje }) {
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noai, noimageai">
<meta name="robots" content="noindex, nofollow">
<title>${esc(doc.titulo)} — ${esc(doc.subtitulo || '')}</title>
<style>${CSS}</style></head>
<body><div class="folha">
  ${doc.interno ? '<span class="tarja">Documento interno</span>' : ''}
  <header class="cabeca">
    <div>
      <h1>${esc(doc.titulo)}</h1>
      ${doc.subtitulo ? `<p>${esc(doc.subtitulo)}</p>` : ''}
    </div>
    <div class="assina">
      <b>${esc(marca.nome)}</b>
      ${esc(marca.instagram || '')}
      ${marca.whatsapp ? `<br>${esc(marca.whatsapp)}` : ''}
    </div>
  </header>
  ${doc.para ? `<p class="para">Para<b>${esc(doc.para)}</b></p>` : ''}
  ${doc.blocos.map(bloco).join('\n')}
  <footer class="pe">
    <span>${esc(doc.rodape || `${marca.nome} · ${marca.instagram || ''}`)}</span>
    <span>${esc(hoje)}</span>
  </footer>
</div></body></html>`;
}

module.exports = { html, CSS };
