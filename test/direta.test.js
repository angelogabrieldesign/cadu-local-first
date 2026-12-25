'use strict';

/**
 * O que estes testes protegem, em ordem de importância:
 *
 *  - **a conta do investimento**: todos marcados = preço do pacote, com a soma cheia riscada e
 *    a economia; menos itens = soma avulsa; parcelas 50% + 50% que sempre fecham no total;
 *  - **o aceite refaz a conta do lado do servidor**: o navegador manda só os índices, e o total
 *    gravado sai dos dados da proposta — um total adulterado no corpo não passa;
 *  - **nada que vem dos dados vira HTML** (nome de item, de cliente, título, observação);
 *  - **o Worker serve a Direta** com os mesmos cabeçalhos da Completa, sem recurso externo.
 */

const { test } = require('node:test');
const assert = require('node:assert');
const direta = require('../src/core/direta');
const propostas = require('../src/core/propostas');
const pagina = require('../src/core/pagina');
const publicacao = require('../src/core/publicacao');
const acompanhamento = require('../src/core/acompanhamento');
const acoes = require('../src/core/acoes');
const { MARCA } = require('../src/core/marca');

const ITENS = [
  ['Item de exemplo 1', 1000],
  ['Item de exemplo 2', 400],
  ['Item de exemplo 3', 400],
  ['Item de exemplo 4', 200],
  ['Item de exemplo 5', 300],
  ['Item de exemplo 6', 200],
  ['Item de exemplo 7', 100],
].map(([nome, valor]) => ({ nome, valor, descricao: `O que vem em ${nome}.` }));

const nova = (base = {}, extra = {}) =>
  propostas.criar(base, { formato: 'direta', cliente: 'Fulano Teste', empresa: 'Evento Exemplo', em: '2026-12-10', direta: { itens: ITENS, pacoteValor: 1800 }, ...extra });

const todos = (n = ITENS.length) => [...Array(n).keys()];

test('todos marcados: vale o pacote, a soma cheia fica riscada e a economia aparece', () => {
  const d = direta.montar({ itens: ITENS, pacoteValor: 1800 });
  const t = direta.totalDireta(d, todos());
  assert.deepStrictEqual([t.cheio, t.soma, t.total, t.pacote, t.economia], [2600, 2600, 1800, true, 800]);
  assert.deepStrictEqual(t.parcelas, [900, 900]);
  assert.strictEqual(t.pix, null, 'sem desconto de Pix por padrão');
});

test('menos itens: vale a soma avulsa, sem economia; parcelas acompanham', () => {
  const d = direta.montar({ itens: ITENS, pacoteValor: 1800 });
  const t = direta.totalDireta(d, [0, 1, 2, 3, 4, 5]);
  assert.deepStrictEqual([t.total, t.pacote, t.economia], [2500, false, 0]);
  assert.deepStrictEqual(t.parcelas, [1250, 1250]);
  assert.deepStrictEqual(direta.totalDireta(d, [3]).parcelas, [100, 100]);
  const nada = direta.totalDireta(d, []);
  assert.deepStrictEqual([nada.total, nada.parcelas], [0, [0, 0]]);
  // índice repetido ou fora da lista não soma duas vezes nem quebra
  assert.strictEqual(direta.totalDireta(d, [0, 0, 99, -1, 1.5]).total, 1000);
});

test('parcelas sempre fecham no total, com centavos e valor ímpar', () => {
  const d = direta.montar({ itens: [{ nome: 'A', valor: '1.000,01' }, { nome: 'B', valor: '500,01' }], pacoteValor: '1.500,01' });
  const t = direta.totalDireta(d, [0, 1]);
  assert.strictEqual(t.total, 1500.01);
  assert.deepStrictEqual(t.parcelas, [750, 750.01]);
  assert.deepStrictEqual(direta.totalDireta(d, [1]).parcelas, [250, 250.01]);
  assert.strictEqual(Math.round((t.parcelas[0] + t.parcelas[1]) * 100), Math.round(t.total * 100));
});

test('desconto de Pix só quando a proposta pede', () => {
  const d = direta.montar({ itens: ITENS, pacoteValor: 1800, descontoPix: 5 });
  assert.strictEqual(direta.totalDireta(d, todos()).pix, 1710);
  assert.throws(() => direta.montar({ itens: ITENS, descontoPix: 120 }), /desconto de Pix inválido/);
});

test('montar: pacote acima da soma, item sem valor e lista vazia são recusados; sem pacote = soma', () => {
  assert.throws(() => direta.montar({ itens: ITENS, pacoteValor: 2700 }), /custa mais que os itens/);
  assert.throws(() => direta.montar({ itens: [{ nome: 'X' }] }), /precisa de valor/);
  assert.throws(() => direta.montar({ itens: [] }), /pelo menos um item/);
  const semPacote = direta.montar({ itens: ITENS });
  assert.strictEqual(semPacote.pacoteValor, 2600);
  assert.strictEqual(direta.totalDireta(semPacote, todos()).economia, 0);
  assert.strictEqual(semPacote.participacao.etapas.length, 3);
  const comTexto = direta.montar({ itens: ITENS, participacao: { intro: 'Do nosso jeito.' }, etapas: ['Marca|A logo primeiro.'] });
  assert.strictEqual(comTexto.participacao.intro, 'Do nosso jeito.');
  assert.deepStrictEqual(comTexto.participacao.etapas, [{ titulo: 'Marca', texto: 'A logo primeiro.' }]);
});

test('itemDoTexto: "Nome|valor|descrição", com | dentro da descrição', () => {
  assert.deepStrictEqual(direta.itemDoTexto('Logo|700|Logo e variações'), { nome: 'Logo', valor: '700', descricao: 'Logo e variações' });
  assert.deepStrictEqual(direta.itemDoTexto('Kit|350|perfil | destaques').descricao, 'perfil | destaques');
});

test('criar: a Direta é personalizada e guarda uma opção única com o valor do pacote', () => {
  const p = nova();
  assert.strictEqual(p.formato, 'direta');
  assert.strictEqual(p.tipo, 'personalizada');
  assert.strictEqual(p.opcoes.length, 1);
  assert.deepStrictEqual([p.opcoes[0].nome, p.opcoes[0].valor, p.opcoes[0].precoTabela], [direta.NOME_OPCAO, 1800, 2600]);
  assert.deepStrictEqual(propostas.faixa(p), { de: 1800, ate: 1800 });
  assert.deepStrictEqual(p.adicionais, []);
  // a Completa continua sem o campo
  const base = {};
  const c = propostas.criar(base, { cliente: 'Outra', marcados: [{ id: 'logo' }], em: '2026-12-10' });
  assert.strictEqual('formato' in c, false);
});

test('a conta do navegador é a mesma do núcleo (o código vai copiado com toString)', () => {
  const noNavegador = new Function(`return (${direta.totalDireta.toString()})`)();
  const d = direta.dadosPublicos(direta.montar({ itens: ITENS, pacoteValor: 1800 }));
  for (const marcados of [todos(), [0], [1, 3, 5], []]) assert.deepStrictEqual(noNavegador(d, marcados), direta.totalDireta(d, marcados));
});

test('página: tudo o que vem dos dados é escapado; nada de recurso de fora', () => {
  const ruim = '<script>alert(1)</script>';
  const p = propostas.criar({}, {
    formato: 'direta',
    cliente: `Fulano ${ruim}`,
    empresa: '"><img src=x onerror=alert(2)>',
    em: '2026-12-10',
    observacao: `obs ${ruim}`,
    direta: {
      titulo: `Título ${ruim}\nsegunda linha`,
      subtitulo: `<b>sub</b>`,
      intro: `intro ${ruim}`,
      itens: [{ nome: `Item ${ruim}`, valor: 100, descricao: `desc **forte** ${ruim}` }, { nome: 'Outro', valor: 50 }],
      pacoteValor: 120,
      participacao: { intro: `part ${ruim}` },
      etapas: [`Etapa ${ruim}|texto ${ruim}`],
      observacoes: [`nota ${ruim}`],
    },
  });
  const h = pagina.html(p, { hoje: '2026-12-10', marca: MARCA, aceiteUrl: '/p/abc12345/aceite' });
  assert.strictEqual(h.includes('<script>alert'), false, 'nenhum <script> dos dados');
  assert.strictEqual(h.includes('<img src=x'), false);
  assert.strictEqual(h.includes('<b>sub</b>'), false);
  assert.ok(h.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(h.includes('<strong>forte</strong>'), '**negrito** continua valendo');
  assert.ok(h.includes('segunda linha') && /Título &lt;script&gt;alert\(1\)&lt;\/script&gt;<br>segunda linha/.test(h), '\\n do título vira <br> depois do escape');
  // o JSON dentro do <script> não fecha a tag
  const dados = h.slice(h.indexOf('<script type="application/json" id="dados">'), h.indexOf('</script>', h.indexOf('id="dados"')));
  assert.strictEqual(/<\/?script/i.test(dados.slice(10)), false);
  // CSP default-src 'self': nada de data:, nem src/url de outro endereço
  assert.strictEqual(/data:/.test(h), false);
  assert.strictEqual(/src="https?:/.test(h), false);
  assert.strictEqual(/url\(['"]?https?:/.test(h), false);
  assert.ok(h.includes('<meta name="robots" content="noai, noimageai">'));
  assert.ok(h.includes('Desenvolvido por <a href="https://www.instagram.com/estudioexemplo/"'));
});

test('página: o pacote já vem calculado no HTML (sem JS) e o aceite usa o /aceite', () => {
  const h = pagina.html(nova(), { hoje: '2026-12-10', marca: MARCA, aceiteUrl: '/p/abc12345/aceite' });
  for (const trecho of ['O que está incluído', 'Como vocês participam', 'Investimento', 'id="de">R$ 2.600', 'id="tot">R$ 1.800', 'Economia de R$ 800', 'id="p1">R$ 900', 'id="p2">R$ 900']) assert.ok(h.includes(trecho), trecho);
  assert.ok(h.includes('var aceiteUrl = "/p/abc12345/aceite";'));
  assert.ok(h.includes('navigator.sendBeacon(aceiteUrl'));
  assert.ok(h.includes('wa.me/'), 'botão do WhatsApp');
  assert.strictEqual(h.includes('id="pix"'), false, 'sem desconto de Pix');
  assert.ok(pagina.html(nova({}, { direta: { itens: ITENS, pacoteValor: 1800, descontoPix: 5 } }), { hoje: '2026-12-10', marca: MARCA }).includes('id="pix">No Pix à vista: R$ 1.710'));
  // a prévia não grava aceite
  assert.ok(pagina.html(nova(), { hoje: '2026-12-10', marca: MARCA }).includes('var aceiteUrl = null;'));
  // vencida: sem confirmar, com conversa
  const v = pagina.html(nova(), { hoje: '2027-01-30', marca: MARCA });
  assert.strictEqual(v.includes('id="aceitar"'), false);
  assert.ok(v.includes('Conversar sobre a proposta'));
});

test('aceite: o total é refeito com os dados da proposta; índice ruim ou nenhum item é recusado', () => {
  const p = publicacao.payload(nova());
  const reg = acompanhamento.montarRegistroAceite(p, { marca: MARCA, corpo: { itens: [0, 1, 2, 3, 4, 5], total: 1, unico: 1 }, agora: '2026-12-10T15:00:00.000Z' });
  assert.deepStrictEqual([reg.opcao, reg.unico, reg.mensal, reg.pacote, reg.pedidos], [direta.NOME_OPCAO, 2500, 0, false, []]);
  assert.strictEqual(reg.itens.length, 6);
  assert.match(reg.texto, /Total: R\$ 2\.500/);
  const tudo = acompanhamento.montarRegistroAceite(p, { marca: MARCA, corpo: { itens: todos() }, agora: 'x' });
  assert.deepStrictEqual([tudo.unico, tudo.pacote, tudo.adicionais], [1800, true, []]);
  for (const corpo of [{ itens: [] }, { itens: [7] }, { itens: [0, 0] }, { itens: ['1'] }, { opcao: 0 }, null]) {
    assert.throws(() => acompanhamento.montarRegistroAceite(p, { marca: MARCA, corpo, agora: 'x' }), /inválid|repetid/, JSON.stringify(corpo));
  }
});

test('do aceite parcial ao fechamento: o que se espera receber é a soma avulsa', () => {
  const base = {};
  const p = nova(base);
  const reg = acompanhamento.montarRegistroAceite(publicacao.payload(p), { marca: MARCA, corpo: { itens: [0, 1] }, agora: '2026-12-10T15:00:00.000Z' });
  p.acompanhamento = { visitas: null, aceites: [reg] };
  const { escolha } = acoes.confirmar(base, p.numero);
  assert.strictEqual(escolha.unico, 1400);
  assert.strictEqual(propostas.recebido(p).total, 1400);
  // o contrato sai pelo valor escolhido e, sem --prazo, fala em cronograma combinado
  const contrato = require('../src/core/contrato');
  const html = contrato.html(contrato.dados(p, { marca: MARCA, hoje: '2026-12-11' }));
  assert.ok(html.includes('cronograma combinado no início do projeto'));
  assert.strictEqual(html.includes('null'), false);
  assert.match(html, /R\$\s?1\.400,00/);
});

test('payload: a Direta leva o formato e só o que a página mostra; a Completa não muda', () => {
  const p = nova();
  const pl = publicacao.payload(p);
  assert.strictEqual(pl.formato, 'direta');
  assert.deepStrictEqual(pl.direta.itens.map((i) => i.valor), [1000, 400, 400, 200, 300, 200, 100]);
  assert.strictEqual(pl.direta.pacoteValor, 1800);
  assert.strictEqual('contato' in pl.cliente, false);
  const c = propostas.criar({}, { cliente: 'Outra', marcados: [{ id: 'logo' }], em: '2026-12-10' });
  assert.strictEqual('formato' in publicacao.payload(c), false);
});

test('formato: opções alternativas não viram pacote somado — pede os itens', () => {
  const base = {};
  const c = propostas.criar(base, { cliente: 'Ciclano', marcados: [{ id: 'logo' }, { id: 'completa' }], em: '2026-12-10' });
  assert.throws(() => propostas.mudarFormato(base, c.numero, 'direta'), /2 opções alternativas/);
  propostas.mudarFormato(base, c.numero, 'direta', { itens: ITENS.slice(0, 2), pacoteValor: 900 });
  assert.strictEqual(c.direta.pacoteValor, 900);
});

test('formato: opção mensal ou de preço provisório não vira item da Direta sem --item (QA, 10/12/2026)', () => {
  // A Direta cobra uma vez, 50% + 50%: R$ 900/mês viraria "R$ 900" pelo projeto inteiro.
  const base = {};
  const m = propostas.criar(base, { cliente: 'Mensal', marcados: [{ id: 'social-media' }], em: '2026-12-10' });
  assert.throws(() => propostas.mudarFormato(base, m.numero, 'direta'), /mensal/);
  assert.strictEqual('formato' in m, false, 'recusou sem mexer na proposta');
  // A opção sintética nasce com provisorio: false — converter limparia a trava de publicar.
  const pv = propostas.criar(base, { cliente: 'Provisório', marcados: [{ id: 'logo' }], em: '2026-12-10' });
  pv.opcoes[0].provisorio = true;
  assert.throws(() => propostas.mudarFormato(base, pv.numero, 'direta'), /provisório/);
  propostas.mudarFormato(base, m.numero, 'direta', { itens: ITENS.slice(0, 1) });
  assert.strictEqual(m.formato, 'direta');
});

test('formato: Completa → Direta tira os itens da proposta; e volta inteira', () => {
  const base = {};
  const c = propostas.criar(base, { cliente: 'Beltrano', marcados: [{ id: 'completa' }], extras: [{ nome: 'Cartão', valor: 80 }], em: '2026-12-10' });
  const opcoesAntes = JSON.parse(JSON.stringify(c.opcoes));
  c.acompanhamento = { aceites: [{ opcao: 'Logo Essencial' }] };
  propostas.mudarFormato(base, c.numero, 'direta', {}, { agora: '2026-12-10T18:00:00.000Z' });
  assert.strictEqual(c.formato, 'direta');
  assert.deepStrictEqual(c.direta.itens.map((i) => [i.nome, i.valor]), [['Identidade Completa', 1000], ['Cartão', 80]]);
  assert.strictEqual(c.direta.pacoteValor, 1080, 'sem --pacote-valor, sem desconto');
  assert.deepStrictEqual(c.acompanhamento.aceites, [], 'aceite da outra página não vale');
  assert.strictEqual(c.formatoMudouEm, '2026-12-10T18:00:00.000Z');
  propostas.mudarFormato(base, c.numero, 'direta', { pacoteValor: 800 });
  assert.strictEqual(c.direta.pacoteValor, 800, 'na Direta, o mesmo comando corrige o pacote');
  propostas.mudarFormato(base, c.numero, 'completa');
  assert.strictEqual('formato' in c, false);
  assert.deepStrictEqual(c.opcoes, opcoesAntes);
  assert.strictEqual(c.adicionais.length, 1);
  assert.throws(() => propostas.mudarFormato(base, c.numero, 'completa'), /já é completa/);
  propostas.aprovar(base, c.numero);
  assert.throws(() => propostas.mudarFormato(base, c.numero, 'direta'), /só proposta aberta/);
});

// ── Worker ──────────────────────────────────────────────────────────────────

function kvFalso(inicial = {}) {
  const dados = new Map(Object.entries(inicial));
  return { dados, async get(k, tipo) { const v = dados.get(k); return v === undefined ? null : tipo === 'json' ? JSON.parse(v) : v; }, async put(k, v) { dados.set(k, v); }, async delete(k) { dados.delete(k); } };
}

async function noWorker() {
  const w = (await import('../worker/index.mjs')).default;
  const p = nova();
  p.validaAte = '2099-12-31'; // o Worker confere contra o relógio real
  const kv = kvFalso({ abcdefgh12345: JSON.stringify(publicacao.payload(p)) });
  const env = { PROPOSTAS: kv };
  const ctx = { waitUntil() {} };
  const pedir = (caminho, init) => w.fetch(new Request(`https://propostas.teste${caminho}`, init), env, ctx);
  return { pedir, kv };
}

test('Worker: serve a Direta com os cabeçalhos de segurança, a CSP e o anti-IA', async () => {
  const { pedir } = await noWorker();
  const r = await pedir('/p/abcdefgh12345');
  assert.strictEqual(r.status, 200);
  const h = await r.text();
  assert.ok(h.includes('O que está incluído') && h.includes('Economia de R$ 800'));
  assert.ok(h.includes('var aceiteUrl = "/p/abcdefgh12345/aceite";'));
  assert.match(r.headers.get('content-security-policy'), /default-src 'self'/);
  assert.match(r.headers.get('x-robots-tag'), /noai, noimageai/);
  assert.strictEqual(r.headers.get('x-frame-options'), 'DENY');
  assert.strictEqual(r.headers.get('cache-control'), 'no-store');
});

test('Worker: o aceite da Direta grava os itens marcados e o total refeito', async () => {
  const { pedir, kv } = await noWorker();
  const post = (corpo) => pedir('/p/abcdefgh12345/aceite', { method: 'POST', body: JSON.stringify(corpo) });
  assert.strictEqual((await post({ itens: [0, 1], unico: 1 })).status, 204);
  assert.strictEqual((await post({ itens: todos() })).status, 204);
  const lista = JSON.parse(kv.dados.get('a:abcdefgh12345'));
  assert.deepStrictEqual(lista.map((a) => a.unico), [1400, 1800]);
  assert.deepStrictEqual(lista[0].itens, ['Item de exemplo 1', 'Item de exemplo 2']);
  assert.strictEqual((await post({ itens: [] })).status, 422);
  assert.strictEqual((await post({ itens: [42] })).status, 422);
  assert.strictEqual((await post({ opcao: 0 })).status, 422);
});

// ── sincronia e CLI ─────────────────────────────────────────────────────────

test('sincronizar não traz de volta o aceite feito antes da troca de formato', async () => {
  const nuvem = require('../src/core/nuvem');
  const base = {};
  const p = nova(base);
  p.validaAte = '2099-12-31';
  p.publicacao = { slug: 'abcdefgh12345' };
  p.formatoMudouEm = '2026-12-10T18:00:00.000Z';
  const kv = { 'a:abcdefgh12345': [
    { em: '2026-12-10T17:59:00.000Z', itens: ['A'], unico: 1 }, // antes da troca
    { em: '2026-12-10T18:03:00.000Z', opcao: 'Logo Essencial', unico: 400 }, // depois, mas na página antiga (ainda não republicada)
    { em: '2026-12-10T18:05:00.000Z', itens: ['A'], unico: 1800 },
  ] };
  const rodar = async (args) => JSON.stringify(kv[args.at(-1)] ?? null);
  await nuvem.criar({ rodar, marca: MARCA }).sincronizar(base, p.numero);
  assert.deepStrictEqual(p.acompanhamento.aceites.map((a) => a.unico), [1800]);
});

test('CLI: proposta nova --direta monta a proposta; proposta formato troca e volta', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { execFileSync } = require('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'design-direta-'));
  const cli = (...args) => execFileSync(process.execPath, [path.join(__dirname, '..', 'src', 'cli', 'index.js'), ...args], { encoding: 'utf8', env: { ...process.env, DESIGN_DIR_DADOS: dir } });
  try {
    const saida = cli('proposta', 'nova', '--direta', '--cliente', 'Fulano', '--empresa', 'Evento Exemplo', '--titulo', 'Evento\\nExemplo', ...ITENS.flatMap((i) => ['--item', `${i.nome}|${i.valor}|${i.descricao}`]), '--pacote-valor', '1800', '--obs', 'Primeira nota.', '--obs', 'Segunda nota.');
    assert.match(saida, /R\$ 2\.600,00 {2}soma avulsa/);
    assert.match(saida, /economia de R\$ 800,00/);
    assert.match(saida, /R\$ 900,00 \+ R\$ 900,00/);
    const lerBase = () => JSON.parse(fs.readFileSync(path.join(dir, 'base.json'), 'utf8'));
    const p = lerBase().propostas[0];
    assert.deepStrictEqual([p.formato, p.direta.titulo, p.direta.observacoes], ['direta', 'Evento\nExemplo', ['Primeira nota.', 'Segunda nota.']]);
    assert.throws(() => cli('proposta', 'nova', '--direta', '--cliente', 'X', '--servico', 'logo'), /da proposta completa/);
    cli('proposta', 'formato', p.numero, 'direta', '--pacote-valor', '1400');
    assert.strictEqual(lerBase().propostas[0].direta.pacoteValor, 1400);
    cli('proposta', 'formato', p.numero, 'completa');
    assert.strictEqual('formato' in lerBase().propostas[0], false);
    cli('proposta', 'formato', p.numero, 'direta');
    assert.strictEqual(lerBase().propostas[0].direta.pacoteValor, 1400, 'voltar para a Direta recupera itens e pacote');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
