'use strict';

const { EU } = require('./marca');
const tempo = require('./tempo');
const { numeroBR } = require('./numero');
const propostas = require('./propostas');
const designers = require('./designers');
const briefing = require('./briefing');

/**
 * Até aqui o app sabia vender e cobrar, mas não sabia o que estava em cima da mesa. "Em
 * produção" era uma etiqueta sem nada dentro: não dizia se faltava o manual ou só a
 * apresentação, nem o que estava atrasado.
 */

const ETAPAS = ['a-fazer', 'fazendo', 'revisao', 'com-cliente', 'ajustes', 'pronto'];
const ROTULOS = {
  'a-fazer': 'A fazer',
  fazendo: 'Fazendo',
  revisao: 'Revisão interna',
  'com-cliente': 'Com o cliente',
  ajustes: 'Ajustes pedidos',
  pronto: 'Pronto',
};

const PRIORIDADES = ['normal', 'alta', 'urgente'];

/**
 * Não é enfeite de cadastro: o formato decide o tamanho do arquivo, o tempo de produção e
 * onde a peça vai parar no feed. Saber que o mês tem "8 estáticos e 2 carrosséis" é diferente
 * de saber que tem "10 peças".
 */
const FORMATOS = {
  estatico: 'Estático',
  carrossel: 'Carrossel',
  'capa-reels': 'Capa de Reels',
  storys: 'Storys',
};
const STATUS = { aberto: 'Aberto', pausado: 'Pausado', concluido: 'Concluído' };

/**
 * O roteiro de demandas de cada tipo de projeto.
 */
const ROTEIROS = {
  identidade: {
    rotulo: 'Identidade visual',
    demandas: ['Logo principal', 'Logo secundária', 'Símbolo e variações', 'Paleta de cores', 'Tipografia', 'Aplicações', 'Manual da marca', 'Apresentação da marca'],
  },
  social: { rotulo: 'Social media', demandas: [] },
  site: { rotulo: 'Site', demandas: ['Arquitetura das páginas', 'Layout da home', 'Layouts internos', 'Versão celular', 'Textos', 'Publicação'] },
  material: { rotulo: 'Material gráfico', demandas: ['Layout', 'Revisão do texto', 'Arquivo fechado para gráfica'] },
  thumbnail: { rotulo: 'Thumbnail', demandas: [] },
  outro: { rotulo: 'Outro', demandas: [] },
};

function garantir(base) {
  if (!Array.isArray(base.projetos)) base.projetos = [];
  for (const p of base.projetos) {
    for (const d of p.demandas || []) {
      if (Array.isArray(d.formatos)) continue;
      d.formatos = d.formato && FORMATOS[d.formato] ? [d.formato] : [];
      delete d.formato;
    }
  }
  return base.projetos;
}

function buscar(base, id) {
  const p = garantir(base).find((x) => x.id === id);
  if (!p) throw new Error(`projeto "${id}" não encontrado — veja com: projeto lista`);
  return p;
}

function buscarDemanda(base, projetoId, demandaId) {
  const projeto = buscar(base, projetoId);
  const d = projeto.demandas.find((x) => x.id === demandaId);
  if (!d) throw new Error(`demanda "${demandaId}" não é do projeto ${projeto.nome}`);
  return { projeto, demanda: d };
}

function proximoId(base) {
  const nums = garantir(base).map((p) => Number(String(p.id).replace(/^pj/, ''))).filter(Number.isFinite);
  return `pj${nums.length ? Math.max(...nums) + 1 : 1}`;
}

function proximoIdDemanda(projeto) {
  const nums = projeto.demandas.map((d) => Number(String(d.id).replace(/^d/, ''))).filter(Number.isFinite);
  return `d${nums.length ? Math.max(...nums) + 1 : 1}`;
}

const texto = (t) => String(t ?? '').trim();

function novaDemanda(projeto, { titulo, descricao = '', textoArte = '', responsavel = '', prioridade = 'normal', prazo = null, formato = null, formatos = null, em = tempo.agora() }) {
  const t = texto(titulo);
  if (!t) throw new Error('a demanda precisa de um título');
  if (!PRIORIDADES.includes(prioridade)) throw new Error(`prioridade inválida: "${prioridade}" (use ${PRIORIDADES.join(', ')})`);
  const formatosLimpos = [].concat(formatos ?? formato ?? []).filter(Boolean);
  for (const f of formatosLimpos) {
    if (!FORMATOS[f]) throw new Error(`formato inválido: "${f}" (use ${Object.keys(FORMATOS).join(', ')})`);
  }
  return {
    id: proximoIdDemanda(projeto),
    titulo: t,
    descricao: texto(descricao),
    textoArte: texto(textoArte),
    designerId: null,
    custo: null,
    responsavel: texto(responsavel),
    prioridade,
    prazo: prazo ? tempo.exigirData(prazo) : null,
    // Só tem sentido em social media; nos outros projetos fica vazio e ninguém vê.
    formatos: [...new Set(formatosLimpos)],
    etapa: 'a-fazer',
    arquivos: [],
    comentarios: [],
    historico: [{ texto: 'criada', em }],
    criadoEm: em,
    prontoEm: null,
  };
}

const garantirClientes = (base) => (Array.isArray(base.clientes) ? base.clientes : []);

function criar(base, { clienteId, marcaId = null, nome, tipo = 'outro', propostaNumero = null, contratoId = null, prazo = null, observacao = '', pessoal = null, comRoteiro = true, em = tempo.agora() }) {
  if (!clienteId) throw new Error('projeto precisa de cliente');
  if (!ROTEIROS[tipo]) throw new Error(`tipo inválido: "${tipo}" (use ${Object.keys(ROTEIROS).join(', ')})`);
  const n = texto(nome);
  if (!n) throw new Error('o projeto precisa de um nome');

  const projeto = {
    id: proximoId(base),
    clienteId,
    marcaId,
    propostaNumero,
    contratoId,
    nome: n,
    tipo,
    status: 'aberto',
    prazo: prazo ? tempo.exigirData(prazo) : null,
    observacao: texto(observacao),
    pessoal: pessoal === null ? Boolean((garantirClientes(base).find((c) => c.id === clienteId) || {}).pessoal) : Boolean(pessoal),
    demandas: [],
    historico: [{ texto: 'projeto aberto', em }],
    criadoEm: em,
    concluidoEm: null,
  };
  garantir(base).push(projeto);
  if (comRoteiro) for (const titulo of ROTEIROS[tipo].demandas) projeto.demandas.push(novaDemanda(projeto, { titulo, em }));
  ligarBriefingsDaVenda(base, projeto);
  return projeto;
}

function ligarBriefingsDaVenda(base, projeto) {
  if (!projeto.propostaNumero) return [];
  return briefing.vinculosPendentes(base).filter((x) => x.projeto === projeto).map(({ b }) => {
    return briefing.vincular(b, projeto.id);
  });
}

/** Categoria da tabela de serviços → tipo de projeto. */
const POR_CATEGORIA = {
  'identidade visual': 'identidade',
  'social media': 'social',
  'gestão de redes': 'social',
  'criação de site': 'site',
  'material gráfico': 'material',
  thumbnail: 'thumbnail',
};

/**
 * De qual tipo é a venda.
 */
function tipoDaProposta(base, p) {
  const servicos = Array.isArray(base.servicos) ? base.servicos : [];
  const escolhida = p.escolha ? p.opcoes.find((o) => o.nome === p.escolha.opcao) : null;
  const ids = (escolhida ? [escolhida] : p.opcoes).flatMap((o) => o.servicoIds || []);
  for (const id of ids) {
    const sv = servicos.find((x) => x.id === id);
    const tipo = sv && POR_CATEGORIA[String(sv.categoria || '').toLowerCase()];
    if (tipo) return tipo;
  }

  const texto = [(p.escolha && p.escolha.opcao) || '', ...p.opcoes.map((o) => o.nome), ...p.opcoes.flatMap((o) => (o.blocos || []).map((b) => b.titulo))].join(' ').toLowerCase();
  if (/logo|identidade|marca|branding/.test(texto)) return 'identidade';
  if (/social|redes|post/.test(texto)) return 'social';
  if (/site|landing|p[áa]gina/.test(texto)) return 'site';
  if (/card[áa]pio|panfleto|cart[ãa]o|gr[áa]fic/.test(texto)) return 'material';
  if (/thumb/.test(texto)) return 'thumbnail';
  return 'outro';
}

/**
 * O projeto de uma proposta fechada.
 */
function daProposta(base, numero, { tipo = null, prazo = null, em = tempo.agora() } = {}) {
  const p = propostas.buscar(base, numero);
  if (p.status !== 'aprovada') throw new Error(`a proposta ${p.numero} ainda não foi fechada`);
  const jaTem = garantir(base).find((x) => x.propostaNumero === p.numero && x.status !== 'concluido');
  if (jaTem) return jaTem;

  const marca = p.marcaId ? p.marcaId : null;
  const nomeMarca = p.cliente.empresa || p.cliente.nome;
  const escolhido = tipo || tipoDaProposta(base, p);
  const projeto = criar(base, {
    clienteId: p.clienteId,
    marcaId: marca,
    propostaNumero: p.numero,
    nome: `${ROTEIROS[escolhido].rotulo} — ${nomeMarca}`,
    tipo: escolhido,
    prazo,
    em,
  });
  require('./referencias').doBriefing(base, projeto.id, { em });
  return projeto;
}

function adicionar(base, id, dados) {
  const projeto = buscar(base, id);
  const d = novaDemanda(projeto, dados);
  projeto.demandas.push(d);
  return d;
}

function ligarProposta(base, projetoId, numero, { em = tempo.agora() } = {}) {
  const projeto = buscar(base, projetoId);
  const outro = garantir(base).find((x) => x.propostaNumero === numero && x !== projeto);
  if (outro) throw new Error(`a proposta ${numero} já está ligada ao projeto "${outro.nome}" (${outro.id})`);
  if (projeto.propostaNumero && projeto.propostaNumero !== numero) {
    throw new Error(`"${projeto.nome}" já está ligado à proposta ${projeto.propostaNumero}`);
  }
  projeto.propostaNumero = numero;
  projeto.historico.push({ texto: `ligado à venda ${numero}`, em });
  ligarBriefingsDaVenda(base, projeto);
  require('./referencias').doBriefing(base, projeto.id, { em });
  return projeto;
}

/**
 * Apaga um projeto inteiro.
 *
 * Só o que não tem trabalho registrado: com arte enviada, comentário do cliente ou peça pronta,
 * apagar é perder histórico — para esses existe concluir ou pausar.
 */
function apagar(base, projetoId, { mesmoAssim = false } = {}) {
  const projeto = buscar(base, projetoId);
  const comTrabalho = projeto.demandas.some(
    (d) => d.etapa === 'pronto' || (d.versoes || []).length || (d.comentarios || []).length || (d.arquivos || []).length,
  );
  if (comTrabalho && !mesmoAssim) throw new Error(`"${projeto.nome}" tem trabalho registrado (arte, comentário ou peça pronta) — conclua ou pause em vez de apagar, ou apague mesmo assim`);
  briefing.soltarDoProjetoApagado(base, projeto.id);
  base.projetos = garantir(base).filter((x) => x !== projeto);
  return projeto;
}

function mover(base, projetoId, demandaId, etapa, { em = tempo.agora(), nota = '' } = {}) {
  const { projeto, demanda } = buscarDemanda(base, projetoId, demandaId);
  if (!ETAPAS.includes(etapa)) throw new Error(`etapa inválida: "${etapa}" (use ${ETAPAS.join(', ')})`);
  if (demanda.etapa === etapa) return demanda;
  demanda.historico.push({ texto: `${ROTULOS[demanda.etapa]} → ${ROTULOS[etapa]}${texto(nota) ? ` · ${texto(nota)}` : ''}`, em });
  demanda.etapa = etapa;
  demanda.prontoEm = etapa === 'pronto' ? em.slice(0, 10) : null;
  if (projeto.demandas.every((x) => x.etapa === 'pronto')) projeto.historico.push({ texto: 'todas as demandas prontas', em });
  return demanda;
}

function editarDemanda(base, projetoId, demandaId, campos, { em = tempo.agora(), nota = '' } = {}) {
  const { demanda } = buscarDemanda(base, projetoId, demandaId);
  if (campos.titulo !== undefined) {
    if (!texto(campos.titulo)) throw new Error('a demanda precisa de um título');
    demanda.titulo = texto(campos.titulo);
  }
  for (const k of ['descricao', 'textoArte', 'responsavel']) if (campos[k] !== undefined) demanda[k] = texto(campos[k]);
  if (campos.prioridade !== undefined) {
    if (!PRIORIDADES.includes(campos.prioridade)) throw new Error(`prioridade inválida: "${campos.prioridade}"`);
    demanda.prioridade = campos.prioridade;
  }
  if (campos.prazo !== undefined) demanda.prazo = campos.prazo ? tempo.exigirData(campos.prazo) : null;
  if (campos.formatos !== undefined || campos.formato !== undefined) {
    const lista = [].concat(campos.formatos ?? campos.formato ?? []).filter(Boolean);
    for (const f of lista) if (!FORMATOS[f]) throw new Error(`formato inválido: "${f}"`);
    demanda.formatos = [...new Set(lista)];
  }
  demanda.historico.push({ texto: texto(nota) ? `editada · ${texto(nota)}` : 'editada', em });
  return demanda;
}

/**
 *   noAr     envios de aprovação NO AR que levam esta peça: o cliente tem o link na mão
 *   envios   envios fora do ar (rascunho ou retirados) que a citam
 *   trabalho o que se perde junto: artes, comentários, arquivos, peça pronta
 */
function oQueSeguraADemanda(base, projeto, demanda) {
  const citam = (Array.isArray(base.aprovacoes) ? base.aprovacoes : [])
    .filter((e) => e.projetoId === projeto.id && (e.pecas || []).some((p) => p.demandaId === demanda.id));
  const noAr = citam.filter((e) => e.publicacao && !e.publicacao.retiradaEm);
  const trabalho = [];
  const n = (lista, um, varios) => { const q = (lista || []).length; if (q) trabalho.push(`${q} ${q === 1 ? um : varios}`); };
  n(demanda.versoes, 'versão de arte', 'versões de arte');
  n(demanda.comentarios, 'comentário', 'comentários');
  n(demanda.arquivos, 'arquivo', 'arquivos');
  if (demanda.etapa === 'pronto') trabalho.push('peça pronta');
  else if (demanda.etapa !== 'a-fazer') trabalho.push(`etapa "${ROTULOS[demanda.etapa] || demanda.etapa}"`);
  if (demanda.designerId || texto(demanda.responsavel)) trabalho.push('designer atribuído');
  if (demanda.custo !== null && demanda.custo !== undefined) trabalho.push('custo registrado');
  if (texto(demanda.descricao)) trabalho.push('descrição');
  if (demanda.prazo) trabalho.push('prazo');
  if ((demanda.formatos || []).length) trabalho.push('formato');
  return { noAr, envios: citam.filter((e) => !noAr.includes(e)), trabalho };
}

/**
 * Apaga UMA demanda.
 */
function apagarDemanda(base, projetoId, demandaId, { conferir = false, mesmoAssim = false, em = tempo.agora() } = {}) {
  const { projeto, demanda } = buscarDemanda(base, projetoId, demandaId);
  if (conferir) {
    const s = oQueSeguraADemanda(base, projeto, demanda);
    if (s.noAr.length) throw new Error(`"${demanda.titulo}" está num envio de aprovação no ar (${s.noAr.map((e) => e.id).join(', ')}) — retire do ar antes de apagar (aprovacao lista)`);
    if (s.trabalho.length && !mesmoAssim) throw new Error(`"${demanda.titulo}" tem ${s.trabalho.join(', ')} — isso some junto; para apagar assim mesmo: --mesmo-assim`);
    for (const e of s.envios) e.pecas = e.pecas.filter((p) => p.demandaId !== demanda.id);
    projeto.historico.push({ texto: `demanda "${demanda.titulo}" apagada`, em });
  }
  projeto.demandas = projeto.demandas.filter((x) => x !== demanda);
  return demanda;
}

function comentar(base, projetoId, demandaId, comentario, { em = tempo.agora(), quem = EU } = {}) {
  const { demanda } = buscarDemanda(base, projetoId, demandaId);
  if (!texto(comentario)) throw new Error('o comentário está vazio');
  const c = { texto: texto(comentario), quem: texto(quem) || EU, em };
  demanda.comentarios.push(c);
  return c;
}

/**
 * Um arquivo da demanda: caminho no Drive, link ou nome do arquivo entregue.
 */
function anexar(base, projetoId, demandaId, { nome, link = '', em = tempo.agora() }) {
  const { demanda } = buscarDemanda(base, projetoId, demandaId);
  if (!texto(nome) && !texto(link)) throw new Error('o arquivo precisa de um nome ou de um link');
  const a = { nome: texto(nome) || texto(link), link: texto(link), em };
  demanda.arquivos.push(a);
  return a;
}

/**
 * Nome, observação, prazo e status já se mexiam aqui. O que faltava é justamente o que dói
 * quando nasce errado e não tem conserto: o TIPO (a proposta personalizada que virou projeto
 * "Outro") e o DONO — cliente e marca trocados no cadastro seguem o trabalho inteiro, e a
 * única saída era apagar e refazer, perdendo o histórico.
 *
 * Trocar de cliente deixando a marca antiga pendurada seria pior que o erro original: a marca
 * é do dono anterior, e o projeto passaria a apontar para uma marca que não é de ninguém. Ou
 * vem marca nova daquele cliente junto, ou a marca zera.
 *
 * `propostaNumero` NÃO se edita por aqui de propósito: quem liga venda a projeto é
 * `ligarProposta`, que recusa duas propostas no mesmo projeto e o mesmo número em dois
 * projetos. Mexer no campo direto contornaria as duas travas em silêncio.
 */
function editar(base, id, campos, { em = tempo.agora() } = {}) {
  const projeto = buscar(base, id);
  if (campos.nome !== undefined) {
    if (!texto(campos.nome)) throw new Error('o projeto precisa de um nome');
    projeto.nome = texto(campos.nome);
  }
  if (campos.tipo !== undefined) {
    if (!ROTEIROS[campos.tipo]) throw new Error(`tipo inválido: "${campos.tipo}" (use ${Object.keys(ROTEIROS).join(', ')})`);
    // Mudar o tipo não refaz o roteiro de demandas: as peças que já estão lá são o trabalho
    // real, e trocar a etiqueta não pode apagá-las nem duplicá-las.
    if (campos.tipo !== projeto.tipo) projeto.historico.push({ texto: `tipo: ${ROTEIROS[campos.tipo].rotulo}`, em });
    projeto.tipo = campos.tipo;
  }
  if (campos.clienteId !== undefined || campos.marcaId !== undefined) {
    const clientes = require('./clientes');
    const cliente = clientes.buscar(base, campos.clienteId === undefined ? projeto.clienteId : campos.clienteId);
    const trocouDeDono = cliente.id !== projeto.clienteId;
    // Cliente novo sem marca nova: a marca antiga não vai junto, ela é do dono anterior.
    const alvo = campos.marcaId !== undefined ? campos.marcaId : (trocouDeDono ? null : projeto.marcaId);
    const marca = alvo ? clientes.buscarMarca(base, cliente.id, alvo).m : null;
    if (trocouDeDono) projeto.historico.push({ texto: `cliente: ${cliente.nome}${marca ? ` · ${marca.nome}` : ''}`, em });
    else if ((marca ? marca.id : null) !== projeto.marcaId) projeto.historico.push({ texto: marca ? `marca: ${marca.nome}` : 'sem marca', em });
    projeto.clienteId = cliente.id;
    projeto.marcaId = marca ? marca.id : null;
  }
  if (campos.contratoId !== undefined) {
    // Contrato de outro cliente faria a mensalidade de um aparecer no trabalho do outro.
    // Depois da troca de dono acima, de propósito: quem muda os dois de uma vez é conferido
    // contra o cliente NOVO.
    const ct = campos.contratoId ? require('./contratos').buscar(base, campos.contratoId) : null;
    if (ct && ct.clienteId !== projeto.clienteId) throw new Error(`o contrato ${ct.id} é de outro cliente — troque o cliente do projeto antes, ou escolha outro contrato`);
    projeto.contratoId = ct ? ct.id : null;
  }
  // A etiqueta "sou eu". Herdada do cliente em `criar` e em `listar`: desligar num projeto de
  // cliente marcado como "sou eu" não tem efeito na lista, e é o certo — lá quem manda é o
  // cadastro do cliente.
  if (campos.pessoal !== undefined) projeto.pessoal = Boolean(campos.pessoal);
  if (campos.observacao !== undefined) projeto.observacao = texto(campos.observacao);
  if (campos.prazo !== undefined) projeto.prazo = campos.prazo ? tempo.exigirData(campos.prazo) : null;
  if (campos.status !== undefined) {
    if (!STATUS[campos.status]) throw new Error(`status inválido: "${campos.status}" (use ${Object.keys(STATUS).join(', ')})`);
    projeto.status = campos.status;
    projeto.concluidoEm = campos.status === 'concluido' ? em.slice(0, 10) : null;
    projeto.historico.push({ texto: STATUS[campos.status].toLowerCase(), em });
  }
  return projeto;
}

/** O andamento: quantas prontas, quantas com o cliente, e o que já passou do prazo. */
function andamento(projeto, { hoje = tempo.hoje() } = {}) {
  const total = projeto.demandas.length;
  const prontas = projeto.demandas.filter((d) => d.etapa === 'pronto').length;
  const comCliente = projeto.demandas.filter((d) => d.etapa === 'com-cliente').length;
  const atrasadas = projeto.demandas.filter((d) => d.etapa !== 'pronto' && d.prazo && d.prazo < hoje);
  return {
    total,
    prontas,
    comCliente,
    fazendo: projeto.demandas.filter((d) => d.etapa === 'fazendo').length,
    atrasadas: atrasadas.length,
    porcento: total ? Math.round((prontas / total) * 100) : 0,
    // O prazo do projeto vale por cima do das demandas: é o que o cliente ouviu.
    atrasado: Boolean(projeto.status === 'aberto' && projeto.prazo && projeto.prazo < hoje && prontas < total),
  };
}

/**
 * Atribuir NÃO move a demanda de etapa. Quem decide que o trabalho começou é quem trabalha —
 * e uma atribuição que arrasta o cartão sozinha faria o quadro mentir sobre o que está em
 * andamento.
 */
function atribuir(base, projetoId, demandaId, designerId, { custo = undefined, em = tempo.agora() } = {}) {
  const { demanda } = buscarDemanda(base, projetoId, demandaId);
  const designers = require('./designers');
  const antes = demanda.designerId;
  if (designerId) {
    const d = designers.buscar(base, designerId);
    demanda.designerId = d.id;
    demanda.responsavel = d.nome;
    demanda.custo = custo === undefined ? (demanda.custo === null ? d.valorPadrao : demanda.custo) : (custo === null || custo === '' ? null : numeroBR(custo));
    demanda.historico.push({ texto: `atribuída a ${d.nome}`, em });
  } else {
    demanda.designerId = null;
    demanda.responsavel = '';
    if (custo !== undefined) demanda.custo = custo === null || custo === '' ? null : numeroBR(custo);
    if (antes) demanda.historico.push({ texto: 'voltou para você', em });
  }
  return demanda;
}

/** Quanto se paga a terceiros por esta demanda. Separado de `atribuir` para mudar sem remexer. */
function definirCusto(base, projetoId, demandaId, custo, { em = tempo.agora() } = {}) {
  const { demanda } = buscarDemanda(base, projetoId, demandaId);
  demanda.custo = custo === null || custo === '' || custo === undefined ? null : numeroBR(custo);
  if (!Number.isFinite(demanda.custo) && demanda.custo !== null) throw new Error('custo inválido');
  demanda.historico.push({ texto: demanda.custo === null ? 'custo apagado' : `custo: ${demanda.custo}`, em });
  return demanda;
}

/**
 * A revisão interna, que o plano faz questão de tornar obrigatória:
 *
 *   DESIGNER → REVISÃO INTERNA → CLIENTE   (e nunca DESIGNER → CLIENTE)
 */
function aprovarInterno(base, projetoId, demandaId, { nota = '', em = tempo.agora() } = {}) {
  const { demanda } = buscarDemanda(base, projetoId, demandaId);
  if (demanda.etapa !== 'revisao') throw new Error(`"${demanda.titulo}" não está em revisão interna`);
  demanda.historico.push({ texto: 'aprovada na revisão interna', em });
  if (nota) demanda.comentarios.push({ texto: nota, quem: EU, em });
  return mover(base, projetoId, demandaId, 'com-cliente', { em });
}

/** Devolve ao designer com o motivo — o "solicitar alteração" interno. */
function devolver(base, projetoId, demandaId, { motivo, em = tempo.agora(), prazo = undefined } = {}) {
  const { demanda } = buscarDemanda(base, projetoId, demandaId);
  if (!texto(motivo)) throw new Error('diga o que precisa mudar — devolver sem motivo só gera outra ida e volta');
  demanda.comentarios.push({ texto: texto(motivo), quem: EU, em });
  demanda.historico.push({ texto: 'devolvida para ajuste', em });
  if (prazo !== undefined) demanda.prazo = prazo ? tempo.exigirData(prazo) : null;
  return mover(base, projetoId, demandaId, 'fazendo', { em });
}

/** Todas as demandas de todos os projetos, para o quadro geral e os filtros do plano. */
function demandas(base, { designerId = undefined, etapa = null, projetoId = null, prioridade = null, atrasadas = false, ate = null, hoje = tempo.hoje(), comStatus = 'aberto' } = {}) {
  const lista = [];
  for (const p of listar(base, { status: comStatus, hoje })) {
    for (const d of p.demandas) {
      if (etapa && d.etapa !== etapa) continue;
      if (projetoId && p.id !== projetoId) continue;
      if (prioridade && d.prioridade !== prioridade) continue;
      if (designerId === null && d.designerId) continue;
      if (designerId !== undefined && designerId !== null && d.designerId !== designerId) continue;
      const atrasada = Boolean(d.prazo && d.prazo < hoje && d.etapa !== 'pronto');
      if (atrasadas && !atrasada) continue;
      if (ate && (!d.prazo || d.prazo > ate)) continue;
      lista.push({ ...d, projetoId: p.id, projeto: p.nome, cliente: p.cliente, atrasada, quemFaz: designers.nomeDoResponsavel(d) });
    }
  }
  return lista.sort((a, b) => (a.prazo || '9999-99-99').localeCompare(b.prazo || '9999-99-99') || PRIORIDADES.indexOf(b.prioridade) - PRIORIDADES.indexOf(a.prioridade));
}

/**
 * "Minha operação": os números que o plano pede na abertura do app, todos clicáveis.
 *
 * Cada um vira um filtro de `demandas()` — o plano é explícito: "ao clicar em 3 demandas
 * atrasadas, abrir exatamente essas 3".
 */
function operacao(base, { hoje = tempo.hoje() } = {}) {
  const abertas = demandas(base, { hoje }).filter((d) => d.etapa !== 'pronto');
  return {
    projetosAtivos: listar(base, { status: 'aberto', hoje }).length,
    demandasAbertas: abertas.length,
    comigo: abertas.filter((d) => !d.designerId).length,
    comDesigners: abertas.filter((d) => d.designerId).length,
    emRevisao: abertas.filter((d) => d.etapa === 'revisao').length,
    atrasadas: abertas.filter((d) => d.atrasada).length,
    aguardandoCliente: abertas.filter((d) => d.etapa === 'com-cliente').length,
    paraHoje: abertas.filter((d) => d.prazo === hoje).length,
  };
}

/**
 * O dinheiro do projeto: o que foi vendido, o que sai para terceiros, o que sobra.
 *
 * O plano pede só a arquitetura ("não precisa virar um módulo financeiro agora"), e é o que
 * está aqui: a soma dos custos das demandas contra o valor da proposta. Nada disso atravessa
 * para o app de finanças — lá só chega previsão de ENTRADA, pela regra dos apps separados.
 */
function margem(base, projetoId) {
  const projeto = buscar(base, projetoId);
  const p = projeto.propostaNumero ? propostas.garantir(base).find((x) => x.numero === projeto.propostaNumero) : null;
  // Sem escolha registrada (fechou por fora, sem o cliente apertar o botão), vale a menor
  // opção com preço — a mesma regra que o funil usa para dizer quanto foi fechado. Sem isso a
  // margem de um projeto real aparecia negativa, como se tudo fosse custo.
  const menor = p ? p.opcoes.filter((o) => o.valor !== null && o.valor !== undefined).reduce((m, o) => (m === null || o.valor < m ? o.valor : m), null) : null;
  const vendido = p && p.escolha ? p.escolha.unico || 0 : menor || 0;
  const custo = projeto.demandas.reduce((s, d) => s + (d.custo || 0), 0);
  const delegadas = projeto.demandas.filter((d) => d.designerId).length;
  return {
    vendido,
    custo: Math.round(custo * 100) / 100,
    margem: Math.round((vendido - custo) * 100) / 100,
    porcento: vendido ? Math.round(((vendido - custo) / vendido) * 100) : null,
    delegadas,
  };
}

function listar(base, { clienteId = null, status = null, hoje = tempo.hoje() } = {}) {
  const clientes = Array.isArray(base.clientes) ? base.clientes : [];
  return garantir(base)
    .filter((p) => (clienteId === null || p.clienteId === clienteId) && (status === null || p.status === status))
    .map((p) => {
      const c = clientes.find((x) => x.id === p.clienteId);
      const marca = c && p.marcaId ? (c.marcas || []).find((m) => m.id === p.marcaId) : null;
      return {
        ...p,
        // A etiqueta acompanha o cliente: marcar "sou eu" depois vale para os projetos que já
        // existiam, sem precisar mexer em cada um.
        pessoal: Boolean(p.pessoal || (c && c.pessoal)),
        cliente: c ? [c.nome, marca ? marca.nome : c.empresa].filter(Boolean).join(' · ') : p.clienteId,
        marca: marca ? marca.nome : null,
        andamento: andamento(p, { hoje }),
        aguardandoBriefing: aguardandoBriefing(base, p),
        referencias: Array.isArray(p.referencias) ? p.referencias : [],
        demandas: p.demandas.map((d) => ({ ...d, quemFaz: designers.nomeDoResponsavel(d) })),
      };
    })
    .sort((a, b) => ['aberto', 'pausado', 'concluido'].indexOf(a.status) - ['aberto', 'pausado', 'concluido'].indexOf(b.status)
      || (a.prazo || '9999').localeCompare(b.prazo || '9999')
      || a.nome.localeCompare(b.nome, 'pt-BR'));
}

/**
 * As demandas que pedem atenção hoje: atrasadas primeiro, depois as que vencem hoje.
 *
 * É daqui que saem as linhas de produção em "O que fazer hoje" — do mesmo jeito que a régua de
 * toques cuida do lado comercial, isto cuida do lado da entrega.
 */
function paraHoje(base, { hoje = tempo.hoje() } = {}) {
  const itens = [];
  for (const p of listar(base, { status: 'aberto', hoje })) {
    for (const d of p.demandas) {
      if (d.etapa === 'pronto' || !d.prazo || d.prazo > hoje) continue;
      itens.push({
        projetoId: p.id,
        projeto: p.nome,
        cliente: p.cliente,
        demandaId: d.id,
        titulo: d.titulo,
        etapa: d.etapa,
        prioridade: d.prioridade,
        prazo: d.prazo,
        atrasada: d.prazo < hoje,
        diasDeAtraso: tempo.diasEntre(d.prazo, hoje),
      });
    }
  }
  return itens.sort((a, b) => a.prazo.localeCompare(b.prazo) || PRIORIDADES.indexOf(b.prioridade) - PRIORIDADES.indexOf(a.prioridade));
}

/**
 * Cadastra a pauta do mês de uma vez, a partir do texto colado.
 *
 * `interpretar` lê; aqui se decide o que entra. Peça repetida não entra duas vezes: o critério
 * é título + data, porque colar a mesma pauta de novo (corrigida, ou por engano) é o caminho
 * mais curto para o mês ficar com trinta demandas quando tem quinze.
 */
function importarPauta(base, projetoId, texto, { mes = tempo.mesAtual(), em = tempo.agora() } = {}) {
  const projeto = buscar(base, projetoId);
  const pauta = require('./pauta');
  const lido = pauta.interpretar(texto, { mes });

  if (lido.pareceRoteiro) return { criadas: [], repetidas: [], ignoradas: lido.ignoradas, soltas: lido.soltas, pareceRoteiro: true, semData: 0, semFormato: 0 };

  return { ...importarItens(base, projetoId, lido.itens, { em }), ignoradas: lido.ignoradas, soltas: lido.soltas, pareceRoteiro: false, semData: lido.semData, semFormato: lido.semFormato };
}

function importarItens(base, projetoId, itens, { em = tempo.agora() } = {}) {
  const projeto = buscar(base, projetoId);
  const criadas = [];
  const repetidas = [];
  for (const item of itens || []) {
    const igual = projeto.demandas.find((d) => d.titulo === item.titulo && (d.prazo || null) === (item.prazo || null));
    if (igual) {
      repetidas.push(item);
      continue;
    }
    const d = novaDemanda(projeto, { titulo: item.titulo, prazo: item.prazo, formatos: item.formatos, descricao: item.descricao, em });
    projeto.demandas.push(d);
    criadas.push(d);
  }
  if (criadas.length) projeto.historico.push({ texto: `${criadas.length} ${criadas.length === 1 ? 'peça' : 'peças'} da pauta`, em });
  return { criadas, repetidas };
}

/**
 * As demandas que não têm nada dentro — para desfazer uma importação que veio errada.
 *
 * O critério é "não perdi nada se apagar": está em "a fazer", sem prazo, sem formato, sem
 * comentário, sem arquivo, sem versão e sem designer. Uma peça com qualquer uma dessas coisas
 * teve trabalho humano em cima e não entra na lista, por mais parecida que pareça.
 */
function demandasVazias(projeto) {
  return projeto.demandas.filter(
    (d) =>
      d.etapa === 'a-fazer' &&
      !d.prazo &&
      !(d.formatos || []).length &&
      !(d.comentarios || []).length &&
      !(d.arquivos || []).length &&
      !(d.versoes || []).length &&
      !d.designerId &&
      !d.descricao,
  );
}

/** Apaga as vazias e devolve o que saiu. Sem `mesmo`, só devolve a lista (não apaga nada). */
function limparVazias(base, projetoId, { mesmo = false, em = tempo.agora() } = {}) {
  const projeto = buscar(base, projetoId);
  const vazias = demandasVazias(projeto);
  if (!mesmo) return { vazias, apagadas: [] };
  projeto.demandas = projeto.demandas.filter((d) => !vazias.includes(d));
  if (vazias.length) projeto.historico.push({ texto: `${vazias.length} demandas vazias apagadas`, em });
  return { vazias, apagadas: vazias };
}

function aguardandoBriefing(base, projeto) {
  const b = briefing.briefingsDoProjeto(base, projeto).find((x) => !x.respondidoEm);
  if (!b) return null;
  const enviadoEm = b.publicacao && !b.publicacao.retiradaEm ? String(b.publicacao.publicadaEm).slice(0, 10) : null;
  return {
    briefingId: b.id,
    enviado: Boolean(enviadoEm),
    enviadoEm,
    dias: enviadoEm ? tempo.diasEntre(enviadoEm, tempo.hoje()) : 0,
    url: b.publicacao ? b.publicacao.url : null,
  };
}

/** O quadro de um projeto: as demandas agrupadas por etapa, na ordem do trabalho. */
function quadro(projeto) {
  return ETAPAS.map((etapa) => ({ etapa, rotulo: ROTULOS[etapa], demandas: projeto.demandas.filter((d) => d.etapa === etapa) }));
}

module.exports = {
  ligarProposta,
  apagar,
  ETAPAS,
  ROTULOS,
  PRIORIDADES,
  FORMATOS,
  STATUS,
  ROTEIROS,
  garantir,
  buscar,
  buscarDemanda,
  novaDemanda,
  criar,
  daProposta,
  tipoDaProposta,
  adicionar,
  importarPauta,
  importarItens,
  demandasVazias,
  limparVazias,
  mover,
  editar,
  editarDemanda,
  apagarDemanda,
  oQueSeguraADemanda,
  comentar,
  anexar,
  andamento,
  aguardandoBriefing,
  listar,
  paraHoje,
  quadro,
  atribuir,
  definirCusto,
  aprovarInterno,
  devolver,
  demandas,
  operacao,
  margem,
};
