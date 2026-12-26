'use strict';

const { test } = require('node:test');
const assert = require('node:assert');

process.env.DESIGN_HOJE = '2026-09-17';

const store = require('../src/core/store/base');
const propostas = require('../src/core/propostas');
const clientes = require('../src/core/clientes');
const funil = require('../src/core/funil');
const followup = require('../src/core/followup');
const { MARCA } = require('../src/core/marca');

function noAr(validadeDias, extra = {}) {
  const base = store.baseVazia();
  const p = propostas.criar(base, { cliente: 'Helena Exemplo', empresa: 'Lume', marcados: [{ id: 'logo' }, { id: 'completa' }], validadeDias, ...extra });
  p.publicacao = { slug: 'AbCdEfGhJkLm', url: 'https://propostas.estudio.example/p/AbCdEfGhJkLm', publicadaEm: '2026-09-17T12:00', retiradaEm: null };
  return { base, p };
}

test('vencendo: primeiro nome, quando sai do ar e o link', () => {
  const { p } = noAr(1);
  const texto = followup.mensagem(p, 'vence', { marca: MARCA });
  assert.match(texto, /^Oi, Helena! Tudo bem\?/);
  assert.match(texto, /só até amanhã/);
  assert.match(texto, /https:\/\/propostas\.estudio\.example\/p\/AbCdEfGhJkLm$/);
  assert.match(followup.mensagem(p, 'vence', { marca: MARCA, hoje: '2026-09-18' }), /só até hoje/);
});

test('venceu: sem link (ele não abre mais) e oferece renovar para a empresa', () => {
  const { p } = noAr(1);
  const texto = followup.mensagem(p, 'venceu', { marca: MARCA, hoje: '2026-09-20' });
  assert.doesNotMatch(texto, /https:/);
  assert.match(texto, /renovar/);
  assert.match(texto, /para a Lume/);
});

test('aceite: agradece a opção escolhida e passa o sinal de 50% com a chave Pix', () => {
  const { p } = noAr(4);
  p.acompanhamento = { aceites: [{ em: '2026-09-17T15:00:00Z', opcao: 'Identidade Completa', unico: 1000, mensal: 0, pedidos: [] }] };
  const texto = followup.mensagem(p, 'aceite', { marca: MARCA });
  assert.match(texto, /confirmação da Identidade Completa/);
  assert.match(texto, /R\$\s500,00/);
  assert.match(texto, new RegExp(MARCA.pix.chave.replace('.', '\\.')));
  // Mensal sem valor único: não pede sinal de projeto.
  p.acompanhamento.aceites[0].unico = 0;
  assert.doesNotMatch(followup.mensagem(p, 'aceite', { marca: MARCA }), /Pix/);
});

test('o tipo certo para cada momento da proposta', () => {
  const { p } = noAr(4);
  p.acompanhamento = { aceites: [], sincronizadoEm: '2026-09-19T10:00' };
  assert.strictEqual(followup.tipoAgora(p, '2026-09-19'), 'nunca-abriu');
  p.acompanhamento = { visitas: { total: 4 }, aceites: [] };
  assert.strictEqual(followup.tipoAgora(p), 'abriu');
  assert.strictEqual(followup.tipoAgora(p, '2026-09-20'), 'vence');
  assert.strictEqual(followup.tipoAgora(p, '2026-09-22'), 'venceu');
  p.acompanhamento.aceites = [{ opcao: 'Logo Essencial', unico: 500 }];
  assert.strictEqual(followup.tipoAgora(p), 'aceite');
  p.status = 'aprovada';
  assert.strictEqual(followup.tipoAgora(p), null, 'aprovada não pede follow-up');
});

test('WhatsApp: o número do cadastro vence o da proposta; "+55" sozinho ou incompleto não vira link', () => {
  const { base, p } = noAr(1, { contato: '(74) 90000-0001' });
  clientes.editar(base, p.clienteId, { contato: '+55 74 99999-0002' });
  const f = followup.paraProposta(base, p, { marca: MARCA });
  assert.strictEqual(f.numero, '5574999990002');
  assert.ok(f.whatsapp.startsWith('https://wa.me/5574999990002?text=Oi%2C%20Helena'));
  assert.strictEqual(decodeURIComponent(f.whatsapp.split('text=')[1]), f.texto);

  assert.strictEqual(followup.linkWhatsApp('+55', 'oi'), null);
  assert.strictEqual(followup.linkWhatsApp('9999-0002', 'oi'), null);
  assert.strictEqual(followup.linkWhatsApp('', 'oi'), null);
});

test('cada pendência já traz a mensagem do seu tipo', () => {
  const { base } = noAr(1);
  const [x] = funil.pendencias(base, { marca: MARCA });
  assert.strictEqual(x.tipo, 'vence');
  assert.strictEqual(x.followup.tipo, 'vence');
  assert.match(x.followup.texto, /só até amanhã/);
});

test('proposta tirada do ar: a mensagem não manda um link que mostra "expirada"', () => {
  const { p } = noAr(4);
  p.publicacao.retiradaEm = '2026-09-17T13:00';
  assert.doesNotMatch(followup.mensagem(p, 'abriu', { marca: MARCA }), /https:/);
});

test('duas pendências na mesma proposta: cada uma com a mensagem do SEU tipo', () => {
  const { base, p } = noAr(1);
  p.acompanhamento = { visitas: { total: 2, ultima: '2026-09-14T15:00:00Z' }, aceites: [], sincronizadoEm: '2026-09-17T10:00' };
  const tipos = funil.pendencias(base, { marca: MARCA }).map((x) => [x.tipo, x.followup.tipo]);
  assert.deepStrictEqual(tipos, [['vence', 'vence'], ['abriu', 'abriu']]);
});

test('aceite que chegou no último dia continua aceite no dia seguinte, não vira "saiu do ar"', () => {
  const { base, p } = noAr(1);
  p.acompanhamento = { aceites: [{ em: '2026-09-18T23:00:00Z', opcao: 'Identidade Completa', unico: 1000, mensal: 0, pedidos: [] }], sincronizadoEm: '2026-09-19T10:00' };
  const [x] = funil.pendencias(base, { marca: MARCA, hoje: '2026-09-19' });
  assert.strictEqual(x.tipo, 'aceite');
  assert.strictEqual(followup.tipoAgora(p, '2026-09-19'), 'aceite');
  assert.match(x.followup.texto, /R\$\s500,00/);
});

test('sem publicação no ar não há follow-up; "nunca abriu" só depois de sincronizar e 2 dias', () => {
  const base = store.baseVazia();
  const rascunho = propostas.criar(base, { cliente: 'Helena Exemplo', marcados: [{ id: 'logo' }], validadeDias: 1 });
  assert.strictEqual(followup.tipoAgora(rascunho), null, 'recém-gerada, não publicada');
  assert.strictEqual(followup.tipoAgora(rascunho, '2026-09-19'), null, 'vencida sem nunca ter sido enviada');

  const { p } = noAr(10);
  assert.strictEqual(followup.tipoAgora(p), null, 'publicada hoje, sem sincronizar');
  p.acompanhamento = { sincronizadoEm: '2026-09-17T18:00', aceites: [] };
  assert.strictEqual(followup.tipoAgora(p), null, 'sincronizada, mas publicada hoje');
  assert.strictEqual(followup.tipoAgora(p, '2026-09-19'), 'nunca-abriu');
});

test('número de WhatsApp: +55 colado duas vezes é corrigido; incompleto não vira link', () => {
  assert.strictEqual(followup.numeroWhatsApp('+55 +55 (11) 90000-0000'), '5511900000000');
  assert.strictEqual(followup.numeroWhatsApp('+55 (11) 90000-0000'), '5511900000000');
  assert.strictEqual(followup.numeroWhatsApp('(11) 90000-0000'), '5511900000000');
  assert.strictEqual(followup.numeroWhatsApp('+55 (11) 9000-0000'), '551190000000', 'fixo/antigo com 8 dígitos');
  assert.strictEqual(followup.numeroWhatsApp('+55 (11) 9000-000'), null, 'faltando dígito');
  assert.strictEqual(followup.numeroWhatsApp('+55'), null);
  assert.strictEqual(followup.numeroWhatsApp('helena@lume.example'), null);
  assert.strictEqual(followup.linkWhatsApp('+55 (11) 9000-000', 'oi'), null);
});
