'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const acoes = require('../src/core/acoes');
const store = require('../src/core/store/base');
const clientes = require('../src/core/clientes');
const projetos = require('../src/core/projetos');
const propostas = require('../src/core/propostas');
const contratos = require('../src/core/contratos');
const funil = require('../src/core/funil');
const agenda = require('../src/core/agenda');

/**
 * "Posso fechar uma venda ou algum pacote via WhatsApp; é bom ter como registrar sem a
 * proposta." O que estes testes protegem: registrar a venda tem que deixar o app no MESMO
 * estado que o caminho normal deixaria — projeto aberto, dinheiro contado, pós-venda marcado —
 * sem link nenhum publicado.
 */

const hoje = '2026-09-20';

function comCliente() {
  const base = store.baseVazia();
  const c = clientes.criar(base, { nome: 'Davi Exemplo', empresa: 'Bistrô do Davi', em: '2026-09-01' });
  return { base, c };
}

test('a venda fechada no WhatsApp deixa tudo de pé, sem nada no ar', () => {
  const { base, c } = comCliente();
  const r = acoes.registrarVenda(base, { clienteId: c.id, marcados: [{ id: 'completa' }], valor: 1200, hoje });

  assert.strictEqual(r.p.status, 'aprovada');
  assert.ok(r.p.fechadaPorFora, 'fica marcada como fechada por fora');
  assert.ok(!r.p.publicacao, 'nada foi publicado — o cliente nunca viu esse link');
  assert.strictEqual(r.valor, 1200, 'o valor combinado vence o da tabela');
  assert.strictEqual(r.p.escolha.unico, 1200);

  assert.ok(r.projeto, 'o projeto nasce junto');
  assert.strictEqual(projetos.listar(base, { status: 'aberto' }).length, 1);
  assert.ok(r.projeto.demandas.length > 0, 'com o roteiro do serviço');

  assert.strictEqual(funil.numeros(base, { hoje }).fechado.unico, 1200, 'entra no que foi fechado');
  assert.strictEqual(clientes.buscar(base, c.id).etapa, 'cliente', 'o cliente avança de etapa');
  assert.ok(agenda.listar(base, { clienteId: c.id, estado: 'pendente' }).length > 0, 'o pós-venda fica marcado');
});

test('o pacote mensal vira contrato na hora', () => {
  const { base, c } = comCliente();
  const r = acoes.registrarVenda(base, { clienteId: c.id, marcados: [{ id: 'logo' }], valor: 500, mensal: 1200, pecasPorMes: 12, diaVencimento: 10, hoje });

  assert.ok(r.contrato, 'o contrato nasce junto');
  assert.strictEqual(r.contrato.valor, 1200);
  assert.strictEqual(r.contrato.entregasPorCiclo, 12);
  assert.strictEqual(r.contrato.diaCobranca, 10);
  assert.strictEqual(contratos.listar(base, { clienteId: c.id, hoje }).length, 1);
});

test('recebido na hora entra como pagamento, e o resto continua em aberto', () => {
  const { base, c } = comCliente();
  const metade = acoes.registrarVenda(base, { clienteId: c.id, marcados: [{ id: 'completa' }], valor: 1000, pago: 'sinal', hoje });
  assert.deepStrictEqual(metade.p.pagamentos, [{ parte: 'sinal', valor: 500, em: hoje }]);
  assert.strictEqual(propostas.recebido(metade.p).restante, 500);

  const tudo = acoes.registrarVenda(base, { cliente: 'Helena', empresa: 'Boutique', marcados: [{ id: 'logo' }], valor: 500, pago: 'tudo', hoje });
  assert.strictEqual(tudo.p.pagamentos[0].parte, 'avista');
  assert.ok(propostas.recebido(tudo.p).quitado, 'pago inteiro já fica quitado');
});

test('venda sem cliente ou sem serviço é recusada com a frase certa', () => {
  const { base } = comCliente();
  assert.throws(() => acoes.registrarVenda(base, { marcados: [{ id: 'logo' }], hoje }), /de quem é a venda/);
  assert.throws(() => acoes.registrarVenda(base, { cliente: 'Alguém', hoje }), /o que foi vendido/);
});

test('cliente novo, que ainda não estava na base, entra junto', () => {
  const base = store.baseVazia();
  const r = acoes.registrarVenda(base, { cliente: 'Tiago Silva', empresa: 'Empresa Exemplo', marcados: [{ id: 'logo' }], valor: 600, hoje });
  const c = clientes.encontrar(base, { nome: 'Tiago Silva', empresa: 'Empresa Exemplo' });
  assert.ok(c, 'o cliente foi cadastrado');
  assert.strictEqual(r.p.clienteId, c.id, 'e a venda ficou ligada a ele');
});

test('a empresa vem das marcas do cliente e fica vinculada', () => {
  const { base, c } = comCliente();
  clientes.garantirMarca(base, c.id, 'Política do Davi');
  const marcas = clientes.buscar(base, c.id).marcas;
  assert.strictEqual(marcas.length, 2, 'o cliente tem duas marcas');

  const r = acoes.registrarVenda(base, { clienteId: c.id, marcaId: marcas[1].id, marcados: [{ id: 'logo' }], valor: 500, hoje });
  assert.strictEqual(r.p.marcaId, marcas[1].id, 'a venda fica presa à marca escolhida');
  assert.strictEqual(r.p.cliente.empresa, 'Política do Davi');
  assert.strictEqual(r.projeto.marcaId, marcas[1].id, 'e o projeto nasce na marca certa');
  assert.match(r.projeto.nome, /Política do Davi/);

  assert.throws(() => acoes.registrarVenda(base, { clienteId: c.id, marcaId: 'm99', marcados: [{ id: 'logo' }], hoje }), /não é de/);
});

test('social media mensal existe na lista, e os serviços antigos disparam o briefing certo', () => {
  const servicos = require('../src/core/servicos');
  const base = store.baseVazia();

  const social = servicos.listar(base).find((x) => x.id === 'social-media');
  assert.ok(social, 'o serviço que ele mais vende está na lista');
  assert.strictEqual(social.recorrencia, 'mensal', 'e é mensal de verdade — é este campo que a proposta lê');
  assert.strictEqual(social.modelo, 'social-media', 'com o briefing de social media');

  // Serviço cadastrado antes dos roteiros novos, que nasceu em "geral".
  base.servicos.push({ id: 'landing-page-unica', nome: 'Landing Page Única', preco: 500, prazoDias: 5, modelo: 'geral', blocos: [], ativo: true });
  servicos.garantir(base);
  assert.strictEqual(base.servicos.find((x) => x.id === 'landing-page-unica').modelo, 'landing-page');

  base.servicos.push({ id: 'site-3-paginas', nome: 'Site', preco: 1200, prazoDias: 8, modelo: 'identidade-visual', blocos: [], ativo: true });
  servicos.garantir(base);
  assert.strictEqual(base.servicos.find((x) => x.id === 'site-3-paginas').modelo, 'identidade-visual');
});

test('cliente que já existe e ganha empresa agora: a marca nasce e a venda fica nela', () => {
  const base = store.baseVazia();
  const c = clientes.criar(base, { nome: 'Breno', em: '2026-09-01' });
  assert.strictEqual((clientes.buscar(base, c.id).marcas || []).length, 0, 'ele entrou sem empresa');

  const r = acoes.registrarVenda(base, { clienteId: c.id, empresa: 'Marca Azul', marcados: [{ id: 'logo' }], valor: 500, hoje });
  const marcas = clientes.buscar(base, c.id).marcas;
  assert.strictEqual(marcas.length, 1, 'a marca foi criada nele');
  assert.strictEqual(r.p.marcaId, marcas[0].id, 'e a venda ficou presa a ela');
  assert.strictEqual(r.projeto.marcaId, marcas[0].id);
  assert.match(r.projeto.nome, /Marca Azul/);
});

test('cliente arquivado continua aparecendo quando se pede por ele', () => {
  const base = store.baseVazia();
  const c = clientes.criar(base, { nome: 'teste', empresa: 'teste', em: '2026-09-01' });
  clientes.arquivar(base, c.id, true);

  assert.strictEqual(clientes.listar(base).length, 0, 'sai da lista normal');
  const arquivados = clientes.listar(base, { arquivados: true });
  assert.strictEqual(arquivados.length, 1, 'e aparece na lista de arquivados — é dali que a ficha abre');
  assert.strictEqual(arquivados[0].id, c.id);

  // E, sem histórico, pode ser apagado de vez.
  assert.strictEqual(clientes.apagar(base, c.id).nome, 'teste');
  assert.strictEqual(clientes.listar(base, { arquivados: true }).length, 0);
});

test('o valor por mês entra como dinheiro, e o serviço mensal conta como mensal', () => {
  const funil = require('../src/core/funil');
  const { base, c } = comCliente();

  const comMensal = acoes.registrarVenda(base, { clienteId: c.id, marcados: [{ id: 'logo' }], valor: 500, mensal: '1.500', pecasPorMes: 12, hoje });
  assert.strictEqual(comMensal.contrato.valor, 1500);
  assert.strictEqual(comMensal.escolha.mensal, 1500, 'a escolha guarda o mensal — é dela que sai a receita recorrente');
  assert.deepStrictEqual(funil.numeros(base, { hoje }).fechado, { unico: 500, mensal: 1500 });

  // Serviço que JÁ é mensal: o combinado é a mensalidade, não um valor único.
  const base2 = store.baseVazia();
  const c2 = clientes.criar(base2, { nome: 'Helena', empresa: 'Boutique', em: '2026-09-01' });
  const social = acoes.registrarVenda(base2, { clienteId: c2.id, marcados: [{ id: 'social-media' }], valor: 1200, pago: 'tudo', hoje });
  assert.strictEqual(social.escolha.unico, 0);
  assert.strictEqual(social.escolha.mensal, 1200);
  assert.strictEqual(social.contrato.valor, 1200, 'o contrato nasce mesmo sem ele digitar "por mês"');
  assert.strictEqual(social.p.pagamentos[0].parte, 'mensalidade');
  assert.deepStrictEqual(funil.numeros(base2, { hoje }).fechado, { unico: 0, mensal: 1200 });
});

test('a venda se liga a um projeto que já existe, em vez de abrir outro', () => {
  const { base, c } = comCliente();
  const emAndamento = projetos.criar(base, { clienteId: c.id, nome: 'Festival 2026', tipo: 'social', comRoteiro: false, em: '2026-09-19T01:38' });
  projetos.adicionar(base, emAndamento.id, { titulo: 'Post do dia 31', em: '2026-09-19T01:40' });

  const r = acoes.registrarVenda(base, { clienteId: c.id, projetoId: emAndamento.id, marcados: [{ id: 'social-media-projeto' }], valor: 600, hoje });

  assert.strictEqual(projetos.listar(base, {}).length, 1, 'nenhum projeto repetido nasceu');
  assert.strictEqual(r.projeto.id, emAndamento.id);
  assert.strictEqual(r.projeto.propostaNumero, r.p.numero, 'a venda ficou ligada ao projeto que já existia');
  assert.strictEqual(r.projeto.demandas.length, 1, 'e as demandas dele continuam as mesmas');
  assert.match(JSON.stringify(r.projeto.historico), /ligado à venda/);

  // O mesmo projeto não recebe duas vendas: a segunda tem que abrir a sua.
  assert.throws(() => acoes.registrarVenda(base, { clienteId: c.id, projetoId: emAndamento.id, marcados: [{ id: 'logo' }], valor: 500, hoje }), /já está ligado à proposta/);
});

test('projeto com trabalho registrado não é apagado', () => {
  const { base, c } = comCliente();
  const p = projetos.criar(base, { clienteId: c.id, nome: 'Com trabalho', tipo: 'social', comRoteiro: false, em: '2026-09-19T09:00' });
  const d = projetos.adicionar(base, p.id, { titulo: 'Peça', em: '2026-09-19T09:00' });

  assert.strictEqual(projetos.apagar(base, p.id).nome, 'Com trabalho', 'vazio, some');

  const outro = projetos.criar(base, { clienteId: c.id, nome: 'Outro', tipo: 'social', comRoteiro: false, em: '2026-09-19T09:00' });
  const dd = projetos.adicionar(base, outro.id, { titulo: 'Peça', em: '2026-09-19T09:00' });
  projetos.comentar(base, outro.id, dd.id, { texto: 'o cliente pediu mais azul' });
  assert.throws(() => projetos.apagar(base, outro.id), /trabalho registrado/);
});

test('thumbnail mensal fechada por fora: 20 por R$ 300 vira proposta, contrato e texto com 20', () => {
  const { base, c } = comCliente();
  // `--mensal 300 --pecas 20`, sem `--valor`: o 300 é a mensalidade, não o preço da tabela (1000)
  const r = acoes.registrarVenda(base, { clienteId: c.id, marcados: [{ id: 'thumbnail-mensal' }], mensal: 300, pecasPorMes: 20, hoje: '2026-11-17' });
  assert.deepStrictEqual([r.valor, r.p.escolha.mensal, r.p.escolha.unico], [300, 300, 0]);
  assert.deepStrictEqual([r.contrato.valor, r.contrato.entregasPorCiclo], [300, 20]);
  assert.strictEqual(r.p.opcoes[0].quantidade, 20);
  assert.ok(r.p.opcoes[0].blocos[0].itens[0].includes('20 thumbnails'));
  // sem peças combinadas: o padrão da tabela, proposta genérica
  const r2 = acoes.registrarVenda(base, { clienteId: c.id, marcados: [{ id: 'thumbnail-mensal' }], hoje: '2026-11-17' });
  assert.deepStrictEqual([r2.valor, r2.p.tipo, r2.p.opcoes[0].quantidade], [1000, 'generica', 30]);
});
