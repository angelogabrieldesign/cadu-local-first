'use strict';

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const logo = require('../src/core/logo');

const CLI = path.join(__dirname, '..', 'src', 'cli', 'index.js');
const criadas = [];
const temp = (nome) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), `design-9-1-peneira-${nome}-`));
  criadas.push(d);
  return d;
};
after(() => { for (const d of criadas) fs.rmSync(d, { recursive: true, force: true }); });
const CASA = temp('casa');

function erroDa(args, env) {
  try {
    execFileSync(process.execPath, [CLI, ...args], { encoding: 'utf8', stdio: 'pipe', env: { ...process.env, HOME: CASA, ...env } });
  } catch (e) {
    return String(e.stderr);
  }
  throw new Error('o comando devia ter falhado');
}

const ILLUSTRATOR = `<?xml version="1.0" encoding="utf-8"?>
<!-- Generator: Adobe Illustrator 16.0.0, SVG Export Plug-In . SVG Version: 6.00 Build 0)  -->
<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd" [
	<!ENTITY ns_extend "http://ns.adobe.com/Extensibility/1.0/">
	<!ENTITY ns_ai "http://ns.adobe.com/AdobeIllustrator/10.0/">
	<!ENTITY ns_graphs "http://ns.adobe.com/Graphs/1.0/">
	<!ENTITY ns_vars "http://ns.adobe.com/Variables/1.0/">
	<!ENTITY ns_imrep "http://ns.adobe.com/ImageReplacement/1.0/">
	<!ENTITY ns_sfw "http://ns.adobe.com/SaveForWeb/1.0/">
	<!ENTITY ns_custom "http://ns.adobe.com/GenericCustomNamespace/1.0/">
	<!ENTITY ns_adobe_xpath "http://ns.adobe.com/XPath/1.0/">
	<!ENTITY ns_svg "http://www.w3.org/2000/svg">
	<!ENTITY ns_xlink "http://www.w3.org/1999/xlink">
]>
<svg version="1.1" id="Layer_1" xmlns:x="&ns_extend;" xmlns:i="&ns_ai;" xmlns:graph="&ns_graphs;"
	 xmlns="&ns_svg;" xmlns:xlink="&ns_xlink;" x="0px" y="0px" width="200px" height="100px"
	 viewBox="0 0 200 100" enable-background="new 0 0 200 100" xml:space="preserve">
<switch>
	<foreignObject requiredExtensions="&ns_ai;" x="0" y="0" width="1" height="1">
		<i:pgfRef  xlink:href="#adobe_illustrator_pgf"></i:pgfRef>
	</foreignObject>
	<g i:extraneous="self">
		<style type="text/css">
			.st0{fill:#E4572E;}
			.st1{fill:#17BEBB;}
		</style>
		<rect x="10" y="10" class="st0" width="80" height="80"/>
		<circle class="st1" cx="150" cy="50" r="38"/>
	</g>
</switch>
<i:pgf  id="adobe_illustrator_pgf">
	<![CDATA[ eJzsvVmTHMeRJvjeZvkHfiv2kh7jVR0dP4CFTQhOPOPPgkvbmREL3q2wo0gApgcD ]]>
</i:pgf>
</svg>`;

test('M-1: o SVG do Illustrator entra, resolve as entidades e sai SVG desenhável', () => {
  const l = logo.limpar(ILLUSTRATOR);
  assert.doesNotMatch(l, /&ns_|DOCTYPE|ENTITY/);
  assert.match(l, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
  assert.doesNotMatch(l, /foreignObject|i:pgf|pgfRef|i:extraneous|<switch|enable-background/);
  assert.match(l, /<rect x="10" y="10" class="st0"/);
  assert.match(l, /\.st0\{fill:#E4572E;\}/);
  assert.equal(logo.conferirXml(l), true);
  assert.equal(logo.limpar(l), l, 'a peneira aplicada duas vezes dá o mesmo texto (id estável)');
  // as cores saem das classes do <style>, não do "preto padrão"
  assert.deepEqual(logo.formas(l).map((f) => f.cor), ['#E4572E', '#17BEBB']);
  const dir = temp('ai');
  const r = logo.importar({ dir, texto: ILLUSTRATOR, nome: 'marca-ai.svg' });
  assert.deepEqual(r.avisos, []);
  assert.deepEqual({ largura: r.largura, altura: r.altura }, { largura: 200, altura: 100 });
});

test('M-1: entidade externa (XXE), de parâmetro, aninhada ou não declarada é recusada com mensagem', () => {
  const doc = (subset, corpo = '&x;') => `<!DOCTYPE svg [${subset}]><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><title>${corpo}</title></svg>`;
  assert.throws(() => logo.limpar(doc('<!ENTITY x SYSTEM "file:///etc/passwd">')), /entidade externa &x; \(SYSTEM\)/);
  assert.throws(() => logo.limpar(doc('<!ENTITY x PUBLIC "-//x" "http://fora.com/x">')), /entidade externa &x; \(PUBLIC\)/);
  assert.throws(() => logo.limpar(doc('<!ENTITY % p SYSTEM "http://fora.com/p.dtd"> %p;')), /entidade de parâmetro/);
  // billion laughs: entidade dentro de entidade
  assert.throws(() => logo.limpar(doc('<!ENTITY a "lol"><!ENTITY x "&a;&a;&a;">')), /tem outra entidade ou marcação dentro/);
  assert.throws(() => logo.limpar(doc('<!ENTITY x "<script>alert(1)</script>">')), /marcação dentro/);
  // em largura: muitas chamadas de uma entidade grande também param
  const grande = 'a'.repeat(4000);
  assert.throws(() => logo.limpar(doc(`<!ENTITY x "${grande}">`, '&x;'.repeat(300))), /vezes demais/);
  assert.throws(() => logo.limpar(doc('', '&naoexiste;')), /&naoexiste; que não foi declarada/);
  assert.throws(() => logo.limpar(doc('', 'a & b')), /"&" solto/);
});

test('M-1: pela CLI, o erro da entidade externa aparece com texto, e nada é gravado', () => {
  const dados = temp('xxe-dados');
  const f = path.join(temp('xxe'), 'x.svg');
  fs.writeFileSync(f, '<!DOCTYPE svg [<!ENTITY x SYSTEM "file:///etc/passwd">]><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><title>&x;</title></svg>');
  const erro = erroDa(['logo', 'importar', f], { DESIGN_DIR_DADOS: dados });
  assert.match(erro, /✗ o SVG declara a entidade externa/);
  assert.equal(fs.existsSync(path.join(dados, 'logos')), false);
});

const PERIGOS = {
  'script com prefixo de namespace (XHTML)': '<h:script xmlns:h="http://www.w3.org/1999/xhtml">fetch("http://isca/1")</h:script>',
  'script SVG com prefixo': '<s:script xmlns:s="http://www.w3.org/2000/svg">fetch("http://isca/2")</s:script>',
  'iframe com prefixo': '<h:iframe xmlns:h="http://www.w3.org/1999/xhtml" src="http://isca/3"/>',
  'href do xlink com prefixo próprio': '<use xmlns:k="http://www.w3.org/1999/xlink" k:href="http://isca/4.svg#x"/>',
  'referência numérica em href': '<a xmlns:k="http://www.w3.org/1999/xlink" k:href="&#106;avascript:fetch(1)"><rect width="1" height="1"/></a>',
  'set mexendo em href com referência numérica': '<a><set attributeName="&#104;ref" to="&#106;avascript:fetch(1)"/><rect width="1" height="1"/></a>',
  '@import com escape de CSS': '<style>@\\69mport "http://isca/5.css"; rect{fill:red}</style>',
  'url() com escape de CSS no style=': '<rect width="1" height="1" style="fill:u\\72l(http://isca/6#g)"/>',
};

for (const [nome, trecho] of Object.entries(PERIGOS)) {
  test(`M-2: ${nome} não passa`, () => {
    const l = logo.limpar(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">${trecho}<rect id="fica" width="2" height="2"/></svg>`);
    assert.doesNotMatch(l, /isca|javascript|script|iframe|@import|<set\b|&#/i, l);
    assert.match(l, /<rect id="fica"/);
    assert.equal(logo.conferirXml(l), true);
  });
}

test('L-2: DOCTYPE, iframe/embed/object/animação e javascript: fora do href também saem', () => {
  const l = logo.limpar(`<!DOCTYPE svg [<!ENTITY a "ok">]><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">
    <iframe src="http://isca/7"/><embed src="http://isca/8"/><object data="http://isca/9"/>
    <animate attributeName="fill" to="red"/><animateTransform attributeName="transform"/><feImage href="http://isca/10"/>
    <rect width="1" height="1" fill="javascript:alert(1)" filter="java&#x09;script:x" onclick="x()" onmouseover="y()"/>
    <image href="http://isca/11.png" width="1" height="1"/><image href="data:image/svg+xml;base64,PHN2Zz4=" width="1" height="1"/>
    <title>&a;</title></svg>`);
  assert.doesNotMatch(l, /DOCTYPE|ENTITY|isca|iframe|embed|object|animate|feImage|javascript|onclick|onmouseover|<image/i, l);
  assert.match(l, /<title>ok<\/title>/);
});

test('M-2: o que é de dentro fica — gradiente, máscara, use interno, imagem raster embutida, xml:space', () => {
  const l = logo.limpar(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 10 10" xml:space="preserve">
    <defs><linearGradient id="g"><stop offset="0" stop-color="#fff"/></linearGradient><mask id="m"><rect width="5" height="5" fill="#fff"/></mask></defs>
    <rect width="5" height="5" fill="url(#g)" mask="url(#m)"/><use xlink:href="#g"/><image xlink:href="data:image/png;base64,iVBORw0KGgo=" width="1" height="1"/></svg>`);
  assert.match(l, /xml:space="preserve"/);
  assert.match(l, /fill="url\(#g\)" mask="url\(#m\)"/);
  assert.match(l, /<use href="#g"\/>/);
  assert.match(l, /<image href="data:image\/png;base64,iVBORw0KGgo="/);
});

test('re-QA N-1: escape de CSS encadeado (\\5c) não esconde @import nem url(), no <style> e no style=', () => {
  const formas = [
    '<style>@\\5c 69mport "http://isca/1.css"; rect{fill:red}</style>',
    '<style>@\\5c 5c 69mport "http://isca/2.css";</style>',
    '<style>rect{fill:u\\5c 72l(http://isca/3#g)}</style>',
    '<rect width="1" height="1" style="fill:u\\5c 72l(http://isca/4#g)"/>',
    '<rect width="1" height="1" fill="u\\5c 5c 5c 72l(http://isca/5#g)"/>',
    '<rect width="1" height="1" style="background:u\\5c\\37 2l(http://isca/6)"/>',
  ];
  for (const f of formas) {
    const l = logo.limpar(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1">${f}</svg>`);
    assert.doesNotMatch(l, /isca|import|url\(http|\\/i, `${f} → ${l}`);
  }
  // o CSS de verdade continua de pé
  assert.equal(logo.limparCss('rect{fill:url(#g)} .a\\:b{fill:#fff}'), 'rect{fill:url(#g)} .a:b{fill:#fff}');
});

test('M-2: href de um namespace que não é o do xlink não vira href', () => {
  const l = logo.limpar('<svg xmlns="http://www.w3.org/2000/svg" xmlns:o="urn:outro" viewBox="0 0 1 1"><defs><rect id="g" width="1" height="1"/></defs><use o:href="#g"/></svg>');
  assert.match(l, /<use\/>/);
});

test('SVG quebrado: o motivo sai no erro (prefixo não declarado, atributo repetido, sem fim)', () => {
  assert.throws(() => logo.limpar('<svg xmlns="http://www.w3.org/2000/svg"><x:g/></svg>'), /prefixo "x:"/);
  assert.throws(() => logo.limpar('<svg xmlns="http://www.w3.org/2000/svg" a="1" a="2"></svg>'), /aparece duas vezes/);
  assert.throws(() => logo.limpar('<svg xmlns="http://www.w3.org/2000/svg"><g>'), /abre e não fecha/);
  assert.throws(() => logo.limpar('<svg xmlns="http://www.w3.org/1999/xhtml"></svg>'), /namespace/);
});

test('M-3: SVG acima de 2 MB é recusado com o tamanho, pela CLI (antes de ler) e pelo núcleo', () => {
  const dados = temp('grande-dados');
  const f = path.join(temp('grande'), 'pesada.svg');
  const pesado = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><image width="1" height="1" href="data:image/png;base64,${'A'.repeat(2.2 * 1024 * 1024)}"/></svg>`;
  fs.writeFileSync(f, pesado);
  assert.match(erroDa(['logo', 'importar', f], { DESIGN_DIR_DADOS: dados }), /tem 2,2 MB e o limite é 2 MB/);
  assert.throws(() => logo.importar({ dir: dados, texto: pesado }), /limite é 2 MB/);
  assert.equal(fs.existsSync(path.join(dados, 'logos')), false);
  // no limite, entra
  const justo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1"/><rect width="1" height="1"/><desc>${'a'.repeat(1024 * 1024)}</desc></svg>`;
  assert.match(logo.importar({ dir: dados, texto: justo }).id, /^logo-/);
});

test('L-4: a última importada é a do instante mais novo, mesmo no mesmo minuto', () => {
  const dir = temp('ordem');
  const svg = (cor) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect fill="${cor}" width="1" height="1"/><rect width="1" height="1"/></svg>`;
  const ids = ['#111', '#222', '#333', '#444'].map((c, i) => logo.importar({ dir, texto: svg(c), em: '2026-09-30T10:00', instante: 1000 + i }).id);
  assert.equal(logo.listar(dir)[0].id, ids[3]);
  assert.equal(logo.buscar(dir).id, ids[3]);
  // importar de novo a primeira a torna a última
  logo.importar({ dir, texto: svg('#111'), em: '2026-09-30T10:00', instante: 2000 });
  assert.equal(logo.buscar(dir).id, ids[0]);
});
