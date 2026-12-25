'use strict';

const { test } = require('node:test');
const assert = require('node:assert');

process.env.DESIGN_HOJE = '2026-09-17';

const store = require('../src/core/store/base');
const propostas = require('../src/core/propostas');
const clientes = require('../src/core/clientes');
const briefing = require('../src/core/briefing');
const paginaBriefing = require('../src/core/pagina-briefing');
const publicacao = require('../src/core/publicacao');
const acoes = require('../src/core/acoes');
const { MARCA } = require('../src/core/marca');

function fechada(extra = {}) {
  const base = store.baseVazia();
  const p = propostas.criar(base, { cliente: 'Helena Exemplo', empresa: 'Lume', marcados: [{ id: 'logo' }, { id: 'completa' }], ...extra });
  propostas.aprovar(base, p.numero, { escolha: { opcao: 'Identidade Completa', adicionais: [], pedidos: [], unico: 1000, mensal: 0 } });
  return { base, p };
}

test('o briefing nasce da proposta fechada, com o roteiro do serviço vendido', () => {
  const { base, p } = fechada();
  const b = briefing.daProposta(base, p);
  assert.strictEqual(b.servico, 'identidade-visual');
  assert.strictEqual(b.propostaNumero, p.numero);
  assert.strictEqual(b.clienteId, p.clienteId);
  assert.ok(b.perguntas.length >= 10);
  assert.strictEqual(briefing.estadoDe(b), 'rascunho');
  // Chamar de novo devolve o MESMO briefing: dois links para o mesmo projeto confundiriam o cliente.
  assert.strictEqual(briefing.daProposta(base, p).id, b.id);
});

test('proposta ainda aberta não gera briefing', () => {
  const base = store.baseVazia();
  const p = propostas.criar(base, { cliente: 'Helena', marcados: [{ id: 'logo' }] });
  assert.throws(() => briefing.daProposta(base, p), /não está aprovada/);
});

test('o roteiro fica congelado no briefing: mudar as perguntas amanhã não muda o que já foi perguntado', () => {
  const { base, p } = fechada();
  const b = briefing.daProposta(base, p);
  const antes = b.perguntas.length;
  briefing.ROTEIROS['identidade-visual'].perguntas.push({ id: 'nova', titulo: 'Pergunta nova', tipo: 'curta' });
  try {
    assert.strictEqual(briefing.buscar(base, b.id).perguntas.length, antes);
  } finally {
    briefing.ROTEIROS['identidade-visual'].perguntas.pop();
  }
});

test('respostas: guarda o que veio, ignora o que não existe e aceita resposta pela metade', () => {
  const { base, p } = fechada();
  const b = briefing.daProposta(base, p);
  briefing.registrarRespostas(base, b.id, {
    marca: 'Lume',
    oquee: 'campo que não existe',
    aplicacoes: ['Cartão de visita', 'Fachada ou placa', 'Nave espacial'],
    tom: { classico: 4, seria: 9, inventada: 2 },
    nao_quer: 'x'.repeat(5000),
  });

  const salvo = briefing.buscar(base, b.id);
  assert.strictEqual(salvo.respostas.marca, 'Lume');
  assert.strictEqual(salvo.respostas.oquee, undefined, 'pergunta inexistente não entra');
  assert.deepStrictEqual(salvo.respostas.aplicacoes, ['Cartão de visita', 'Fachada ou placa'], 'opção inventada fora');
  assert.deepStrictEqual(salvo.respostas.tom, { classico: 4 }, 'escala fora de 1–5 e escala inventada fora');
  assert.strictEqual(salvo.respostas.nao_quer.length, 4000, 'texto enorme é cortado');

  assert.strictEqual(briefing.estadoDe(salvo), 'incompleto');
  assert.ok(briefing.faltando(salvo).length > 0);
  // E a conversa fica registrada na ficha do cliente.
  assert.match(clientes.buscar(base, salvo.clienteId).notas.slice(-1)[0].texto, /Briefing.*respondido/);
});

test('respondido por inteiro: nada falta e o estado vira respondido', () => {
  const { base, p } = fechada();
  const b = briefing.daProposta(base, p);
  const tudo = {};
  for (const pergunta of b.perguntas) {
    if (!pergunta.obrigatoria) continue;
    tudo[pergunta.id] = pergunta.tipo === 'varias' ? [pergunta.opcoes[0]] : 'respondido';
  }
  b.publicacao = { slug: 'abcdefabcdef', url: 'x', retiradaEm: null };
  briefing.registrarRespostas(base, b.id, tudo);
  assert.deepStrictEqual(briefing.faltando(b), []);
  assert.strictEqual(briefing.estadoDe(b), 'respondido');
});

test('a página do cliente: as perguntas, sem nada de fora e sem preço nenhum', () => {
  const { base, p } = fechada();
  const b = briefing.daProposta(base, p);
  const html = paginaBriefing.html(b, { marca: MARCA, raiz: '/', envioUrl: '/b/abc/respostas' });

  assert.match(html, /Helena, bora começar/);
  assert.strictEqual((html.match(/class="cartao"/g) || []).length, b.perguntas.length);
  assert.ok(!/1\.000|R\$/.test(html), 'briefing não fala de dinheiro');
  // Nada carregado de fora: só o wa.me do botão de conversa, que é link, não recurso.
  const externos = (html.match(/https?:\/\/[^"' )]+/g) || []).filter((u) => !u.startsWith('https://wa.me'));
  assert.deepStrictEqual(externos, []);
  // Texto do cliente é escapado como na proposta.
  const comTag = briefing.daProposta(base, { ...p, numero: '2026-999', cliente: { nome: 'Cliente <script>', empresa: '' }, status: 'aprovada' });
  assert.ok(!paginaBriefing.html(comTag, { marca: MARCA, envioUrl: '/x' }).includes('<script>alert'));
});

test('o payload do KV leva as perguntas e o nome — e nada da base dele', () => {
  const { base, p } = fechada();
  const b = briefing.daProposta(base, p);
  const payload = publicacao.payloadBriefing(b, { marca: MARCA });
  assert.deepStrictEqual(Object.keys(payload).sort(), ['cliente', 'empresa', 'id', 'marca', 'perguntas', 'servico'].sort());
  assert.strictEqual(payload.cliente, 'Helena Exemplo');
  assert.ok(!JSON.stringify(payload).includes('1000'), 'o preço da proposta não vai no payload');
  // 60 dias: o link não fica de pé para sempre com o projeto dentro.
  assert.strictEqual(publicacao.expiracaoBriefing('2026-09-17'), Math.floor(Date.UTC(2026, 10, 16, 3) / 1000));
});

test('publicar e sincronizar: o link sai, e a resposta do site entra na base', async () => {
  const { base, p } = fechada();
  const pedidos = [];
  const nuvem = {
    exigirContaPessoal: async () => pedidos.push('conta'),
    subirBriefing: async (b, { slug }) => {
      pedidos.push(`subir ${slug}`);
      b.publicacao = { slug, url: `https://propostas.estudio.example/b/${slug}`, retiradaEm: null };
      return b.publicacao;
    },
    lerRespostas: async () => ({ em: '2026-09-18T12:00:00Z', respostas: { marca: 'Lume' } }),
  };

  const { b, pub } = await acoes.publicarBriefing(base, p.numero, { nuvem, marca: MARCA });
  assert.match(pub.url, /\/b\/[A-Za-z0-9]{14}$/);
  assert.strictEqual(briefing.estadoDe(b), 'enviado');
  assert.strictEqual(pedidos[0], 'conta', 'confere a conta antes de enviar');

  const r = await acoes.sincronizarBriefings(base, { nuvem });
  assert.strictEqual(r.respondidos.length, 1);
  assert.strictEqual(briefing.buscar(base, b.id).respostas.marca, 'Lume');
  // Já respondido não é conferido de novo a cada sincronização.
  assert.strictEqual((await acoes.sincronizarBriefings(base, { nuvem })).conferidos, 0);
});

test('"recebi o pagamento": registra, põe o briefing no ar e escreve a mensagem', async () => {
  const { base, p } = fechada();
  const nuvem = {
    exigirContaPessoal: async () => {},
    subirBriefing: async (b, { slug }) => {
      b.publicacao = { slug, url: `https://propostas.estudio.example/b/${slug}`, retiradaEm: null };
      return b.publicacao;
    },
  };
  clientes.editar(base, p.clienteId, { contato: '+55 74 99999-0001' });

  const r = await acoes.registrarPagamento(base, p.numero, { nuvem, marca: MARCA, parte: 'sinal', valor: 500 });
  assert.strictEqual(r.recebido.temSinal, true);
  assert.strictEqual(r.recebido.somado, 500);
  assert.strictEqual(r.recebido.total, 1000);
  assert.strictEqual(r.recebido.quitado, false);
  assert.match(r.mensagem.texto, /Confirmei o pagamento/);
  assert.ok(r.mensagem.texto.includes(r.pub.url), 'a mensagem leva o link do briefing');
  assert.ok(r.mensagem.whatsapp.startsWith('https://wa.me/5574999990001'));

  // Registrar o restante fecha a conta, e não publica outro briefing.
  const antes = r.b.publicacao.slug;
  const r2 = await acoes.registrarPagamento(base, p.numero, { nuvem, marca: MARCA, parte: 'final', valor: 500 });
  assert.strictEqual(r2.recebido.quitado, true);
  assert.strictEqual(r2.pub.slug, antes, 'o mesmo link do briefing');

  // Proposta que ainda não foi fechada não recebe pagamento.
  const outra = propostas.criar(base, { cliente: 'Outro', marcados: [{ id: 'logo' }] });
  await assert.rejects(acoes.registrarPagamento(base, outra.numero, { nuvem, marca: MARCA }), /ainda não foi fechada/);
});

test('os dois começos do fluxo dele: sinal de 50% ou pagamento à vista — os dois mandam o briefing', async () => {
  const nuvem = {
    exigirContaPessoal: async () => {},
    subirBriefing: async (b, { slug }) => {
      b.publicacao = { slug, url: `https://x/b/${slug}`, retiradaEm: null };
      return b.publicacao;
    },
  };

  // 1) metade agora: começou, mas ainda falta a outra metade
  const a = fechada();
  const r1 = await acoes.registrarPagamento(a.base, a.p.numero, { nuvem, marca: MARCA, parte: 'sinal', valor: 500 });
  assert.strictEqual(r1.recebido.comecou, true);
  assert.strictEqual(r1.recebido.quitado, false);
  assert.strictEqual(r1.recebido.restante, 500);
  assert.match(r1.mensagem.texto, /briefing/);

  // 2) tudo de uma vez: começou e já está quitado
  const b = fechada();
  const r2 = await acoes.registrarPagamento(b.base, b.p.numero, { nuvem, marca: MARCA, parte: 'avista', valor: 1000 });
  assert.strictEqual(r2.recebido.comecou, true);
  assert.strictEqual(r2.recebido.quitado, true);
  assert.strictEqual(r2.recebido.restante, 0);
  assert.match(r2.mensagem.texto, /briefing/);
  assert.throws(() => acoes.cobrarSaldo(b.base, b.p.numero, { marca: MARCA }), /já está paga/);
});

test('material aprovado: a mensagem cobra o que falta, com o Pix, e promete a pasta', () => {
  const { base, p } = fechada();
  propostas.registrarPagamento(base, p.numero, { parte: 'sinal', valor: 500 });
  const r = acoes.cobrarSaldo(base, p.numero, { marca: MARCA });
  assert.strictEqual(r.recebido.restante, 500);
  assert.match(r.mensagem.texto, /R\$\s500,00/);
  assert.match(r.mensagem.texto, new RegExp(MARCA.pix.chave.replace('.', '\\.')));
  assert.match(r.mensagem.texto, /arquivos finais/);
});

test('11.2 AC 10: "não respondeu" é \'\', só espaços, [], {}, null e undefined — \'0\' e \'não\' são resposta', () => {
  const vazias = { a: '', b: '   \n\t', c: [], d: {}, e: null, f: undefined };
  const cheias = { g: '0', h: 'não', i: 0, j: false };
  const perguntas = [...Object.keys(vazias), ...Object.keys(cheias)].map((id) => ({ id, titulo: `P-${id}`, tipo: 'texto', secao: 'Tudo' }));
  const b = { perguntas, respostas: { ...vazias, ...cheias }, servicoNome: 'teste' };
  const r = briefing.respostasParaTela(b);
  assert.deepStrictEqual(r.naoRespondeu, ['P-a', 'P-b', 'P-c', 'P-d', 'P-e', 'P-f']);
  assert.deepStrictEqual(r.secoes.flatMap((s) => s.itens.map((x) => [x.titulo, x.valor])), [['P-g', '0'], ['P-h', 'não'], ['P-i', '0'], ['P-j', 'false']]);
  assert.match(r.texto, /Não respondeu: P-a; P-b; P-c; P-d; P-e; P-f\n$/);
});
