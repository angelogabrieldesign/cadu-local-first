'use strict';

/**
 * A proposta comercial.
 *
 * O que estes testes protegem, em ordem de importância:
 */

const { test } = require('node:test');
const assert = require('node:assert');
const servicos = require('../src/core/servicos');
const propostas = require('../src/core/propostas');
const pagina = require('../src/core/pagina');
const modelosProposta = require('../src/core/modelos-proposta');
const { MARCA } = require('../src/core/marca');

/** Um serviço "a partir de" como os da pesquisa de preços (site, automação). */
function comSite() {
  const base = {};
  servicos.criar(base, { nome: 'Site Institucional até 3 páginas', preco: 1200, prazoDias: 10, aPartirDe: true, categoria: 'Criação de site', inclui: ['Até 3 páginas'] });
  return base;
}

const nova = (base, extra = {}) =>
  propostas.criar(base, { cliente: 'Igor Teste', empresa: 'Studio Exemplo', marcados: [{ id: 'logo' }, { id: 'completa' }], em: '2026-09-16', ...extra });

test('a tabela nasce com os serviços iniciais da marca', () => {
  const s = servicos.listar({});
  assert.deepStrictEqual(s.slice(0, 2).map((x) => [x.id, x.preco, x.prazoDias, x.provisorio]), [['logo', 500, 5, false], ['completa', 1000, 10, false]]);
  assert.deepStrictEqual(s[1].blocos.map((b) => b.titulo), ['Identidade Visual', 'Aplicações', 'Manual da Marca']);
  assert.ok(s.some((x) => x.id === 'social-media' && x.recorrencia === 'mensal'), 'e o social media mensal está na lista');
  assert.ok(s.some((x) => x.id === 'social-media-projeto' && x.recorrencia === 'unica'), 'com o pacote de artes de valor único ao lado');
});

test('o que foi gerado congela: reajustar a tabela não mexe na proposta emitida', () => {
  const base = {};
  const p = nova(base);
  // Uma tela que edita a lista no lugar, em vez de trocá-la, não pode vazar para a proposta.
  servicos.buscar(base, 'completa').blocos[0].itens.push('Papelaria');
  servicos.editar(base, 'completa', { preco: 1200, prazoDias: 20, nome: 'Branding', inclui: 'Só logo' });

  const lida = propostas.buscar(base, p.numero).opcoes[1];
  assert.strictEqual(lida.valor, 1000);
  assert.strictEqual(lida.prazoDias, 10);
  assert.strictEqual(lida.nome, 'Identidade Completa');
  assert.strictEqual(lida.blocos[0].itens.length, 2);
});

test('opções são alternativas: o total é de UMA opção mais os adicionais marcados', () => {
  const p = nova({}, { extras: [{ nome: 'Cartão de visita', valor: '150' }, { nome: 'Papelaria', valor: '200,50' }] });
  const unico = (i, ads) => propostas.totalDaEscolha(p, i, ads).unico;
  assert.strictEqual(unico(0), 500);
  assert.strictEqual(unico(1), 1000);
  assert.strictEqual(unico(1, [0, 1]), 1350.5);
  assert.strictEqual(unico(0, [1, 1]), 700.5, 'marcar o mesmo adicional duas vezes não cobra dobrado');
  assert.throws(() => propostas.totalDaEscolha(p, 2), /opção inexistente/);
  assert.throws(() => propostas.totalDaEscolha(p, 0, [5]), /adicional inexistente/);
  assert.deepStrictEqual(propostas.faixa(p), { de: 500, ate: 1000 });
});

test('genérica recusa valor diferente da tabela, e nada fica gravado', () => {
  const base = {};
  assert.throws(() => nova(base, { marcados: [{ id: 'logo', valor: 250 }] }), /R\$ 500,00 na tabela.*personalizada/);
  assert.strictEqual(propostas.garantir(base).length, 0);
});

test('genérica aceita o próprio preço da tabela escrito à mão', () => {
  assert.strictEqual(nova({}, { marcados: [{ id: 'logo', valor: '500,00' }] }).opcoes[0].valor, 500);
});

test('personalizada cobra o valor dela e guarda o preço da tabela ao lado', () => {
  const p = nova({}, { tipo: 'personalizada', marcados: [{ id: 'logo', valor: '250' }, { id: 'completa' }] });
  assert.strictEqual(p.opcoes[0].valor, 250);
  assert.strictEqual(p.opcoes[0].precoTabela, 500);
  assert.strictEqual(p.opcoes[1].valor, 1000, 'opção sem valor próprio continua no preço da tabela');
});

test('o prazo vem de cada serviço, e --prazo vale para todas as opções', () => {
  assert.deepStrictEqual(nova({}).opcoes.map((o) => o.prazoDias), [5, 10]);
  assert.deepStrictEqual(nova({}, { prazoDias: '7' }).opcoes.map((o) => o.prazoDias), [7, 7]);
  assert.throws(() => nova({}, { prazoDias: 0 }), /prazo/);
  assert.throws(() => nova({}, { prazoDias: '2.5' }), /prazo/);
});

test('as narrativas vêm dos serviços escolhidos, sem repetir, e serviço sem narrativa não traz nenhuma', () => {
  const base = {};
  assert.deepStrictEqual(nova(base).modelos, ['identidade-visual']);
  servicos.criar(base, { nome: 'Landing page', preco: 1800, prazoDias: 15 });
  servicos.criar(base, { nome: 'Social', preco: 1200, prazoDias: 30, modelo: 'social-media' });
  assert.deepStrictEqual(nova(base, { marcados: [{ id: 'landing-page' }, { id: 'logo' }, { id: 'social' }, { id: 'completa' }] }).modelos, ['identidade-visual', 'social-media']);
  assert.deepStrictEqual(nova(base, { marcados: [{ id: 'landing-page' }] }).modelos, []);
});

test('seções: só dá para tirar as que existem, e as personalizadas precisam de título e texto', () => {
  assert.deepStrictEqual(nova({}, { ocultar: ['etapas', 'etapas', ' portfolio '] }).ocultar, ['etapas', 'portfolio']);
  assert.throws(() => nova({}, { ocultar: ['investimento'] }), /seção desconhecida: investimento/);
  assert.throws(() => nova({}, { secoesPersonalizadas: [{ titulo: '', texto: ['x'] }] }), /sem título/);
  assert.throws(() => nova({}, { secoesPersonalizadas: [{ titulo: 'Sobre', texto: ['  '] }] }), /pelo menos um parágrafo/);
  assert.deepStrictEqual(nova({}, { secoesPersonalizadas: [{ titulo: ' Sobre ', texto: [' a ', ''] }] }).secoesPersonalizadas, [{ titulo: 'Sobre', texto: ['a'] }]);
});

test('adicional precisa de valor e não substitui uma opção', () => {
  assert.throws(() => nova({}, { extras: [{ nome: 'Sem preço' }] }), /precisa de valor/);
  assert.throws(() => nova({}, { marcados: [], extras: [{ nome: 'Cartão', valor: 100 }] }), /ao menos um serviço/);
});

test('proposta sem cliente, com serviço repetido, inexistente ou fora da tabela não sai', () => {
  const base = {};
  assert.throws(() => nova(base, { cliente: '  ' }), /para quem/);
  assert.throws(() => nova(base, { marcados: [{ id: 'logo' }, { id: 'logo' }] }), /duas vezes/);
  assert.throws(() => nova(base, { marcados: [{ id: 'nao-existe' }] }), /não existe/);
  servicos.desativar(base, 'logo');
  assert.throws(() => nova(base, { marcados: [{ id: 'logo' }] }), /tirado da tabela/);
});

test('a data de envio é a de geração, no fuso de Salvador — não em UTC', (t) => {
  // 23h30 em Salvador já é 02h30 do dia seguinte em UTC. Com toISOString() a proposta sairia
  // datada de amanhã: é exatamente o defeito que o tempo.js existe para impedir.
  if (process.env.DESIGN_HOJE) t.skip('relógio congelado por variável de ambiente');
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-09-17T02:30:00Z') });
  const p = propostas.criar({}, { cliente: 'Maria', marcados: [{ id: 'logo' }] });
  assert.strictEqual(p.enviadaEm, '2026-09-16');
  assert.strictEqual(p.validaAte, '2026-10-01', '15 dias de validade atravessando o mês');
});

test('vencida é calculada contra hoje, não gravada', () => {
  const p = nova({});
  assert.strictEqual(propostas.estadoDe(p, '2026-10-01'), 'aberta', 'o último dia ainda vale');
  assert.strictEqual(propostas.estadoDe(p, '2026-10-02'), 'vencida');
  assert.strictEqual(p.status, 'aberta');
  propostas.aprovar({ propostas: [p] }, p.numero, { em: '2026-09-20' });
  assert.strictEqual(propostas.estadoDe(p, '2027-01-01'), 'aprovada', 'aprovada não vence');
});

test('renovar conta a partir de hoje, não da validade antiga', () => {
  const base = {};
  const p = nova(base);
  propostas.renovar(base, p.numero, { dias: 10, hoje: '2026-11-20' });
  assert.strictEqual(p.validaAte, '2026-11-30');
  propostas.recusar(base, p.numero);
  assert.throws(() => propostas.renovar(base, p.numero, { hoje: '2026-11-21' }), /não se renova/);
});

test('numeração sequencial por ano, sem repetir', () => {
  const base = {};
  assert.strictEqual(nova(base).numero, '2026-001');
  assert.strictEqual(nova(base).numero, '2026-002');
  base.propostas.shift();
  assert.strictEqual(nova(base).numero, '2026-003', 'sair uma proposta da base não reusa número');
  assert.strictEqual(nova(base, { em: '2027-01-02' }).numero, '2027-001');
});

test('preço provisório fica marcado na proposta, e a marca sai quando ele confirma o preço', () => {
  const base = {};
  for (const sv of servicos.garantir(base)) sv.provisorio = true;
  const antes = nova(base);
  assert.strictEqual(antes.opcoes[0].provisorio, true);
  servicos.editar(base, 'logo', { preco: 350 });
  assert.strictEqual(nova(base).opcoes[0].provisorio, false);
  assert.strictEqual(nova(base).opcoes[1].provisorio, true, 'confirmar um serviço não confirma o outro');
  assert.strictEqual(antes.opcoes[0].provisorio, true, 'a proposta antiga continua tendo saído com valor não confirmado');
});

test('os serviços iniciais não voltam depois que ele apaga a tabela', () => {
  const base = {};
  servicos.garantir(base);
  base.servicos = [];
  assert.strictEqual(servicos.garantir(base).length, 0);
});

test('valor escrito do jeito dele', () => {
  assert.strictEqual(servicos.lerValor('1.800'), 1800);
  assert.strictEqual(servicos.lerValor('1.800,50'), 1800.5);
  assert.strictEqual(servicos.lerValor('R$ 2.500,00'), 2500);
  assert.strictEqual(servicos.lerValor('1800.5'), 1800.5);
  assert.throws(() => servicos.lerValor('abc'), /inválido/);
  assert.throws(() => servicos.lerValor('-10'), /inválido/);
});

function tabelaMensal() {
  const base = {};
  servicos.criar(base, { id: 'instagram', nome: 'Gestão do Instagram', preco: 1200, prazoDias: 5, mensal: true, inclui: 'Estratégia mensal|Calendário de posts' });
  servicos.criar(base, { id: 'artes', nome: 'Artes para redes sociais', preco: 800, prazoDias: 7, mensal: true, resumo: 'Artes do mês' });
  servicos.criar(base, { id: 'marketplace', nome: 'Gestão do marketplace', preco: 600, prazoDias: 10, mensal: true, inclui: 'Anúncios|Estoque' });
  return base;
}

test('pacote: vários serviços numa opção só, com um bloco por serviço', () => {
  const base = tabelaMensal();
  const p = propostas.criar(base, { cliente: 'Bruno', pacotes: [{ nome: 'Gestão completa', ids: ['instagram', 'artes', 'marketplace'] }], em: '2026-09-16' });
  const o = p.opcoes[0];
  assert.strictEqual(p.opcoes.length, 1);
  assert.strictEqual(o.nome, 'Gestão completa');
  assert.deepStrictEqual(o.servicoIds, ['instagram', 'artes', 'marketplace']);
  assert.deepStrictEqual(o.blocos, [
    { titulo: 'Gestão do Instagram', itens: ['Estratégia mensal', 'Calendário de posts'] },
    { titulo: 'Artes para redes sociais', itens: ['Artes do mês'] },
    { titulo: 'Gestão do marketplace', itens: ['Anúncios', 'Estoque'] },
  ]);
  assert.strictEqual(o.precoTabela, 2600, 'tabela do pacote é a soma');
  assert.strictEqual(o.valor, 2600);
  assert.strictEqual(o.prazoDias, 10, 'prazo do serviço mais demorado');
  assert.strictEqual(o.recorrencia, 'mensal');
});

test('pacote: valor próprio só em personalizada, e regras de montagem', () => {
  const base = tabelaMensal();
  const pk = (extra) => ({ nome: 'Gestão', ids: ['instagram', 'artes'], ...extra });
  assert.throws(() => propostas.criar(base, { cliente: 'M', pacotes: [pk({ valor: 1500 })], em: '2026-09-16' }), /personalizada/);
  assert.strictEqual(propostas.criar(base, { cliente: 'M', tipo: 'personalizada', pacotes: [pk({ valor: '1.500' })], em: '2026-09-16' }).opcoes[0].valor, 1500);
  assert.throws(() => propostas.criar(base, { cliente: 'M', pacotes: [{ nome: 'Só um', ids: ['instagram'] }], em: '2026-09-16' }), /pelo menos dois/);
  assert.throws(() => propostas.criar(base, { cliente: 'M', pacotes: [{ nome: 'X', ids: ['artes', 'artes'] }], em: '2026-09-16' }), /repete/);
  assert.throws(() => propostas.criar(base, { cliente: 'M', pacotes: [{ nome: '', ids: ['artes', 'instagram'] }], em: '2026-09-16' }), /nome/);
  assert.throws(() => propostas.criar(base, { cliente: 'M', pacotes: [{ nome: 'Misto', ids: ['instagram', 'logo'] }], em: '2026-09-16' }), /mistura serviço mensal/);
});

test('mensalidade e valor único não se somam; "a consultar" não entra no total', () => {
  const base = tabelaMensal();
  const p = propostas.criar(base, {
    cliente: 'Bruno',
    pacotes: [{ nome: 'Gestão', ids: ['instagram', 'artes', 'marketplace'] }],
    extras: [{ nome: 'Criação de site', valor: 'a consultar' }, { nome: 'Cartão', valor: '150' }, { nome: 'Produtos em 3D', valor: 'Consultar' }],
    em: '2026-09-16',
  });
  assert.deepStrictEqual(p.adicionais.map((a) => a.valor), [null, 150, null]);
  assert.deepStrictEqual(propostas.totalDaEscolha(p, 0), { unico: 0, mensal: 2600, aConsultar: [] });
  assert.deepStrictEqual(propostas.totalDaEscolha(p, 0, [0, 1, 2]), { unico: 150, mensal: 2600, aConsultar: ['Criação de site', 'Produtos em 3D'] });
  assert.throws(() => propostas.criar(base, { cliente: 'M', marcados: [{ id: 'logo' }], extras: [{ nome: 'X', valor: 'talvez' }], em: '2026-09-16' }), /valor inválido/);
});

test('contrato mínimo em meses inteiros, e blocos com título no cadastro de serviço', () => {
  assert.strictEqual(nova({}, { contratoMinimoMeses: '3' }).contratoMinimoMeses, 3);
  assert.strictEqual(nova({}).contratoMinimoMeses, null);
  assert.throws(() => nova({}, { contratoMinimoMeses: 0 }), /contrato mínimo inválido/);
  assert.throws(() => nova({}, { contratoMinimoMeses: '2.5' }), /contrato mínimo inválido/);
  const base = {};
  const s = servicos.criar(base, { nome: 'Gestão', preco: 1000, prazoDias: 2, blocos: [{ titulo: ' Mídias ', itens: ['Instagram', ' '] }, { titulo: 'Marketplace', itens: ['Anúncios'] }] });
  assert.deepStrictEqual(s.blocos, [{ titulo: 'Mídias', itens: ['Instagram'] }, { titulo: 'Marketplace', itens: ['Anúncios'] }]);
  assert.throws(() => servicos.criar(base, { nome: 'X', preco: 1, prazoDias: 1, blocos: [{ titulo: '', itens: ['a'] }] }), /bloco sem título/);
  assert.throws(() => servicos.criar(base, { nome: 'Y', preco: 1, prazoDias: 1, blocos: [{ titulo: 'T', itens: [] }] }), /pelo menos um item/);
});

test('categoria inteira a consultar: sub-opções vêm da tabela, sem acento nem maiúscula importar', () => {
  const base = {};
  servicos.criar(base, { nome: 'Cartão de Visita', preco: 150, prazoDias: 3, categoria: 'Material gráfico' });
  servicos.criar(base, { nome: 'Banner / Lona', preco: 150, prazoDias: 3, categoria: 'Material gráfico', aPartirDe: true });
  servicos.criar(base, { nome: 'Flyer', preco: 180, prazoDias: 3, categoria: 'Material gráfico' });
  servicos.desativar(base, 'flyer');
  const p = nova(base, { outros: ['material grafico'], extras: [{ nome: 'Produtos em 3D', valor: 'consultar', por: 'Oficina 3D' }] });
  assert.deepStrictEqual(p.adicionais, [
    { nome: 'Produtos em 3D', valor: null, por: 'Oficina 3D' },
    { nome: 'Material gráfico', valor: null, subopcoes: ['Cartão de Visita', 'Banner / Lona'] },
  ]);
  assert.deepStrictEqual(propostas.totalDaEscolha(p, 0, [1]), { unico: 500, mensal: 0, aConsultar: ['Material gráfico'] }, 'a consultar não entra no total');
  servicos.criar(base, { nome: 'Cardápio', preco: 250, prazoDias: 5, categoria: 'Material gráfico' });
  assert.strictEqual(p.adicionais[1].subopcoes.length, 2, 'peça nova na tabela não muda proposta já gerada');
  assert.throws(() => nova(base, { outros: ['Vídeo'] }), /nenhum serviço na categoria "Vídeo" — as que existem: Identidade visual, Social media, Thumbnail, Material gráfico/);
  assert.throws(() => nova(base, { outros: ['Material gráfico', 'MATERIAL GRÁFICO'] }), /pedida duas vezes/);
});

test('Logo Essencial entrega só a logo e os arquivos; aplicações ficam na Completa', () => {
  const [logo, completa] = servicos.listar({});
  assert.deepStrictEqual(logo.blocos, [{ titulo: 'Você recebe', itens: ['Item de exemplo da logo', 'Arquivos de exemplo'] }]);
  assert.ok(!JSON.stringify(logo.blocos).includes('aplicações'));
  assert.ok(completa.blocos.some((b) => b.titulo === 'Aplicações'));
});

test('painel: ativas, aprovadas, vencidas e recusadas, com prazo e link só enquanto estão no ar', () => {
  const base = {};
  const vence17 = nova(base, { cliente: 'Vence hoje', validadeDias: 1, em: '2026-09-16' });
  const noAr = nova(base, { cliente: 'No ar', validadeDias: 10, em: '2026-09-16' });
  nova(base, { cliente: 'Vencida', validadeDias: 1, em: '2026-09-10' });
  const aprovada = nova(base, { cliente: 'Aprovada', em: '2026-09-16' });
  const recusada = nova(base, { cliente: 'Recusada', em: '2026-09-16' });
  const retirada = nova(base, { cliente: 'Retirada', em: '2026-09-16' });
  noAr.publicacao = { slug: 'a', url: 'https://propostas.x/p/a', retiradaEm: null };
  retirada.publicacao = { slug: 'b', url: 'https://propostas.x/p/b', retiradaEm: '2026-09-17T10:00' };
  propostas.aprovar(base, aprovada.numero, { em: '2026-09-17' });
  propostas.recusar(base, recusada.numero);

  const g = propostas.painel(base, { hoje: '2026-09-17' });
  const nome = (x) => x.cliente.replace(' · Studio Exemplo', '');
  assert.deepStrictEqual(g.ativas.map((x) => [nome(x), x.diasRestantes, x.link]), [
    ['Vence hoje', 0, null],
    ['No ar', 9, 'https://propostas.x/p/a'],
    ['Retirada', 14, null],
  ]);
  assert.strictEqual(g.ativas[0].cliente, 'Vence hoje · Studio Exemplo', 'cliente e empresa juntos');
  assert.deepStrictEqual(g.aprovadas.map(nome), ['Aprovada']);
  assert.deepStrictEqual(g.vencidas.map((x) => [nome(x), x.diasRestantes]), [['Vencida', -6]]);
  assert.deepStrictEqual(g.recusadas.map(nome), ['Recusada']);
  assert.strictEqual(vence17.validaAte, '2026-09-17');
});

test('painel: link some quando a validade passa, mesmo publicado', () => {
  const base = {};
  const p = nova(base, { validadeDias: 1, em: '2026-09-16' });
  p.publicacao = { slug: 'a', url: 'https://propostas.x/p/a', retiradaEm: null };
  assert.strictEqual(propostas.painel(base, { hoje: '2026-09-17' }).ativas[0].link, 'https://propostas.x/p/a', 'último dia ainda vale');
  assert.strictEqual(propostas.painel(base, { hoje: '2026-09-18' }).vencidas[0].link, null);
});

test('prazo em texto', () => {
  assert.deepStrictEqual([0, 1, 5, -1, -3].map(propostas.prazoTexto), ['vence hoje', 'vence amanhã', 'vence em 5 dias', 'venceu ontem', 'venceu há 3 dias']);
});

test('serviço "a partir de" em proposta genérica vira "a consultar" — nenhum preço vaza para o cliente', () => {
  const base = comSite();
  const p = propostas.criar(base, { cliente: 'Helena', marcados: [{ id: 'site-institucional-ate-3-paginas' }, { id: 'completa' }] });
  const site = p.opcoes.find((o) => o.nome.includes('Institucional'));
  assert.strictEqual(site.valor, null);
  assert.strictEqual(site.precoTabela, 1200, 'o piso continua guardado para ele');
  assert.deepStrictEqual(propostas.faixa(p), { de: 1000, ate: 1000 }, 'a faixa só conta o que tem preço');

  const total = propostas.totalDaEscolha(p, p.opcoes.indexOf(site), []);
  assert.deepStrictEqual(total, { unico: 0, mensal: 0, aConsultar: [site.nome] });

  // Na página: nem o piso nem o valor da tabela aparecem em lugar nenhum.
  const html = pagina.html(p, { hoje: '2026-09-17' });
  assert.ok(html.includes('A consultar'));
  assert.ok(!/R\$\s*1\.?200/.test(html), 'o piso de R$ 1200 não pode aparecer');

  // E a mensagem do WhatsApp pede orçamento em vez de fechar valor.
  const d = pagina.dadosDoAceite(p, MARCA);
  const a = pagina.montarAceite(d, p.opcoes.indexOf(site), [], {});
  assert.strictEqual(a.unico, 0);
  assert.strictEqual(a.totalTexto, 'a combinar');
  assert.deepStrictEqual(a.pedidos, [site.nome]);
  assert.ok(!/1\.?200/.test(a.texto));

  // Todas as opções a consultar: a faixa some e quem mostra escreve "a consultar".
  const so = propostas.criar(base, { cliente: 'Outro', marcados: [{ id: 'site-institucional-ate-3-paginas' }] });
  assert.deepStrictEqual(propostas.faixa(so), { de: null, ate: null });
});

test('personalizada com "a partir de": o valor que ele escreve vale', () => {
  const base = comSite();
  const p = propostas.criar(base, { cliente: 'Helena', tipo: 'personalizada', marcados: [{ id: 'site-institucional-ate-3-paginas', valor: 1400 }] });
  assert.strictEqual(p.opcoes[0].valor, 1400);
  assert.deepStrictEqual(propostas.totalDaEscolha(p, 0, []), { unico: 1400, mensal: 0, aConsultar: [] });
});

test('validade em dias úteis: opcional, renova na mesma régua e vai para o modelo', () => {
  const base = {};
  const uteis = propostas.criar(base, { cliente: 'A', marcados: [{ id: 'logo' }], validadeDias: 5, validadeUteis: true, em: '2026-11-16' });
  const corridos = propostas.criar(base, { cliente: 'B', marcados: [{ id: 'logo' }], validadeDias: 5, em: '2026-11-16' });
  assert.deepStrictEqual([uteis.validaAte, uteis.validadeUteis], ['2026-11-23', true]);
  assert.deepStrictEqual([corridos.validaAte, 'validadeUteis' in corridos], ['2026-11-21', false], 'sem a opção, tudo como antes');
  assert.strictEqual(propostas.renovar(base, uteis.numero, { dias: 5, hoje: '2026-11-20' }).validaAte, '2026-11-27');
  assert.strictEqual(propostas.renovar(base, corridos.numero, { dias: 5, hoje: '2026-11-20' }).validaAte, '2026-11-25');
  assert.strictEqual(modelosProposta.deProposta(uteis).validadeUteis, true);
  assert.ok(!('validadeUteis' in modelosProposta.deProposta(corridos)));
});

test('thumbnail: avulsa R$ 100 em 2 dias, mensal 30 por R$ 1.000; quantidade muda só na personalizada', () => {
  const base = {};
  const av = servicos.buscar(base, 'thumbnail-avulsa');
  const me = servicos.buscar(base, 'thumbnail-mensal');
  assert.deepStrictEqual([av.preco, av.prazoDias, av.recorrencia, me.preco, me.recorrencia, me.quantidade], [100, 2, 'unica', 1000, 'mensal', 30]);
  const itens = (p) => p.opcoes[0].blocos.flatMap((b) => b.itens).join(' | ');
  // genérica: a quantidade da tabela, nunca o {quantidade} cru
  const gen = propostas.criar(base, { cliente: 'A', marcados: [{ id: 'thumbnail-mensal' }], em: '2026-11-17' });
  assert.ok(itens(gen).includes('**30 thumbnails**') && !itens(gen).includes('{quantidade}'));
  assert.throws(() => propostas.criar(base, { cliente: 'A', marcados: [{ id: 'thumbnail-mensal', quantidade: 20 }], em: '2026-11-17' }), /personalizada/);
  // personalizada: outra quantidade e outro valor só nesta proposta
  const per = propostas.criar(base, { cliente: 'B', tipo: 'personalizada', marcados: [{ id: 'thumbnail-mensal', valor: 600, quantidade: 20 }], em: '2026-11-17' });
  assert.deepStrictEqual([per.opcoes[0].valor, per.opcoes[0].quantidade], [600, 20]);
  assert.ok(itens(per).includes('**20 thumbnails**'));
  assert.ok(pagina.html(per, { hoje: '2026-11-17' }).includes('<strong>20 thumbnails</strong>'));
  // o modelo de proposta guarda a quantidade trocada
  assert.deepStrictEqual(modelosProposta.deProposta(per).marcados, [{ id: 'thumbnail-mensal', valor: 600, quantidade: 20 }]);
  // serviço sem quantidade não aceita quantidade
  assert.throws(() => propostas.criar(base, { cliente: 'C', tipo: 'personalizada', marcados: [{ id: 'thumbnail-avulsa', quantidade: 3 }], em: '2026-11-17' }), /não tem quantidade/);
  // dentro de pacote: a quantidade da tabela
  const pk = propostas.criar(base, { cliente: 'D', pacotes: [{ nome: 'Canal', ids: ['thumbnail-mensal', 'social-media'] }], em: '2026-11-17' });
  assert.ok(itens(pk).includes('30 thumbnails') && !itens(pk).includes('{quantidade}'));
});
