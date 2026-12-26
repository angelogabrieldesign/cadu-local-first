#!/usr/bin/env node
'use strict';

/**
 * O teste da TELA: abre o app de verdade e usa os botões.
 *
 *   npm run teste:tela
 *
 * Fica fora do `npm test` de propósito: abre o Electron, leva perto de um minuto e depende de
 * janela. O `npm test` continua sendo o de sempre, rápido e sem interface.
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

const RAIZ = path.join(__dirname, '..');
const CLI = path.join(RAIZ, 'src', 'cli', 'index.js');
const HOJE = '2026-09-17';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'design-tela-'));
const ambiente = { ...process.env, DESIGN_DIR_DADOS: dir, DESIGN_MARCA: path.join(RAIZ, 'test', 'apoio', 'marca-de-teste.json'), DESIGN_HOJE: HOJE, DESIGN_MOSTRAR_ATUALIZACAO: '1', DESIGN_SEM_JANELA: process.env.DESIGN_COM_JANELA ? '' : '1', DESIGN_WRANGLER: path.join(RAIZ, 'scripts', 'teste-tela-apoio', 'wrangler-de-mentira.js') };
const cli = (...args) => execFileSync(process.execPath, [CLI, ...args], { encoding: 'utf8', env: ambiente });

/** O que a janela vai encontrar pronto: um modelo, um cliente antigo e uma proposta no ar. */
function semear() {
  cli('modelo', 'salvar', 'Identidade', '--servico', 'logo', '--servico', 'completa', '--obs', 'Inclui 2 rodadas de ajuste.', '--extra', 'Cartão de visita|150');
  cli('cliente', 'novo', '--nome', 'Cliente Antigo', '--empresa', 'Antiga', '--contato', '+55 74 99999-0001');
  // Um toque da régua marcado para hoje (itens 2 e 3 do plano): a tela tem que oferecer
  // "Feito" ao lado da mensagem, e baixá-lo tem que tirar a linha da lista.
  cli('toque', 'novo', '--cliente', 'c1', '--tipo', 'reativar', '--data', HOJE);
  cli('cliente', 'marca', 'nova', 'c1', 'Segunda Marca');
  cli('contrato', 'novo', '--cliente', 'c1', '--marca', 'm2', '--servico', 'Social media', '--valor', '900', '--entregas', '12', '--dia', '5', '--inicio', '2026-08-01', '--meses', '6');
  cli('contrato', 'entrega', 'ct1', 'Post de teste', '--em', HOJE);
  cli('proposta', 'nova', '--cliente', 'Cliente Com Link', '--servico', 'completa');
  cli('proposta', 'nova', '--cliente', 'Cliente Mensal', '--contato', '+55 11 90000-7777', '--servico', 'social-media');
  const arquivo = path.join(dir, 'base.json');
  const base = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
  const p = base.propostas[0];
  // Publicada e com aceite recebido, sem passar pela Cloudflare.
  p.publicacao = { slug: 'abcdefabcdef', url: 'https://propostas.estudio.example/p/abcdefabcdef', publicadaEm: `${HOJE}T12:00`, expiraEm: p.validaAte, retiradaEm: null };
  p.acompanhamento = { visitas: { total: 3, celular: 2, primeira: `${HOJE}T13:00:00Z`, ultima: `${HOJE}T14:00:00Z` }, aceites: [{ em: `${HOJE}T14:30:00Z`, opcao: 'Identidade Completa', adicionais: [], pedidos: [], unico: 750, mensal: 0 }], sincronizadoEm: `${HOJE}T15:00` };
  // Um projeto de quando o app tinha agentes de IA: sem histórico, e com tarefas que eles criaram.
  const antiga = JSON.parse(fs.readFileSync(path.join(RAIZ, 'test', 'fixtures', 'base-antiga.json'), 'utf8'));
  base.clientes.push(antiga.clientes[0]);
  base.projetos = [...(base.projetos || []), { ...antiga.projetos[0], status: 'pausado' }];
  // Uma mensal aceita pelo link e já paga, que ainda não virou contrato: só o aceite guarda o valor por mês.
  const mensal = base.propostas[1];
  Object.assign(mensal, { status: 'aprovada', escolha: { opcao: mensal.opcoes[0].nome, adicionais: [], pedidos: [], unico: 0, mensal: 1200, em: `${HOJE}T12:00:00Z` }, pagamentos: [{ parte: 'mensalidade', valor: 1200, em: HOJE }] });
  // Um briefing respondido em parte: é de um assim que nasce a apresentação.
  base.projetos.push({ ...antiga.projetos[0], id: 'pj-marca', nome: 'Projeto com briefing', status: 'pausado', demandas: [], rodadas: [], historico: [] });
  const briefing = require('../src/core/briefing');
  const b = briefing.doProjeto(base, base.projetos.at(-1), { em: HOJE });
  b.publicacao = { slug: 'briefingantigo', url: 'https://propostas.estudio.example/b/briefingantigo', publicadaEm: `${HOJE}T09:00`, retiradaEm: null };
  briefing.registrarRespostas(base, b.id, { marca: 'Marca Antiga', significado: 'Começou em casa' }, { em: `${HOJE}T10:00` });
  fs.writeFileSync(arquivo, JSON.stringify(base));
}

/**
 * O roteiro que roda DENTRO da janela. Cada passo diz o que esperava e o que achou; o que
 * falhar volta na lista. Sem framework: é a mesma ideia do `node --test`, com os botões.
 */
const ROTEIRO = `(async () => {
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  /**
   * Espera o elemento aparecer, em vez de chutar um tempo.
   *
   * A tela busca dados pela ponte, e quanto mais o app cresce mais demora — um \`esperar(660)\`
   * que bastava ontem falha hoje por meio segundo (19/09/2026). Isto aguarda o que a próxima
   * conferência precisa, com teto de 8 segundos.
   */
  const ate = async (seletor, limite = 8000) => {
    const fim = Date.now() + limite;
    while (Date.now() < fim) {
      if (document.querySelector(seletor)) return true;
      await esperar(250);
    }
    return false;
  };
  const falhas = [];
  window.__ultimo = 'inicio';
  const conferir = (nome_, ...resto_) => { window.__ultimo = nome_; return conferirOriginal(nome_, ...resto_); };
  const conferirOriginal = (nome, achado, esperado) => {
    const ok = typeof esperado === 'function' ? esperado(achado) : achado === esperado;
    if (!ok) falhas.push(nome + ': esperava ' + (typeof esperado === 'function' ? '(regra)' : JSON.stringify(esperado)) + ', achei ' + JSON.stringify(achado));
  };
  const texto = (sel) => (document.querySelector(sel) || {}).textContent || '';
  const botao = (raiz, t) => [...raiz.querySelectorAll('button')].find((b) => b.textContent.includes(t));
  const avisos = () => [...document.querySelectorAll('.aviso')].map((a) => a.textContent).join(' || ');
  const gaveta = () => document.getElementById('gaveta');
  let responder = () => true;
  new MutationObserver(() => {
    const caixa = document.querySelector('.confirmar-caixa');
    if (!caixa || caixa.dataset.respondida) return;
    caixa.dataset.respondida = '1';
    const sim = responder(caixa.querySelector('p').textContent);
    setTimeout(() => caixa.querySelector(sim ? '.botoes .botao:last-child' : '.botoes .botao:first-child').click(), 50);
  }).observe(document.body, { childList: true, subtree: true });

  // ── Hoje: quem pede resposta, a mensagem pronta e os números do lado
  await ate('.agora');
  conferir('título da primeira tela', texto('.cabeca h1'), 'Hoje');
  conferir('a data ao lado', texto('.cabeca p'), (t) => /17 de setembro/.test(t));
  conferir('propostas na mesa, com valor', texto('.lado'), (t) => t.includes('Propostas na mesa') && t.includes('R$'));
  // Quatro: o aceite, o toque marcado à mão e as duas mensalidades vencidas do contrato.
  const conversas = () => {
    const mais = botao(document.getElementById('conteudo'), 'Mostrar mais');
    if (mais) mais.click();
    return [...document.querySelectorAll('.agora h3, .agora ~ .linhas .linha')];
  };
  conferir('quatro conversas', conversas().length, 4);
  conferir('a primeira é o aceite, com o Confirmar', texto('.agora'), (t) => t.includes('Aceite recebido') && t.includes('Confirmar o fechamento') && t.includes('Ver a proposta'));
  // o número vem numa segunda consulta, depois que a tela já apareceu
  await ate('[data-conta="hoje"]:not(:empty)');
  conferir('o menu conta o que pede você', texto('[data-conta="hoje"]'), '4');

  // ── A régua de toques: o toque de hoje vira linha com "Feito", e baixá-lo some com ela
  // O Cliente Antigo tem três linhas (reativar + duas mensalidades): pega a da régua.
  const linhaToque = conversas().find((x) => /reativar/i.test(x.textContent));
  conferir('toque marcado virou linha', Boolean(linhaToque), true);
  botao(linhaToque, 'Abrir').click();
  await esperar(100);
  conferir('abrir traz a conversa para o alto, com a mensagem pronta', texto('.agora'), (t) => t.includes('Cliente Antigo') && t.includes('Copiar mensagem') && document.querySelector('.agora blockquote').textContent.length > 20);
  botao(document.querySelector('.agora'), 'Feito').click();
  await esperar(825);
  conferir('toque baixado sai da lista', conversas().length, 3);
  conferir('aviso do toque', avisos(), (t) => /Contato marcado como feito/.test(t));
  const buscaDeHoje = document.querySelector('.cabeca input[type="search"]');
  buscaDeHoje.value = 'nome que não existe';
  buscaDeHoje.dispatchEvent(new Event('input'));
  conferir('busca sem resultado explica e oferece limpar', texto('.nada'), (t) => t.includes('Nada com esse nome') && t.includes('Limpar a busca'));
  botao(document.querySelector('.nada'), 'Limpar a busca').click();
  conferir('limpar traz tudo de volta', conversas().length, 3);

  // ── Nova proposta a partir do modelo, com o WhatsApp conferido
  botao(document.querySelector('.acoes-cabeca'), 'Nova proposta').click();
  await esperar(495);
  let g = gaveta();
  g.querySelector('input[list="lista-clientes"]').value = 'Cliente Novo';
  const modelo = g.querySelector('select');
  modelo.value = 'identidade';
  modelo.dispatchEvent(new Event('change'));
  await esperar(250);
  conferir('modelo trouxe a observação', g.querySelector('textarea[placeholder^="Observação que aparece"]').value, 'Inclui 2 rodadas de ajuste.');
  conferir('modelo trouxe o adicional', g.querySelectorAll('.extra').length, 1);
  conferir('modelo marcou os serviços', ['logo', 'completa'].filter((id) => g.querySelector('.escolhas input[value="' + id + '"]').checked).length, 2);

  const zap = g.querySelector('input[type=tel]');
  zap.value = '+55 (11) 9000-000';
  botao(g, 'Gerar proposta').click();
  await esperar(660);
  conferir('WhatsApp incompleto é recusado', avisos(), (t) => t.includes('WhatsApp incompleto'));
  zap.value = '+55 +55 (11) 90000-0000';
  botao(g, 'Gerar proposta').click();
  await esperar(1375);
  conferir('gaveta da proposta nova', texto('#gaveta h2'), 'Cliente Novo');
  conferir('sem preço provisório', texto('#gaveta'), (t) => t.includes('Publicar e pegar o link'));

  // ── Fechar por conversa e gerar o contrato
  botao(gaveta(), 'Fechou por conversa').click();
  await esperar(1100);
  conferir('aprovou', avisos(), (t) => t.includes('aprovada'));
  conferir('contrato aparece', [...gaveta().querySelectorAll('h2')].map((h) => h.textContent).join('|'), (t) => t.includes('Contrato'));

  document.querySelector('.fundo-gaveta').click();
  await esperar(250);
  document.querySelector('nav [data-tela="propostas"]') && document.querySelector('nav [data-tela="propostas"]').click();
  await esperar(495);
  botao(document.querySelector('.acoes-cabeca'), 'Nova proposta').click();
  await esperar(495);
  g = gaveta();
  conferir('Completa é o padrão', g.querySelector('input[value="completa"]').checked, true);
  g.querySelector('input[value="direta"]').click();
  await esperar(100);
  conferir('Direta esconde os serviços da tabela', [...g.querySelectorAll('.bloco-form')].filter((b) => !b.hidden).map((b) => b.querySelector('h3').textContent).join('|'), (t) => t.includes('Itens') && t.includes('Capa') && !t.includes('Opções') && !t.includes('Adicionais'));
  conferir('nem as telas e o portfólio', [...g.querySelectorAll('details')].filter((x) => x.getClientRects().length).length, 0);
  conferir('nenhum círculo vazio nos títulos', g.querySelectorAll('.bloco-form h3 i').length, 0);
  g.querySelector('input[list="lista-clientes"]').value = 'Cliente Direto';
  const preencher = (el, v) => { el.value = v; el.dispatchEvent(new Event('input')); };
  botao(g, 'Mais um item').click();
  const linhas = g.querySelectorAll('.item-direta');
  preencher(linhas[0].querySelectorAll('input')[0], 'Logo');
  preencher(linhas[0].querySelectorAll('input')[1], '700');
  preencher(linhas[1].querySelectorAll('input')[0], 'Manual');
  preencher(linhas[1].querySelectorAll('input')[1], '300');
  preencher(g.querySelector('input[placeholder="vazio = a soma, sem desconto"]'), '900');
  conferir('a conta da Direta na gaveta', texto('#gaveta'), (t) => /economia de R\\$\\s100,00/.test(t));
  botao(g, 'Gerar proposta').click();
  await esperar(1375);
  conferir('Direta gerada', texto('#gaveta h2'), 'Cliente Direto');
  document.querySelector('.fundo-gaveta').click();
  await esperar(250);

  // ── Clientes: quem fechou virou Cliente, e registrar contato conta
  document.querySelector('nav [data-tela="clientes"]').click();
  await esperar(660);
  conferir('a lista é a primeira visão', document.querySelectorAll('.tabela-nova.clientes tbody tr').length, (n) => n >= 3);
  botao(document.querySelector('.cabeca'), 'Quadro').click();
  const naEtapa = (etapa) => document.querySelectorAll('.quadro-novo [data-etapa="' + etapa + '"] .cartao-do-quadro');
  conferir('nove etapas no quadro', document.querySelectorAll('.quadro-novo [data-etapa]').length, 9);
  conferir('quem fechou está na coluna Cliente', naEtapa('cliente').length, 1);
  naEtapa('novo')[0].click();
  await esperar(700);
  const daFicha_ = (nome) => gaveta().querySelector('details[data-secao="' + nome + '"]');
  botao(gaveta(), 'Falei hoje').click();
  await esperar(1000);
  const textoSolto = () => {
    const it = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const achados = [];
    let n;
    while ((n = it.nextNode())) if (/^\s*(null|undefined|NaN)\s*$/.test(n.textContent)) achados.push(n.parentElement.className || n.parentElement.tagName);
    return achados.join(', ');
  };
  conferir('nada de "null" escrito na tela', textoSolto(), '');
  conferir('contato no histórico', daFicha_('Notas e histórico').querySelectorAll('.linha').length, 1);
  conferir('as duas marcas do cliente', daFicha_('Marcas').querySelectorAll('.marca-do-cliente').length, 2);
  document.querySelector('.fundo-gaveta').click();
  botao(document.querySelector('.cabeca'), 'Lista').click();

  // ── Apresentações (item 13): o deck nasce do briefing e diz o que falta
  const naOperacao = async (area) => {
    document.querySelector('nav [data-tela="operacao"]').click();
    await ate('.abas-tela');
    await esperar(100);
    botao(document.querySelector('.abas-tela'), area).click();
    await esperar(400);
    conferir('a área ' + area + ' abre dentro da Operação', [texto('.cabeca h1'), texto('.abas-tela [aria-current]'), texto('nav .ativo'), texto('.cabeca p').length > 10].join(' / '), [area, area, 'Operação', true].join(' / '));
  };
  await naOperacao('Apresentações');
  conferir('sem apresentação ainda, explica de onde ela nasce', texto('.nada'), (t) => t.includes('nasce do briefing'));

  document.querySelector('nav [data-tela="operacao"]').click();
  await ate('.abas-tela');
  conferir('o menu lateral tem sete itens', document.querySelectorAll('nav > button').length, 7);
  conferir('e o pé tem busca, sincronizar, ajustes e tema', document.querySelectorAll('.pe-lateral > button').length, 4);
  conferir('e nenhum é do Studio', document.querySelector('[data-tela="studio"], [data-tela="paginas"], [data-tela="galeria"], [data-tela="blocos"], #submenu-studio'), null);
  conferir('a Operação tem sete áreas', document.querySelectorAll('.abas-tela button').length, 7);
  conferir('e o menu fica nela', texto('nav .ativo'), 'Operação');

  // ── Documentos (item 19): a aba lista por cliente e gera a partir da base
  await naOperacao('Documentos');
  botao(document.querySelector('.acoes-cabeca'), 'Gerar documento').click();
  await esperar(385);
  conferir('o gerador pergunta cliente, projeto e tipo', texto('#gaveta'), (t) => t.includes('Cliente') && t.includes('Projeto') && t.includes('Documento de entrega'));
  document.querySelector('.fundo-gaveta').click();
  await esperar(250);

  // ── Operação: a dashboard do item 12, com os números que levam a algum lugar
  document.querySelector('nav [data-tela="operacao"]').click();
  await ate('.bloco-operacao');
  conferir('seis blocos na operação', document.querySelectorAll('.bloco-operacao').length, 6);
  conferir('a operação fala de vendas e produção', texto('.tela'), (t) => t.includes('Vendas') && t.includes('Produção') && t.includes('Pós-venda'));
  conferir('os quatro números à vista', document.querySelectorAll('.numeros strong').length, 4);
  botao(document.querySelector('.acoes-cabeca'), 'Perguntar').nextElementSibling.click();
  await ate('.gaveta .opcoes-empilhadas button');
  conferir('o app oferece as dez perguntas', gaveta().querySelectorAll('.opcoes-empilhadas button').length, 10);
  for (let i = 0; i < 10; i += 1) {
    const b = gaveta().querySelectorAll('.opcoes-empilhadas button')[i];
    const nome = b.textContent;
    b.click();
    await ate('.gaveta .miolo .grupo h2');
    conferir('a resposta fala em tarefa e sem travessão: ' + nome, gaveta().querySelector('.miolo').textContent, (t) => !/demanda| — /i.test(nome + t));
    botao(gaveta(), 'Outra pergunta').click();
    await ate('.gaveta .opcoes-empilhadas button');
  }
  botao(gaveta(), 'O que está atrasado').click();
  await ate('.gaveta .grupo h2');
  conferir('e responde na mesma ficha', texto('#gaveta'), (t) => t.includes('Outra pergunta'));
  document.querySelector('.fundo-gaveta').click();

  // ── Projetos: a lista, a página do projeto e a ficha da tarefa
  const quando = async (passou, limite = 8000) => { for (let fim = Date.now() + limite; Date.now() < fim && !passou(); ) await esperar(80); await esperar(120); };
  const mudarCampo = (el, valor) => { el.value = valor; el.dispatchEvent(new Event('input')); el.dispatchEvent(new Event('change')); };
  const abaDoProjeto = (nome) => [...document.querySelectorAll('.abas-tela button')].find((x) => x.textContent.startsWith(nome)).click();
  const col = (etapa) => document.querySelector('.quadro-novo [data-etapa="' + etapa + '"]');
  const cartoes = (etapa) => col(etapa).querySelectorAll('.cartao-do-quadro');
  const parte = (nome) => gaveta().querySelector('details[data-secao="' + nome + '"]');
  const semVoltar = () => !gaveta().querySelector('[title="Voltar"]');
  const campoDe = (nome) => gaveta().querySelector('[data-foco="' + nome + '"]');

  document.querySelector('nav [data-tela="projetos"]').click();
  await ate('.tabela-nova tbody tr');
  conferir('um projeto aberto', document.querySelectorAll('.tabela-nova tbody tr').length, 1);
  conferir('o projeto é da identidade vendida, na fila', texto('.tabela-nova tbody'), (t) => t.includes('Identidade visual') && t.includes('Na fila') && t.includes('0 de 8'));
  const busca = document.querySelector('.cabeca input[type="search"]');
  busca.focus();
  for (const letra of ['i', 'id', 'idê']) { busca.value = letra; busca.dispatchEvent(new Event('input')); await esperar(60); }
  conferir('a busca não perde o foco a cada letra', document.activeElement === busca && busca.isConnected, true);
  conferir('e acha sem acento', document.querySelectorAll('.tabela-nova tbody tr').length, 1);
  busca.value = 'xyz'; busca.dispatchEvent(new Event('input'));
  conferir('nome que não existe', texto('.nada'), (t) => t.includes('Nenhum projeto com esse nome'));
  botao(document.querySelector('.nada'), 'Limpar a busca').click();

  document.querySelector('.tabela-nova tbody tr').click();
  await quando(() => !gaveta().hidden);
  conferir('a gaveta rápida lista as tarefas com a etapa', gaveta().querySelectorAll('.linha select').length, 8);
  botao(gaveta(), 'Abrir o projeto').click();
  await ate('.resumo-do-projeto');
  conferir('o cabeçalho tem duas ações', document.querySelectorAll('.acoes-cabeca .botao').length, 2);
  botao(document.querySelector('.tela'), 'Quadro').click();
  conferir('seis colunas no quadro', document.querySelectorAll('.quadro-novo [data-etapa]').length, 6);
  conferir('projeto que não é social não oferece o mês', texto('.tela'), (t) => !t.includes('Montar o mês') && !t.includes('Colar conteúdo'));

  botao(document.querySelector('.acoes-cabeca'), 'Mais ações').click();
  await esperar(100);
  for (const nome of ['Configurar o projeto', 'Perguntar ao Claude', 'Gerar documento', 'Criar a pasta no Drive', 'Dinheiro do projeto', 'Ver a ficha do cliente', 'Limpar tarefas vazias', 'Finalizar projeto', 'Apagar este projeto']) conferir('Mais ações tem ' + nome, texto('#gaveta'), (t) => t.includes(nome));
  botao(gaveta(), 'Dinheiro do projeto').click();
  await quando(() => texto('#gaveta').includes('Vendido'));
  conferir('o dinheiro do projeto', texto('#gaveta'), (t) => t.includes('Vendido') && t.includes('500') && t.includes('Sobra') && t.includes('Falta receber'));
  gaveta().querySelector('[title="Voltar"]').click();
  botao(gaveta(), 'Configurar o projeto').click();
  await esperar(200);
  conferir('a gaveta de configurar abre', texto('#gaveta'), (t) => t.includes('Configurar') && t.includes('Tipo') && t.includes('Cliente'));
  gaveta().querySelector('input[type="text"]').value = 'Identidade visual renomeada';
  botao(gaveta(), 'Salvar').click();
  await quando(() => texto('.cabeca h1').includes('renomeada'));
  conferir('o nome muda depois de criado', texto('.cabeca h1'), 'Identidade visual renomeada');
  conferir('as tarefas do roteiro', cartoes('a-fazer').length, 8);

  cartoes('a-fazer')[0].click();
  await quando(() => !gaveta().hidden);
  conferir('a ficha da tarefa abre', texto('#gaveta'), (t) => t.includes('Comentários') && t.includes('Arquivos'));
  // Subir arte de verdade abre o seletor de arquivo do sistema, que não dá para dirigir daqui.
  conferir('versões na ficha', texto('#gaveta'), (t) => t.includes('Versões e artes') && t.includes('Nenhuma arte guardada'));
  conferir('quem faz aparece uma vez só', [...gaveta().querySelectorAll('label')].filter((x) => /Quem faz|Responsável/.test(x.textContent)).length, 1);

  const caixaDescricao = parte('Texto e detalhes').querySelector('textarea');
  caixaDescricao.value = 'rascunho que não pode se perder';
  caixaDescricao.dispatchEvent(new Event('input'));
  await esperar(400);
  document.querySelector('.fundo-gaveta').click();
  await esperar(200);
  cartoes('a-fazer')[0].click();
  await quando(() => !gaveta().hidden);
  conferir('o rascunho voltou ao reabrir a ficha', parte('Texto e detalhes').querySelector('textarea').value, 'rascunho que não pode se perder');
  conferir('e a ficha avisa que recuperou, já aberta ali', parte('Texto e detalhes'), (x) => x.open && x.textContent.includes('Recuperei o que você estava escrevendo'));

  // Trocar a etapa com texto por salvar: nada se perde, e a ficha não empilha sobre si mesma.
  gaveta().querySelector('[data-solto="comentario"]').value = 'comentário pela metade';
  const tarefaDaVez = texto('#gaveta h2');
  mudarCampo(campoDe('etapa'), 'fazendo');
  await quando(() => col('fazendo') && cartoes('fazendo').length === 1 && texto('.passo').includes('Subir a arte'));
  conferir('a tarefa mudou de coluna', cartoes('fazendo').length, 1);
  conferir('a mesma ficha, sem Voltar', texto('#gaveta h2') === tarefaDaVez && semVoltar(), true);
  conferir('o texto por salvar atravessou a troca de etapa', parte('Texto e detalhes').querySelector('textarea').value, 'rascunho que não pode se perder');
  conferir('e o comentário também', gaveta().querySelector('[data-solto="comentario"]').value, 'comentário pela metade');
  parte('Texto e detalhes').querySelector('input[type="text"]').value = 'Logo com outro nome';
  botao(parte('Texto e detalhes'), 'Salvar').click();
  await quando(() => texto('#gaveta h2') === 'Logo com outro nome');
  conferir('a tarefa foi salva', avisos(), (t) => /Tarefa salva|erro/i.test(t) ? /Tarefa salva/.test(t) : 'sem aviso: ' + t);
  conferir('trocar o título também não empilha', texto('#gaveta h2') === 'Logo com outro nome' && semVoltar(), true);
  conferir('o rascunho foi embora depois de salvar', Object.keys(localStorage).filter((k) => k.startsWith('rascunho:')).join(' '), '');
  conferir('e o texto salvo está lá', parte('Texto e detalhes').querySelector('textarea').value, 'rascunho que não pode se perder');

  // Quem faz: um nome livre, sem cadastro na equipe
  mudarCampo(campoDe('quem'), '#outra');
  const nomeLivre = gaveta().querySelector('[aria-label="O nome de quem faz"]');
  conferir('"Outra pessoa" pede o nome', nomeLivre.closest('label').hidden, false);
  mudarCampo(nomeLivre, 'Gráfica do Cais');
  await quando(() => col('fazendo').textContent.includes('Gráfica do Cais'));
  conferir('o nome livre fica na tarefa', col('fazendo').textContent, (t) => t.includes('Gráfica do Cais'));
  const custo = parte('Texto e detalhes').querySelector('[inputmode="decimal"]');
  custo.value = '80,50';
  botao(parte('Texto e detalhes'), 'Salvar').click();
  await quando(() => parte('Texto e detalhes').querySelector('.resumo'));
  conferir('salvar o valor não apaga o nome livre', gaveta().querySelector('[aria-label="O nome de quem faz"]').value, 'Gráfica do Cais');
  conferir('o valor com vírgula entrou', parte('Texto e detalhes').textContent, (t) => t.includes('80,50'));
  botao(parte('Comentários'), 'Comentar').click();
  await quando(() => parte('Comentários').querySelector('.conversa'));
  conferir('o comentário entrou e o campo esvaziou', parte('Comentários').querySelector('.conversa').textContent.includes('comentário pela metade') && gaveta().querySelector('[data-solto="comentario"]').value === '', true);
  document.querySelector('.fundo-gaveta').click();

  botao(document.querySelector('.acoes-cabeca'), 'Nova tarefa').click();
  await esperar(200);
  conferir('a ficha inteira abre de uma vez', texto('#gaveta'), (t) => t.includes('Descrição') && t.includes('Prazo') && t.includes('Prioridade'));
  gaveta().querySelector('input[type="text"]').value = 'Peça extra pedida na reunião';
  gaveta().querySelector('textarea').value = 'o que precisa ter nessa peça';
  botao(gaveta(), 'Cadastrar').click();
  await quando(() => col('a-fazer').textContent.includes('Peça extra'));
  conferir('a tarefa nova entrou no quadro', col('a-fazer').textContent, (t) => t.includes('Peça extra pedida na reunião'));
  conferir('o responsável padrão tem nome', col('a-fazer').textContent, (t) => t.includes('Alex'));
  const mala = new DataTransfer();
  [...cartoes('a-fazer')].find((x) => x.textContent.includes('Peça extra')).dispatchEvent(new DragEvent('dragstart', { dataTransfer: mala, bubbles: true }));
  col('ajustes').dispatchEvent(new DragEvent('drop', { dataTransfer: mala, bubbles: true, cancelable: true }));
  await quando(() => cartoes('ajustes').length === 1);
  conferir('arrastar o cartão muda a etapa', col('ajustes').textContent, (t) => t.includes('Peça extra'));

  // As outras abas do projeto abrem com o que há nelas
  for (const [aba, frase] of [['Cliente', 'Links mandados'], ['Briefing', 'Novo briefing'], ['Referências', 'Adicionar imagem'], ['Arquivos', 'Gerar documento'], ['Histórico', 'Como andou']]) {
    abaDoProjeto(aba);
    conferir('aba ' + aba, texto('.tela'), (t) => t.includes(frase));
  }
  abaDoProjeto('Referências');
  botao(document.querySelector('.tela'), 'Adicionar imagem').click();
  await esperar(150);
  conferir('a pergunta curta abre', texto('#gaveta'), (t) => t.includes('O que aproveitar nessa imagem?'));
  document.querySelector('.fundo-gaveta').click();
  abaDoProjeto('Tarefas');

  // ── Delegação: cadastrar designer, atribuir e passar pela revisão interna
  document.querySelector('[title="Voltar para Projetos"]').click();
  await ate('.tabela-nova.projetos');
  botao(document.querySelector('.barra-da-tela'), 'Equipe').click();
  botao(document.querySelector('.acoes-cabeca'), 'Novo designer').click();
  await esperar(200);
  gaveta().querySelector('input[type="text"]').value = 'João Parceiro';
  gaveta().querySelector('input[inputmode="decimal"]').value = '150';
  botao(gaveta(), 'Cadastrar').click();
  await quando(() => texto('.tela').includes('João Parceiro'));
  conferir('designer na equipe', texto('.tela'), (t) => t.includes('João Parceiro'));

  document.querySelectorAll('.barra-da-tela .abas button')[0].click();
  document.querySelector('.tabela-nova tbody tr').click();
  await quando(() => !gaveta().hidden);
  botao(gaveta(), 'Abrir o projeto').click();
  await ate('.quadro-novo');
  const abrirNaColuna = async (etapa) => { fecharGaveta(); cartoes(etapa)[0].click(); await quando(() => !gaveta().hidden); };
  await abrirNaColuna('fazendo');
  mudarCampo(campoDe('quem'), [...campoDe('quem').options].find((op) => op.textContent.includes('João Parceiro')).value);
  await quando(() => col('fazendo').textContent.includes('João Parceiro'));
  conferir('a tarefa mostra quem faz, e o nome livre saiu', col('fazendo').textContent, (t) => t.includes('João Parceiro') && !t.includes('Gráfica'));
  await quando(() => texto('.passo').includes('Mandar para a revisão'));
  botao(gaveta(), 'Mandar para a revisão').click();
  await quando(() => texto('.passo').includes('Devolver'));
  conferir('revisão interna aparece', texto('#gaveta'), (t) => t.includes('Nada vai ao cliente antes de você conferir'));
  botao(gaveta(), 'Devolver para ajuste').click();
  await esperar(200);
  gaveta().querySelector('textarea').value = 'O símbolo ficou pesado';
  botao(gaveta(), 'Devolver').click();
  await quando(() => cartoes('fazendo').length === 1 && parte('Comentários') && parte('Comentários').textContent.includes('pesado'));
  conferir('devolver leva o motivo e volta para a ficha', parte('Comentários').textContent.includes('O símbolo ficou pesado') && semVoltar(), true);
  botao(gaveta(), 'Mandar para a revisão').click();
  await quando(() => texto('.passo').includes('Aprovar'));
  botao(gaveta(), 'Aprovar e mandar ao cliente').click();
  await quando(() => cartoes('com-cliente').length === 1);
  conferir('aprovada foi para o cliente', cartoes('com-cliente').length, 1);
  fecharGaveta();

  // As duas perguntas de apagar levam no botão o que vai sumir
  const respostas = [];
  const vigiar = new MutationObserver(() => document.querySelectorAll('.confirmar-caixa .botao:last-child').forEach((b) => { if (respostas[respostas.length - 1] !== b.textContent) respostas.push(b.textContent); }));
  vigiar.observe(document.body, { childList: true });
  await abrirNaColuna('ajustes');
  botao(gaveta(), 'Apagar esta tarefa').click();
  await quando(() => col('ajustes') && !cartoes('ajustes').length);
  vigiar.disconnect();
  conferir('apagar diz o que apaga', respostas.join('|'), 'Apagar esta tarefa|Apagar mesmo assim');

  botao(document.querySelector('.acoes-cabeca'), 'Mais ações').click();
  await esperar(100);
  botao(gaveta(), 'Finalizar projeto').click();
  await quando(() => texto('#gaveta').includes('Antes de finalizar'));
  conferir('finalizar diz o que falta, em tarefas', texto('#gaveta'), (t) => /8 de 8 tarefas ainda não estão prontas/.test(t));
  botao(gaveta(), 'Finalizar sem subir').click();
  await quando(() => /entregue/.test(avisos()));
  conferir('projeto entregue', avisos(), (t) => /entregue/.test(t));
  await quando(() => texto('.resumo-do-projeto').includes('Reabrir'));
  conferir('continua na página depois de finalizar', texto('.resumo-do-projeto'), (t) => t.includes('Reabrir projeto') && t.includes('Entregue'));

  // Os números que levam à lista: cada filtro abre exatamente o que conta
  document.querySelector('nav [data-tela="projetos"]').click();
  await ate('.barra-da-tela');
  conferir('o menu leva à lista, não ao projeto aberto', texto('.cabeca h1'), 'Projetos');
  conferir('nenhum aberto, o pet avisa', texto('.nada'), (t) => t.includes('Nenhum projeto aberto'));

  // Base antiga: as tarefas criadas por agente abrem a ficha, e o projeto sem histórico abre a aba
  for (const [tarefa, titulo] of [['d1', 'Logo principal'], ['d2', 'Copy da capa']]) {
    await abrirDemanda('pj-antigo', tarefa);
    conferir('a tarefa antiga abre: ' + tarefa, texto('#gaveta h2') === titulo && Boolean(parte('Texto e detalhes').querySelector('textarea').value), true);
    fecharGaveta();
  }
  await abrirProjeto('pj-antigo');
  abaDoProjeto('Histórico');
  conferir('projeto sem histórico abre a aba', texto('.tela'), (t) => t.includes('Nada registrado ainda'));

  // ── Mensais: o contrato aparece com a marca certa, e receber baixa o mês
  await naOperacao('Mensais');
  await ate('.tabela-nova.mensais');
  conferir('o que entra por mês', texto('.numeros strong'), (t) => t.includes('900'));
  conferir('um contrato, com a marca dele e não a principal', [...document.querySelectorAll('.tabela-nova.mensais .nome-link')].map((x) => x.textContent).join(), 'Cliente Antigo · Segunda Marca');
  conferir('entrega contada no mês', texto('.tabela-nova.mensais tbody'), (t) => t.includes('1 de 12'));
  conferir('o mês e o atraso do anterior', texto('.tabela-nova.mensais tbody'), (t) => t.includes('Venceu dia 5') && t.includes('mais 1 mês em atraso'));
  botao(document.querySelector('.tabela-nova.mensais'), 'Recebi').click();
  await quando(() => /Mensalidade de setembro recebida/.test(avisos()));
  conferir('mensalidade registrada, e o atraso de agosto continua', texto('.tabela-nova.mensais tbody'), (t) => t.includes('Pago') && t.includes('1 mês em atraso'));
  document.querySelector('.tabela-nova.mensais tbody tr').click();
  await quando(() => !gaveta().hidden);
  conferir('a ficha do contrato abre com os meses', texto('#gaveta'), (t) => t.includes('Os meses') && t.includes('Peças entregues'));
  document.querySelector('.fundo-gaveta').click();
  await esperar(100);

  // ── Portfólio: ordem muda
  await naOperacao('Portfólio');
  await esperar(660);
  const nomes = () => [...document.querySelectorAll('.tabela-nova.portfolio .nome-link')].map((x) => x.textContent);
  const antes = nomes();
  conferir('cinco projetos', antes.length, 5);
  const descer = document.querySelector('.tabela-nova.portfolio [title="Mais para o fim"]');
  descer.focus();
  descer.click();
  await quando(() => nomes()[0] === antes[1]);
  conferir('o foco vai junto com o trabalho', document.activeElement.getAttribute('aria-label'), 'Mais para o fim: ' + antes[0]);
  conferir('trocou de lugar', nomes()[0], antes[1]);

  // ── Serviços: preço salvo ao sair do campo
  await naOperacao('Serviços');
  await esperar(660);
  const preco = document.querySelector('.servicos .preco');
  preco.value = '420';
  preco.dispatchEvent(new Event('change'));
  await quando(() => /420,00/.test(avisos()));
  conferir('preço salvo', avisos(), (t) => /420,00/.test(t));

  document.querySelector('nav [data-tela="projetos"]').click();
  await ate('[data-foco="filtro-concluidos"]');
  for (const filtro of ['todos', 'concluidos']) {
    document.querySelector('[data-foco="filtro-' + filtro + '"]').click();
    conferir('o filtro ' + filtro + ' mostra o projeto entregue, e o número confere', document.querySelectorAll('.tabela-nova tbody tr').length, Number(document.querySelector('[data-foco="filtro-' + filtro + '"] b').textContent) || 'zero');
  }
  conferir('o foco fica no filtro escolhido depois de redesenhar', (document.querySelector('[data-foco="filtro-todos"]').focus(), document.activeElement.click(), document.activeElement.dataset.foco), 'filtro-todos');

  const luz = (cor) => {
    const [r, g, b] = cor.match(/\\d+/g).slice(0, 3).map((v) => {
      const c = Number(v) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contraste = (a, b) => {
    const [claro, escuro] = [luz(a), luz(b)].sort((x, y) => y - x);
    return (claro + 0.05) / (escuro + 0.05);
  };

  conferir('o app abre no escuro', document.body.classList.contains('escuro'), true);
  const cartaoEscuro = document.querySelector('.tabela-nova');
  conferir('há uma lista para medir', Boolean(cartaoEscuro), true);
  {
    const fundo = getComputedStyle(cartaoEscuro).backgroundColor;
    const texto = getComputedStyle(cartaoEscuro).color;
    conferir('no escuro, o texto continua legível no cartão', Math.round(contraste(fundo, texto) * 10) / 10, (v) => v >= 4.5);
    conferir('e o cartão é mesmo escuro', luz(fundo), (v) => v < 0.2);
  }
  document.getElementById('troca-tema').click();
  await esperar(200);
  conferir('e troca para o claro', document.body.classList.contains('escuro'), false);
  conferir('a escolha fica guardada', localStorage.getItem('tema'), 'claro');
  document.getElementById('troca-tema').click();
  try { localStorage.removeItem('tema'); } catch { /* sem armazenamento */ }

  conferir('a Memória saiu do menu principal', document.querySelector('nav > [data-tela="memoria"]'), null);
  document.querySelector('.pe-lateral [data-tela="configuracoes"]').click();
  await esperar(660);
  const aba = async (nome) => { botao(document.querySelector('.abas-tela'), nome).click(); await quando(() => texto('.abas-tela [aria-current]') === nome); };
  conferir('Ajustes tem as quatro abas', [...document.querySelectorAll('.abas-tela button')].map((x) => x.textContent).join(), 'Sua marca,Dados e backup,Contas ligadas,O app');
  conferir('Sua marca mostra e diz onde se edita', texto('.tela'), (t) => t.includes('Estúdio Exemplo') && t.includes('Aqui você só confere') && t.includes('marca.local.json'));
  conferir('e não tem campo para escrever', document.querySelectorAll('.tela input, .tela textarea').length, 0);
  conferir('nem mostra o documento e a chave Pix', texto('.tela'), (t) => !t.includes('00.000.000') && !t.includes('00000000000191') && t.includes('Chave: CNPJ'));
  await aba('Dados e backup');
  conferir('os dados dizem onde moram', texto('.tela'), (t) => t.includes('Pasta de dados') && t.includes('design-tela-'));
  document.querySelector('[aria-label="Abrir a pasta de dados"]').click();
  document.querySelector('[aria-label="Abrir as cópias"]').click();
  botao(document.querySelector('.tela'), 'Copiar o caminho').click();
  await quando(() => /Caminho copiado/.test(avisos()));
  await aba('Contas ligadas');
  conferir('as contas, sem jargão', texto('.tela'), (t) => t.includes('Google Drive e Meet') && t.includes('Cloudflare') && t.includes('Biel') && !/wrangler|OAuth/i.test(t));
  conferir('o outro computador', texto('#entre-computadores'), (t) => t.includes('Outro computador') && t.includes('Chave do outro computador'));
  document.querySelector('#entre-computadores input').value = 'curta';
  botao(document.querySelector('#entre-computadores'), 'Ligar').click();
  await quando(() => /chave de sincronia inválida/i.test(avisos()));
  conferir('chave curta é recusada com o motivo', avisos(), (t) => /chave de sincronia inválida/i.test(t));
  await aba('O app');
  conferir('a versão e o crédito do autor', texto('.tela'), (t) => t.includes('Versão') && t.includes('Desenvolvido por Ângelo Gabriel Designer'));
  botao(document.querySelector('.tela'), 'Desenvolvido por').click();
  const chaveDaAtualizacao = () => document.querySelector('#atualizacao input[type=checkbox]');
  conferir('a atualização aparece, ligada', chaveDaAtualizacao().checked, true);
  chaveDaAtualizacao().click();
  await quando(() => texto('#atualizacao').includes('Desligada'));
  conferir('desligada, a dica aponta as Releases do GitHub', texto('#atualizacao'), (t) => t.includes('Desligada') && t.includes('GitHub'));
  chaveDaAtualizacao().click();
  await quando(() => texto('#atualizacao').includes('Ligada.'));
  conferir('e religa', chaveDaAtualizacao().checked, true);
  botao(document.querySelector('.tela'), 'Trocar entre claro e escuro').click();
  conferir('o tema também troca por aqui', document.body.classList.contains('escuro'), false);
  document.getElementById('troca-tema').click();

  // ── Calendário: do vazio ao post postado, sem sair da tela
  const noCalendario = async () => { document.querySelector('nav [data-tela="calendario"]').click(); await esperar(500); };
  const post = (t) => [...document.querySelectorAll('.post-calendario')].find((x) => x.textContent.includes(t));
  await noCalendario();
  conferir('sem cadastro "é você", o calendário orienta, sem comando', texto('.nada'), (t) => t.includes('quem é você') && t.includes('Sou eu') && !/projeto editar|cliente novo/.test(document.body.textContent));
  botao(document.querySelector('.nada'), 'Fazer o meu cadastro').click();
  await esperar(200);
  conferir('o cadastro já vem com o nome da marca', gaveta().querySelector('input').value, 'Alex');
  botao(gaveta(), 'Cadastrar').click();
  await esperar(800);
  conferir('volta ao calendário, agora com o botão', texto('.nada'), (t) => t.includes('Criar meu Instagram'));
  botao(document.querySelector('.nada'), 'Criar meu Instagram').click();
  await ate('.resumo-do-projeto');
  await noCalendario();
  conferir('projeto sem post leva ao projeto', texto('.nada'), (t) => t.includes('Abrir o projeto'));
  botao(document.querySelector('.nada'), 'Abrir o projeto').click();
  await ate('.resumo-do-projeto');
  conferir('social media oferece o mês e colar', texto('.tela'), (t) => t.includes('Montar o mês') && t.includes('Colar conteúdo'));
  // Colar conteúdo: o texto respondido tem de chegar a quem perguntou
  botao(document.querySelector('.tela'), 'Colar conteúdo').click();
  await esperar(200);
  gaveta().querySelector('textarea').value = 'Bastidores da gráfica\\nCard 1: a máquina\\nCard 2: a prova de cor';
  botao(gaveta(), 'Ler').click();
  await quando(() => texto('#gaveta').includes('Confira antes de cadastrar'));
  conferir('colar conteúdo chega à conferência', gaveta().querySelector('input[type="text"]').value, (t) => t.includes('Bastidores da gráfica'));
  fecharGaveta();
  botao(document.querySelector('.acoes-cabeca'), 'Nova tarefa').click();
  await esperar(400);
  gaveta().querySelector('input[type="text"]').value = 'O rótulo no papel de pão';
  gaveta().querySelector('input[type="date"]').value = '2026-09-17';
  botao(gaveta(), 'Cadastrar').click();
  await esperar(800);
  await noCalendario();
  conferir('o post está em hoje', texto('.dia-calendario.hoje'), (t) => t.includes('O rótulo no papel de pão') && t.includes('Falta legenda'));

  const soltar = async (el, onde) => {
    const dataTransfer = new DataTransfer();
    el.dispatchEvent(new DragEvent('dragstart', { dataTransfer, bubbles: true }));
    onde.dispatchEvent(new DragEvent('drop', { dataTransfer, bubbles: true, cancelable: true }));
    await esperar(600);
  };
  await soltar(post('papel de pão'), document.querySelector('.sem-data'));
  conferir('arrastar para "Sem data" tira o dia', texto('.sem-data'), (t) => t.includes('papel de pão'));
  await soltar(post('papel de pão'), document.querySelectorAll('.dia-calendario')[0]);
  conferir('arrastar para segunda, que já passou, marca o atraso', texto('.atrasados'), (t) => t.includes('1 post passou do dia') && t.includes('papel de pão'));

  post('papel de pão').click();
  await ate('.rede-do-post textarea');
  const dia = gaveta().querySelector('input[type="date"]');
  dia.value = '2026-09-18';
  dia.dispatchEvent(new Event('change'));
  await esperar(1200);
  conferir('trocar o dia na gaveta muda a semana atrás dela', document.querySelectorAll('.dia-calendario')[4].textContent, (t) => t.includes('papel de pão'));
  conferir('e a gaveta continua aberta', gaveta().hidden, false);
  const legenda = gaveta().querySelector('.rede-do-post textarea');
  legenda.value = 'O rótulo começou num papel de pão.';
  legenda.dispatchEvent(new Event('input'));
  botao(gaveta(), 'Marcar como postado').click();
  await esperar(700);
  conferir('marcar como postado não apaga a legenda digitada', gaveta().querySelector('.rede-do-post textarea').value, 'O rótulo começou num papel de pão.');
  conferir('a gaveta diz que foi postado', texto('.rede-do-post h3'), (t) => t.includes('Postado em'));
  botao(gaveta(), 'Salvar legenda').click();
  await esperar(700);
  conferir('na semana, postado e sem falta', post('papel de pão').textContent, (t) => t.includes('Postado') && !t.includes('Falta'));
  botao(gaveta(), 'Abrir a tarefa do post').click();
  await esperar(600);
  conferir('a ficha inteira, com o Voltar', texto('#gaveta'), (t) => t.includes('Versões e artes') && Boolean(gaveta().querySelector('[title="Voltar"]')));
  const daFicha = await (async () => { await ate('#gaveta .postar textarea'); return gaveta().querySelector('.postar textarea'); })();
  daFicha.value = 'Mudou na ficha.';
  daFicha.dispatchEvent(new Event('input'));
  botao(gaveta().querySelector('.postar'), 'Salvar legenda').click();
  await esperar(700);
  gaveta().querySelector('[title="Voltar"]').click();
  await esperar(500);
  conferir('ao voltar, a gaveta do post mostra o que mudou na ficha', gaveta().querySelector('.rede-do-post textarea').value, 'Mudou na ficha.');

  // ── O aviso nunca fica em cima de um botão da ficha aberta
  const cobertos = () => {
    const a = [...document.querySelectorAll('.aviso')].map((x) => x.getBoundingClientRect());
    return [...gaveta().querySelectorAll('button, input, textarea, select')].filter((x) => {
      const b = x.getBoundingClientRect();
      return b.width && a.some((r) => r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top);
    }).map((x) => x.textContent || x.title || x.tagName).join(', ');
  };
  const comAviso = async (nome) => {
    document.querySelectorAll('.aviso').forEach((x) => x.remove());
    aviso('Não consegui falar com o Google Drive agora. Confira a internet e tente de novo daqui a pouco.', 'erro');
    avisoComAcao('No Drive. Mensagem copiada, com o link.', 'Mandar pelo WhatsApp', () => {});
    await esperar(60);
    conferir('o aviso não cobre nada: ' + nome, cobertos(), '');
    const caixa = document.getElementById('avisos').getBoundingClientRect();
    conferir('o aviso cabe na janela: ' + nome, caixa.left >= 0 && caixa.top >= 0 && caixa.right <= innerWidth && caixa.bottom <= innerHeight, true);
    document.querySelectorAll('.aviso').forEach((x) => x.remove());
  };
  for (const [w, alt] of [[1320, 860], [1040, 680]]) {
    window.resizeTo(w, alt);
    await esperar(400);
    fecharGaveta();
    post('papel de pão').click();
    await ate('.rede-do-post textarea');
    await comAviso('ficha normal em ' + innerWidth);
    abrirGaveta({ rotulo: 'Teste', titulo: 'Ficha larga', larga: true, miolo: [h('textarea', { rows: 40, style: { width: '100%' } })], pe: [h('button', { class: 'botao' }, 'Salvar')] });
    await comAviso('ficha larga em ' + innerWidth);
  }
  conferir('a janela encolheu para a medida', innerWidth <= 1040, true);
  fecharGaveta();


  // ── Propostas e Clientes, na janela mínima: cada botão de cada ficha, conferido no que ele muda
  const ficha = () => texto('#gaveta');
  const clicar = (texto_, raiz = gaveta()) => {
    window.__ultimo = 'clicar em ' + texto_;
    const b = [...raiz.querySelectorAll('button')].find((x) => x.textContent.trim() === texto_ || x.getAttribute('aria-label') === texto_) || botao(raiz, texto_);
    if (!b) throw new Error('não achei o botão "' + texto_ + '" em: ' + raiz.textContent.slice(0, 400));
    if (b.disabled) throw new Error('o botão "' + texto_ + '" está desligado');
    b.click();
    return b;
  };
  const ateQue = async (nome, passou) => {
    window.__ultimo = nome;
    for (let fim = Date.now() + 9000; Date.now() < fim; await esperar(80)) if (await passou()) return esperar(150);
    falhas.push(nome + ': não aconteceu. Avisos: ' + avisos() + ' | ficha: ' + ficha().slice(0, 200));
  };
  const seco = () => document.querySelectorAll('.aviso').forEach((x) => x.remove());
  const naLista = (nome) => [...document.querySelectorAll('.tabela-nova tbody tr')].find((x) => x.textContent.includes(nome));
  const proposta = async (nome) => (await chamar('propostas')).find((x) => x.cliente.nome === nome);
  const voltar = () => gaveta().querySelector('[title="Voltar"]').click();
  const escreverNo = (rotulo, v, raiz = gaveta()) => { const el = [...raiz.querySelectorAll('label')].find((x) => x.textContent.startsWith(rotulo)).querySelector('input, select, textarea'); el.focus(); mudarCampo(el, v); return el; };

  await irPara('propostas');
  const buscaP = document.querySelector('.cabeca input[type="search"]');
  buscaP.focus();
  for (const v of ['l', 'li', 'com link']) { buscaP.value = v; buscaP.dispatchEvent(new Event('input')); }
  conferir('a busca de Propostas filtra sem perder o foco', document.querySelectorAll('.tabela-nova tbody tr').length === 1 && document.activeElement === buscaP, true);
  buscaP.value = 'cliente novo'; buscaP.dispatchEvent(new Event('input'));
  clicar('Ver em Aprovadas', document.querySelector('.nada'));
  conferir('a busca aponta o filtro onde achou', Boolean(naLista('Cliente Novo')), true);
  Object.assign(filtroPropostas, { grupo: 'aberta', busca: '' });
  await irPara('propostas');
  clicar('Confirmar', naLista('Cliente Com Link'));
  await ateQue('o aceite abre com o Confirmar no alto', () => ficha().includes('O cliente aceitou a proposta'));
  clicar('Copiar'); clicar('Abrir'); clicar('Copiar mensagem'); clicar('Ver como o cliente vê');
  await esperar(300);
  clicar('Confirmar o fechamento');
  await ateQue('confirmar aprova e a lista acompanha', async () => (await proposta('Cliente Com Link')).estado === 'aprovada' && ficha().includes('Falta o pagamento') && naLista('Cliente Com Link'));
  conferir('o sinal já vem com a metade', [...gaveta().querySelectorAll('label')].find((x) => x.textContent.startsWith('Valor')).querySelector('input').value, '375');
  clicar('Recebi o pagamento');
  await ateQue('o pagamento põe o briefing no ar', () => texto('#gaveta h2') === 'Pagamento registrado' && ficha().includes('/b/'));
  clicar('Copiar'); clicar('Copiar mensagem');
  voltar();
  await ateQue('a ficha já mostra o sinal', () => ficha().includes('Falta o restante') && ficha().includes('Sinal'));
  clicar('Material aprovado, cobrar o restante');
  await ateQue('cobrar o restante traz a mensagem', () => texto('#gaveta h2') === 'Cobrar o restante' && gaveta().querySelector('textarea').value.length > 20);
  voltar();
  await esperar(500);
  const antesDeTudo = (await proposta('Cliente Com Link')).recebido;
  escreverNo('Parte', 'avista');
  clicar('Recebi o pagamento');
  await ateQue('recebeu o resto', () => texto('#gaveta h2') === 'Pagamento registrado');
  voltar();
  await ateQue('a ficha fica paga', () => texto('.situacao-da-ficha').includes('Paga'));
  conferir('"Tudo, à vista" aparece com o nome certo', [...gaveta().querySelectorAll('.linha')].map((x) => x.textContent).filter((x) => /Tudo, à vista|Mensalidade/.test(x)).join('|'), (t) => t.includes('Tudo, à vista') && !t.includes('Mensalidade'));
  conferir('e soma o que faltava', (await proposta('Cliente Com Link')).recebido.somado, antesDeTudo.somado + antesDeTudo.restante);
  clicar('Gerar contrato');
  escreverNo('Nome do modelo', 'Modelo da ficha');
  clicar('Salvar modelo');
  await ateQue('o modelo ficou guardado', async () => (await chamar('opcoesDeProposta')).modelos.some((m) => m.nome === 'Modelo da ficha'));
  clicar('Ver o cliente');
  await ateQue('a ficha do cliente abre por cima', () => texto('#gaveta h2') === 'Cliente Com Link' && ficha().includes('Próximos contatos'));
  clicar('Proposta ' + (await proposta('Cliente Com Link')).numero);
  await ateQue('e dela se volta à proposta', () => texto('.situacao-da-ficha').includes('Paga'));
  fecharGaveta();

  // Nova proposta: o rascunho atravessa o fechar, e tudo que se marca chega à proposta
  await novaProposta();
  escreverNo('Nome', 'Cliente Completo');
  clicar('Montar pacote');
  const pac = () => gaveta().querySelector('.pacote');
  escreverNo('Nome do pacote', 'Pacote de abertura', pac());
  for (const el of [...pac().querySelectorAll('.escolha input')].slice(0, 2)) el.click();
  escreverNo('Valor', '1.100', pac());
  clicar('Adicional avulso');
  escreverNo('Adicional', 'Fotos', gaveta().querySelector('.extra'));
  escreverNo('Valor', '1.200', gaveta().querySelector('.extra'));
  await esperar(500);
  document.querySelector('.fundo-gaveta').click();
  await novaProposta();
  conferir('o rascunho da proposta volta, com o pacote e o adicional', [gaveta().querySelector('[list="lista-clientes"]').value, pac().lerPacote().ids.length, gaveta().querySelector('.extra').lerExtra().valor, ficha().includes('Recuperei')].join('|'), 'Cliente Completo|2|1.200|true');
  clicar('Começar do zero');
  await ateQue('começar do zero limpa', () => gaveta().querySelector('[list="lista-clientes"]').value === '' && !pac() && !ficha().includes('Recuperei'));
  escreverNo('Nome', 'Cliente Completo');
  escreverNo('WhatsApp', '+55 11 90000-1234');
  gaveta().querySelector('.escolhas input[value="logo"]').click();
  escreverNo('Vale por', '20');
  escreverNo('Pronto em', '9');
  escreverNo('Contrato mínimo', '4');
  const telas = gaveta().querySelector('details[data-secao="Telas da proposta"]');
  telas.querySelector('input[value="quem-sou"]').click();
  for (const x of [...gaveta().querySelectorAll('.miniatura input')].slice(1)) x.click();
  gaveta().querySelector('details[data-secao="Uma seção sua"] input').value = 'Combinado';
  gaveta().querySelector('details[data-secao="Uma seção sua"] textarea').value = 'Um parágrafo';
  clicar('Adicional avulso');
  escreverNo('Adicional', 'Fotos', gaveta().querySelector('.extra'));
  escreverNo('Valor', '1.200', gaveta().querySelector('.extra'));
  gaveta().querySelector('.escolhas input[value="' + (await chamar('opcoesDeProposta')).categorias[0] + '"]').click();
  clicar('Gerar proposta');
  await ateQue('gerou e abriu a ficha', () => texto('#gaveta h2') === 'Cliente Completo');
  let pc = await proposta('Cliente Completo');
  conferir('a proposta tem tudo que foi marcado', [pc.opcoes.length, pc.opcoes[0].prazoDias, pc.adicionais[0].valor, pc.adicionais.length, pc.ocultar.join(), pc.portfolio.length, pc.contratoMinimoMeses, pc.diasRestantes].join('|'), '1|9|1200|2|quem-sou|1|4|20');
  conferir('gerar apaga o rascunho', localStorage.getItem('rascunho:nova-proposta'), null);
  clicar('Publicar e pegar o link');
  await ateQue('publicar põe no ar', async () => (await proposta('Cliente Completo')).noAr && ficha().includes('no ar até'));
  escreverNo('Mais dias de validade', '1');
  clicar('Renovar');
  await ateQue('perto de vencer, a mensagem aparece', () => ficha().includes('Mensagem para o cliente'));
  clicar('Abrir no WhatsApp');
  escreverNo('Mais dias de validade', '30');
  clicar('Renovar');
  await ateQue('renovar estende', async () => (await proposta('Cliente Completo')).diasRestantes === 30);
  clicar('Tirar do ar');
  await ateQue('tirar do ar tira', async () => !(await proposta('Cliente Completo')).noAr && ficha().includes('Ainda não está no ar'));
  clicar('Publicar e pegar o link');
  await ateQue('e publica de novo', () => ficha().includes('no ar até'));
  clicar('Pix');
  await ateQue('o Pix abre', () => texto('#gaveta h2') === 'Cobrar no Pix');
  conferir('sem valor, nada para enviar', botao(gaveta(), '1. Enviar').disabled && botao(gaveta(), '2. Enviar').disabled, true);
  escreverNo('Valor', '250,00');
  await ateQue('com valor, só o primeiro passo', () => !botao(gaveta(), '1. Enviar').disabled && botao(gaveta(), '2. Enviar').disabled);
  clicar('1. Enviar a mensagem');
  await ateQue('o segundo passo destrava', () => !botao(gaveta(), '2. Enviar').disabled);
  clicar('2. Enviar o código');
  await esperar(300);
  voltar();
  await ateQue('o Voltar devolve a proposta', () => ficha().includes('no ar até'));
  escreverNo('Motivo da recusa', 'achou caro');
  clicar('Marcar como recusada');
  await ateQue('recusar guarda o motivo e a lista acompanha', async () => (await proposta('Cliente Completo')).motivo === 'achou caro' && ficha().includes('achou caro') && naLista('achou caro'));
  clicar('Apagar esta proposta');
  await ateQue('apagar tira da lista', async () => !(await proposta('Cliente Completo')) && gaveta().hidden);

  // Venda por fora: com várias marcas, ninguém escolhe pela pessoa
  clicar('Fechou por fora', document.querySelector('.cabeca'));
  await ateQue('a venda abre', () => texto('#gaveta h2') === 'Registrar venda');
  escreverNo('Cliente', 'c1');
  seco();
  clicar('Registrar venda');
  conferir('pede a empresa antes de registrar', avisos(), (t) => t.includes('Escolha para qual empresa'));
  escreverNo('Empresa', 'm2');
  escreverNo('Valor combinado', '640');
  escreverNo('Já recebeu?', 'tudo');
  clicar('Registrar venda');
  await ateQue('a venda entra na marca escolhida', async () => (await chamar('propostas')).some((x) => x.cliente.empresa === 'Segunda Marca' && x.recebido.quitado));

  // Clientes: a lista, a ficha inteira e o quadro
  await irPara('clientes');
  const cliente = async () => (await lerClientes()).lista.find((x) => x.id === 'c1');
  const buscaC = document.querySelector('.cabeca input[type="search"]');
  buscaC.focus();
  for (const v of ['9', '99999', '99999-0001']) { buscaC.value = v; buscaC.dispatchEvent(new Event('input')); }
  conferir('a busca de Clientes acha pelo WhatsApp e não perde o foco', document.querySelectorAll('.tabela-nova tbody tr').length === 1 && document.activeElement === buscaC, true);
  buscaC.value = ''; buscaC.dispatchEvent(new Event('input'));
  clicar('Mensais', document.querySelector('.filtros-conta'));
  conferir('Mensais mostra quem tem contrato mensal', [...document.querySelectorAll('.tabela-nova tbody .nome-link')].map((x) => x.textContent).join(), 'Cliente Antigo');
  clicar('Todos', document.querySelector('.filtros-conta'));
  naLista('Cliente Antigo').click();
  await ateQue('a ficha do cliente abre', () => ficha().includes('Trabalhos'));
  const mexer = async (nome, fazer, passou) => { await fazer(); await ateQue(nome, async () => passou(await cliente())); await esperar(250); };
  await mexer('trocar a etapa', () => escreverNo('Etapa', 'negociacao'), (c) => c.etapa === 'negociacao' && c.movimentos.length === 1);
  const nContatos = (await cliente()).contatos.length;
  await mexer('Falei hoje registra', () => clicar('Falei hoje'), (c) => c.contatos.length === nContatos + 1);
  clicar('Abrir no WhatsApp');
  clicar('Perguntar ao Claude');
  await ateQue('as perguntas abrem', () => gaveta().querySelector('.menu-da-ficha button'));
  gaveta().querySelector('.menu-da-ficha button').click();
  await ateQue('a pergunta é copiada', () => avisos().includes('Pergunta copiada'));
  await abrirCliente('c1');
  for (const [nome, titulo] of [['Identidade visual', 'Identidade visual'], ['Social media', 'Cliente Antigo · Segunda Marca'], ['Proposta 2026', 'Cliente Antigo']]) {
    const alvo_ = [...gaveta().querySelectorAll('.nome-link')].find((x) => x.textContent.startsWith(nome));
    if (!alvo_) { falhas.push('trabalho sem linha: ' + nome + ' | ' + [...gaveta().querySelectorAll('.nome-link')].map((x) => x.textContent).join()); continue; }
    alvo_.click();
    await ateQue('abre por cima: ' + nome, () => texto('#gaveta h2').startsWith(titulo));
    voltar();
    await ateQue('volta ao cliente depois de ' + nome, () => texto('#gaveta h2') === 'Cliente Antigo');
  }
  await mexer('marcar contato', async () => { clicar('Marcar'); await esperar(100); escreverNo('Motivo', 'depoimento'); escreverNo('Quando', '2026-10-01'); clicar('Marcar'); }, (c) => c.toques.some((x) => x.quando === '2026-10-01') && texto('#gaveta h2') === 'Cliente Antigo' && ficha().includes('1 out'));
  await mexer('adiar contato', () => clicar('Adiar', [...gaveta().querySelectorAll('.linha')].find((x) => x.textContent.includes('1 out'))), (c) => !c.toques.some((x) => x.quando === '2026-10-01'));
  const nToques = (await cliente()).toques.length;
  await mexer('baixar contato', () => clicar('Feito'), (c) => c.toques.length === nToques - 1);
  const abrirParte = (nome) => { const x = parte(nome); x.open = true; return x; };
  abrirParte('Notas e histórico').querySelector('input').value = 'nota pela metade';
  await mexer('contato por e-mail', () => { const x = abrirParte('Anotar um contato'); escreverNo('Canal', 'email', x); escreverNo('O que conversaram', 'mandei o orçamento', x); clicar('Registrar contato de hoje', x); }, (c) => c.contatos.some((k) => k.canal === 'email' && k.nota === 'mandei o orçamento'));
  conferir('a parte aberta continua aberta, o salvo esvazia e o que estava pela metade fica', [parte('Anotar um contato').open, parte('Anotar um contato').querySelector('input').value, parte('Notas e histórico').querySelector('input').value].join('|'), 'true||nota pela metade');
  await mexer('anotar', () => clicar('Anotar', parte('Notas e histórico')), (c) => c.notas.some((n) => n.texto === 'nota pela metade'));
  const reunioesDele = () => chamar('reunioes', { clienteId: 'c1' });
  { const x = abrirParte('Reuniões'); escreverNo('Tipo', 'presencial', x); escreverNo('O que ficou', 'três cores', x); escreverNo('Transcrição', 'Alex: oi\\nCliente: oi', x); clicar('Guardar reunião', x); }
  await ateQue('a reunião fica guardada', async () => (await reunioesDele()).length === 1 && parte('Reuniões').textContent.includes('três cores'));
  clicar('Copiar o contexto', parte('Reuniões'));
  await ateQue('o contexto é copiado', () => avisos().includes('Contexto copiado'));
  clicar('Apagar esta reunião', parte('Reuniões'));
  await ateQue('a reunião se apaga', async () => (await reunioesDele()).length === 0);
  abrirParte('Marcas');
  await mexer('nova marca em gaveta', async () => { clicar('Nova marca'); await esperar(100); escreverNo('Nome', 'Terceira Marca'); clicar('Adicionar marca'); }, (c) => c.marcas.length === 3 && Boolean(parte('Marcas')) && parte('Marcas').textContent.includes('Terceira Marca'));
  await mexer('arquivar marca', () => clicar('Arquivar a marca Terceira Marca'), (c) => c.marcas[2].ativo === false && parte('Marcas').textContent.includes('arquivada'));
  await mexer('voltar marca', () => clicar('Voltar a marca Terceira Marca'), (c) => c.marcas[2].ativo === true);
  abrirParte('Pastas e arquivos no Drive');
  seco();
  clicar('Mandar arquivo');
  await ateQue('mandar arquivo abre a escolha', () => avisos().includes('Nenhum arquivo escolhido'));
  await esperar(500);
  clicar('Criar as pastas');
  await ateQue('sem Google, criar as pastas explica', () => avisos().includes('Google'));
  { const x = abrirParte('Dados do cadastro'); escreverNo('Cidade', 'Curitiba', x); escreverNo('Instagram', '@antiga', x); }
  await esperar(400);
  await mexer('o rascunho dos dados atravessa outra ação', () => clicar('Falei hoje'), () => Boolean(parte('Dados do cadastro')) && [...parte('Dados do cadastro').querySelectorAll('input')].some((x) => x.value === 'Curitiba'));
  await mexer('salvar os dados', () => { parte('Dados do cadastro').querySelector('input[type="checkbox"]').click(); clicar('Salvar dados'); }, (c) => c.cidade === 'Curitiba' && c.instagram === '@antiga' && c.pessoal === true);
  await mexer('desmarcar "Sou eu"', () => { parte('Dados do cadastro').querySelector('input[type="checkbox"]').click(); clicar('Salvar dados'); }, (c) => c.pessoal === false);
  conferir('salvar apaga o rascunho dos dados', localStorage.getItem('rascunho:cliente|c1'), null);
  clicar('Apagar este cliente');
  await ateQue('quem tem histórico não se apaga', () => avisos().includes('arquive em vez de apagar'));
  await mexer('arquivar', () => clicar('Arquivar', gaveta().querySelector('.pe')), (c) => c.arquivado === true && gaveta().hidden && !naLista('Cliente Antigo'));
  clicar('Arquivados', document.querySelector('.filtros-conta'));
  clicar('Todos', document.querySelector('.filtros-conta'));
  await abrirCliente('c1');
  conferir('o arquivado abre de qualquer filtro', texto('#gaveta small'), 'Arquivado');
  await mexer('tirar do arquivo', () => clicar('Tirar do arquivo'), (c) => !c.arquivado && Boolean(naLista('Cliente Antigo')));

  clicar('Novo cliente', document.querySelector('.cabeca'));
  conferir('o texto não cita etapa que não existe', ficha(), (t) => !t.includes('Primeiro contato') && t.includes('Novos'));
  escreverNo('Nome', 'Cliente De Passagem');
  clicar('Cadastrar');
  await ateQue('o cliente novo entra na lista', () => naLista('Cliente De Passagem'));
  clicar('Quadro', document.querySelector('.cabeca'));
  const tudo = document.getElementById('conteudo');
  conferir('o quadro cabe em ' + innerWidth, tudo.scrollWidth <= tudo.clientWidth, true);
  const daVez = [...document.querySelectorAll('[data-etapa="novo"] .cartao-do-quadro')].find((x) => x.textContent.includes('De Passagem'));
  const carga = new DataTransfer();
  daVez.dispatchEvent(new DragEvent('dragstart', { dataTransfer: carga, bubbles: true }));
  document.querySelector('[data-etapa="perdido"]').dispatchEvent(new DragEvent('drop', { dataTransfer: carga, bubbles: true, cancelable: true }));
  await ateQue('arrastar muda a etapa', () => document.querySelector('[data-etapa="perdido"]').textContent.includes('De Passagem'));
  [...document.querySelectorAll('[data-etapa="perdido"] .cartao-do-quadro')].find((x) => x.textContent.includes('De Passagem')).click();
  await ateQue('o cartão abre a ficha', () => texto('#gaveta h2') === 'Cliente De Passagem');
  clicar('Apagar este cliente');
  await ateQue('quem não tem nada se apaga', () => gaveta().hidden && !document.querySelector('.quadro-novo').textContent.includes('De Passagem'));
  fecharGaveta();

  // ── Operação: cada botão das seis áreas, conferido no que ele muda
  const linhaDe = (nome) => [...document.querySelectorAll('#conteudo :is(tbody tr, .linha)')].find((x) => x.textContent.includes(nome));
  const contrato = async (servico) => (await chamar('contratos')).lista.find((x) => x.servico === servico);
  const mensal = await proposta('Cliente Mensal');
  await irPara('mensais');
  conferir('a mensal vendida pede contrato', texto('.faixa-aviso'), (t) => t.includes('Cliente Mensal') && t.includes('ainda não tem contrato'));
  clicar('Criar o contrato', document.querySelector('.faixa-aviso'));
  await ateQue('o contrato nasce da proposta e a ficha abre', async () => (await chamar('contratos')).lista.some((x) => x.propostaNumero === mensal.numero) && texto('#gaveta h2').includes('Cliente Mensal') && !document.querySelector('.faixa-aviso'));
  clicar('Apagar este contrato');
  await ateQue('contrato sem pagamento se apaga', async () => !(await chamar('contratos')).lista.some((x) => x.propostaNumero === mensal.numero) && gaveta().hidden);
  clicar('Novo contrato', document.querySelector('.cabeca'));
  escreverNo('Cliente', 'c1');
  escreverNo('Marca', 'm2');
  escreverNo('Serviço', 'Fotos do mês');
  escreverNo('Valor por mês', '1.250,50');
  escreverNo('Peças por mês', '4');
  escreverNo('Vence dia', '20');
  escreverNo('Começa em', '2026-07-01');
  escreverNo('Meses', '12');
  clicar('Criar contrato');
  await ateQue('o contrato novo guarda tudo', async () => { const c = await contrato('Fotos do mês'); return c && [c.valor, c.entregasPorCiclo, c.diaCobranca, c.meses, c.marca].join() === '1250.5,4,20,12,Segunda Marca'; });
  clicar('Guardar entrega de Cliente Antigo · Segunda Marca', linhaDe('Fotos do mês'));
  clicar('Guardar entrega');
  conferir('entrega sem nome não passa', avisos(), (t) => t.includes('Escreva o que saiu'));
  escreverNo('O que saiu', 'Fotos da fachada');
  escreverNo('Tipo', 'arte');
  escreverNo('Quando', '2026-09-10');
  clicar('Guardar entrega');
  await ateQue('a entrega entra no mês dela', async () => (await contrato('Fotos do mês')).entregas[0].tipo === 'arte' && linhaDe('Fotos do mês').textContent.includes('1 de 4'));
  linhaDe('Fotos do mês').click();
  await ateQue('a ficha do contrato', () => ficha().includes('Os meses') && ficha().includes('Fotos da fachada') && ficha().includes('jun/27'));
  clicar('Recebi julho de Cliente Antigo · Segunda Marca');
  await ateQue('recebe o mês escolhido, na mesma ficha', async () => (await contrato('Fotos do mês')).pagamentos[0].mes === '2026-07' && ficha().includes('Pago em') && semVoltar());
  clicar('Guardar entrega');
  await ateQue('a entrega abre por cima', () => texto('#gaveta h2') === 'O que você entregou?');
  escreverNo('O que saiu', 'Fotos do balcão');
  escreverNo('Quando', '2026-09-11');
  clicar('Guardar entrega');
  await ateQue('e volta para a ficha, atualizada', () => ficha().includes('Fotos do balcão') && ficha().includes('2 de 4'));
  for (const [b, feito, estado] of [['Pausar', 'Contrato pausado', 'pausado'], ['Retomar', 'Contrato de volta', 'ativo']]) {
    clicar(b);
    await ateQue(b, async () => (await contrato('Fotos do mês')).status === estado && avisos().includes(feito));
  }
  clicar('Renovar por 6 meses');
  await ateQue('renovar soma seis meses', async () => (await contrato('Fotos do mês')).meses === 18 && ficha().includes('dez/27'));
  clicar('Encerrar');
  await ateQue('encerrar', async () => (await contrato('Fotos do mês')).status === 'encerrado' && texto('.situacao-da-ficha').includes('Encerrado') && !botao(gaveta(), 'Encerrar'));
  clicar('Ver o cliente');
  await ateQue('leva ao cliente', () => texto('#gaveta h2') === 'Cliente Antigo');
  voltar();
  await ateQue('e volta ao contrato', () => ficha().includes('Os meses'));
  clicar('Apagar este contrato');
  await ateQue('com dinheiro dentro, pergunta de novo e apaga', async () => !(await contrato('Fotos do mês')) && gaveta().hidden);

  // Portfólio. O que vem da internet é de mentira; o resto grava de verdade.
  await irPara('portfolio');
  const trabalho = async (nome) => (await chamar('portfolio')).lista.find((x) => x.nome === nome);
  const primeiro = (await chamar('portfolio')).lista[0].nome;
  document.querySelector('[role="switch"]').focus();
  document.activeElement.click();
  await ateQue('tirar das propostas', async () => (await trabalho(primeiro)).ativo === false && document.querySelectorAll('[role="switch"][aria-checked="false"]').length === 1);
  conferir('o teclado fica no mesmo interruptor', document.activeElement.getAttribute('aria-label'), primeiro + ' nas propostas');
  document.activeElement.click();
  await ateQue('e voltar', async () => (await trabalho(primeiro)).ativo !== false);
  const chamarDeVerdade = chamar;
  const lido = { tipo: 'behance-projeto', url: 'https://www.behance.net/gallery/778899/Rotulos', chave: 'behance:778899', titulo: 'Rótulos de compota', imagem: null };
  chamar = async (canal, dados) => (canal === 'portfolioBehance' ? [{ url: lido.url, chave: lido.chave, nomeProvavel: 'Rótulos de compota', dono: null }, { url: 'https://www.behance.net/gallery/1/x', chave: 'x', nomeProvavel: 'Outro', dono: { id: 'a', nome: 'Marca' } }] : canal === 'portfolioLerLink' ? lido : chamarDeVerdade(canal, dados));
  clicar('Adicionar', document.querySelector('.cabeca'));
  clicar('Trazer do Behance');
  await ateQue('o Behance lista o que falta e o que já está', () => ficha().includes('Rótulos de compota') && ficha().includes('No portfólio'));
  clicar('Trazer Rótulos de compota');
  await ateQue('o link lido pede a imagem', () => gaveta().querySelector('.pe .botao.chamar') && gaveta().querySelector('.pe .botao.chamar').disabled && ficha().includes('não trouxe a capa'));
  clicar('Escolher a imagem');
  await esperar(300);
  conferir('sem escolher, nada entra', Boolean(await trabalho('Rótulos de compota')), false);
  chamar = chamarDeVerdade;
  fecharGaveta();
  clicar('Adicionar', document.querySelector('.cabeca'));
  clicar('Subir uma imagem');
  escreverNo('Nome', 'Cartaz');
  clicar('Escolher a imagem');
  await esperar(300);
  conferir('a imagem também', Boolean(await trabalho('Cartaz')), false);
  voltar();
  clicar('Colar um link');
  escreverNo('Link', 'https://outra.example/x');
  seco();
  clicar('Ler o link');
  await ateQue('link de outro lugar é recusado', () => avisos().length > 10);
  voltar();
  clicar('Pôr um site');
  escreverNo('Nome', 'Feira Exemplo');
  escreverNo('Endereço', 'https://feira-que-nao-existe.example');
  clicar('Pôr no portfólio');
  await ateQue('o site entra', async () => Boolean(await trabalho('Feira Exemplo')) && linhaDe('Feira Exemplo'));
  linhaDe('Feira Exemplo').click();
  await ateQue('a ficha do site', () => texto('#gaveta h2') === 'Feira Exemplo' && ficha().includes('Tirar o print'));
  escreverNo('Novo link', lido.url);
  clicar('Ligar');
  await ateQue('ligar um link', async () => (await trabalho('Feira Exemplo')).links.length === 1 && ficha().includes('Desligar') && escreverNo('Novo link', '') && semVoltar());
  clicar('Abrir no Behance');
  clicar('Desligar o link do Behance');
  await ateQue('desligar', async () => (await trabalho('Feira Exemplo')).links.length === 0 && ficha().includes('Nenhum link'));
  gaveta().querySelector('[role="switch"]').click();
  await ateQue('o interruptor da ficha', async () => (await trabalho('Feira Exemplo')).ativo === false && ficha().includes('Fora das propostas novas'));
  clicar('Apagar este trabalho');
  await ateQue('apagar do portfólio', async () => !(await trabalho('Feira Exemplo')) && gaveta().hidden);
  chamar = async (canal, dados) => (canal === 'portfolio' ? { ...(await chamarDeVerdade(canal, dados)), sitePendente: true } : chamarDeVerdade(canal, dados));
  await irPara('portfolio');
  chamar = chamarDeVerdade;
  clicar('Publicar site', document.querySelector('.faixa-aviso'));
  await ateQue('publicar o site tira a faixa', () => avisos().includes('Site publicado') && !document.querySelector('.faixa-aviso'));

  // Apresentação: o que foi salvo fica, e o que está pela metade atravessa
  await chamar('projetoEditar', { id: 'pj-marca', campos: { status: 'aberto' } });
  await irPara('apresentacoes');
  const apres = async () => (await chamar('apresentacoes')).lista[0];
  clicar('Nova apresentação', document.querySelector('.cabeca'));
  escreverNo('De qual projeto', 'pj-marca');
  clicar('Criar');
  await ateQue('a apresentação nasce do briefing e já abre', () => texto('#gaveta h2') === 'Marca Antiga' && gaveta().querySelectorAll('.linha.slide').length === 14);
  const daApres = (nome) => gaveta().querySelector('details[data-secao="' + nome + '"]');
  clicar('Preencher Paleta de cores');
  conferir('o slide leva à parte dele, com o cursor no campo', daApres('Paleta de cores').open && daApres('Paleta de cores').contains(document.activeElement), true);
  gaveta().querySelector('[data-solto="conceito"]').value = 'Conceito pela metade';
  clicar('Mais uma cor');
  const naCor = (campo, i, v) => { gaveta().querySelector('[data-solto="cor-' + campo + '-' + i + '"]').value = v; };
  naCor('nome', 3, 'Folha');
  naCor('nome', 1, 'Latão');
  naCor('hex', 1, '#c9a26b');
  naCor('uso', 1, 'destaque');
  naCor('nome', 0, 'Grão');
  clicar('Tirar Construção da apresentação');
  await ateQue('tirar um slide opcional', async () => (await apres()).slidesFora.includes('construcao') && ficha().includes('Fora da apresentação'));
  conferir('a cor por salvar e a linha a mais continuam', gaveta().querySelector('[data-solto="cor-nome-3"]').value, 'Folha');
  clicar('Salvar as cores');
  await ateQue('as cores ficam, sem a linha sem nome', async () => (await apres()).paleta.map((c) => c.nome + c.uso).join() === 'Grão,Latãodestaque,Folha' && (gaveta().querySelector('[data-solto="cor-nome-2"]') || {}).value === 'Folha' && !gaveta().querySelector('[data-solto="cor-nome-3"]'));
  conferir('o conceito pela metade atravessou', gaveta().querySelector('[data-solto="conceito"]').value, 'Conceito pela metade');
  clicar('Salvar o conceito');
  await ateQue('salvar o conceito', async () => (await apres()).conceito === 'Conceito pela metade');
  escreverNo('Letra dos títulos', 'Oswald');
  escreverNo('Letra do texto', 'Figtree');
  escreverNo('Por que esta nos títulos', 'Lembra placa');
  clicar('Salvar as letras');
  await ateQue('salvar as letras', async () => (await apres()).tipografia.notasDisplay === 'Lembra placa');
  clicar('Voltar Construção');
  await ateQue('o slide volta', async () => !(await apres()).slidesFora.length && gaveta().querySelectorAll('.linha.slide').length === 14);
  seco();
  clicar('Subir arte em A marca nas redes');
  await esperar(300);
  conferir('sem escolher a imagem, não diz que guardou', avisos(), '');
  clicar('Ver a apresentação Marca Antiga');
  clicar('Salvar o PDF de Marca Antiga');
  await ateQue('o PDF sai, mesmo com slide faltando', () => /PDF salvo em .*\\.pdf/.test(avisos()));
  clicar('Apagar esta apresentação');
  await ateQue('apagar a apresentação', async () => !(await chamar('apresentacoes')).lista.length && gaveta().hidden && document.querySelector('.nada'));

  // Documentos
  await irPara('documentos');
  clicar('Gerar documento', document.querySelector('.cabeca'));
  conferir('os quatro tipos', gaveta().querySelectorAll('select')[2].options.length, 4);
  escreverNo('Documento', 'relatorio');
  conferir('o relatório pede o mês', [...gaveta().querySelectorAll('label')].find((x) => x.textContent.startsWith('Mês')).hidden, false);
  escreverNo('Cliente', 'c-antigo');
  escreverNo('Documento', 'resumo');
  clicar('Gerar');
  await ateQue('o documento sai e entra na lista', () => gaveta().hidden && Boolean(linhaDe('só neste computador')));
  clicar('Abrir', linhaDe('só neste computador'));
  await esperar(200);
  clicar('Apagar este documento', linhaDe('só neste computador'));
  await ateQue('apagar tira da lista', () => !linhaDe('só neste computador'));
  clicar('Ver a pasta de Cliente Exemplo no Drive', document.getElementById('conteudo'));
  await ateQue('sem Google, a pasta diz que não leu', () => ficha().includes('Não consegui ler o Drive'));
  fecharGaveta();

  // Briefings
  const briefingDe = async (nome) => (await chamar('briefings')).lista.find((x) => x.cliente.nome === nome);
  await irPara('briefing');
  conferir('a aba não cria briefing solto', Boolean(botao(document.getElementById('conteudo'), 'Novo briefing')), false);
  clicar('Buscar respostas', document.querySelector('.cabeca'));
  await ateQue('buscar sem novidade', () => avisos().includes('Nenhuma resposta nova'));
  clicar('Criar e pôr no ar o briefing de Cliente Mensal', document.getElementById('conteudo'));
  await ateQue('a venda ganha o briefing, no ar', async () => { const b = await briefingDe('Cliente Mensal'); return b && b.estado === 'enviado' && b.link; });
  clicar('Mandar: briefing de Cliente Mensal', document.getElementById('conteudo'));
  await ateQue('mandar abre o WhatsApp', () => avisos().includes('WhatsApp de Cliente Mensal aberto'));
  linhaDe('Cliente Mensal').click();
  await ateQue('a ficha do briefing', () => ficha().includes('No ar desde') && ficha().includes('Esperando resposta'));
  clicar('Copiar link');
  clicar((await briefingDe('Cliente Mensal')).propostaNumero);
  await ateQue('leva à proposta', () => texto('#gaveta h2') === 'Cliente Mensal' && ficha().includes('Recebimento'));
  voltar();
  await ateQue('e volta', () => ficha().includes('No ar desde'));
  conferir('com o link no ar, não oferece apagar', Boolean(botao(gaveta(), 'Apagar este briefing')), false);
  fecharGaveta();
  conferir('respondido em parte diz quanto falta', linhaDe('Cliente Exemplo').textContent, (t) => /Faltam \\d+ respostas/.test(t));
  clicar('Ver respostas: briefing de Cliente Exemplo', document.getElementById('conteudo'));
  await ateQue('as respostas', () => ficha().includes('Começou em casa') && ficha().includes('Não respondeu'));
  clicar('Copiar tudo');
  fecharGaveta();
  clicar('Ver as perguntas de Identidade visual', document.getElementById('conteudo'));
  await ateQue('as perguntas', () => gaveta().querySelectorAll('.linha').length === 30);
  fecharGaveta();
  clicar('Projeto com briefing', linhaDe('Cliente Exemplo'));
  await ateQue('o projeto do briefing abre', () => texto('.cabeca h1') === 'Projeto com briefing');
  abaDoProjeto('Briefing');
  clicar('Desligar do projeto', document.getElementById('conteudo'));
  await ateQue('desligar do projeto', () => Boolean(botao(document.getElementById('conteudo'), 'Ligar a este projeto')));
  clicar('Ligar a este projeto', document.getElementById('conteudo'));
  await ateQue('e ligar', () => Boolean(botao(document.getElementById('conteudo'), 'Desligar do projeto')));
  clicar('Novo briefing', document.getElementById('conteudo'));
  clicar('Criar o briefing');
  await ateQue('dentro do projeto se cria', () => gaveta().hidden && document.querySelectorAll('.briefing-do-projeto').length === 2);

  await irPara('briefing');
  linhaDe('Fora do ar').click();
  await ateQue('a ficha do que está fora do ar', () => Boolean(botao(gaveta(), 'Apagar este briefing')));
  clicar('Apagar este briefing');
  await ateQue('apagar o briefing', () => gaveta().hidden && !linhaDe('Fora do ar'));

  // Serviços: o campo recusado volta ao que era, e a tela não se redesenha embaixo de quem escreve
  await irPara('servicos');
  const servico = async () => (await chamar('servicos')).lista[0];
  const campoS = (classe) => document.querySelector('.servicos ' + classe);
  const oPreco = campoS('.preco');
  mudarCampo(oPreco, '1.250,50');
  await ateQue('valor com milhar e vírgula', async () => (await servico()).preco === 1250.5 && oPreco.value === '1.250,5');
  seco();
  mudarCampo(oPreco, 'abc');
  await ateQue('valor recusado volta', () => avisos().includes('Valor inválido') && oPreco.value === '1.250,5');
  mudarCampo(campoS('.dias'), '12');
  await ateQue('o prazo', async () => (await servico()).prazoDias === 12 && avisos().includes('12 dias úteis'));
  campoS('input[type="checkbox"]').click();
  await ateQue('a partir de', async () => (await servico()).aPartirDe === true);
  conferir('os mesmos campos na tela', oPreco.isConnected, true);
  clicar('Novo serviço', document.querySelector('.cabeca'));
  escreverNo('Nome', 'Cartaz de feira');
  escreverNo('Categoria', 'Impressos');
  escreverNo('Valor sugerido', '180');
  escreverNo('Prazo', '3');
  escreverNo('O que inclui', 'Uma arte\\nArquivo para a gráfica');
  clicar('Cadastrar');
  await ateQue('o serviço novo, na categoria dele', () => gaveta().hidden && linhaDe('Cartaz de feira') && linhaDe('Impressos'));
  clicar('Tirar Cartaz de feira da tabela', linhaDe('Cartaz de feira'));
  await ateQue('tirar da tabela', () => !linhaDe('Cartaz de feira'));

  // Só com o teclado: a ficha recebe o foco, o que está atrás não responde, e Esc devolve o lugar
  await irPara('mensais');
  const nomeNaLista = document.querySelector('.tabela-nova .nome-link');
  nomeNaLista.focus();
  nomeNaLista.click();
  await ateQue('a ficha recebe o foco', () => gaveta().contains(document.activeElement) && document.getElementById('conteudo').inert);
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  conferir('Esc devolve o foco à linha', document.activeElement === nomeNaLista && !document.getElementById('conteudo').inert, true);
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }));
  const campoDaBusca = document.querySelector('.busca-caixa input');
  await ateQue('a busca abre com o cursor', () => document.activeElement === campoDaBusca && document.querySelectorAll('.busca-item').length > 5);
  campoDaBusca.value = 'portfolio';
  campoDaBusca.dispatchEvent(new Event('input'));
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
  await ateQue('e leva à área da Operação', () => texto('.cabeca h1') === 'Portfólio');

  return falhas.length ? 'FALHAS\\n' + falhas.join('\\n') : 'TUDO OK';
})().catch((erro) => 'EXPLODIU depois de "' + window.__ultimo + '": ' + erro.message)`;

semear();
const retrato = path.join(dir, 'tela.png');
const electron = path.join(RAIZ, 'node_modules', '.bin', 'electron');
if (!fs.existsSync(electron)) {
  console.error('  Electron não instalado — rode npm install');
  process.exit(2);
}
const r = spawnSync(electron, ['.'], { cwd: RAIZ, encoding: 'utf8', timeout: 300000, env: { ...ambiente, NODE_OPTIONS: `--require "${path.join(RAIZ, 'scripts', 'teste-tela-apoio', 'mundo-de-mentira.js').replace(/\\/g, '/')}"`, DESIGN_RETRATO: retrato, DESIGN_RETRATO_JS: ROTEIRO } });
const saida = `${r.stdout || ''}\n${r.stderr || ''}`;
const bloco = saida.split('===JS===')[1];
const resultado = bloco ? bloco.split('===FIM===')[0].trim() : '';
const erros = saida.split('\n').filter((l) => l.startsWith('[janela]'));

// O que teria saído do app: nada abriu na máquina, mas cada botão tinha de levar ao lugar certo.
const linhasDoMundo = fs.existsSync(path.join(dir, 'mundo.log')) ? fs.readFileSync(path.join(dir, 'mundo.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [];
const saiu = (tipo, regra) => linhasDoMundo.some(([t, v]) => t === tipo && regra.test(v));
const FORA = {
  'o link da proposta, copiado': saiu('copiado', /^https:\/\/[^\s]+\/p\/[a-z0-9]+$/),
  'o link da proposta, aberto': saiu('link', /\/p\/abcdefabcdef$/),
  'o link do briefing, copiado': saiu('copiado', /^https:\/\/[^\s]+\/b\/[a-z0-9]+$/i),
  'a mensagem da proposta no WhatsApp': saiu('link', /^https:\/\/wa\.me\/5511900001234\?text=./),
  'o código do Pix no WhatsApp': saiu('link', /^https:\/\/wa\.me\/5511900001234\?text=000201/),
  'a conversa com o cliente': saiu('link', /^https:\/\/wa\.me\/5574999990001$/),
  'a página como o cliente vê': saiu('janela', /^\/proposta\/2026-\d+$/),
  'o contrato': saiu('arquivo', /Contrato-2026-\d+.*\.html$/),
  'a escolha do arquivo para o Drive': saiu('escolher', /^$/),
  'o briefing no WhatsApp, com o link': saiu('link', /^https:\/\/wa\.me\/\d+\?text=.*%2Fb%2F/),
  'a apresentação como o cliente vê': saiu('janela', /\/apresentacoes\/[^/]+\.html$/),
  'o documento gerado, na pasta e depois aberto': saiu('pasta', /\/documentos\/[^/]+\.pdf$/) && saiu('arquivo', /\/documentos\/[^/]+\.pdf$/),
  'o link do trabalho no Behance': saiu('link', /^https:\/\/www\.behance\.net\/gallery\/77/),
  'o Instagram do autor': saiu('link', /^https:\/\/www\.instagram\.com\/angelogabrieldesigner\/$/),
  'a pasta de dados e a das cópias': saiu('arquivo', /design-tela-[^/\\]+$/) && saiu('arquivo', /backups$/),
  'o caminho da base': saiu('copiado', /base\.json$/),
};
const naoSairam = resultado === 'TUDO OK' ? Object.keys(FORA).filter((x) => !FORA[x]) : [];

// A base de teste some; o retrato fica para olhar quando algo falha.
const guardado = path.join(os.tmpdir(), 'design-tela.png');
if (fs.existsSync(retrato)) fs.copyFileSync(retrato, guardado);
fs.rmSync(dir, { recursive: true, force: true });

if (erros.length) console.error(`\n  erros na janela:\n  ${erros.join('\n  ')}`);
if (naoSairam.length) console.error(`\n  ✗ não chegaram ao destino: ${naoSairam.join('; ')}`);
if (resultado === 'TUDO OK' && !naoSairam.length) {
  console.log(`\n  ✓ a tela passou em todos os passos (retrato: ${guardado})\n`);
  process.exit(erros.length ? 1 : 0);
}
console.error(`\n  ✗ ${resultado || 'a janela não respondeu — veja a saída acima'}\n  retrato: ${guardado}\n`);
if (!resultado) console.error(saida.split('\n').slice(-15).join('\n'));
process.exit(1);
