'use strict';

const fs = require('node:fs');
const path = require('node:path');

/** A raiz do projeto — é onde mora `site/`, que guarda as artes já preparadas para o link. */
const RAIZ_PROJETO = process.env.DESIGN_RAIZ_PROJETO || path.resolve(__dirname, '..', '..');

const tempo = require('./tempo');
const propostas = require('./propostas');
const publicacao = require('./publicacao');
const portfolio = require('./portfolio');
const fimDoStudio = require('./fim-do-studio');
const retratos = require('./retratos');
const modelosProposta = require('./modelos-proposta');
const contrato = require('./contrato');
const briefing = require('./briefing');
const aReceber = require('./a-receber');
const followup = require('./followup');
const agenda = require('./agenda');
const contratos = require('./contratos');
const servicos = require('./servicos');
const projetos = require('./projetos');
const aprovacao = require('./aprovacao');
const apresentacao = require('./apresentacao');
const paginaApresentacao = require('./pagina-apresentacao');
const documentos = require('./documentos');
const paginaDocumento = require('./pagina-documento');
const drive = require('./drive');
const google = require('./google');
const clientes = require('./clientes');
const referencias = require('./referencias');

/**
 * As ações sobre uma proposta, na ordem certa — o que a CLI e a tela fazem igual.
 */

/** Proposta nova; `modelo` parte de um modelo salvo e o que vier junto vence. */
function criarProposta(base, { modelo, ...params }) {
  const tudo = modelo ? modelosProposta.aplicar(base, modelo, params) : params;
  return propostas.criar(base, { ...tudo, cliente: params.cliente, empresa: params.empresa, contato: params.contato });
}

function impedimentosDePublicar(p, { marca, raiz, hoje = tempo.hoje(), mesmoProvisorio = false }) {
  const motivos = publicacao.impedimentos(p, { marca, hoje, arquivoExiste: (f) => fs.existsSync(path.join(raiz, 'site', f)) });
  if (p.opcoes.some((x) => x.provisorio) && !mesmoProvisorio) motivos.push('tem preço provisório — confirme o preço na tabela ou publique mesmo assim');
  return motivos;
}

async function publicar(base, numero, { nuvem, marca, raiz, mesmoProvisorio = false }) {
  const p = propostas.buscar(base, numero);
  const motivos = impedimentosDePublicar(p, { marca, raiz, mesmoProvisorio });
  if (motivos.length) throw new Error(`não dá para publicar ${p.numero}:\n  - ${motivos.join('\n  - ')}`);
  await nuvem.exigirContaPessoal();
  const pub = await nuvem.subirNoKv(p);
  // A régua nasce aqui, e não ao gerar a proposta: o relógio do follow-up começa quando o
  // cliente recebe o link, não quando o documento existe.
  const toques = agenda.agendar(base, { clienteId: p.clienteId, propostaNumero: p.numero, tipos: agenda.CADENCIA_PROPOSTA, motivo: `proposta ${p.numero} publicada` });
  return { p, pub, toques };
}

async function retirar(base, numero, { nuvem }) {
  const p = propostas.buscar(base, numero);
  if (!p.publicacao || p.publicacao.retiradaEm) return { p, retirada: false };
  await nuvem.exigirContaPessoal();
  await nuvem.tirarDoKv(p);
  agenda.cancelar(base, { propostaNumero: p.numero, tipos: agenda.CADENCIA_PROPOSTA, motivo: 'proposta retirada do ar' });
  return { p, retirada: true };
}

async function renovar(base, numero, { nuvem, dias = propostas.VALIDADE_PADRAO_DIAS }) {
  const antes = JSON.parse(JSON.stringify(propostas.buscar(base, numero)));
  const p = propostas.renovar(base, numero, { dias });
  const noAr = Boolean(p.publicacao && !p.publicacao.retiradaEm);
  if (noAr) {
    try {
      await nuvem.exigirContaPessoal();
      await nuvem.subirNoKv(p);
    } catch (erro) {
      // Sem isto a base diria "válida até dia 30" e o link sumiria no dia 21.
      Object.assign(p, antes);
      throw erro;
    }
  }
  return { p, noAr };
}

async function sincronizar(base, numero, { nuvem }) {
  await nuvem.exigirContaPessoal();
  return nuvem.sincronizar(base, numero);
}

function confirmar(base, numero, { fechouPorFora = false } = {}) {
  const p = propostas.buscar(base, numero);
  const aceites = (p.acompanhamento && p.acompanhamento.aceites) || [];
  if (!aceites.length && !fechouPorFora) {
    throw new Error(`${p.numero} não tem aceite registrado. Sincronize primeiro — ou, se fechou por conversa, confirme como "fechou por fora"`);
  }
  const ultimo = aceites[aceites.length - 1];
  const escolha = ultimo ? { opcao: ultimo.opcao, adicionais: ultimo.adicionais, pedidos: ultimo.pedidos, unico: ultimo.unico, mensal: ultimo.mensal, em: ultimo.em } : null;
  propostas.aprovar(base, p.numero, { escolha });
  agenda.cancelar(base, { propostaNumero: p.numero, tipos: agenda.CADENCIA_PROPOSTA, motivo: 'fechou' });
  const projeto = projetos.daProposta(base, p.numero);
  return { p, escolha, projeto };
}

function registrarVenda(base, { clienteId = null, marcaId = null, projetoId = null, cliente = '', empresa = '', contato = '', marcados = [], pacotes = [], valor = null, prazoDias = null, observacao = '', mensal = null, pecasPorMes = null, diaVencimento = 5, pago = null, hoje = tempo.hoje() }) {
  const c = clienteId ? clientes.buscar(base, clienteId) : null;
  const nome = String(cliente || (c ? c.nome : '')).trim();
  if (!nome) throw new Error('de quem é a venda? diga o cliente');
  if (!marcados.length && !pacotes.length) throw new Error('o que foi vendido? marque ao menos um serviço ou pacote');

  const comPecas = marcados.map((m) => {
    const s = servicos.buscar(base, m.id);
    return s.quantidade && pecasPorMes && Number(pecasPorMes) !== s.quantidade ? { ...m, quantidade: pecasPorMes } : m;
  });
  const p = propostas.criar(base, {
    cliente: nome,
    empresa: empresa || (c ? c.empresa : ''),
    contato: contato || (c ? c.contato : ''),
    tipo: comPecas.some((m) => m.quantidade !== undefined) ? 'personalizada' : 'generica',
    marcados: comPecas,
    pacotes,
    prazoDias,
    observacao,
    // Validade de um dia: ela já nasce fechada, e uma "validade" longa faria a proposta
    // aparecer como aberta nos números do funil.
    validadeDias: 1,
    em: hoje,
  });
  p.fechadaPorFora = true;
  if (clienteId) p.clienteId = clienteId;
  if (marcaId) {
    const { m } = clientes.buscarMarca(base, p.clienteId, marcaId);
    p.marcaId = marcaId;
    p.cliente.empresa = m.nome;
  } else if (clienteId && String(empresa || '').trim()) {
    const nova = clientes.garantirMarca(base, clienteId, String(empresa).trim());
    if (nova) {
      p.marcaId = nova.id;
      p.cliente.empresa = nova.nome;
    }
  }

  const opcao = p.opcoes[0];
  if (opcao.recorrencia === 'mensal' && (valor === null || valor === '') && mensal !== null && mensal !== '') valor = mensal;
  const combinado = valor === null || valor === '' ? opcao.valor : servicos.lerValor(valor);
  const porMes = mensal === null || mensal === '' ? null : servicos.lerValor(mensal);
  const ehMensal = opcao.recorrencia === 'mensal';
  const escolha = {
    opcao: opcao.nome,
    adicionais: [],
    pedidos: [],
    // Serviço mensal não tem "valor único": o combinado É a mensalidade.
    unico: ehMensal ? 0 : combinado,
    mensal: ehMensal ? combinado : porMes,
    em: `${hoje}T12:00`,
  };
  propostas.aprovar(base, p.numero, { escolha, em: hoje });
  const projeto = projetoId ? projetos.ligarProposta(base, projetoId, p.numero, { em: `${hoje}T12:00` }) : projetos.daProposta(base, p.numero);

  if (pago) {
    propostas.registrarPagamento(base, p.numero, {
      parte: ehMensal ? 'mensalidade' : pago === 'tudo' ? 'avista' : 'sinal',
      valor: ehMensal || pago === 'tudo' ? combinado : Math.round((combinado / 2) * 100) / 100,
      em: hoje,
    });
  }

  // Pacote mensal: o contrato nasce junto, que é o que faz a cobrança se repetir sozinha. Vale
  // tanto para o serviço que já é mensal quanto para o valor por mês digitado na hora.
  let contratoNovo = null;
  const valorDoContrato = ehMensal ? combinado : porMes;
  if (valorDoContrato) {
    contratoNovo = contratos.criar(base, {
      clienteId: p.clienteId,
      marcaId: projeto.marcaId || null,
      propostaNumero: p.numero,
      servico: `${opcao.nome} — mensal`,
      valor: valorDoContrato,
      entregasPorCiclo: pecasPorMes || null,
      diaCobranca: diaVencimento,
      inicio: hoje,
    });
  }

  agenda.agendar(base, { clienteId: p.clienteId, propostaNumero: p.numero, tipos: agenda.CADENCIA_POS_VENDA, desde: hoje, motivo: `${p.numero} fechada por fora` });
  return { p, projeto, contrato: contratoNovo, escolha, valor: combinado };
}

/** Recusada não tem por que seguir no ar com um botão de aceite. */
async function recusar(base, numero, { nuvem, motivo }) {
  const p = propostas.recusar(base, numero, { motivo });
  agenda.cancelar(base, { propostaNumero: p.numero, tipos: agenda.CADENCIA_PROPOSTA, motivo: motivo || 'recusada' });
  let retirada = false;
  if (p.publicacao && !p.publicacao.retiradaEm) {
    await nuvem.exigirContaPessoal();
    retirada = await nuvem.tirarDoKv(p);
  }
  return { p, retirada };
}

function gerarContrato(base, numero, { opcao = null, dir, marca, hoje = tempo.hoje() }) {
  const p = propostas.buscar(base, numero);
  const d = contrato.dados(p, { marca, indiceOpcao: opcao === null || opcao === undefined ? null : Number(opcao) - 1, hoje });
  fs.mkdirSync(dir, { recursive: true });
  const nome = p.cliente.nome.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w]+/g, '-');
  const destino = path.join(dir, `Contrato-${p.numero}-${nome}.html`);
  fs.writeFileSync(destino, contrato.html(d), { mode: 0o600 });
  return destino;
}

/**
 * Publica o site (Worker + site/). É o que leva imagem nova do portfólio ao link do cliente.
 */
async function publicarSite(base, { nuvem }) {
  await nuvem.exigirContaPessoal();
  await nuvem.publicarSite();
  base.sitePendente = false;
}

/**
 * Atualiza o bilhete do que está para entrar, que o app de finanças lê.
 */
function atualizarAReceber(base, store) {
  try {
    return aReceber.escrever(base, { diretorioDados: store.diretorioDados() });
  } catch (erro) {
    // Bilhete é conveniência: se falhar, o app de design continua funcionando igual.
    return { erro: erro.message };
  }
}

const COPIA_ANTES_DA_8_1 = 'antes-da-8.1.json';
const COPIA_ANTES_DA_10_2 = 'antes-da-10.2.json';
const COPIA_ANTES_DA_REGUA = 'antes-da-10.2-regua.json';

function migrarComCopia(store, base, copia, migrar) {
  try {
    store.guardarCopiaFixa(copia);
  } catch (erro) {
    console.error(`[10.2] não consegui guardar ${copia} (${erro.message}) — a migração fica para a próxima abertura`);
    return false;
  }
  store.guardarBackup({ forcar: true });
  const sincronia = require('./sincronia'); // tardio: a sincronia não é preciso para abrir a base
  const antes = sincronia.decompor(base);
  migrar();
  sincronia.migracaoNaoEhEdicao(antes, sincronia.decompor(base));
  return true;
}

function abrirBase(store, { raiz = RAIZ_PROJETO } = {}) {
  const base = store.carregar();
  let migrou = false;
  if (fimDoStudio.precisa(base)) {
    let guardada = false;
    try {
      store.guardarCopiaFixa(COPIA_ANTES_DA_8_1);
      guardada = true;
    } catch (erro) {
      console.error(`[8.1] não consegui guardar a base de antes da saída do Studio (${erro.message}) — a migração fica para a próxima abertura`);
    }
    if (guardada) {
      store.guardarBackup({ forcar: true });
      fimDoStudio.migrar(base, { pastaRetratos: path.join(store.diretorioDados(), retratos.PASTA), raiz });
      migrou = true;
    }
  }
  if (briefing.vinculosPendentes(base).length) {
    if (migrarComCopia(store, base, COPIA_ANTES_DA_10_2, () => briefing.ligarPelaProposta(base))) migrou = true;
  }
  if (briefing.toquesParaMigrar(base).length) {
    if (migrarComCopia(store, base, COPIA_ANTES_DA_REGUA, () => briefing.migrarRegua(base))) migrou = true;
  }
  const antes = JSON.stringify([base.clientes, base.propostas, base.toques]);
  propostas.garantir(base);
  contratos.marcarCobrancas(base);
  if (migrou || JSON.stringify([base.clientes, base.propostas, base.toques]) !== antes) store.salvar(base);
  return base;
}

function novoSiteNoPortfolio(base, { nome, url, id = null }) {
  return portfolio.criar(base, { id: id || nome, nome, tipo: 'site', url, imagens: [] });
}

/**
 * Leva o print (`retratos/url-<id>.png`, caminho absoluto) para `site/img/portfolio/<id>.png`,
 * de onde a proposta mostra, e liga ao item. Cópia simples: o print já sai em 1280×800 PNG,
 * não precisa do `sips` que reduz foto de câmera.
 */
function usarPrintDoSite(base, id, origem, { raiz = RAIZ_PROJETO } = {}) {
  const item = portfolio.buscar(base, id);
  if (item.tipo !== 'site') throw new Error(`"${item.nome}" não é um site — o print é só do tipo site`);
  if (!origem || !fs.existsSync(origem)) throw new Error('o print não foi tirado — tente de novo com --refazer');
  const rel = `img/portfolio/${portfolio.idDe(id)}.png`;
  const destino = path.join(raiz, 'site', rel);
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.copyFileSync(origem, destino);
  return portfolio.trocarPrint(base, id, rel);
}

/**
 * O briefing de uma proposta fechada, no ar.
 */
async function publicarBriefing(base, alvo, { nuvem, marca, hoje = tempo.hoje() }) {
  const jaExiste = briefing.garantir(base).find((x) => x.id === alvo);
  const p = jaExiste ? (jaExiste.propostaNumero && propostas.garantir(base).find((x) => x.numero === jaExiste.propostaNumero)) || null : propostas.buscar(base, alvo);
  const b = jaExiste || briefing.daProposta(base, p, { em: hoje });
  await nuvem.exigirContaPessoal();
  const slug = publicacao.gerarSlug();
  const pub = await nuvem.subirBriefing(b, {
    payload: publicacao.payloadBriefing(b, { marca }),
    expiracao: publicacao.expiracaoBriefing(hoje),
    slug: b.publicacao && !b.publicacao.retiradaEm ? b.publicacao.slug : slug,
  });
  const toques = agenda.agendar(base, {
    clienteId: p ? p.clienteId : b.clienteId,
    ...chaveDaRegua(b),
    tipos: agenda.CADENCIA_BRIEFING,
    desde: hoje,
    motivo: `briefing de ${b.propostaNumero || b.servicoNome} enviado`,
  });
  return { b, pub, toques };
}

const chaveDaRegua = (b) => briefing.reguaDe(b);

async function mandarBriefing(base, id, { nuvem, marca, hoje = tempo.hoje() }) {
  const b0 = briefing.buscar(base, id);
  const noAr = b0.publicacao && !b0.publicacao.retiradaEm;
  const { b, pub } = noAr ? { b: b0, pub: b0.publicacao } : await publicarBriefing(base, id, { nuvem, marca, hoje });
  const p = b.propostaNumero ? propostas.garantir(base).find((x) => x.numero === b.propostaNumero) : null;
  const c = (base.clientes || []).find((x) => x.id === b.clienteId);
  const texto = followup.mensagem({ cliente: b.cliente, briefingUrl: pub.url, servicoNome: b.servicoNome, validaAte: hoje, publicacao: null }, 'briefing-enviar', { marca, hoje });
  const contato = p ? followup.contatoDe(base, p) : (c && c.contato) || '';
  return { b, pub, texto, numero: followup.numeroWhatsApp(contato), whatsapp: followup.linkWhatsApp(contato, texto) };
}

/**
 * "Recebi o pagamento": registra e já entrega o próximo passo pronto.
 */
async function registrarPagamento(base, numero, { nuvem, marca, parte = 'sinal', valor = null, hoje = tempo.hoje() }) {
  const p = propostas.registrarPagamento(base, numero, { parte, valor, em: hoje });
  const b = briefing.daProposta(base, p, { em: hoje });
  const jaNoAr = b.publicacao && !b.publicacao.retiradaEm;
  const pub = jaNoAr ? b.publicacao : (await publicarBriefing(base, numero, { nuvem, marca, hoje })).pub;
  // A mensagem leva o link: o followup monta o texto a partir da proposta, e o link do
  // briefing entra por aqui porque é dado do briefing, não da proposta.
  const mensagem = followup.paraProposta(base, { ...p, briefingUrl: pub.url }, { marca, hoje, tipo: 'briefing' });
  const r = propostas.recebido(p);
  // Quitou = trabalho entregue (o saldo só é cobrado depois da aprovação do material). É o
  // gancho da régua de pós-venda: depoimento, oportunidade e reativação — item 3 do plano.
  const posVenda = r.quitado ? agenda.agendar(base, { clienteId: p.clienteId, propostaNumero: p.numero, tipos: agenda.CADENCIA_POS_VENDA, desde: hoje, motivo: `${p.numero} quitada` }) : [];
  return { p, b, pub, mensagem, recebido: r, posVenda };
}

/**
 * "Material aprovado": a mensagem que cobra o restante.
 */
function cobrarSaldo(base, numero, { marca, valor = null, hoje = tempo.hoje() }) {
  const p = propostas.buscar(base, numero);
  if (p.status !== 'aprovada') throw new Error(`a proposta ${p.numero} ainda não foi fechada`);
  const r = propostas.recebido(p);
  if (r.quitadoCerto) throw new Error(`${p.numero} já está paga — não há saldo a cobrar`);
  // Sem saber quanto falta, não há mensagem até ele dizer o valor: ela vai para o cliente.
  const dito = valor === null || String(valor).trim() === '' ? null : servicos.lerValor(valor);
  if (dito !== null && dito <= 0) throw new Error('diga quanto falta receber');
  const saldo = dito !== null ? dito : r.sabeOResto && r.restante > 0 ? r.restante : null;
  const mensagem = saldo === null ? null : followup.paraProposta(base, { ...p, saldo }, { marca, hoje, tipo: 'saldo' });
  return { p, recebido: r, saldo, mensagem };
}

/**
 * Publica o SITE antes do link: a arte mora em `site/`, e um link de aprovação com imagem
 * quebrada é pior que nenhum link. Só depois o payload vai para o KV e as peças entram em
 * "com o cliente".
 */
async function publicarAprovacao(base, envioId, { nuvem, marca, hoje = tempo.hoje(), publicarOSite = true }) {
  const envio = aprovacao.buscar(base, envioId);
  // antes de subir o site: falhar depois deixaria as artes no ar sem link nenhum
  if (marca && !marca.urlBase) throw new Error('o endereço do site de propostas não está configurado (marca.local.json)');
  await nuvem.exigirContaPessoal();
  const temImagem = envio.pecas.some((p) => {
    const { demanda } = projetos.buscarDemanda(base, envio.projetoId, p.demandaId);
    const v = aprovacao.versoes(demanda).find((x) => x.numero === p.versao);
    return v && v.imagem;
  });
  if (temImagem && publicarOSite) {
    await nuvem.publicarSite();
    base.sitePendente = false;
  }
  const slug = envio.publicacao && !envio.publicacao.retiradaEm ? envio.publicacao.slug : aprovacao.gerarSlug();
  const pub = await nuvem.subirAprovacao(envio, {
    payload: aprovacao.payload(base, envio, { marca }),
    expiracao: publicacao.expiracaoBriefing(hoje),
    slug,
  });
  aprovacao.marcarEnviado(base, envio.id, pub);
  const p = envio.projetoId ? projetos.buscar(base, envio.projetoId) : null;
  const proposta = p && p.propostaNumero ? propostas.garantir(base).find((x) => x.numero === p.propostaNumero) : null;
  const cliente = (base.clientes || []).find((c) => c.id === envio.clienteId);
  const alvo = proposta || (cliente && { numero: null, clienteId: cliente.id, cliente: { nome: cliente.nome, empresa: cliente.empresa, contato: cliente.contato }, publicacao: null, validaAte: hoje, acompanhamento: {} });
  const mensagem = alvo && marca
    ? followup.paraProposta(base, { ...alvo, aprovacaoUrl: pub.url, quantasPecas: envio.pecas.length }, { marca, hoje, tipo: 'aprovacao' })
    : null;
  return { envio, pub, mensagem, retidas: aprovacao.retidas(base, envio) };
}

/** A subpasta onde a peça aprovada pelo cliente cai sozinha — fora de social media. */
const PASTA_APROVADO = 'Aprovado';

const diaDoPost = (dia) => `${dia.slice(8, 10)}-${dia.slice(5, 7)}-${dia.slice(0, 4)}`;

function dataDoPost(demanda, versao) {
  if (demanda.prazo) return demanda.prazo.slice(0, 10);
  const noTitulo = /(\d{2})\/(\d{2})\/(\d{4})/.exec(demanda.titulo || '');
  if (noTitulo) return `${noTitulo[3]}-${noTitulo[2]}-${noTitulo[1]}`;
  return (versao && versao.respondidoEm ? versao.respondidoEm : tempo.hoje()).slice(0, 10);
}

/**
 * O nome de cada arte aprovada no Drive.
 */
function nomeDaArte(projeto, demanda, versao, extensao, { card = 0, total = 1 } = {}) {
  const sufixo = total > 1 ? `-${card + 1}` : '';
  if (projeto.tipo === 'social') return `${diaDoPost(dataDoPost(demanda, versao))}${sufixo}${extensao}`;
  return `${demanda.titulo} V${versao ? versao.numero : 1}${sufixo}${extensao}`;
}

/**
 * Sobem TODAS as artes da versão — o carrossel inteiro, não só o primeiro card.
 */
async function arquivarAprovada(base, projetoId, demandaId, { diretorioDados, raiz = RAIZ_PROJETO }) {
  if (!google.podeEscrever(diretorioDados)) return null;
  const projeto = projetos.buscar(base, projetoId);
  const { demanda } = projetos.buscarDemanda(base, projetoId, demandaId);
  const versao = aprovacao.versoes(demanda).find((v) => v.estado === 'aprovado') || aprovacao.ultimaVersao(demanda);
  if (!versao) return null;
  const artes = versao.imagens && versao.imagens.length ? versao.imagens : versao.imagem ? [versao.imagem] : [];

  try {
    const pastas = await pastasDe(base, projeto.clienteId, { diretorioDados, marcaId: projeto.marcaId });
    let destino;
    if (projeto.tipo === 'social') {
      const dia = dataDoPost(demanda, versao);
      const mes = await drive.pastaPara(diretorioDados, pastas, 'feed', { mes: dia.slice(0, 7) });
      destino = await drive.garantirPasta(diretorioDados, diaDoPost(dia), { paiId: mes.id });
    } else {
      const ondeVive = await drive.pastaPara(diretorioDados, pastas, AREA_DO_TIPO[projeto.tipo] || 'identidade', { dentro: projeto.nome });
      destino = await drive.garantirPasta(diretorioDados, PASTA_APROVADO, { paiId: ondeVive.id });
    }

    const arquivos = [];
    const mover = Boolean(versao.drive && versao.drive.id && artes.length <= 1);
    if (mover) {
      // Versão de quando a arte subia ao virar versão: muda de lugar em vez de subir de novo.
      const movido = await drive.mover(diretorioDados, versao.drive.id, { paraId: destino.id, deId: versao.drive.pastaId, nome: nomeDaArte(projeto, demanda, versao, path.extname(versao.imagem || '.png')) });
      arquivos.push({ id: movido.id, nome: movido.name, url: movido.webViewLink });
    } else {
      if (!artes.length) throw new Error('a versão aprovada não tem arte guardada');
      const locais = artes.map((a) => path.join(raiz, 'site', a));
      const faltando = locais.find((l) => !fs.existsSync(l));
      // Confere tudo ANTES de subir: carrossel pela metade no Drive é pior que nenhum.
      if (faltando) throw new Error(`a arte não está neste computador: ${faltando}`);
      const jaLa = new Map((await drive.listar(diretorioDados, destino.id)).map((f) => [f.name, f]));
      for (const [i, local] of locais.entries()) {
        const nome = drive.nomeLimpo(nomeDaArte(projeto, demanda, versao, path.extname(local), { card: i, total: locais.length }));
        const existente = jaLa.get(nome);
        const f = existente || (await drive.enviarArquivo(diretorioDados, local, { pastaId: destino.id, nome }));
        arquivos.push({ id: f.id, nome: f.name, url: f.webViewLink });
      }
    }

    // Uma arte: o link é o do arquivo. Carrossel: o da pasta, que mostra os cards juntos.
    const url = arquivos.length === 1 ? arquivos[0].url : destino.url;
    versao.drive = { id: arquivos.length === 1 ? arquivos[0].id : null, url, pastaId: destino.id, pastaUrl: destino.url, arquivos, em: tempo.agora() };
    return { nome: arquivos.length === 1 ? arquivos[0].nome : `${arquivos.length} artes`, url, pastaUrl: destino.url, arquivos: arquivos.length, movido: mover, mensagem: mensagemDoDrive(base, projetoId, demandaId) };
  } catch (erro) {
    // O Drive falhar não pode desfazer uma aprovação que já chegou — mas precisa aparecer.
    versao.driveErro = { texto: erro.message, em: tempo.agora() };
    return { erro: erro.message };
  }
}

function mensagemDoDrive(base, projetoId, demandaId) {
  const projeto = projetos.buscar(base, projetoId);
  const { demanda } = projetos.buscarDemanda(base, projetoId, demandaId);
  const versao = aprovacao.versoes(demanda).find((v) => v.estado === 'aprovado');
  if (!versao || !versao.drive || !versao.drive.url) return null;
  const cliente = (base.clientes || []).find((c) => c.id === projeto.clienteId);
  const marca = cliente && projeto.marcaId ? (cliente.marcas || []).find((m) => m.id === projeto.marcaId) : null;
  const quem = [cliente && cliente.nome, marca && marca.nome].filter(Boolean).join(' · ') || projeto.nome;
  const quantas = (versao.drive.arquivos || []).length;
  const oQue = projeto.tipo === 'social'
    ? `${quantas > 1 ? `Carrossel (${quantas} cards)` : 'Post'} de ${tempo.curtaComAno(dataDoPost(demanda, versao))}`
    : `${demanda.titulo} V${versao.numero}`;
  const texto = `✅ Aprovado — ${quem}\n${oQue}: ${demanda.titulo}\n\n${quantas > 1 ? 'Pasta' : 'Arquivo'} no Drive:\n${versao.drive.url}`;
  return { texto, whatsapp: `https://wa.me/?text=${encodeURIComponent(texto)}` };
}

async function sincronizarAprovacoes(base, { nuvem, diretorioDados = null, raiz = RAIZ_PROJETO }) {
  await nuvem.exigirContaPessoal();
  const alvo = aprovacao.garantir(base).filter((e) => e.publicacao && !e.publicacao.retiradaEm && !e.respondidoEm);
  const respondidos = [];
  for (const envio of alvo) {
    const r = await nuvem.lerAprovacao(envio.publicacao.slug);
    if (!r || !r.respostas) continue;
    const { aplicadas } = aprovacao.registrarResposta(base, envio.id, r.respostas, { em: tempo.agora() });
    if (!aplicadas.length) continue;
    if (diretorioDados) {
      for (const a of aplicadas.filter((x) => x.estado === 'aprovado')) {
        a.drive = await arquivarAprovada(base, envio.projetoId, a.demandaId, { diretorioDados, raiz });
      }
    }
    respondidos.push({ envio, aplicadas });
  }
  return { conferidos: alvo.length, respondidos };
}

async function arquivarAprovadaDeNovo(base, projetoId, demandaId, { diretorioDados, raiz = RAIZ_PROJETO }) {
  google.exigirEscrita(diretorioDados);
  const { demanda } = projetos.buscarDemanda(base, projetoId, demandaId);
  if (!aprovacao.versoes(demanda).some((v) => v.estado === 'aprovado')) throw new Error(`"${demanda.titulo}" ainda não foi aprovada pelo cliente`);
  const r = await arquivarAprovada(base, projetoId, demandaId, { diretorioDados, raiz });
  if (r && r.erro) throw new Error(`não consegui pôr "${demanda.titulo}" no Drive: ${r.erro}`);
  const versao = aprovacao.versoes(demanda).find((v) => v.estado === 'aprovado');
  if (versao) delete versao.driveErro;
  return r;
}

async function criarPastasDoCliente(base, clienteId, { diretorioDados, marcaId = null }) {
  const cliente = clientes.buscar(base, clienteId);
  const marca = marcaId ? (cliente.marcas || []).find((m) => m.id === marcaId) : clientes.marcaPrincipal(cliente);

  const raiz = await drive.garantirRaiz(base, diretorioDados);
  const pastas = await drive.criarDoCliente(diretorioDados, {
    pessoa: cliente.nome,
    marca: marca ? marca.nome : null,
    raizId: raiz.id,
  });

  const guardar = { ...pastas, em: tempo.agora() };
  if (marca) marca.drive = guardar;
  else cliente.drive = guardar;
  return { cliente, marca, pastas, raiz };
}

/** As pastas daquele cliente/marca, criando se ainda não existirem. */
async function pastasDe(base, clienteId, { diretorioDados, marcaId = null }) {
  const cliente = clientes.buscar(base, clienteId);
  const marca = marcaId ? (cliente.marcas || []).find((m) => m.id === marcaId) : clientes.marcaPrincipal(cliente);
  const guardado = marca ? marca.drive : cliente.drive;
  if (guardado && guardado.pastaId) return guardado;
  return (await criarPastasDoCliente(base, clienteId, { diretorioDados, marcaId })).pastas;
}

/**
 * A pasta de um projeto: dentro de "Identidade Visual" quando é marca, dentro de "Site"
 * quando é site, e no apoio quando é outra coisa.
 */
const AREA_DO_TIPO = { identidade: 'identidade', site: 'site', material: 'identidade', outro: 'identidade' };

async function criarPastaDoProjeto(base, projetoId, { diretorioDados }) {
  const projeto = projetos.buscar(base, projetoId);
  const pastas = await pastasDe(base, projeto.clienteId, { diretorioDados, marcaId: projeto.marcaId });

  if (projeto.tipo === 'social' || projeto.tipo === 'thumbnail') {
    const onde = projeto.tipo === 'social' ? 'feed' : 'thumbnails';
    const pasta = await drive.pastaPara(diretorioDados, pastas, onde, { mes: tempo.mesAtual() });
    projeto.drive = { ...pasta, tipo: onde, criadoEm: tempo.agora() };
  } else {
    const pasta = await drive.pastaPara(diretorioDados, pastas, AREA_DO_TIPO[projeto.tipo] || 'identidade', { dentro: projeto.nome });
    projeto.drive = { ...pasta, tipo: projeto.tipo, criadoEm: tempo.agora() };
  }
  projeto.historico.push({ texto: 'pasta ligada no Drive', em: tempo.agora() });
  return { projeto, pastas, pasta: projeto.drive };
}

/**
 * Sobe um arquivo para o lugar certo do cliente.
 */
async function subirParaODrive(base, clienteId, caminho, { diretorioDados, onde = 'identidade', marcaId = null, mes = null, dentro = null, nome = null }) {
  const pastas = await pastasDe(base, clienteId, { diretorioDados, marcaId });
  const usaMes = ['feed', 'patrocinado'].includes(onde);
  const pasta = await drive.pastaPara(diretorioDados, pastas, onde, {
    mes: usaMes ? mes || tempo.mesAtual() : null,
    dentro,
  });
  const enviado = await drive.enviarArquivo(diretorioDados, caminho, { pastaId: pasta.id, nome });
  return { enviado, pasta, onde };
}

/** A subpasta onde o material final é depositado, dentro da pasta do projeto. */
const PASTA_ENTREGA = 'Entrega Final';

function avisosDeFinalizar(base, projeto, { hoje = tempo.hoje() } = {}) {
  const avisos = [];
  const andou = projetos.andamento(projeto, { hoje });
  if (andou.total && andou.prontas < andou.total) avisos.push(`${andou.total - andou.prontas} de ${andou.total} demandas ainda não estão prontas`);
  if (andou.comCliente) avisos.push(`${andou.comCliente} ${andou.comCliente === 1 ? 'peça está' : 'peças estão'} esperando resposta do cliente`);

  const p = projeto.propostaNumero ? propostas.garantir(base).find((x) => x.numero === projeto.propostaNumero) : null;
  if (p) {
    const r = propostas.recebido(p);
    if (!r.quitado && r.restante > 0) avisos.push(`faltam ${propostas.real(r.restante)} a receber desta proposta`);
  }
  return avisos;
}

/**
 * Funciona sem o Google: sem conta conectada, encerra e registra do mesmo jeito — o que não
 * pode acontecer é a entrega travar porque um token expirou.
 */
async function finalizarProjeto(base, projetoId, { diretorioDados, marca, arquivos = [], hoje = tempo.hoje(), em = tempo.agora() }) {
  const projeto = projetos.buscar(base, projetoId);
  if (projeto.status === 'concluido') throw new Error(`${projeto.nome} já foi finalizado em ${projeto.concluidoEm}`);
  const avisos = avisosDeFinalizar(base, projeto, { hoje });

  // 1. O material final, na pasta de entrega — se o Drive estiver ligado.
  let entrega = null;
  const subidos = [];
  if (google.podeEscrever(diretorioDados)) {
    const pastas = await pastasDe(base, projeto.clienteId, { diretorioDados, marcaId: projeto.marcaId });
    // Onde o trabalho vive: social media é o mês em Criativos; o resto é a pasta do projeto
    // dentro de Identidade Visual (ou de Site). A entrega fica uma pasta abaixo, sempre.
    const ondeVive = projeto.tipo === 'social'
      ? await drive.pastaPara(diretorioDados, pastas, 'feed', { mes: tempo.mesAtual() })
      : await drive.pastaPara(diretorioDados, pastas, AREA_DO_TIPO[projeto.tipo] || 'identidade', { dentro: projeto.nome });
    const final = await drive.garantirPasta(diretorioDados, PASTA_ENTREGA, { paiId: ondeVive.id });
    entrega = { id: final.id, url: final.url };
    for (const caminho of arquivos) {
      const enviado = await drive.enviarArquivo(diretorioDados, caminho, { pastaId: entrega.id });
      subidos.push({ nome: enviado.name, url: enviado.webViewLink });
    }
  }

  // 2. O projeto encerra, e a entrega fica registrada.
  projetos.editar(base, projeto.id, { status: 'concluido' }, { em });
  projeto.entrega = { em, pastaUrl: entrega ? entrega.url : (projeto.drive && projeto.drive.url) || null, arquivos: subidos, avisos };

  // 3. O cliente sai de "Projeto" e entra em pós-venda; a régua de depoimento, oportunidade e
  //    reativação começa a contar a partir de HOJE — é a entrega que marca o relógio, não o
  //    pagamento (item 3 do plano).
  const cliente = clientes.buscar(base, projeto.clienteId);
  if (['cliente', 'projeto'].includes(cliente.etapa)) clientes.mover(base, cliente.id, 'pos-venda', { em });
  const toques = agenda.agendar(base, {
    clienteId: projeto.clienteId,
    propostaNumero: projeto.propostaNumero,
    tipos: agenda.CADENCIA_POS_VENDA,
    desde: hoje,
    motivo: `${projeto.nome} entregue`,
  });

  // 4. A mensagem de entrega, pronta para mandar.
  const p = projeto.propostaNumero ? propostas.garantir(base).find((x) => x.numero === projeto.propostaNumero) : null;
  const mensagem = p && marca ? followup.paraProposta(base, { ...p, pastaUrl: projeto.entrega.pastaUrl }, { marca, hoje, tipo: 'entrega' }) : null;

  return { projeto, entrega: projeto.entrega, subidos, toques, mensagem, avisos };
}

/**
 * O PDF é o passo seguinte e mora na janela: só o Electron imprime a página do jeito que ela
 * é, e a CLI não tem janela.
 */
function gerarApresentacao(base, id, { dir, marca, raiz = RAIZ_PROJETO, ano = Number(tempo.hoje().slice(0, 4)) }) {
  const a = apresentacao.buscar(base, id);
  const dados = apresentacao.paraPagina(base, id);
  fs.mkdirSync(dir, { recursive: true });
  const nome = String(a.titulo || 'apresentacao')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\w]+/g, '-');
  const destino = path.join(dir, `Apresentacao-${nome}.html`);
  // O caminho das artes vira absoluto: o arquivo é aberto do disco, não servido pelo site.
  const html = paginaApresentacao.html(dados, { marca, raiz: `${path.join(raiz, 'site')}/`, ano });
  fs.writeFileSync(destino, html, { mode: 0o600 });
  return { destino, dados, estado: apresentacao.estado(base, id) };
}

/**
 * Devolve o caminho do HTML; quem imprime em PDF é a tela, que tem um navegador. A CLI abre o
 * mesmo arquivo no navegador — o documento é o mesmo nos dois lugares.
 */
function gerarDocumento(base, tipo, projetoId, { dir, marca, hoje = tempo.hoje(), ...opcoes } = {}) {
  const doc = documentos.montar(base, tipo, projetoId, { ...opcoes, hoje });
  fs.mkdirSync(dir, { recursive: true });
  const destino = path.join(dir, `${documentos.nomeDoArquivo(doc, { hoje })}.html`);
  fs.writeFileSync(destino, paginaDocumento.html(doc, { marca, hoje: tempo.curtaComAno(hoje) }), { mode: 0o600 });
  return { doc, destino };
}

/**
 * Guarda no projeto o documento que foi gerado — com o link do Drive, quando subiu.
 */
function registrarDocumento(base, projetoId, { tipo, titulo, arquivo, drive = null, em = tempo.agora() }) {
  const projeto = projetos.buscar(base, projetoId);
  if (!Array.isArray(projeto.documentos)) projeto.documentos = [];
  const doc = { tipo, titulo, arquivo, drive, em };
  projeto.documentos.push(doc);
  projeto.historico.push({ texto: `${titulo} gerado${drive ? ' e enviado ao Drive' : ''}`, em });
  return doc;
}

/**
 * O que está nas pastas do cliente no Drive.
 *
 * Só leitura, e sob demanda: o app não guarda cópia nem sincroniza nada. É uma janela para a
 * pasta — serve para responder "cadê o contrato?" sem sair do app, que é a pergunta que volta
 * seis meses depois.
 */
function apagarDocumento(base, projetoId, alvo, { em = tempo.agora() } = {}) {
  const projeto = projetos.buscar(base, projetoId);
  const lista = Array.isArray(projeto.documentos) ? projeto.documentos : [];
  // Pela posição (é como a CLI fala) ou pelo arquivo (é o que a tela tem na mão).
  const doc = typeof alvo === 'number' ? lista[alvo] : lista.find((x) => x.arquivo === alvo);
  if (!doc) throw new Error(`este projeto não tem o documento "${alvo}"`);
  projeto.documentos = lista.filter((x) => x !== doc);
  projeto.historico.push({ texto: `${doc.titulo} saiu da lista de documentos (o arquivo continua na pasta)`, em });
  return doc;
}

async function arquivosDoCliente(base, clienteId, { diretorioDados, marcaId = null, onde = ['documentos', 'contrato', 'site', 'identidade'] } = {}) {
  const pastas = await pastasDe(base, clienteId, { diretorioDados, marcaId });
  const saida = [];
  for (const tipo of onde) {
    try {
      const pasta = await drive.pastaPara(diretorioDados, pastas, tipo, {});
      const arquivos = await drive.listar(diretorioDados, pasta.id);
      saida.push({
        tipo,
        nome: drive.CAMINHOS[tipo].join(' / '),
        url: drive.linkDaPasta(pasta.id),
        arquivos: arquivos.map((a) => ({ id: a.id, nome: a.name, pasta: a.mimeType === drive.PASTA, link: a.webViewLink, em: a.modifiedTime })),
      });
    } catch (erro) {
      // Pasta que ainda não existe não é erro: é pasta que ainda não existe.
      saida.push({ tipo, nome: drive.CAMINHOS[tipo].join(' / '), url: null, arquivos: [], erro: erro.message });
    }
  }
  return saida;
}

/** Traz do KV as respostas dos briefings que ainda não voltaram. */
async function sincronizarBriefings(base, { nuvem }) {
  await nuvem.exigirContaPessoal();
  const alvo = briefing.garantir(base).filter((b) => b.publicacao && !b.publicacao.retiradaEm && !b.respondidoEm);
  const respondidos = [];
  const referenciasDoBriefing = [];
  for (const b of alvo) {
    const r = await nuvem.lerRespostas(b.publicacao.slug);
    if (!r || !r.respostas) continue;
    briefing.registrarRespostas(base, b.id, r.respostas, { em: r.em });
    respondidos.push(b);
    referenciasDoBriefing.push(...referencias.dosBriefings(base, [b], { em: r.em }));
    agenda.cancelar(base, { referencia: chaveDaRegua(b).referencia, tipos: agenda.CADENCIA_BRIEFING, motivo: 'briefing respondido' });
    agenda.agendar(base, {
      clienteId: b.clienteId,
      ...chaveDaRegua(b),
      tipos: ['briefing-recebido'],
      desde: tempo.hoje(),
      motivo: `briefing de ${b.propostaNumero || b.servicoNome} respondido`,
    });
  }
  return { conferidos: alvo.length, respondidos, referencias: referenciasDoBriefing };
}

module.exports = { arquivarAprovadaDeNovo, mensagemDoDrive, COPIA_ANTES_DA_8_1, COPIA_ANTES_DA_10_2, COPIA_ANTES_DA_REGUA, mandarBriefing, registrarVenda, novoSiteNoPortfolio, usarPrintDoSite, gerarDocumento, registrarDocumento, apagarDocumento, arquivosDoCliente, gerarApresentacao, arquivarAprovada, PASTA_APROVADO, finalizarProjeto, avisosDeFinalizar, PASTA_ENTREGA, criarPastasDoCliente, pastasDe, criarPastaDoProjeto, subirParaODrive, publicarAprovacao, sincronizarAprovacoes, abrirBase, atualizarAReceber, registrarPagamento, cobrarSaldo, publicarBriefing, sincronizarBriefings, publicarSite, criarProposta, impedimentosDePublicar, publicar, retirar, renovar, sincronizar, confirmar, recusar, gerarContrato };
