'use strict';

/**
 * Pôr a proposta no ar.
 *
 *  - **sai do ar no fim do último dia em Salvador**, não às 21h.
 *  - **o link não é adivinhável** e não repete o número da proposta.
 *  - **o que sobe é só o que a página mostra.**
 *  - **não publica** vencida, sem WhatsApp ou sem endereço.
 */

const { test } = require('node:test');
const assert = require('node:assert');
const propostas = require('../src/core/propostas');
const publicacao = require('../src/core/publicacao');

const MARCA = { nome: 'Estúdio Exemplo', whatsapp: '71988887777', urlBase: 'https://propostas.estudio.example/' };
const nova = () =>
  propostas.criar({}, { cliente: 'Igor', contato: '(71) 91234-5678', marcados: [{ id: 'logo' }], extras: [{ nome: 'Cartão', valor: 100 }], em: '2026-09-16' });

test('expira à meia-noite de Salvador do dia seguinte ao último dia (03h00 UTC)', () => {
  assert.strictEqual(new Date(publicacao.expiracao('2026-10-01') * 1000).toISOString(), '2026-10-02T03:00:00.000Z');
  assert.strictEqual(new Date(publicacao.expiracao('2026-12-31') * 1000).toISOString(), '2027-01-01T03:00:00.000Z');
});

test('slug: 14 caracteres do alfabeto sem ambiguidade (12 até 03/11/2026), e diferente a cada vez', () => {
  const vistos = new Set();
  for (let i = 0; i < 500; i++) {
    const s = publicacao.gerarSlug();
    assert.match(s, /^[A-HJ-NP-Za-km-z2-9]{14}$/);
    vistos.add(s);
  }
  assert.strictEqual(vistos.size, 500);
});

test('slug não tem viés: bytes acima do múltiplo do alfabeto são descartados', () => {
  // 57 letras: 256 - 256 % 57 = 228. Os bytes 240..255 dariam N, P, Q... se fossem aceitos —
  // e são descartados, então o slug só pode sair da segunda leva (0..13 → A..P, sem I e O).
  const leva = [Buffer.from(Array.from({ length: 28 }, (_, i) => 240 + (i % 16))), Buffer.from(Array.from({ length: 28 }, (_, i) => i))];
  let chamada = 0;
  const falso = () => leva[chamada++];
  assert.strictEqual(publicacao.gerarSlug(falso), 'ABCDEFGHJKLMNP');
});

test('o payload leva só o que a página mostra', () => {
  const p = nova();
  const d = publicacao.payload(p);
  const texto = JSON.stringify(d);
  assert.ok(!texto.includes('91234'), 'contato do cliente não sobe');
  assert.ok(!('precoTabela' in d.opcoes[0]) && !('provisorio' in d.opcoes[0]));
  assert.strictEqual(d.opcoes[0].valor, 500);
  assert.strictEqual(d.validaAte, '2026-10-01');
});

test('impedimentos para publicar', () => {
  const p = nova();
  const agora = Date.parse('2026-09-16T15:00:00Z') / 1000;
  assert.deepStrictEqual(publicacao.impedimentos(p, { marca: MARCA, hoje: '2026-09-16', agoraSeg: agora }), []);
  assert.match(publicacao.impedimentos(p, { marca: MARCA, hoje: '2026-10-02', agoraSeg: agora })[0], /venceu/);
  assert.match(publicacao.impedimentos(p, { marca: { ...MARCA, whatsapp: '' }, hoje: '2026-09-16', agoraSeg: agora })[0], /WhatsApp/);
  assert.match(publicacao.impedimentos(p, { marca: { ...MARCA, nome: ' ' }, hoje: '2026-09-16', agoraSeg: agora })[0], /nome da sua marca/);
  assert.match(publicacao.impedimentos(p, { marca: { ...MARCA, urlBase: '' }, hoje: '2026-09-16', agoraSeg: agora })[0], /endereço/);
  const quaseFim = Date.parse('2026-10-02T02:59:30Z') / 1000;
  assert.match(publicacao.impedimentos(p, { marca: MARCA, hoje: '2026-10-01', agoraSeg: quaseFim })[0], /segundos/);
  p.status = 'recusada';
  assert.match(publicacao.impedimentos(p, { marca: MARCA, hoje: '2026-09-16', agoraSeg: agora })[0], /recusada/);
});

test('o payload leva o portfólio escolhido, e não publica com imagem faltando em site/', () => {
  const p = propostas.criar({}, { cliente: 'Igor', marcados: [{ id: 'logo' }], portfolioIds: ['marca-b'], em: '2026-09-16' });
  assert.deepStrictEqual(publicacao.payload(p).portfolio, [{ tipo: 'imagem', nome: 'Marca Exemplo B', cabecalho: null, texto: [], imagens: ['img/fundo-grade-claro.png'] }]);
  const agora = Date.parse('2026-09-16T15:00:00Z') / 1000;
  const motivos = publicacao.impedimentos(p, { marca: MARCA, hoje: '2026-09-16', agoraSeg: agora, arquivoExiste: () => false });
  assert.match(motivos[0], /fundo-grade-claro\.png/);
});

test('o payload leva as seções: o que tirar, as personalizadas e as narrativas', () => {
  const p = propostas.criar({}, { cliente: 'Igor', marcados: [{ id: 'logo' }], ocultar: ['etapas'], secoesPersonalizadas: [{ titulo: 'Oi', texto: ['texto'] }], em: '2026-09-16' });
  const d = publicacao.payload(p);
  assert.deepStrictEqual([d.modelos, d.ocultar, d.secoesPersonalizadas], [['identidade-visual'], ['etapas'], [{ titulo: 'Oi', texto: ['texto'] }]]);
});

test('link sem barra dobrada', () => {
  assert.strictEqual(publicacao.link(MARCA, 'abc'), 'https://propostas.estudio.example/p/abc');
});

test('o payload leva a recorrência da opção, e o adicional a consultar sem valor', () => {
  const servicos = require('../src/core/servicos');
  const base = {};
  servicos.criar(base, { id: 'insta', nome: 'Instagram', preco: 1000, prazoDias: 5, mensal: true });
  const p = propostas.criar(base, { cliente: 'M', marcados: [{ id: 'insta' }], extras: [{ nome: 'Site', valor: 'consultar' }], em: '2026-09-16' });
  const d = publicacao.payload(p);
  assert.strictEqual(d.opcoes[0].recorrencia, 'mensal');
  assert.deepStrictEqual(d.adicionais, [{ nome: 'Site', valor: null }]);
  // Sem o contrato no payload, o link do cliente mostraria a mensalidade sem o prazo mínimo.
  const comContrato = propostas.criar(base, { cliente: 'M', marcados: [{ id: 'insta' }], contratoMinimoMeses: 3, em: '2026-09-16' });
  assert.strictEqual(publicacao.payload(comContrato).contratoMinimoMeses, 3);
});

test('o payload leva quem atende o extra', () => {
  const p = propostas.criar({}, { cliente: 'M', marcados: [{ id: 'logo' }], extras: [{ nome: 'Produtos em 3D', valor: 'consultar', por: 'Oficina 3D' }, { nome: 'Site', valor: 100 }], em: '2026-09-16' });
  assert.deepStrictEqual(publicacao.payload(p).adicionais, [{ nome: 'Produtos em 3D', valor: null, por: 'Oficina 3D' }, { nome: 'Site', valor: 100 }]);
});

test('o payload leva as sub-opções das categorias a consultar', () => {
  const servicos = require('../src/core/servicos');
  const base = {};
  servicos.criar(base, { nome: 'Cartão', preco: 150, prazoDias: 3, categoria: 'Material gráfico' });
  const p = propostas.criar(base, { cliente: 'M', marcados: [{ id: 'logo' }], outros: ['Material gráfico'], em: '2026-09-16' });
  assert.deepStrictEqual(publicacao.payload(p).adicionais, [{ nome: 'Material gráfico', valor: null, subopcoes: ['Cartão'] }]);
});
