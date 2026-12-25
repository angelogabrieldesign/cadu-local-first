'use strict';

const { MARCA } = require('./marca');
const pagina = require('./pagina');

const esc = pagina.esc;

/** Claro ou escuro em cima da cor: contraste antes de estética. */
function contrasteSobre(hex) {
  const h = String(hex || '#000000').replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const canal = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const luz = 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
  return luz > 0.45 ? '#141416' : '#FFFFFF';
}

const CSS = `
:root {
  --marca: {{marca}};
  --sobre-marca: {{sobreMarca}};
  --papel: #FFFFFF;
  --tinta: #141416;
  --cinza: #8b8b90;
  --linha: #d9d9dd;
  --display: {{display}};
  --texto: {{texto}};
  --raio: 32px;
}
* { box-sizing: border-box; margin: 0; padding: 0; }
body { background: #e9e9ec; font-family: var(--texto); color: var(--tinta); -webkit-font-smoothing: antialiased; }

.slide {
  position: relative;
  width: 1920px;
  height: 1080px;
  background: var(--papel);
  overflow: hidden;
  page-break-after: always;
  break-after: page;
}
.slide + .slide { margin-top: 24px; }

/* A assinatura, sempre no mesmo canto — é o que dá unidade ao deck inteiro. */
.assinatura { position: absolute; top: 64px; left: 72px; font-size: 20px; line-height: 1.5; color: var(--marca); font-weight: 500; }
.assinatura b { font-weight: 800; }
.assinatura span { display: block; }

/* A linha do rodapé: fina, atravessando o slide todo. */
.slide::after { content: ''; position: absolute; left: 0; right: 0; bottom: 56px; height: 1px; background: var(--linha); }
.slide.cheio::after { background: rgba(255, 255, 255, .35); }

.titulo-secao {
  position: absolute; top: 132px; left: 0; right: 0; text-align: center;
  font-family: var(--display); font-size: 68px; line-height: 1; letter-spacing: .01em;
  color: var(--marca); text-transform: uppercase;
}

/* Capa: a cor toma o slide e a logo fica no centro. */
.capa { display: flex; align-items: center; justify-content: center; background: var(--marca); }
.capa img { max-width: 62%; max-height: 58%; object-fit: contain; }
.capa .nome { font-family: var(--display); font-size: 120px; color: var(--sobre-marca); text-align: center; line-height: 1.05; }
.capa .nome small { display: block; font-family: var(--texto); font-size: 54px; font-weight: 300; margin-top: 8px; letter-spacing: .01em; }

.carta { padding: 210px 216px 0; }
.carta h1 { font-size: 58px; font-weight: 400; letter-spacing: -.02em; }
.carta .sub { color: var(--cinza); font-size: 22px; line-height: 1.35; margin-top: 4px; }
.carta .saudacao { margin-top: 62px; font-size: 24px; font-weight: 700; }
.carta p.corpo { margin-top: 26px; font-size: 24px; line-height: 1.6; max-width: 1360px; }
.carta hr { margin-top: 64px; border: 0; border-top: 1px solid var(--linha); }

.bloco { position: absolute; left: 240px; right: 240px; top: 150px; height: 700px; border-radius: var(--raio); background: var(--marca); color: var(--sobre-marca); padding: 64px 72px; }
.bloco h2 { font-family: var(--display); font-size: 76px; line-height: 1; }
.bloco .papel-da-fonte { font-size: 20px; opacity: .75; margin-top: 10px; }
.amostras { display: grid; grid-template-columns: 1fr 1fr; gap: 42px 64px; margin-top: 52px; }
.amostra h3 { font-size: 30px; margin-bottom: 12px; }
.amostra .linha { display: flex; align-items: center; gap: 28px; border-bottom: 1px solid rgba(255,255,255,.35); padding-bottom: 18px; }
.amostra p { font-size: 19px; line-height: 1.45; flex: 1; }
.amostra .letra { font-size: 96px; line-height: .9; }
.explica { position: absolute; left: 240px; right: 240px; bottom: 116px; font-size: 19px; line-height: 1.55; }
.explica b { font-weight: 700; }

/* Paleta: colunas de cor dentro de um bloco arredondado, nome escrito na vertical. */
.paleta { position: absolute; left: 300px; right: 300px; top: 128px; bottom: 128px; border-radius: var(--raio); overflow: hidden; display: flex; }
.paleta .cor { flex: 1; position: relative; display: flex; align-items: flex-end; padding: 42px 36px; }
.paleta .cor span { writing-mode: vertical-rl; transform: rotate(180deg); font-size: 22px; line-height: 1.15; }

/* Grades de arte: logo, versões, aplicações, posts. */
.artes { position: absolute; left: 120px; right: 120px; top: 260px; bottom: 120px; display: grid; gap: 28px; align-content: center; }
.artes.um { grid-template-columns: 1fr; }
.artes.dois { grid-template-columns: 1fr 1fr; }
.artes.tres { grid-template-columns: repeat(3, 1fr); }
.arte { position: relative; border-radius: 20px; overflow: hidden; background: #f3f3f5; display: flex; align-items: center; justify-content: center; min-height: 200px; }
.arte img { width: 100%; height: 100%; object-fit: contain; }
.arte.foto img { object-fit: cover; }
.arte .legenda { position: absolute; left: 0; right: 0; bottom: 0; padding: 14px 18px; font-size: 17px; background: linear-gradient(transparent, rgba(0,0,0,.55)); color: #fff; }
.falta { display: flex; align-items: center; justify-content: center; height: 100%; color: var(--cinza); font-size: 22px; border: 2px dashed var(--linha); border-radius: 20px; }

/* Conceito, personalidade e público: texto grande, respirando. */
.texto-grande { position: absolute; left: 216px; right: 216px; top: 300px; }
.texto-grande p { font-size: 34px; line-height: 1.5; }
.palavras { display: flex; flex-wrap: wrap; gap: 16px; margin-top: 48px; }
.palavras span { font-family: var(--display); font-size: 30px; text-transform: uppercase; color: var(--marca); border: 2px solid var(--marca); border-radius: 999px; padding: 10px 26px; }

/* Fim: a cor de novo, com o contato. */
.fim { background: var(--marca); color: var(--sobre-marca); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 22px; }
.fim h2 { font-family: var(--display); font-size: 92px; text-transform: uppercase; }
.fim p { font-size: 28px; }

@media print {
  body { background: #fff; }
  .slide + .slide { margin-top: 0; }
}

@page {
  size: 1920px 1080px;
  margin: 0;
}
`;

const assinatura = (ano) => `<div class="assinatura"><span><b>${esc(MARCA.instagram || MARCA.nome)}</b></span><span>©${esc(ano)}</span></div>`;

function slideCapa(d, ano) {
  const logo = (d.artes.logo || [])[0];
  const miolo = logo
    ? `<img src="${esc(d.raiz + logo.arquivo)}" alt="${esc(d.titulo)}">`
    : `<div class="nome">${esc(d.titulo)}${d.subtitulo ? `<small>${esc(d.subtitulo)}</small>` : ''}</div>`;
  return `<section class="slide capa cheio">${miolo}</section>`;
}

function slideCarta(d, ano) {
  const nome = d.perfil && d.perfil.responde ? String(d.perfil.responde).split(/\s+/)[0] : '';
  return `<section class="slide">
  ${assinatura(ano)}
  <div class="carta">
    <h1>${esc(d.titulo)}</h1>
    <div class="sub">Projeto de identidade visual<br>&amp; Branding<br>©${esc(ano)}</div>
    <div class="saudacao">${nome ? `Prezada(o) ${esc(nome)},` : 'Olá,'}</div>
    <p class="corpo">${esc(d.conceito)}</p>
    <hr>
  </div>
</section>`;
}

function slideTextoGrande(titulo, texto, palavras, ano) {
  if (!texto && !(palavras || []).length) return '';
  return `<section class="slide">
  ${assinatura(ano)}
  <h2 class="titulo-secao">${esc(titulo)}</h2>
  <div class="texto-grande">
    ${texto ? `<p>${esc(texto)}</p>` : ''}
    ${(palavras || []).length ? `<div class="palavras">${palavras.map((p) => `<span>${esc(p)}</span>`).join('')}</div>` : ''}
  </div>
</section>`;
}

function slideArtes(titulo, artes, ano, { raiz, foto = false, falta = '' }) {
  const quantas = artes.length;
  const classe = quantas >= 3 ? 'tres' : quantas === 2 ? 'dois' : 'um';
  const miolo = quantas
    ? artes
        .map(
          (a) => `<figure class="arte${foto ? ' foto' : ''}"><img src="${esc(raiz + a.arquivo)}" alt="${esc(a.legenda || titulo)}">${a.legenda ? `<figcaption class="legenda">${esc(a.legenda)}</figcaption>` : ''}</figure>`,
        )
        .join('')
    : `<div class="falta">${esc(falta || 'falta subir a arte deste slide')}</div>`;
  return `<section class="slide">
  ${assinatura(ano)}
  <h2 class="titulo-secao">${esc(titulo)}</h2>
  <div class="artes ${classe}">${miolo}</div>
</section>`;
}

function slideFonte(fonte, papel, explicacao, ano, { display }) {
  if (!fonte) return '';
  const familia = display ? 'var(--display)' : 'var(--texto)';
  const amostra = (nome, estilo) => `<div class="amostra">
      <h3 style="font-family:${familia};${estilo}">${esc(nome)}</h3>
      <div class="linha">
        <p style="font-family:${familia};${estilo}">Lorem ipsum dolor sit amet consectetur. Condimentum mauris iaculis dolor semper neque. Odio et vitae viverra neque.</p>
        <div class="letra" style="font-family:${familia};${estilo}">A</div>
      </div>
    </div>`;
  return `<section class="slide">
  ${assinatura(ano)}
  <div class="bloco">
    <h2 style="font-family:${familia}">${esc(fonte)}</h2>
    <div class="papel-da-fonte">${esc(papel)}</div>
    <div class="amostras">
      ${amostra('Regular', 'font-weight:400')}
      ${amostra('Italic', 'font-style:italic')}
      ${amostra('Bold', 'font-weight:700')}
      ${amostra('Bold italic', 'font-weight:700;font-style:italic')}
    </div>
  </div>
  <p class="explica"><b>A ${esc(fonte)}</b> ${esc(explicacao || 'compõe a identidade da marca.')}</p>
</section>`;
}

function slidePaleta(paleta, ano) {
  if (!paleta.length) return '';
  const cores = paleta
    .map((c) => `<div class="cor" style="background:${esc(c.hex)};color:${contrasteSobre(c.hex)}"><span>${esc(c.nome)}${c.uso ? ` · ${esc(c.uso)}` : ''}</span></div>`)
    .join('');
  return `<section class="slide">
  ${assinatura(ano)}
  <div class="paleta">${cores}</div>
</section>`;
}

function slideFim(marca, ano) {
  return `<section class="slide fim cheio">
  <h2>Obrigado</h2>
  <p>${esc(marca.instagram || marca.nome)}${marca.whatsapp ? ` · ${esc(marca.whatsapp)}` : ''}</p>
</section>`;
}

/**
 * O deck inteiro, na ordem dos slides que sobraram.
 *
 * Slide sem conteúdo aparece com a moldura tracejada dizendo o que falta — é a diferença
 * entre "ainda não fiz" e "esqueci": o deck é o próprio checklist até estar pronto.
 */
function html(dados, { marca, raiz = '/', ano = new Date().getFullYear() }) {
  // A cor da marca vem escolhida do núcleo (a mais colorida da paleta), nunca "a primeira":
  // paleta costuma começar pelo branco de fundo, e o deck saía com a assinatura invisível.
  const principal = dados.corDaMarca || (dados.paleta || [])[0] || { hex: '#141416' };
  const d = { ...dados, raiz };
  const partes = [];

  for (const slide of dados.slides) {
    if (slide.id === 'capa') partes.push(slideCapa(d, ano));
    else if (slide.id === 'conceito') partes.push(slideCarta(d, ano));
    else if (slide.id === 'publico') partes.push(slideTextoGrande('Para quem fala', (slide.perfil || {}).quem, [], ano));
    else if (slide.id === 'personalidade') partes.push(slideTextoGrande('A personalidade', (slide.perfil || {}).palavras, (d.perfil && d.perfil.personalidade) || [], ano));
    else if (slide.id === 'logo') partes.push(slideArtes('A marca', d.artes.logo || [], ano, { raiz, falta: 'falta subir a logo' }));
    else if (slide.id === 'construcao') partes.push(slideArtes('Construção', d.artes.construcao || [], ano, { raiz }));
    else if (slide.id === 'versoes') partes.push(slideArtes('Versões', d.artes.versoes || [], ano, { raiz }));
    else if (slide.id === 'usos') partes.push(slideArtes('Respiro e usos', d.artes.usos || [], ano, { raiz }));
    else if (slide.id === 'cores') partes.push(slidePaleta(d.paleta || [], ano));
    else if (slide.id === 'tipografia') {
      partes.push(slideFonte(d.tipografia.display, 'Fonte Primária', d.tipografia.notasDisplay, ano, { display: true }));
      partes.push(slideFonte(d.tipografia.texto, 'Fonte Secundária', d.tipografia.notasTexto, ano, { display: false }));
    } else if (slide.id === 'grafismos') partes.push(slideArtes('Grafismos', d.artes.grafismos || [], ano, { raiz }));
    else if (slide.id === 'aplicacoes') partes.push(slideArtes('Aplicações', d.artes.aplicacoes || [], ano, { raiz, foto: true, falta: 'faltam as aplicações' }));
    else if (slide.id === 'posts') partes.push(slideArtes('A marca nas redes', d.posts || [], ano, { raiz, foto: true }));
    else if (slide.id === 'fim') partes.push(slideFim(marca, ano));
  }

  const fontes = (dados.fontesEmbutidas || [])
    .map((f) => `@font-face { font-family: '${esc(f.familia)}'; src: url('${esc(raiz + f.arquivo)}'); font-display: swap; }`)
    .join('\n');

  const css = CSS.replace(/\{\{marca\}\}/g, esc(principal.hex))
    .replace(/\{\{sobreMarca\}\}/g, contrasteSobre(principal.hex))
    .replace(/\{\{display\}\}/g, `'${esc(dados.tipografia.display || 'Montserrat')}', system-ui, sans-serif`)
    .replace(/\{\{texto\}\}/g, `'${esc(dados.tipografia.texto || 'Montserrat')}', system-ui, sans-serif`);

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=1920"><meta name="robots" content="noai, noimageai">
<meta name="robots" content="noindex, nofollow">
<title>${esc(dados.titulo)} · Identidade visual</title>
<style>${fontes}
${css}</style>
</head>
<body>
${partes.filter(Boolean).join('\n')}
</body>
</html>`;
}

module.exports = { html, CSS, contrasteSobre };
