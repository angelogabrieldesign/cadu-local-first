'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const aprovacao = require('../src/core/aprovacao');
const projetos = require('../src/core/projetos');
const clientes = require('../src/core/clientes');
const { MARCA } = require('../src/core/marca');

function cenario() {
  const base = {};
  const c = clientes.criar(base, { nome: 'Helena Exemplo', empresa: 'Lume', em: '2026-09-01' });
  const projeto = projetos.criar(base, { clienteId: c.id, marcaId: 'm1', nome: 'Identidade — Lume', tipo: 'identidade', em: '2026-09-18T09:00' });
  return { base, cliente: c, projeto };
}

const comArte = (base, projeto, i, extra = {}) =>
  aprovacao.novaVersao(base, projeto.id, projeto.demandas[i].id, { imagem: `aprovacao/${projeto.demandas[i].id}-v1.png`, descricao: 'primeira ideia', em: '2026-09-18T10:00', ...extra });

test('a versão precisa da arte, e V2 só depois de a V1 voltar', () => {
  const { base, projeto } = cenario();
  const d = projeto.demandas[0];
  assert.throws(() => aprovacao.novaVersao(base, projeto.id, d.id, {}), /precisa da arte/);

  const v1 = comArte(base, projeto, 0);
  assert.deepStrictEqual([v1.numero, v1.estado], [1, 'rascunho']);

  const envio = aprovacao.preparar(base, projeto.id, { demandaIds: [d.id], em: '2026-09-18T11:00' });
  aprovacao.marcarEnviado(base, envio.id, { slug: 'abcdefabcdef', url: 'https://x/a/abcdefabcdef' }, { em: '2026-09-18T11:00' });
  assert.throws(() => comArte(base, projeto, 0), /está com o cliente/);

  aprovacao.registrarResposta(base, envio.id, { [d.id]: { estado: 'alteracao', comentario: 'menor' } }, { em: '2026-09-19T09:00' });
  const v2 = comArte(base, projeto, 0, { em: '2026-09-19T10:00' });
  assert.strictEqual(v2.numero, 2);
});

test('enviar coloca as peças com o cliente; sem versão, nada vai', () => {
  const { base, projeto } = cenario();
  assert.throws(() => aprovacao.preparar(base, projeto.id, {}), /nenhuma peça tem versão/);

  comArte(base, projeto, 0);
  comArte(base, projeto, 1);
  const envio = aprovacao.preparar(base, projeto.id, { em: '2026-09-18T11:00' });
  assert.strictEqual(envio.pecas.length, 2, 'só as que têm arte');

  aprovacao.marcarEnviado(base, envio.id, { slug: 'abcdefabcdef', url: 'https://x/a/abcdefabcdef' }, { em: '2026-09-18T11:00' });
  assert.ok(envio.pecas.every((p) => projeto.demandas.find((d) => d.id === p.demandaId).etapa === 'com-cliente'));
  assert.strictEqual(aprovacao.ultimaVersao(projeto.demandas[0]).estado, 'aguardando');
});

test('resposta por peça: aprovada vai para Pronto, alteração volta com o comentário', () => {
  const { base, projeto } = cenario();
  comArte(base, projeto, 0);
  comArte(base, projeto, 1);
  comArte(base, projeto, 2);
  const envio = aprovacao.preparar(base, projeto.id, { em: '2026-09-18T11:00' });
  aprovacao.marcarEnviado(base, envio.id, { slug: 'abcdefabcdef', url: 'https://x/a/abcdefabcdef' }, { em: '2026-09-18T11:00' });

  const { aplicadas } = aprovacao.registrarResposta(base, envio.id, {
    [projeto.demandas[0].id]: { estado: 'aprovado', comentario: '' },
    [projeto.demandas[1].id]: { estado: 'alteracao', comentario: 'o símbolo ficou pesado' },
  }, { em: '2026-09-19T15:30' });

  assert.deepStrictEqual(aplicadas.map((a) => a.estado), ['aprovado', 'alteracao']);
  assert.strictEqual(projeto.demandas[0].etapa, 'pronto');
  assert.strictEqual(projeto.demandas[1].etapa, 'ajustes');
  assert.strictEqual(projeto.demandas[2].etapa, 'com-cliente', 'silêncio não é aprovação');
  assert.strictEqual(aprovacao.ultimaVersao(projeto.demandas[1]).comentarios[0].quem, 'cliente');
  assert.strictEqual(projeto.demandas[1].comentarios[0].texto, 'o símbolo ficou pesado');
  assert.strictEqual(envio.respondidoEm, null, 'o envio só fecha quando todas responderem');
  assert.strictEqual(projeto.status, 'aberto', 'aprovar peça não conclui o projeto');
});

test('resposta repetida não muda o que já foi respondido', () => {
  const { base, projeto } = cenario();
  comArte(base, projeto, 0);
  const envio = aprovacao.preparar(base, projeto.id, { em: '2026-09-18T11:00' });
  aprovacao.marcarEnviado(base, envio.id, { slug: 'abcdefabcdef', url: 'https://x/a/abcdefabcdef' }, { em: '2026-09-18T11:00' });
  aprovacao.registrarResposta(base, envio.id, { [projeto.demandas[0].id]: { estado: 'aprovado' } }, { em: '2026-09-19T10:00' });
  aprovacao.registrarResposta(base, envio.id, { [projeto.demandas[0].id]: { estado: 'alteracao', comentario: 'mudei de ideia' } }, { em: '2026-09-20T10:00' });

  assert.strictEqual(projeto.demandas[0].etapa, 'pronto');
  assert.strictEqual(aprovacao.ultimaVersao(projeto.demandas[0]).estado, 'aprovado');
});

test('o tempo que o cliente levou para responder (item 12)', () => {
  const { base, projeto } = cenario();
  comArte(base, projeto, 0);
  const envio = aprovacao.preparar(base, projeto.id, { em: '2026-09-15T14:30' });
  aprovacao.marcarEnviado(base, envio.id, { slug: 'abcdefabcdef', url: 'https://x/a/abcdefabcdef' }, { em: '2026-09-15T14:30' });
  aprovacao.registrarResposta(base, envio.id, { [projeto.demandas[0].id]: { estado: 'aprovado' } }, { em: '2026-09-17T10:20' });

  const espera = aprovacao.esperaDe(aprovacao.ultimaVersao(projeto.demandas[0]));
  assert.deepStrictEqual([espera.dias, espera.horas, espera.texto, espera.respondido], [1, 19, '1 dia e 19 horas', true]);
  assert.strictEqual(aprovacao.esperaMedia(base).rodadas, 1);
});

test('o payload não leva nada que o cliente não deva ver', () => {
  const { base, projeto } = cenario();
  comArte(base, projeto, 0);
  const envio = aprovacao.preparar(base, projeto.id, { recado: 'dá uma olhada com calma', em: '2026-09-18T11:00' });
  const p = aprovacao.payload(base, envio, { marca: MARCA });

  assert.deepStrictEqual(Object.keys(p).sort(), ['cliente', 'designer', 'marca', 'pecas', 'recado', 'titulo']);
  assert.strictEqual(p.cliente, 'Helena Exemplo');
  assert.deepStrictEqual(Object.keys(p.pecas[0]).sort(), ['descricao', 'estado', 'id', 'imagem', 'imagens', 'link', 'titulo', 'versao']);
  const texto = JSON.stringify(p);
  assert.ok(!/custo|designerId|valor/.test(texto), 'nada de dinheiro nem de equipe no que vai ao cliente');
});

test('a listagem conta quantas aprovaram, quantas pediram mudança e quantas faltam', () => {
  const { base, projeto } = cenario();
  comArte(base, projeto, 0);
  comArte(base, projeto, 1);
  comArte(base, projeto, 2);
  const envio = aprovacao.preparar(base, projeto.id, { em: '2026-09-18T11:00' });
  aprovacao.marcarEnviado(base, envio.id, { slug: 'abcdefabcdef', url: 'https://x/a/abcdefabcdef' }, { em: '2026-09-18T11:00' });
  aprovacao.registrarResposta(base, envio.id, {
    [projeto.demandas[0].id]: { estado: 'aprovado' },
    [projeto.demandas[1].id]: { estado: 'alteracao', comentario: 'x' },
  }, { em: '2026-09-19T10:00' });

  const [linha] = aprovacao.listar(base);
  assert.deepStrictEqual([linha.aprovadas, linha.pedindoAlteracao, linha.aguardando, linha.noAr], [1, 1, 1, true]);
});

const paginaAprovacao = require('../src/core/pagina-aprovacao');

test('a página tem a decisão por peça, o aprovar tudo e o texto obrigatório na alteração', () => {
  const { base, projeto } = cenario();
  comArte(base, projeto, 0);
  comArte(base, projeto, 1);
  const envio = aprovacao.preparar(base, projeto.id, { em: '2026-09-18T11:00' });
  const html = paginaAprovacao.html(aprovacao.payload(base, envio, { marca: MARCA }), { marca: MARCA, envioUrl: '/a/abcdefabcdef/resposta', id: 'abcdefabcdef' });

  assert.strictEqual((html.match(/class="peca"/g) || []).length, 2);
  assert.strictEqual((html.match(/class="sim"/g) || []).length, 2, 'cada peça decide sozinha');
  assert.match(html, /id="tudo-certo"/, 'com mais de uma peça, existe o "aprovar todas"');
  assert.match(html, /enviar" type="button" disabled/, 'só habilita depois de responder');
  assert.match(html, /O que você quer mudar\?/);
  assert.ok(!/https?:\/\/(?!x\/)(fonts|cdn|unpkg)/.test(html), 'nada vem de fora');
});

test('nome de cliente com HTML entra como texto, não como código', () => {
  const base = {};
  const c = clientes.criar(base, { nome: '<script>alert(1)</script>', empresa: 'Lume & Cia', em: '2026-09-01' });
  const projeto = projetos.criar(base, { clienteId: c.id, nome: 'X', tipo: 'material', em: '2026-09-18T09:00' });
  aprovacao.novaVersao(base, projeto.id, projeto.demandas[0].id, { imagem: 'aprovacao/x.png', descricao: 'a & b', em: '2026-09-18T10:00' });
  const envio = aprovacao.preparar(base, projeto.id, { em: '2026-09-18T11:00' });
  const html = paginaAprovacao.html(aprovacao.payload(base, envio, { marca: MARCA }), { marca: MARCA, envioUrl: '/a/x/resposta', id: 'x' });

  assert.ok(!html.includes('<script>alert(1)</script>'), 'o nome não vira script');
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /Lume &amp; Cia/);
});

test('uma peça só não oferece "aprovar todas"', () => {
  const { base, projeto } = cenario();
  comArte(base, projeto, 0);
  const envio = aprovacao.preparar(base, projeto.id, { demandaIds: [projeto.demandas[0].id], em: '2026-09-18T11:00' });
  const html = paginaAprovacao.html(aprovacao.payload(base, envio, { marca: MARCA }), { marca: MARCA, envioUrl: '/a/x/resposta', id: 'x' });
  assert.ok(!html.includes('id="tudo-certo"'));
});

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const acoes = require('../src/core/acoes');
const google = require('../src/core/google');

test('aprovada pelo cliente, a arte muda de pasta para "Aprovado" sem ninguém mandar', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'design-ap-drive-'));
  fs.writeFileSync(
    google.arquivo(dir),
    JSON.stringify({ clientId: 'x', clientSecret: 'y', refreshToken: 'r', accessToken: 'tok', expiraEm: Date.now() + 3600000, escopo: 'https://www.googleapis.com/auth/drive.file' }),
    { mode: 0o600 },
  );

  const { base, projeto } = cenario();
  const v = comArte(base, projeto, 0);
  // A arte já foi para o Drive quando virou versão.
  v.drive = { id: 'arq-v1', url: 'https://drive/arq-v1', pastaId: 'pasta-projeto' };
  const envio = aprovacao.preparar(base, projeto.id, { em: '2026-09-18T11:00' });
  aprovacao.marcarEnviado(base, envio.id, { slug: 'abcdefabcdef', url: 'https://x/a/abcdefabcdef' }, { em: '2026-09-18T11:00' });

  const criadas = [];
  const movidos = [];
  t.mock.method(globalThis, 'fetch', async (url, opcoes = {}) => {
    const metodo = opcoes.method || 'GET';
    if (metodo === 'PATCH') {
      movidos.push(String(url));
      return { ok: true, status: 200, json: async () => ({ id: 'arq-v1', name: 'Logo principal V1.png', webViewLink: 'https://drive/arq-v1' }) };
    }
    if (metodo === 'GET') return { ok: true, status: 200, json: async () => ({ files: [] }) };
    criadas.push(JSON.parse(opcoes.body).name);
    return { ok: true, status: 200, json: async () => ({ id: `id${criadas.length}`, name: JSON.parse(opcoes.body).name, webViewLink: 'https://drive/nova' }) };
  });

  const nuvem = {
    exigirContaPessoal: async () => {},
    lerAprovacao: async () => ({ em: '2026-09-19T10:00', respostas: { [projeto.demandas[0].id]: { estado: 'aprovado', comentario: '' } } }),
  };
  const r = await acoes.sincronizarAprovacoes(base, { nuvem, diretorioDados: dir });

  try {
    assert.strictEqual(r.respondidos.length, 1);
    assert.ok(criadas.includes('Aprovado'), 'a pasta Aprovado nasce dentro do projeto');
    assert.strictEqual(movidos.length, 1, 'move, não copia — duas artes iguais viram dúvida');
    assert.match(movidos[0], /addParents=/);
    assert.strictEqual(r.respondidos[0].aplicadas[0].drive.movido, true);
    assert.strictEqual(projeto.demandas[0].etapa, 'pronto');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('sem Google conectado, a aprovação continua valendo', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'design-ap-semdrive-'));
  const { base, projeto } = cenario();
  comArte(base, projeto, 0);
  const envio = aprovacao.preparar(base, projeto.id, { em: '2026-09-18T11:00' });
  aprovacao.marcarEnviado(base, envio.id, { slug: 'abcdefabcdef', url: 'https://x/a/abcdefabcdef' }, { em: '2026-09-18T11:00' });

  const nuvem = {
    exigirContaPessoal: async () => {},
    lerAprovacao: async () => ({ em: '2026-09-19T10:00', respostas: { [projeto.demandas[0].id]: { estado: 'aprovado' } } }),
  };
  try {
    const r = await acoes.sincronizarAprovacoes(base, { nuvem, diretorioDados: dir });
    assert.strictEqual(projeto.demandas[0].etapa, 'pronto');
    assert.strictEqual(r.respondidos[0].aplicadas[0].drive, null, 'sem Drive, segue sem Drive');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('em social media a peça aprovada se chama pela data em que vai ao ar', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'design-social-'));
  fs.writeFileSync(
    google.arquivo(dir),
    JSON.stringify({ clientId: 'x', clientSecret: 'y', refreshToken: 'r', accessToken: 'tok', expiraEm: Date.now() + 3600000, escopo: 'https://www.googleapis.com/auth/drive.file' }),
    { mode: 0o600 },
  );

  const base = {};
  const c = clientes.criar(base, { nome: 'Davi Exemplo', empresa: 'Consultoria', em: '2026-09-01' });
  const projeto = projetos.criar(base, { clienteId: c.id, nome: 'Temporada 2026', tipo: 'social', em: '2026-09-18T09:00' });
  const peca = projetos.adicionar(base, projeto.id, { titulo: '01/10/2026', prazo: '2026-10-01' });
  const v = aprovacao.novaVersao(base, projeto.id, peca.id, { imagem: 'aprovacao/x.png', em: '2026-09-18T10:00' });
  v.drive = { id: 'arq1', url: 'https://drive/arq1', pastaId: 'mes' };

  const envio = aprovacao.preparar(base, projeto.id, { demandaIds: [peca.id], em: '2026-09-18T11:00' });
  aprovacao.marcarEnviado(base, envio.id, { slug: 'abcdefabcdef', url: 'https://x/a/abcdefabcdef' }, { em: '2026-09-18T11:00' });

  const renomeado = [];
  t.mock.method(globalThis, 'fetch', async (url, opcoes = {}) => {
    const metodo = opcoes.method || 'GET';
    if (metodo === 'PATCH') {
      renomeado.push(JSON.parse(opcoes.body).name);
      return { ok: true, status: 200, json: async () => ({ id: 'arq1', name: JSON.parse(opcoes.body).name, webViewLink: 'https://drive/arq1' }) };
    }
    if (metodo === 'GET') return { ok: true, status: 200, json: async () => ({ files: [] }) };
    return { ok: true, status: 200, json: async () => ({ id: 'novo', name: JSON.parse(opcoes.body).name, webViewLink: 'https://drive/novo' }) };
  });

  try {
    await acoes.sincronizarAprovacoes(base, {
      nuvem: { exigirContaPessoal: async () => {}, lerAprovacao: async () => ({ em: '2026-09-19T10:00', respostas: { [peca.id]: { estado: 'aprovado' } } }) },
      diretorioDados: dir,
    });
    assert.deepStrictEqual(renomeado, ['01-10-2026.png'], 'a data em que a peça vai ao ar, não "V1"');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('carrossel: várias artes na mesma versão, na ordem em que o cliente vê', () => {
  const { base, projeto } = cenario();
  const demanda = projeto.demandas[0];

  const v = aprovacao.novaVersao(base, projeto.id, demanda.id, { imagens: ['img/c1.png', 'img/c2.png', 'img/c3.png'], em: '2026-09-19T10:00' });
  assert.strictEqual(v.imagens.length, 3);
  assert.strictEqual(v.imagem, 'img/c1.png', 'o campo antigo aponta para a primeira');

  aprovacao.adicionarArte(base, projeto.id, demanda.id, v.numero, { imagem: 'img/c4.png', em: '2026-09-19T10:05' });
  assert.deepStrictEqual(v.imagens, ['img/c1.png', 'img/c2.png', 'img/c3.png', 'img/c4.png']);

  aprovacao.moverArte(base, projeto.id, demanda.id, v.numero, 4, 1);
  assert.deepStrictEqual(v.imagens, ['img/c4.png', 'img/c1.png', 'img/c2.png', 'img/c3.png'], 'a capa pode vir do fim');
  assert.strictEqual(v.imagem, 'img/c4.png');

  const { fora } = aprovacao.removerArte(base, projeto.id, demanda.id, v.numero, 2);
  assert.strictEqual(fora, 'img/c1.png');
  assert.strictEqual(v.imagens.length, 3);

  assert.throws(() => aprovacao.moverArte(base, projeto.id, demanda.id, v.numero, 9, 1), /entre 1 e 3/);
});

test('versão com uma arte só continua funcionando, e a antiga é migrada', () => {
  const { base, projeto } = cenario();
  const demanda = projeto.demandas[0];
  demanda.versoes = [{ numero: 1, imagem: 'img/logo.png', link: '', descricao: '', estado: 'rascunho', criadaEm: '2026-09-18T10:00', enviadaEm: null, respondidoEm: null, comentarios: [] }];
  const [v] = aprovacao.versoes(demanda);
  assert.deepStrictEqual(v.imagens, ['img/logo.png'], 'a versão antiga ganha a lista sem perder a arte');

  aprovacao.adicionarArte(base, projeto.id, demanda.id, 1, { imagem: 'img/logo-2.png' });
  assert.strictEqual(v.imagens.length, 2);
});

test('arte não se mexe depois que a versão foi para o cliente', () => {
  const { base, projeto } = cenario();
  const demanda = projeto.demandas[0];
  const v = aprovacao.novaVersao(base, projeto.id, demanda.id, { imagens: ['img/c1.png', 'img/c2.png'], em: '2026-09-19T10:00' });
  v.estado = 'aguardando';
  assert.throws(() => aprovacao.adicionarArte(base, projeto.id, demanda.id, v.numero, { imagem: 'img/c3.png' }), /já foi para o cliente/);
  assert.throws(() => aprovacao.moverArte(base, projeto.id, demanda.id, v.numero, 1, 2), /já foi para o cliente/);
});

test('tirar a última arte deixaria o cliente com um card vazio — e é recusado', () => {
  const { base, projeto } = cenario();
  const demanda = projeto.demandas[0];
  const v = aprovacao.novaVersao(base, projeto.id, demanda.id, { imagens: ['img/c1.png', 'img/c2.png'], em: '2026-09-19T10:00' });

  aprovacao.removerArte(base, projeto.id, demanda.id, v.numero, 1);
  assert.throws(() => aprovacao.removerArte(base, projeto.id, demanda.id, v.numero, 1), /única arte/);
  assert.strictEqual(v.imagens.length, 1);

  // Com link, a versão se sustenta sem imagem: é o caso do vídeo que mora no Drive.
  v.link = 'https://drive/x';
  aprovacao.removerArte(base, projeto.id, demanda.id, v.numero, 1);
  assert.strictEqual(v.imagens.length, 0);
});

test('11.2 AC 4: descricaoParaCliente — com demanda.risco e o bloco mexido, a descrição da tarefa não vai', () => {
  const bloco = '— risco · caminho B · 01/10 —\nA espiral\n\nAs cores\n• #D2553F vermelho\n— fim do risco —';
  const risco = { bloco: 'x', texto: bloco, dados: {} };
  const editado = 'Minha nota\nA espiral reescrita\n- D2553F vermelho';
  const motivo = "o bloco do risco desta tarefa foi editado: escreva o 'o que mudou' da versão";
  assert.deepStrictEqual(aprovacao.descricaoParaCliente({ descricao: editado, risco }, null), { descricao: '', retida: true, cortada: false, motivo });
  assert.deepStrictEqual(aprovacao.descricaoParaCliente({ descricao: `Minha nota\n${bloco}`, risco }, null), { descricao: 'Minha nota', retida: false, cortada: false, motivo: null }, 'íntegro: sai o bloco, fica a nota');
  assert.deepStrictEqual(aprovacao.descricaoParaCliente({ descricao: editado }, null), { descricao: editado, retida: false, cortada: false, motivo: null });
  // tocada por estar no mapa de um projeto com escolha (o bloco legado, sem demanda.risco)
  assert.deepStrictEqual(aprovacao.descricaoParaCliente({ descricao: editado }, null, { tocada: true }), { descricao: '', retida: true, cortada: false, motivo });
  // o "o que mudou" da versão não depende do bloco da tarefa
  assert.equal(aprovacao.descricaoParaCliente({ descricao: editado, risco }, { descricao: 'Engrossei a espiral.' }).descricao, 'Engrossei a espiral.');
});

test('11.2 AC 4: tocadaPeloRisco — demanda.risco, ou tarefa do mapa com caminho escolhido no briefing do projeto', () => {
  const { base, projeto } = cenario();
  const briefing = require('../src/core/briefing');
  const logo = projeto.demandas.find((d) => d.titulo === 'Logo principal');
  assert.equal(aprovacao.tocadaPeloRisco(base, projeto, logo), false, 'sem briefing, sem risco');
  const b = briefing.doProjeto(base, projeto, { roteiro: 'identidade-visual' });
  assert.equal(aprovacao.tocadaPeloRisco(base, projeto, logo), false, 'briefing sem escolha');
  b.analise = { estado: 'pronta', escolhido: { caminho: 'B', projetoId: projeto.id } };
  assert.equal(aprovacao.tocadaPeloRisco(base, projeto, logo), true);
  const extra = projetos.adicionar(base, projeto.id, { titulo: 'Cartão de visita' });
  assert.equal(aprovacao.tocadaPeloRisco(base, projeto, extra), false, 'fora do mapa');
  b.analise.escolhido = { caminho: null };
  assert.equal(aprovacao.tocadaPeloRisco(base, projeto, logo), false, 'escolha desfeita até o fim');
  assert.equal(aprovacao.tocadaPeloRisco(base, projeto, { ...extra, risco: { bloco: 'x' } }), true);
});

test('a arte e o slide saem com nome que ninguém adivinha: os ids são sequenciais e site/ é pública', () => {
  const nomes = [aprovacao.caminhoDaArte('pj1', 'd1', 1, 1), aprovacao.caminhoDaArte('pj1', 'd1', 1, 1), aprovacao.caminhoDoSlide('ap-1', 'logo', 1), aprovacao.caminhoDoSlide('ap-1', 'logo', 1)];
  assert.match(nomes[0], /^aprovacao\/pj1-d1-v1-1-[0-9a-f]{24}$/);
  assert.match(nomes[2], /^apresentacao\/ap-1-logo-1-[0-9a-f]{24}$/);
  assert.equal(new Set(nomes).size, 4, 'nunca o mesmo');
});
