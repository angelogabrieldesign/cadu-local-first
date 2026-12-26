'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ler = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
const TELA = ler('src/ui/render/app.js');

function corpoDe(inicio) {
  const i = TELA.indexOf(inicio);
  assert.ok(i >= 0, `não achei "${inicio}"`);
  return TELA.slice(i, TELA.indexOf('\n}\n', i));
}

test('o Calendário está no menu, na rota e na ponte', () => {
  assert.match(ler('src/ui/render/index.html'), /data-tela="calendario"/);
  assert.match(TELA, /\bcalendario: telaCalendario\b/);
  for (const canal of ['calendario', 'calendarioMover', 'calendarioHora', 'calendarioLegenda', 'calendarioPostado', 'calendarioPost']) {
    assert.match(ler('src/ui/preload.js'), new RegExp(`'${canal}'`), canal);
  }
});

test('soltar num dia chama o núcleo para mover; "sem data" tira o dia', () => {
  const corpo = corpoDe('async function telaCalendario(');
  assert.match(corpo, /addEventListener\('drop'/);
  assert.match(corpo, /chamar\('calendarioMover', \{ id, dia/);
  assert.match(corpo, /s\.semData\.map\(cartao\)\), null\)/, 'a coluna "sem data" solta com dia nulo');
  assert.match(corpo, /atrasados/);
});

test('a ficha da peça do Instagram ganha "Postar": legenda por rede, copiar e marcar postado', () => {
  const corpo = corpoDe('function secaoPostar(');
  assert.match(corpo, /chamar\('calendarioLegenda'/);
  assert.match(corpo, /chamar\('calendarioPostado'/);
  assert.match(corpo, /chamar\('copiar'/);
  assert.match(TELA, /p\.papel === 'instagram' \? secaoPostar\(/);
});

test('o post abre a gaveta rápida, com dia (o arrastar de quem usa teclado), e dela se chega à ficha inteira', () => {
  assert.match(corpoDe('async function telaCalendario('), /onclick: \(\) => abrirPost\(/);
  const gaveta = corpoDe('async function abrirPost(');
  assert.match(gaveta, /secaoPostar\(projetoId, dem, \{ comDia: true \}\)/);
  assert.match(gaveta, /abrirDemanda\(projetoId, demandaId\)/);
  assert.match(gaveta, /aoVoltar: postar\.redesenhar/, 'o que mudou na ficha de cima aparece ao voltar');
  const postar = corpoDe('function secaoPostar(');
  assert.match(postar, /chamar\('calendarioMover', \{ id: dem\.id, dia: v \|\| null \}/);
  assert.match(postar, /chamar\('calendarioHora'/);
});

test('sem o projeto do Instagram, a tela oferece o botão ou o cadastro, nunca um comando', () => {
  const corpo = corpoDe('const semProjetoInstagram = ');
  assert.match(corpo, /botaoCriarInstagram\(d/);
  assert.match(corpo, /novoCliente\(\{ eu: true \}\)/);
  assert.match(corpoDe('async function telaCalendario('), /if \(d\.instagram\.existe\) throw erro;\n\s+return .*semProjetoInstagram\(d\)/);
  assert.match(corpoDe('function novoCliente('), /pessoal: eu/);
});

test('14.3: a gaveta "Artes prontas", do Biel: buscar, juntar, escolher a peça, dispensar, e criar a "Posts"', () => {
  for (const canal of ['calendarioArtes', 'calendarioBuscarArtes', 'calendarioJuntar', 'calendarioDispensar', 'calendarioCriarPosts']) {
    assert.match(ler('src/ui/preload.js'), new RegExp(`'${canal}'`), canal);
  }
  const corpo = corpoDe('function artesProntas(');
  assert.match(corpo, /chamar\('calendarioJuntar', \{ pastaId/);
  assert.match(corpo, /chamar\('calendarioDispensar'/);
  assert.match(corpo, /chamar\('calendarioBuscarArtes'/);
  assert.match(corpo, /chamar\('calendarioCriarPosts'/);
  assert.match(corpoDe('async function telaCalendario('), /artesProntas\(/);
});

test('14.3: a sincronia de 10 em 10 minutos também busca as artes', () => {
  const main = ler('src/ui/main.js');
  const i = main.indexOf('async function rodarSincronia(');
  assert.match(main.slice(i, main.indexOf('\n}\n', i)), /calendarioArtes\.ler\([\s\S]*calendarioArtes\.receber\(/);
});
