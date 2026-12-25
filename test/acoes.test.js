'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

process.env.DESIGN_HOJE = '2026-09-17';

const store = require('../src/core/store/base');
const propostas = require('../src/core/propostas');
const acoes = require('../src/core/acoes');
const { MARCA } = require('../src/core/marca');

const RAIZ = path.join(__dirname, '..');

function nuvemFalsa({ falharEnvio = false } = {}) {
  const pedidos = [];
  return {
    pedidos,
    exigirContaPessoal: async () => pedidos.push('conta'),
    subirNoKv: async (p) => {
      pedidos.push(`subir ${p.numero}`);
      if (falharEnvio) throw new Error('rede caiu');
      p.publicacao = { slug: 'abcdefabcdef', url: 'https://x/p/abcdefabcdef', retiradaEm: null };
      return p.publicacao;
    },
    tirarDoKv: async (p) => {
      pedidos.push(`tirar ${p.numero}`);
      p.publicacao.retiradaEm = 'agora';
      return true;
    },
    sincronizar: async () => [],
  };
}

function nova(base, extra = {}) {
  return acoes.criarProposta(base, { cliente: 'Helena Exemplo', empresa: 'Lume', marcados: [{ id: 'logo' }, { id: 'completa' }], validadeDias: 3650, ...extra });
}

test('publicar: o que impede é conferido antes de falar com a Cloudflare', async () => {
  const base = store.baseVazia();
  const p = nova(base);
  // Um projeto do portfólio sem o arquivo da imagem: o cliente veria uma imagem quebrada.
  p.portfolio.push({ id: 'sumiu', tipo: 'imagem', nome: 'Sumiu', imagens: ['img/portfolio/nao-existe.png'] });
  const nuvem = nuvemFalsa();
  await assert.rejects(acoes.publicar(base, p.numero, { nuvem, marca: MARCA, raiz: RAIZ }), /nao-existe\.png/);
  assert.deepStrictEqual(nuvem.pedidos, [], 'nem conferiu a conta: nada saiu da máquina');

  p.portfolio.pop();
  p.opcoes[0].provisorio = true;
  await assert.rejects(acoes.publicar(base, p.numero, { nuvem, marca: MARCA, raiz: RAIZ }), /provisório/);
  assert.deepStrictEqual(nuvem.pedidos, []);

  const { pub } = await acoes.publicar(base, p.numero, { nuvem, marca: MARCA, raiz: RAIZ, mesmoProvisorio: true });
  assert.deepStrictEqual(nuvem.pedidos, ['conta', `subir ${p.numero}`], 'a conta é conferida antes do envio');
  assert.strictEqual(pub.slug, 'abcdefabcdef');
});

test('renovar no ar: se a Cloudflare falha, a validade volta — a base não pode prometer um link que some antes', async () => {
  const base = store.baseVazia();
  const p = nova(base, { validadeDias: 4 });
  p.publicacao = { slug: 'abcdefabcdef', url: 'x', retiradaEm: null };
  await assert.rejects(acoes.renovar(base, p.numero, { nuvem: nuvemFalsa({ falharEnvio: true }), dias: 15 }), /rede caiu/);
  assert.strictEqual(propostas.buscar(base, p.numero).validaAte, '2026-09-21');

  const { noAr } = await acoes.renovar(base, p.numero, { nuvem: nuvemFalsa(), dias: 15 });
  assert.strictEqual(noAr, true);
  assert.strictEqual(propostas.buscar(base, p.numero).validaAte, '2026-10-02');
});

test('confirmar usa o ÚLTIMO aceite; sem aceite, só "fechou por fora"', () => {
  const base = store.baseVazia();
  const p = nova(base);
  assert.throws(() => acoes.confirmar(base, p.numero), /não tem aceite/);

  p.acompanhamento = {
    aceites: [
      { em: '2026-09-17T10:00:00Z', opcao: 'Logo Essencial', adicionais: [], pedidos: [], unico: 500, mensal: 0 },
      { em: '2026-09-17T11:00:00Z', opcao: 'Identidade Completa', adicionais: [], pedidos: ['Cartão de Visita'], unico: 1000, mensal: 0 },
    ],
  };
  const { escolha } = acoes.confirmar(base, p.numero);
  assert.strictEqual(escolha.opcao, 'Identidade Completa');
  assert.strictEqual(propostas.buscar(base, p.numero).status, 'aprovada');

  const outra = nova(base, { cliente: 'Outro' });
  assert.strictEqual(acoes.confirmar(base, outra.numero, { fechouPorFora: true }).escolha, null);
});

test('recusar tira do ar; a que não está no ar nem chama a Cloudflare', async () => {
  const base = store.baseVazia();
  const noAr = nova(base);
  noAr.publicacao = { slug: 'abcdefabcdef', url: 'x', retiradaEm: null };
  const nuvem = nuvemFalsa();
  assert.strictEqual((await acoes.recusar(base, noAr.numero, { nuvem })).retirada, true);
  assert.deepStrictEqual(nuvem.pedidos, ['conta', `tirar ${noAr.numero}`]);

  const fora = nova(base, { cliente: 'Outro' });
  const outra = nuvemFalsa();
  assert.strictEqual((await acoes.recusar(base, fora.numero, { nuvem: outra })).retirada, false);
  assert.deepStrictEqual(outra.pedidos, []);
});

test('contrato vai para arquivo só do dono (600), com a opção contada a partir de 1', () => {
  const base = store.baseVazia();
  const p = nova(base);
  acoes.confirmar(base, p.numero, { fechouPorFora: true });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'design-contrato-'));
  try {
    const destino = acoes.gerarContrato(base, p.numero, { opcao: 2, dir, marca: MARCA });
    assert.strictEqual(path.basename(destino), `Contrato-${p.numero}-Helena-Exemplo.html`);
    assert.strictEqual(fs.statSync(destino).mode & 0o777, 0o600);
    assert.match(fs.readFileSync(destino, 'utf8'), /Identidade Completa/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('proposta a partir de modelo: o que vem junto vence o modelo', () => {
  const base = store.baseVazia();
  const modelos = require('../src/core/modelos-proposta');
  modelos.salvar(base, 'Identidade', { marcados: [{ id: 'logo' }, { id: 'completa' }], validadeDias: 7 });
  const p = acoes.criarProposta(base, { modelo: 'identidade', cliente: 'Helena Exemplo', validadeDias: 4 });
  assert.strictEqual(p.opcoes.length, 2);
  assert.strictEqual(p.validaAte, '2026-09-21');
});

const agenda = require('../src/core/agenda');

test('publicar marca os cinco toques da proposta; confirmar o fechamento cancela todos', async () => {
  const base = store.baseVazia();
  const p = nova(base);
  await acoes.publicar(base, p.numero, { nuvem: nuvemFalsa(), marca: MARCA, raiz: RAIZ });

  assert.deepStrictEqual(agenda.listar(base, { estado: 'pendente' }).map((t) => t.tipo).sort(), [...agenda.CADENCIA_PROPOSTA].sort());
  assert.ok(agenda.listar(base).every((t) => t.propostaNumero === p.numero && t.clienteId === p.clienteId));

  acoes.confirmar(base, p.numero, { fechouPorFora: true });
  assert.deepStrictEqual(agenda.listar(base, { estado: 'pendente' }), [], 'quem já fechou não recebe cobrança de resposta');
  assert.strictEqual(agenda.listar(base).length, 5, 'cancelado fica no histórico');
});

test('recusar também cancela a régua, com o motivo', async () => {
  const base = store.baseVazia();
  const p = nova(base);
  const nuvem = nuvemFalsa();
  await acoes.publicar(base, p.numero, { nuvem, marca: MARCA, raiz: RAIZ });
  await acoes.recusar(base, p.numero, { nuvem, motivo: 'ficou caro' });

  assert.deepStrictEqual(agenda.listar(base, { estado: 'pendente' }), []);
  assert.ok(agenda.listar(base).every((t) => t.nota === 'ficou caro'));
});

test('retirar do ar cancela a régua: sem link, não há o que cobrar', async () => {
  const base = store.baseVazia();
  const p = nova(base);
  const nuvem = nuvemFalsa();
  await acoes.publicar(base, p.numero, { nuvem, marca: MARCA, raiz: RAIZ });
  await acoes.retirar(base, p.numero, { nuvem });
  assert.deepStrictEqual(agenda.listar(base, { estado: 'pendente' }), []);
});

test('quitar abre a régua de pós-venda; o sinal sozinho ainda não', async () => {
  const base = store.baseVazia();
  const p = nova(base);
  const nuvem = { ...nuvemFalsa(), subirBriefing: async () => ({ slug: 'bbbbbbbbbbbb', url: 'https://x/b/bbbbbbbbbbbb', publicadaEm: '2026-09-17T10:00', retiradaEm: null }) };
  acoes.confirmar(base, p.numero, { fechouPorFora: true });

  const sinal = await acoes.registrarPagamento(base, p.numero, { nuvem, marca: MARCA, parte: 'sinal' });
  assert.deepStrictEqual(sinal.posVenda, [], 'com metade paga o trabalho ainda nem começou');

  const final = await acoes.registrarPagamento(base, p.numero, { nuvem, marca: MARCA, parte: 'final' });
  assert.deepStrictEqual(final.posVenda.map((t) => t.tipo), agenda.CADENCIA_POS_VENDA);
  assert.strictEqual(final.posVenda[0].quando, '2026-09-24', 'depoimento uma semana depois de quitar');
});
