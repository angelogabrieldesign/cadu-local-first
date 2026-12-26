'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const store = require('../src/core/store/base');
const portfolio = require('../src/core/portfolio');
const importar = require('../src/core/importar');

const DONO = '"owners":[{"id":100000001,"displayName":"Alex Nunes","url":"https:\\/\\/www.behance.net\\/estudioexemplo"}]';
const og = (titulo, imagem) => `<meta property="og:title" content="${titulo}" />${imagem ? `<meta property="og:image" content="${imagem}" />` : ''}`;

// PNG de 1×1 — o menor arquivo que o sips aceita converter.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

test('tipo de link: projeto e perfil do Behance, post e reel do Instagram; o resto não', () => {
  assert.strictEqual(importar.tipoDeLink('https://www.behance.net/gallery/200000001/Social-Media-Marca-Exemplo-D'), 'behance-projeto');
  assert.strictEqual(importar.tipoDeLink('https://behance.net/estudioexemplo'), 'behance-perfil');
  assert.strictEqual(importar.tipoDeLink('https://www.instagram.com/p/DAbc_12-x/?igsh=abc'), 'instagram-post');
  assert.strictEqual(importar.tipoDeLink('https://www.instagram.com/reel/DAbc12x/'), 'instagram-post');
  assert.strictEqual(importar.tipoDeLink('https://www.instagram.com/estudioexemplo/'), null, 'perfil do Instagram não lista posts sem login');
  assert.strictEqual(importar.tipoDeLink('https://malicioso.example/gallery/200000001/x'), null);
  assert.strictEqual(importar.tipoDeLink('não é link'), null);
});

test('o mesmo projeto colado com ?rastreio, sem www ou com barra no fim tem a mesma chave e o mesmo link', () => {
  const a = 'https://behance.net/gallery/200000001/Social-Media-Marca-Exemplo-D/?tracking_source=x#m';
  const b = 'https://www.behance.net/gallery/200000001/Outro-Titulo-Depois';
  assert.strictEqual(importar.chaveDoLink(a), 'behance:200000001');
  assert.strictEqual(importar.chaveDoLink(a), importar.chaveDoLink(b), 'título mudou, projeto é o mesmo');
  assert.strictEqual(importar.linkLimpo(a), 'https://www.behance.net/gallery/200000001/Social-Media-Marca-Exemplo-D');
  assert.strictEqual(importar.chaveDoLink('https://www.instagram.com/p/DAbc_12-x/?igsh=abc'), 'instagram:DAbc_12-x');
});

test('título do Behance: sai só o nome do dono, nunca um pedaço do projeto', () => {
  assert.strictEqual(importar.metadados(og('Social Media - Marca Exemplo D - Alex Nunes', 'https://cdn/x.png') + DONO, 'behance-projeto').titulo, 'Social Media - Marca Exemplo D');
  assert.strictEqual(importar.metadados(og('Landing Page - Dr. Exemplo') + DONO, 'behance-projeto').titulo, 'Landing Page - Dr. Exemplo');
  assert.strictEqual(importar.metadados(og('Social Media - Cl&#xed;nica Est&#xe9;tica', 'https://cdn/a.png?h=1&amp;w=2'), 'behance-projeto').imagem, 'https://cdn/a.png?h=1&w=2');
});

test('post do Instagram: a primeira linha da legenda vira o nome; sem capa, imagem nula', () => {
  const m = importar.metadados(og('Alex Nunes on Instagram: &quot;Identidade visual Lume\n\n#design&quot;'), 'instagram-post');
  assert.deepStrictEqual(m, { titulo: 'Identidade visual Lume', imagem: null });
});

test('perfil do Behance: projetos na ordem da página, sem repetir', () => {
  const html = '<a href="/gallery/200000001/Social-Media-Marca-Exemplo-D">x</a><a href="https://www.behance.net/gallery/200000001/Social-Media-Marca-Exemplo-D">y</a><a href="/gallery/200000003/Midia-Kit-Exemplo-2024">';
  assert.deepStrictEqual(importar.projetosDoPerfil(html).map((x) => [x.chave, x.nomeProvavel]), [
    ['behance:200000001', 'Social Media Marca Exemplo D'],
    ['behance:200000003', 'Midia Kit Exemplo 2024'],
  ]);
});

function ambiente() {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'design-importar-'));
  const base = store.baseVazia();
  portfolio.garantir(base);
  return { raiz, base, limpar: () => fs.rmSync(raiz, { recursive: true, force: true }) };
}

const fetchDeImagem = (tipo = 'image/png') => async () => ({ ok: true, status: 200, headers: { get: () => tipo }, arrayBuffer: async () => PNG });

test('projeto do link: baixa a capa para site/img/portfolio, guarda o link, e não aceita o mesmo link duas vezes', async () => {
  const { raiz, base, limpar } = ambiente();
  try {
    const lido = { tipo: 'behance-projeto', url: 'https://www.behance.net/gallery/200000002/Landing-Page', chave: 'behance:200000002', titulo: 'Landing Page - Dr. Exemplo', imagem: 'https://cdn/capa.png' };
    const item = await importar.projetoDoLink(base, { lido, raiz, fetch: fetchDeImagem() });
    assert.strictEqual(item.id, 'landing-page-dr-exemplo');
    assert.deepStrictEqual(item.imagens, ['img/portfolio/landing-page-dr-exemplo.png']);
    assert.ok(fs.existsSync(path.join(raiz, 'site', item.imagens[0])));
    assert.deepStrictEqual(item.links, [{ rede: 'behance', url: lido.url, chave: 'behance:200000002' }]);

    // Com outro nome e o projeto tirado do portfólio, continua sendo o mesmo link.
    portfolio.desativar(base, item.id);
    await assert.rejects(importar.projetoDoLink(base, { lido, nome: 'Outro nome', raiz, fetch: fetchDeImagem() }), /já está no portfólio/);
    assert.strictEqual(fs.existsSync(path.join(raiz, 'site', 'img', 'portfolio', 'outro-nome.png')), false, 'recusado antes de copiar imagem');
  } finally {
    limpar();
  }
});

test('link sem capa pede a imagem; capa que não é imagem é recusada antes de virar arquivo', async () => {
  const { raiz, base, limpar } = ambiente();
  try {
    const lido = { tipo: 'instagram-post', url: 'https://www.instagram.com/p/DAbc', chave: 'instagram:DAbc', titulo: 'Lume', imagem: null };
    await assert.rejects(importar.projetoDoLink(base, { lido, raiz }), /escolha a imagem/);

    const comCapa = { ...lido, imagem: 'https://cdn/erro' };
    await assert.rejects(importar.projetoDoLink(base, { lido: comCapa, raiz, fetch: fetchDeImagem('text/html') }), /não é imagem/);
    assert.strictEqual(portfolio.listar(base).some((x) => x.nome === 'Lume'), false);

    const arquivo = path.join(raiz, 'escolhida.png');
    fs.writeFileSync(arquivo, PNG);
    const item = await importar.projetoDoLink(base, { lido, arquivo, raiz });
    assert.strictEqual(item.links[0].rede, 'instagram');

    const semRede = async () => { throw new Error('não devia baixar'); };
    const outro = { ...lido, url: 'https://www.instagram.com/p/DXyz', chave: 'instagram:DXyz', titulo: 'Lume 2', imagem: 'https://cdn/capa.png' };
    assert.ok(await importar.projetoDoLink(base, { lido: outro, arquivo, raiz, fetch: semRede }));
  } finally {
    limpar();
  }
});

test('vincular um projeto que já existe; o mesmo link não fica em dois projetos', () => {
  const base = store.baseVazia();
  portfolio.garantir(base);
  const link = { url: 'https://www.behance.net/gallery/1/Aurora', chave: 'behance:1' };
  portfolio.vincular(base, 'marca-a', link);
  portfolio.vincular(base, 'marca-a', link);
  assert.strictEqual(portfolio.buscar(base, 'marca-a').links.length, 1, 'vincular de novo não duplica');
  assert.throws(() => portfolio.vincular(base, 'marca-b', link), /já está em "Marca Exemplo A"/);
  assert.strictEqual(portfolio.desvincular(base, 'marca-a', 'behance:1').links.length, 0);
  // A proposta leva a cópia: mexer no link depois não muda a proposta já gerada.
  portfolio.vincular(base, 'marca-a', link);
  const copia = portfolio.paraProposta(base, ['marca-a'])[0];
  portfolio.buscar(base, 'marca-a').links[0].url = 'mudou';
  assert.strictEqual(copia.links[0].url, link.url);
});

test('título sem letra nem número é recusado ANTES de gravar imagem', async () => {
  const { raiz, base, limpar } = ambiente();
  try {
    const lido = { tipo: 'instagram-post', url: 'https://www.instagram.com/p/DEmoji', chave: 'instagram:DEmoji', titulo: '✨🎨', imagem: 'https://cdn/capa.png' };
    await assert.rejects(importar.projetoDoLink(base, { lido, raiz, fetch: fetchDeImagem() }), /dê um nome/);
    assert.strictEqual(fs.existsSync(path.join(raiz, 'site', 'img', 'portfolio')), false, 'nenhum arquivo órfão');
  } finally {
    limpar();
  }
});
