'use strict';

/**
 * A página que o cliente abre.
 */

const { test } = require('node:test');
const assert = require('node:assert');
const vm = require('node:vm');
const propostas = require('../src/core/propostas');
const pagina = require('../src/core/pagina');

const MARCA = { ...require('../src/core/marca').MARCA, whatsapp: '(71) 98888-7777' };

const umaProposta = (extra = {}) =>
  propostas.criar({}, {
    cliente: 'Igor Teste',
    marcados: [{ id: 'logo' }, { id: 'completa' }],
    extras: [{ nome: 'Cartão de visita', valor: '149,90' }],
    em: '2026-09-16',
    ...extra,
  });

test('o total que o navegador calcula é o mesmo de propostas.totalDaEscolha', () => {
  const p = umaProposta();
  const d = { numero: p.numero, whatsapp: MARCA.whatsapp, opcoes: p.opcoes, adicionais: p.adicionais };
  for (const [op, ads] of [[0, []], [1, []], [0, [0]], [1, [0, 0]]]) {
    const a = pagina.montarAceite(d, op, ads);
    assert.deepStrictEqual({ unico: a.unico, mensal: a.mensal, aConsultar: a.aConsultar }, propostas.totalDaEscolha(p, op, ads));
  }
});

test('a mensagem do WhatsApp diz qual proposta, o que foi escolhido e o total', () => {
  const p = umaProposta();
  const a = pagina.montarAceite({ numero: p.numero, whatsapp: MARCA.whatsapp, opcoes: p.opcoes, adicionais: p.adicionais }, 1, [0]);
  assert.strictEqual(a.texto, 'Olá! Vamos seguir: eu aceito a proposta 2026-001 — Identidade Completa + Cartão de visita. Total: R$ 1.149,90.');
  assert.ok(a.url.startsWith('https://wa.me/5571988887777?text='));
  assert.strictEqual(decodeURIComponent(a.url.split('text=')[1]), a.texto);
});

test('o código injetado na página funciona sozinho, sem nada do Node', () => {
  // É o que o navegador recebe: se montarAceite dependesse de algo de fora, quebraria só
  // no celular do cliente, e nenhum outro teste veria.
  const h = pagina.html(umaProposta(), { hoje: '2026-09-16', marca: MARCA });
  const script = /<script>\n([\s\S]*?)<\/script>/.exec(h)[1];
  const funcoes = /var numeroWa = [\s\S]*?\n  var d = /.exec(script)[0].replace(/\n  var d = $/, '');
  const ctx = vm.createContext({});
  vm.runInContext(`${funcoes}; this.r = montarAceite({ numero: '2026-001', whatsapp: '71988887777', opcoes: [{ nome: 'A', valor: 10 }], adicionais: [{ nome: 'B', valor: 2.5 }] }, 0, [0]);`, ctx);
  assert.strictEqual(ctx.r.unico, 12.5);
  assert.ok(ctx.r.url.startsWith('https://wa.me/5571988887777'));
});

test('o script da página sobrevive ao __name que o empacotador do wrangler insere', () => {
  const h = pagina.html(umaProposta(), { hoje: '2026-09-16', marca: MARCA });
  const script = /<script>\n([\s\S]*?)<\/script>/.exec(h)[1];
  const empacotado = script.replace(/(function montarAceite\([^)]*\) \{)/, '$1 __name(montarAceite, "montarAceite");');
  assert.notStrictEqual(empacotado, script, 'a simulação precisa ter inserido o __name');
  const trecho = /\(function \(\) \{\n([\s\S]*?)\n  var d = /.exec(empacotado)[1];
  const ctx = vm.createContext({});
  vm.runInContext(`${trecho}; this.r = montarAceite({ numero: "1", whatsapp: "71988887777", opcoes: [{ nome: "A", valor: 5 }], adicionais: [] }, 0, []);`, ctx);
  assert.strictEqual(ctx.r.unico, 5);
});

test('número do WhatsApp: põe o 55 só quando falta — inclusive para o DDD 55', () => {
  assert.strictEqual(pagina.numeroWa('(71) 98888-7777'), '5571988887777');
  assert.strictEqual(pagina.numeroWa('+55 71 98888-7777'), '5571988887777');
  assert.strictEqual(pagina.numeroWa('(55) 99999-8888'), '5555999998888', 'DDD 55 de Santa Maria não é o código do país');
  assert.strictEqual(pagina.numeroWa(''), '');
});

test('nome de cliente não vira HTML nem fecha o <script> dos dados', () => {
  const p = umaProposta({ cliente: 'Ana </script><img src=x onerror=alert(1)>', extras: [{ nome: '<b>x</b>', valor: 1 }] });
  const h = pagina.html(p, { hoje: '2026-09-16', marca: MARCA });
  assert.ok(!h.includes('<img src=x'));
  assert.ok(!h.includes('<b>x</b>'));
  // Cinco: liga-animação, dados, aceite, animação e relevo. Um sexto seria o nome do cliente.
  assert.strictEqual((h.match(/<\/script>/g) || []).length, 5, 'só os fechamentos que a própria página escreve');
  const json = /<script type="application\/json" id="dados">([\s\S]*?)<\/script>/.exec(h)[1];
  assert.strictEqual(JSON.parse(json).adicionais[0].nome, '<b>x</b>', 'o dado chega íntegro ao navegador');
  // Nem um `<` cru: `<!--<script>` dentro de um script embaralha o parser mesmo sem `>`.
  assert.ok(!json.includes('<'));
});

test('a marcação **negrito** é aplicada depois de escapar', () => {
  assert.strictEqual(pagina.fmt('**08 <aplicações>**'), '<strong>08 &lt;aplicações&gt;</strong>');
});

test('a página traz capa, data, opções, adicionais e validade', () => {
  const h = pagina.html(umaProposta(), { hoje: '2026-09-16', marca: MARCA });
  assert.ok(h.includes('<strong>Cliente:</strong> Igor Teste - <strong>Data:</strong> 16.09.2026'));
  assert.ok(h.includes('Proposta Comercial - 2026'));
  assert.ok(h.includes('Identidade Visual'), 'modelo de identidade visual traz as telas do serviço');
  assert.ok(h.includes('R$ 500,00') && h.includes('R$ 1.000,00'));
  assert.ok(h.includes('Entrega em até <strong>5 dias</strong> úteis'));
  assert.ok(h.includes('name="opcao" value="1"'));
  assert.ok(h.includes('Cartão de visita'));
  assert.ok(h.includes('válida até 1 de outubro de 2026'));
  assert.ok(h.includes('id="aceitar"'));
});

test('com uma opção só, ela já vem escolhida e o seletor some', () => {
  const h = pagina.html(umaProposta({ marcados: [{ id: 'logo' }] }), { hoje: '2026-09-16', marca: MARCA });
  assert.ok(h.includes('<label class="escolher" hidden><input type="radio" name="opcao" value="0" checked>'));
});

test('serviço sem narrativa cadastrada não traz telas de identidade visual', () => {
  const p = umaProposta();
  p.modelos = [];
  assert.ok(!pagina.html(p, { hoje: '2026-09-16', marca: MARCA }).includes('Por que ter uma identidade visual?'));
});

test('--sem tira exatamente as seções pedidas, e só elas', () => {
  const cheia = pagina.html(umaProposta(), { hoje: '2026-09-16', marca: MARCA });
  const marcas = { 'quem-sou': 'Quem sou <strong>eu</strong>?', 'sobre-servico': 'class="tela escura sobre"', 'por-que': 'Por que ter uma identidade visual?', etapas: 'class="linha-tempo"', portfolio: 'Portfólio<br>de projetos', pagamento: 'Como funciona o pagamento?', assinatura: 'class="tela fim"' };
  for (const [secao, marca] of Object.entries(marcas)) {
    assert.ok(cheia.includes(marca), `a proposta cheia deveria ter ${secao}`);
    const sem = pagina.html(umaProposta({ ocultar: [secao] }), { hoje: '2026-09-16', marca: MARCA });
    assert.ok(!sem.includes(marca), `--sem ${secao} não tirou a seção`);
    for (const [outra, marcaOutra] of Object.entries(marcas)) if (outra !== secao) assert.ok(sem.includes(marcaOutra), `--sem ${secao} tirou ${outra} junto`);
    assert.ok(sem.includes('id="aceitar"') && sem.includes('Investimento'), 'capa, investimento e aceite sempre ficam');
  }
});

test('sem a tela de pagamento, a observação vai para o fechamento em vez de sumir', () => {
  const h = pagina.html(umaProposta({ ocultar: ['pagamento'], observacao: 'Inclui **2 revisões**.' }), { hoje: '2026-09-16', marca: MARCA });
  assert.ok(h.includes('<p class="resumo-escolha obs-final" data-a="sobe" style="--i:1">Inclui <strong>2 revisões</strong>.</p>'));
});

test('seção personalizada: título, parágrafos e lista, com o texto escapado', () => {
  const p = umaProposta({ secoesPersonalizadas: [{ titulo: 'Para a <Clínica>', texto: ['Pensei em **três frentes**:', '- Marca', '- Site', 'Fechamos?'] }, { titulo: 'Segunda', texto: ['ok'] }] });
  const h = pagina.html(p, { hoje: '2026-09-16', marca: MARCA });
  assert.ok(h.includes('Para a &lt;Clínica&gt;'));
  assert.match(h, /<p data-a="sobe" style="--i:1">Pensei em <strong>três frentes<\/strong>:<\/p><ul class="lista-personalizada"[^>]*><li>Marca<\/li><li>Site<\/li><\/ul><p[^>]*>Fechamos\?<\/p>/);
  assert.match(h, /class="tela escura personalizada"[\s\S]*class="tela clara personalizada"/, 'alterna escura e clara');
  assert.ok(h.indexOf('Para a &lt;Clínica&gt;') < h.indexOf('Portfólio<br>de projetos'), 'entra antes do portfólio');
});

test('seção personalizada na fonte da capa: título na mesma classe, sem fonte própria no CSS', () => {
  const h = pagina.html(umaProposta({ secoesPersonalizadas: [{ titulo: 'Minha seção', texto: ['ok'] }] }), { hoje: '2026-09-16', marca: MARCA });
  const capa = /<section class="tela escura capa[\s\S]*?<h1 class="([^"]+)"/.exec(h)[1];
  const secao = /<section class="tela escura personalizada">[\s\S]*?<h2 class="([^"]+)"/.exec(h)[1];
  assert.strictEqual(secao, capa);
  const regras = h.match(/\.(personalizada|lista-personalizada)[^{]*\{[^}]*\}/g) || [];
  assert.ok(regras.length > 0);
  assert.ok(regras.every((r) => !/font-family|font:/.test(r)), regras.join('\n'));
  assert.match(h, /<link rel="preload" href="\/fontes\/montserrat-normal\.woff2" as="font"/);
});

test('proposta gerada antes das seções (com modelo único) continua abrindo igual', () => {
  const p = umaProposta();
  delete p.modelos; delete p.ocultar; delete p.secoesPersonalizadas;
  p.modelo = 'identidade-visual';
  assert.ok(pagina.html(p, { hoje: '2026-09-16', marca: MARCA }).includes('Por que ter uma identidade visual?'));
});

test('vencida não oferece aceite, só conversa', () => {
  const h = pagina.html(umaProposta(), { hoje: '2026-10-02', marca: MARCA });
  assert.ok(!h.includes('eu aceito'));
  assert.ok(!h.includes('id="aceitar"'));
  assert.ok(h.includes('venceu em <strong>1 de outubro de 2026</strong>'));
  assert.ok(h.includes('Conversar sobre a proposta'));
  assert.ok(pagina.html(umaProposta(), { hoje: '2026-10-01', marca: MARCA }).includes('id="aceitar"'), 'o último dia ainda vale');
});

test('sem WhatsApp configurado não há botão quebrado', () => {
  const h = pagina.html(umaProposta(), { hoje: '2026-09-16', marca: { ...MARCA, whatsapp: '' } });
  assert.ok(!h.includes('id="aceitar"'));
  assert.ok(!pagina.expirada({ marca: { ...MARCA, whatsapp: '' } }).includes('wa.me'));
});

test('a página não carrega nada de fora, e os links saem só para o WhatsApp e as redes dele', () => {
  const h = pagina.html(umaProposta(), { hoje: '2026-09-16', marca: MARCA }) + pagina.expirada({ marca: MARCA });
  // O que o navegador baixa sozinho: src, url() e <link href>. Tudo precisa ser local.
  const carregados = [...h.matchAll(/src=["']?(?:https?:)?\/\/[^"' >]+|url\(['"]?https?:[^)]+|<link[^>]+href=["']?(?:https?:)?\/\//g)].map((m) => m[0]);
  assert.deepStrictEqual(carregados, []);
  const destinos = [...new Set([...h.matchAll(/<a [^>]*href="(https?:\/\/[^"\/]+)/g)].map((m) => m[1]))].sort();
  const redes = MARCA.redes.filter((r) => r.url && !r.oculta).map((r) => r.url.match(/^https?:\/\/[^/]+/)[0]);
  assert.deepStrictEqual(destinos, [...new Set(['https://wa.me', 'https://www.instagram.com', ...redes])].sort());
});

test('o @estudioexemplo é clicável em todas as telas e abre em outra aba', () => {
  const h = pagina.html(umaProposta(), { hoje: '2026-09-16', marca: MARCA });
  const arrobas = (h.match(/<span class="arroba">/g) || []).length;
  const links = (h.match(/<span class="arroba"><a href="https:\/\/www\.instagram\.com\/estudioexemplo\/" target="_blank" rel="noopener">@estudioexemplo<\/a><\/span>/g) || []).length;
  assert.ok(arrobas > 5);
  assert.strictEqual(links, arrobas, 'algum @ da faixa ficou sem link');
  assert.match(h, /<p class="topo"[^>]*><a href="https:\/\/www\.instagram\.com/);
  assert.match(h, /<a href="https:\/\/www\.instagram\.com\/estudioexemplo\/"[^>]*>@estudioexemplo<\/a>/);
  // Sem endereço configurado, o @ volta a ser texto — nunca um link vazio.
  const semUrl = pagina.html(umaProposta(), { hoje: '2026-09-16', marca: { ...MARCA, instagramUrl: '', redes: [] } });
  assert.ok(!semUrl.includes('instagram.com'));
  assert.ok(!/<a href=""/.test(semUrl), 'link vazio no @');
  assert.ok(semUrl.includes('<span class="arroba">@estudioexemplo</span>'));
});

test('o WhatsApp do botão é o da marca', () => {
  const { MARCA: real } = require('../src/core/marca');
  assert.strictEqual(pagina.numeroWa(real.whatsapp), '5511900000000');
});

test('pedir a página sem "hoje" falha alto, em vez de usar o relógio errado', () => {
  assert.throws(() => pagina.html(umaProposta(), { marca: MARCA }), /hoje/);
});

test('a capa avisa que a proposta é interativa e aponta os botões verdes', () => {
  const h = pagina.html(umaProposta(), { hoje: '2026-09-16', marca: MARCA });
  assert.match(h, /class="aviso-interativo"[\s\S]*Esta proposta é interativa[\s\S]*botões verdes/);
  assert.ok(h.includes('<span class="t-escolher">Quero esta opção</span>'));
  assert.ok(!pagina.html(umaProposta(), { hoje: '2026-10-02', marca: MARCA }).includes('class="aviso-interativo"'), 'vencida não convida a escolher');
});

test('animação: o conteúdo só esconde com JS rodando, e a trava mostra tudo se nada ficar visível', () => {
  const h = pagina.html(umaProposta(), { hoje: '2026-09-16', marca: MARCA });
  // Toda regra que esconde (opacity: 0) precisa estar presa à classe js.
  // Sem comentários, e só os quadros de @keyframes ficam de fora (0%, 100%, from, to).
  const css = /<style>([\s\S]*?)<\/style>/.exec(h)[1].replace(/\/\*[\s\S]*?\*\//g, '');
  // Blocos @keyframes descrevem quadros de animação, não escondem conteúdo: saem da varredura.
  const semQuadros = css.replace(/@keyframes[^{]*\{(?:[^{}]*\{[^}]*\})*\s*\}/g, '');
  const escondem = [...semQuadros.matchAll(/([^{}]+)\{[^}]*opacity:\s*0[;\s}]/g)].map((m) => m[1].trim()).filter((sel) => !/^(from|to|[\d.]+%)$/.test(sel));
  assert.ok(escondem.length > 0);
  for (const sel of escondem) assert.match(sel, /^\.js /, `"${sel}" esconde conteúdo sem depender do JS`);
  // A trava vem no <head>, antes do conteúdo, e desliga a animação se ela não confirmar.
  const head = /<head>([\s\S]*?)<\/head>/.exec(h)[1];
  assert.match(head, /classList\.add\('js'\)[\s\S]*setTimeout[\s\S]*__animacao[\s\S]*\.visivel[\s\S]*classList\.remove\('js'\)/);
  assert.match(h, /window\.__animacao = true/);
  assert.match(h, /prefers-reduced-motion: reduce[\s\S]*animation: none !important/);
});

test('a animação também está na página de proposta expirada', () => {
  assert.match(pagina.expirada({ marca: MARCA }), /window\.__animacao = true/);
});

test('o portfólio vem da proposta, na ordem dela; sem projetos, sem telas de portfólio', () => {
  const p = umaProposta({ portfolioIds: ['marca-d', 'marca-a'] });
  const h = pagina.html(p, { hoje: '2026-09-16', marca: MARCA });
  assert.ok(h.indexOf('Marca Exemplo D') < h.indexOf('Marca Exemplo A'));
  assert.ok(!h.includes('Marca Exemplo B'));
  const sem = pagina.html(umaProposta({ portfolioIds: [] }), { hoje: '2026-09-16', marca: MARCA });
  assert.ok(!sem.includes('Portfólio<br>de projetos'));
});

test('toda tela de portfólio traz a faixa e o @ do HTML — inclusive as de imagem', () => {
  const h = pagina.html(umaProposta({ portfolioIds: ['marca-b'] }), { hoje: '2026-09-16', marca: MARCA });
  const tela = /<section class="tela imagem-tela"[\s\S]*?<\/section>/.exec(h)[0];
  assert.ok(tela.includes('class="recorte"') && tela.includes('class="arroba"'));
});

test('a foto não tem altura fixa no HTML (era o que a distorcia)', () => {
  const h = pagina.html(umaProposta(), { hoje: '2026-09-16', marca: MARCA });
  const foto = /<img class="foto"[^>]*>/.exec(h)[0];
  assert.ok(!/height=/.test(foto));
  assert.match(h, /\.quem \.foto \{[^}]*height: auto/);
});

test('ficha sem logo mostra o nome do projeto como título', () => {
  const p = umaProposta({ portfolioIds: [] });
  p.portfolio = [{ tipo: 'ficha', nome: 'Café <Bom>', cabecalho: null, texto: ['Texto'], imagens: ['img/x.png'] }];
  assert.ok(pagina.html(p, { hoje: '2026-09-16', marca: MARCA }).includes('<h3 data-a="esquerda">Café &lt;Bom&gt;</h3>'));
});

// ── mensalidade, pacote e "a consultar" ──

function propostaMensal(extra = {}) {
  const base = {};
  servicos.criar(base, { id: 'instagram', nome: 'Gestão do Instagram', preco: 1200, prazoDias: 5, mensal: true, inclui: 'Estratégia mensal' });
  servicos.criar(base, { id: 'artes', nome: 'Artes', preco: 800, prazoDias: 7, mensal: true, inclui: 'Posts' });
  return propostas.criar(base, {
    cliente: 'Bruno',
    empresa: 'Loja Exemplo',
    pacotes: [{ nome: 'Gestão de redes', ids: ['instagram', 'artes'] }],
    marcados: [{ id: 'logo' }],
    extras: [{ nome: 'Criação de site', valor: 'consultar' }, { nome: 'Cartão', valor: 150 }],
    em: '2026-09-16',
    ...extra,
  });
}
const servicos = require('../src/core/servicos');

/** Os dados que a página manda para o navegador — não uma cópia montada no teste. */
const dadosDaPagina = (h) => JSON.parse(/<script type="application\/json" id="dados">([\s\S]*?)<\/script>/.exec(h)[1]);

test('o navegador soma igual ao app em todas as combinações, com mensalidade e a consultar', () => {
  const p = propostaMensal();
  const d = dadosDaPagina(pagina.html(p, { hoje: '2026-09-16', marca: MARCA }));
  for (const op of [0, 1]) {
    for (const ads of [[], [0], [1], [0, 1], [1, 1]]) {
      const a = pagina.montarAceite(d, op, ads);
      assert.deepStrictEqual({ unico: a.unico, mensal: a.mensal, aConsultar: a.aConsultar }, propostas.totalDaEscolha(p, op, ads), `opção ${op}, adicionais ${ads}`);
    }
  }
});

test('a mensagem separa mensalidade, valor único e pedido de orçamento', () => {
  const p = propostaMensal();
  const d = dadosDaPagina(pagina.html(p, { hoje: '2026-09-16', marca: MARCA }));
  assert.strictEqual(
    pagina.montarAceite(d, 0, [0, 1]).texto,
    'Olá! Vamos seguir: eu aceito a proposta 2026-001 — Gestão de redes + Cartão. Total: R$ 2.000,00 por mês + R$ 150,00 de valor único. Também quero orçamento de: Criação de site.',
  );
  assert.strictEqual(pagina.montarAceite(d, 0, []).totalTexto, 'R$ 2.000,00 por mês');
  assert.strictEqual(pagina.montarAceite(d, 1, [0]).texto, 'Olá! Vamos seguir: eu aceito a proposta 2026-001 — Logo Essencial. Total: R$ 500,00. Também quero orçamento de: Criação de site.');
});

test('opção mensal: preço com /mês, prazo como início e sem a nota de 50% antes e depois', () => {
  const h = pagina.html(propostaMensal(), { hoje: '2026-09-16', marca: MARCA });
  const mensal = /<section class="tela opcao[^"]*" id="opcao-0">[\s\S]*?<\/section>/.exec(h)[0];
  assert.ok(mensal.includes('data-sufixo="/mês">R$ 2.000,00<small>/mês</small>'));
  assert.ok(mensal.includes('Início em até <strong>7 dias</strong> úteis após a aprovação'));
  assert.ok(!mensal.includes('50% antes'), 'nota de projeto numa mensalidade');
  assert.ok(mensal.includes('<h3>Gestão do Instagram</h3>') && mensal.includes('<h3>Artes</h3>'), 'um bloco por serviço do pacote');
  const unica = /<section class="tela opcao[^"]*" id="opcao-1">[\s\S]*?<\/section>/.exec(h)[0];
  assert.ok(unica.includes('Entrega em até') && unica.includes('50% antes'));
  assert.ok(h.includes('<em class="consultar">valor a consultar</em>'));
});

test('pagamento de proposta mensal: sem 50/50 nem sinal, com contrato mínimo', () => {
  const base = {};
  servicos.criar(base, { id: 'gestao', nome: 'Gestão', preco: 1000, prazoDias: 2, mensal: true, inclui: 'Tudo' });
  const p = propostas.criar(base, { cliente: 'Bruno', marcados: [{ id: 'gestao' }], contratoMinimoMeses: 3, em: '2026-09-16' });
  const h = pagina.html(p, { hoje: '2026-09-16', marca: MARCA });
  const pag = /<section class="tela clara pagamento">[\s\S]*?<\/section>/.exec(h)[0];
  assert.ok(pag.includes('O pagamento é mensal. <strong>Contrato mínimo de 3 meses.</strong>'));
  assert.ok(!pag.includes('50% antes') && !pag.includes('sinal de pagamento'));
  assert.strictEqual((pag.match(/class="traco"/g) || []).length, 1, 'sem a frase do sinal, o traço dela sai junto');
  assert.ok(h.includes('<p class="nota">Contrato mínimo de 3 meses</p>'), 'contrato também embaixo do preço');

  const misto = pagina.html(propostas.criar(base, { cliente: 'M', marcados: [{ id: 'gestao' }, { id: 'logo' }], contratoMinimoMeses: 1, em: '2026-09-16' }), { hoje: '2026-09-16', marca: MARCA });
  const pagMisto = /<section class="tela clara pagamento">[\s\S]*?<\/section>/.exec(misto)[0];
  assert.ok(pagMisto.includes('50% antes') && pagMisto.includes('Nos serviços mensais, o pagamento é mensal. <strong>Contrato mínimo de 1 mês.</strong>') && pagMisto.includes('sinal de pagamento'));
});

test('10% de desconto no Pix à vista: na tela de pagamento e embaixo do preço, só em valor único', () => {
  const h = pagina.html(umaProposta(), { hoje: '2026-09-16', marca: MARCA });
  const pag = /<section class="tela clara pagamento">[\s\S]*?<\/section>/.exec(h)[0];
  assert.ok(pag.includes('<p><strong>10% de desconto</strong> no Pix <strong>à vista</strong>.</p>'));
  assert.ok(h.includes('10% de desconto no Pix à vista'));
  assert.ok(!h.includes('prioridade na fila'));
  assert.ok(h.includes('No cartão, com os acréscimos da operadora'));
  const base = {};
  servicos.criar(base, { id: 'g', nome: 'Gestão', preco: 1000, prazoDias: 2, mensal: true, inclui: 'x' });
  const mensal = pagina.html(propostas.criar(base, { cliente: 'M', marcados: [{ id: 'g' }], em: '2026-09-16' }), { hoje: '2026-09-16', marca: MARCA });
  assert.ok(!mensal.includes('10% de desconto'), 'mensalidade não tem desconto à vista');
});

test('extra atendido por outra frente: aviso na página e na mensagem, sem mudar a conta', () => {
  const p = umaProposta({ extras: [{ nome: 'Produtos em 3D', valor: 'consultar', por: 'Oficina 3D' }, { nome: 'Site', valor: 'consultar' }] });
  const h = pagina.html(p, { hoje: '2026-09-16', marca: MARCA });
  assert.ok(h.includes('<span>Produtos em 3D<small class="por">orçamento pelo Oficina 3D</small></span>'));
  const d = dadosDaPagina(h);
  const a = pagina.montarAceite(d, 0, [0, 1]);
  assert.ok(a.texto.endsWith('Também quero orçamento de: Produtos em 3D (pelo Oficina 3D), Site.'));
  assert.deepStrictEqual({ unico: a.unico, mensal: a.mensal, aConsultar: a.aConsultar }, propostas.totalDaEscolha(p, 0, [0, 1]));
  const escapado = pagina.html(umaProposta({ extras: [{ nome: 'X', valor: 'consultar', por: '<b>y</b>' }] }), { hoje: '2026-09-16', marca: MARCA });
  assert.ok(escapado.includes('orçamento pelo &lt;b&gt;y&lt;/b&gt;'));
});

test('categoria a consultar: sub-opções em botões, e só as marcadas da categoria marcada vão na mensagem', () => {
  const base = {};
  servicos.criar(base, { nome: 'Cartão de Visita', preco: 150, prazoDias: 3, categoria: 'Material gráfico' });
  servicos.criar(base, { nome: 'Banner <Lona>', preco: 150, prazoDias: 3, categoria: 'Material gráfico' });
  servicos.criar(base, { nome: 'Landing Page Única', preco: 500, prazoDias: 7, categoria: 'Criação de site' });
  const p = propostas.criar(base, { cliente: 'Y', marcados: [{ id: 'logo' }], outros: ['Material gráfico', 'Criação de site'], em: '2026-09-16' });
  const h = pagina.html(p, { hoje: '2026-09-16', marca: MARCA });
  assert.ok(h.includes('<label class="sub"><input type="checkbox" name="sub-0" value="1"><span>Banner &lt;Lona&gt;</span></label>'));
  assert.match(h, /\.adicionais li:has\(> \.item input:checked\) > \.subopcoes \{ display: flex; \}/, 'sub-opções só abrem com a categoria marcada');
  const d = dadosDaPagina(h);
  assert.strictEqual(
    pagina.montarAceite(d, 0, [0, 1], { 0: [0, 1], 1: [] }).texto,
    'Olá! Vamos seguir: eu aceito a proposta 2026-001 — Logo Essencial. Total: R$ 500,00. Também quero orçamento de: Material gráfico (Cartão de Visita, Banner <Lona>), Criação de site.',
  );
  assert.ok(pagina.montarAceite(d, 0, [1], { 0: [0] }).texto.endsWith('Também quero orçamento de: Criação de site.'), 'sub-opção de categoria desmarcada não vai');
  // O resumo na tela usa a mesma lista da mensagem: o cliente confere as peças antes de tocar.
  assert.deepStrictEqual(pagina.montarAceite(d, 0, [0], { 0: [1] }).pedidos, ['Material gráfico (Banner <Lona>)']);
  assert.match(h, /', e orçamento de ' \+ a\.pedidos\.join/);
  const com3d = propostas.criar(base, { cliente: 'Y', marcados: [{ id: 'logo' }], extras: [{ nome: 'Produtos em 3D', valor: 'consultar', por: 'Oficina 3D' }], em: '2026-09-16' });
  assert.ok(pagina.montarAceite(dadosDaPagina(pagina.html(com3d, { hoje: '2026-09-16', marca: MARCA })), 0, [0], {}).texto.endsWith('Produtos em 3D (pelo Oficina 3D).'));
});

test('categoria a consultar não mostra preço para o cliente — nem na categoria, nem nas peças', () => {
  const base = {};
  servicos.criar(base, { nome: 'Cartão de Visita', preco: 150, prazoDias: 3, categoria: 'Material gráfico' });
  servicos.criar(base, { nome: 'Banner', preco: 987.65, prazoDias: 3, categoria: 'Material gráfico', aPartirDe: true });
  const p = propostas.criar(base, { cliente: 'Y', marcados: [{ id: 'logo' }], outros: ['Material gráfico'], em: '2026-09-16' });
  const h = pagina.html(p, { hoje: '2026-09-16', marca: MARCA });
  const tela = /<section class="tela adicionais clara">[\s\S]*?<\/section>/.exec(h)[0];
  assert.ok(tela.includes('<em class="consultar">valor a consultar</em>'));
  assert.ok(!/R\$|150|987|a partir de/.test(tela), 'preço sugerido vazou para o cliente');
  assert.ok(!/150|987,65|987\.65/.test(JSON.stringify(dadosDaPagina(h).adicionais)), 'preço sugerido vazou nos dados do navegador');
});

test('redes da última tela: botões redondos com a logo, só as que têm endereço, em outra aba', () => {
  const h = pagina.html(umaProposta(), { hoje: '2026-09-16', marca: MARCA });
  const nav = /<nav class="redes"[\s\S]*?<\/nav>/.exec(h)[0];
  const rotulos = [...nav.matchAll(/aria-label="([^"]+)" title=/g)].map((m) => m[1]);
  assert.deepStrictEqual(rotulos, ['Instagram', 'YouTube', 'TikTok', 'Behance', 'Pinterest', 'LinkedIn', 'WhatsApp'], 'site oculto não aparece');
  assert.strictEqual((nav.match(/<svg /g) || []).length, 7);
  assert.strictEqual((nav.match(/target="_blank" rel="noopener"/g) || []).length, 7);
  // O WhatsApp da última tela usa o mesmo número do botão de aceite.
  assert.ok(nav.includes('href="https://wa.me/5571988887777"'));
  assert.ok(!pagina.html(umaProposta(), { hoje: '2026-09-16', marca: { ...MARCA, whatsapp: '' } }).includes('aria-label="WhatsApp"'), 'sem número, sem ícone');
  assert.ok(nav.indexOf('/tela fim') === -1 && h.indexOf('<nav class="redes"') > h.indexOf('<section class="tela fim">'), 'fica na última tela');
  const comSite = pagina.html(umaProposta(), { hoje: '2026-09-16', marca: { ...MARCA, redes: [{ rede: 'site', url: 'https://exemplo.example' }, { rede: 'orkut', url: 'https://x' }] } });
  assert.ok(comSite.includes('aria-label="Site"') && !comSite.includes('orkut'), 'rede sem ícone conhecido não quebra a página');
  assert.ok(!pagina.html(umaProposta(), { hoje: '2026-09-16', marca: { ...MARCA, redes: [] } }).includes('class="redes"'));
  const oculta = pagina.html(umaProposta(), { hoje: '2026-09-16', marca: { ...MARCA, redes: [{ rede: 'site', url: 'https://exemplo.example', oculta: true }, { rede: 'tiktok', url: 'https://www.tiktok.com/@x' }] } });
  assert.ok(!oculta.includes('aria-label="Site"') && oculta.includes('aria-label="TikTok"'), 'rede oculta não aparece');
  assert.ok(!pagina.html(umaProposta({ ocultar: ['assinatura'] }), { hoje: '2026-09-16', marca: MARCA }).includes('class="redes"'), 'sem a última tela, sem redes');
});

test('quem sou eu: o texto vem da marca, e sem texto a tela não aparece', () => {
  const h = pagina.html(umaProposta(), { hoje: '2026-09-16', marca: MARCA });
  assert.ok(h.includes('Primeiro parágrafo <strong>de exemplo</strong>.'));
  assert.ok(h.includes('Vamos conversar sobre a sua marca?'));
  const sem = pagina.html(umaProposta(), { hoje: '2026-09-16', marca: { ...MARCA, quemSou: [] } });
  assert.ok(!sem.includes('Quem sou <strong>eu</strong>?'), 'sem texto na marca, a tela não aparece');
});

test('Pix copia-e-cola igual ao exemplo do manual do Banco Central', () => {
  assert.strictEqual(
    pagina.pixCopiaECola({ chave: '123e4567-e12b-12d1-a456-426655440000', nome: 'Fulano de Tal', cidade: 'BRASILIA' }, 0, null),
    '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D',
  );
});

test('Pix: valor com duas casas, txid da proposta, nome e cidade dentro do limite e sem acento', () => {
  const c = pagina.pixCopiaECola({ chave: 'a@b.example', nome: 'ÁLEX NUNES PEREIRA SILVA LONGO', cidade: 'Cidade Exemplo' }, 375, '2026-001');
  assert.ok(c.includes('5406375.00'), 'campo 54 com o valor');
  assert.ok(c.includes('5925ALEX NUNES PEREIRA SILVA '), 'nome em 25 letras, sem acento');
  assert.ok(c.includes('6014Cidade Exemplo'), 'cidade em 15 letras');
  assert.ok(c.includes('62110507' + '2026001'), 'txid só com letras e números');
  // O CRC em si é conferido pelo exemplo do Banco Central, no teste acima.
  assert.match(c.slice(0, -4), /6304$/);
});

test('Pix aparece só com chave configurada e opção de valor único; o código injetado roda sozinho', () => {
  const MARCA_PIX = { ...MARCA, pix: { chave: 'pix@estudio.example', nome: 'ALEX NUNES E', cidade: 'CIDADE EXEMPLO' } };
  const h = pagina.html(umaProposta(), { hoje: '2026-09-16', marca: MARCA_PIX });
  assert.ok(h.includes('<div class="pix" id="pix" hidden>'));
  assert.ok(!pagina.html(umaProposta(), { hoje: '2026-09-16', marca: { ...MARCA, pix: null } }).includes('id="pix"'));
  const base = {};
  servicos.criar(base, { id: 'g', nome: 'Gestão', preco: 1000, prazoDias: 2, mensal: true, inclui: 'x' });
  assert.ok(!pagina.html(propostas.criar(base, { cliente: 'M', marcados: [{ id: 'g' }], em: '2026-09-16' }), { hoje: '2026-09-16', marca: MARCA_PIX }).includes('id="pix"'), 'só mensalidade: sem sinal');
  const script = /<script>\n([\s\S]*?)<\/script>/.exec(h)[1];
  const trecho = /var __name = [\s\S]*?var pixCopiaECola = [\s\S]*?\n  var montarAceite/.exec(script)[0].replace(/\n  var montarAceite$/, '');
  const ctx = vm.createContext({});
  vm.runInContext(`${trecho}; this.c = pixCopiaECola({ chave: 'x@y.example', nome: 'N', cidade: 'C' }, 10, 'p1');`, ctx);
  assert.strictEqual(ctx.c, pagina.pixCopiaECola({ chave: 'x@y.example', nome: 'N', cidade: 'C' }, 10, 'p1'));
});
