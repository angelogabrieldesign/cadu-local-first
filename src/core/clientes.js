'use strict';

const tempo = require('./tempo');

/**
 * A ordem é a do trabalho: entra como nome numa lista, vira conversa, recebe proposta,
 * negocia, fecha, entra em projeto, sai para pós-venda e, com o tempo, volta como
 * reativação. Só "perdido" fica fora da esteira — é saída, não passagem.
 */
const ETAPAS = ['novo', 'contato', 'proposta', 'negociacao', 'cliente', 'projeto', 'pos-venda', 'reativacao', 'perdido'];
const ROTULOS = {
  novo: 'Novos',
  contato: 'Contato',
  proposta: 'Proposta enviada',
  negociacao: 'Negociação',
  cliente: 'Cliente',
  projeto: 'Projeto',
  'pos-venda': 'Pós-venda',
  reativacao: 'Reativação',
  perdido: 'Perdido',
};

/**
 * De onde cada etapa antiga veio.
 */
const ETAPAS_ANTIGAS = { conversa: 'contato', fechado: 'cliente' };
const CANAIS = ['whatsapp', 'instagram', 'ligacao', 'email', 'presencial', 'outro'];
const META_CONTATOS_DIA = 2;

const chave = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const texto = (t) => String(t ?? '').trim();

function garantir(base) {
  if (!Array.isArray(base.clientes)) base.clientes = [];
  // Tradução das etapas antigas, na abertura: é barato e evita cliente órfão numa coluna
  // que não existe mais.
  for (const c of base.clientes) {
    if (ETAPAS_ANTIGAS[c.etapa]) c.etapa = ETAPAS_ANTIGAS[c.etapa];
    if (!Array.isArray(c.marcas)) {
      c.marcas = texto(c.empresa) ? [{ id: 'm1', nome: texto(c.empresa), instagram: texto(c.instagram), observacao: '', ativo: true, criadoEm: c.criadoEm || tempo.hoje() }] : [];
    }
  }
  return base.clientes;
}

/**
 * A marca principal (a primeira ativa) continua espelhada em `cliente.empresa`, porque é o
 * rótulo que a lista, a busca e a proposta já mostram há duas fases. O espelho é de mão única:
 * quem manda é a marca.
 */
const marcaPrincipal = (c) => (c.marcas || []).find((m) => m.ativo !== false) || null;

function espelharEmpresa(c) {
  const principal = marcaPrincipal(c);
  c.empresa = principal ? principal.nome : '';
  return c;
}

function proximoIdMarca(c) {
  const nums = (c.marcas || []).map((m) => Number(String(m.id).replace(/^m/, ''))).filter(Number.isFinite);
  return `m${nums.length ? Math.max(...nums) + 1 : 1}`;
}

function acharMarca(c, nome) {
  return (c.marcas || []).find((m) => chave(m.nome) === chave(nome)) || null;
}

function buscarMarca(base, id, marcaId) {
  const c = buscar(base, id);
  const m = (c.marcas || []).find((x) => x.id === marcaId);
  if (!m) throw new Error(`marca "${marcaId}" não é de ${c.nome}`);
  return { c, m };
}

/** Acha a marca pelo nome ou cria. Devolve `null` quando o cliente é pessoa física, sem marca. */
function garantirMarca(base, id, nome, { instagram = '' } = {}) {
  const c = buscar(base, id);
  if (!texto(nome)) return null;
  const jaTem = acharMarca(c, nome);
  if (jaTem) return jaTem;
  const m = { id: proximoIdMarca(c), nome: texto(nome), instagram: texto(instagram), observacao: '', ativo: true, criadoEm: tempo.hoje() };
  if (!Array.isArray(c.marcas)) c.marcas = [];
  c.marcas.push(m);
  espelharEmpresa(c);
  return m;
}

function marcaEditar(base, id, marcaId, campos) {
  const { c, m } = buscarMarca(base, id, marcaId);
  if (campos.nome !== undefined) {
    const nome = texto(campos.nome);
    if (!nome) throw new Error('a marca precisa de um nome');
    const outra = acharMarca(c, nome);
    if (outra && outra !== m) throw new Error(`${c.nome} já tem a marca ${nome}`);
    m.nome = nome;
  }
  for (const k of ['instagram', 'observacao']) if (campos[k] !== undefined) m[k] = texto(campos[k]);
  espelharEmpresa(c);
  return m;
}

/**
 * Tira a marca da frente sem apagar o que ela produziu.
 */
function marcaArquivar(base, id, marcaId, { ativo = false } = {}) {
  const { c, m } = buscarMarca(base, id, marcaId);
  m.ativo = ativo;
  espelharEmpresa(c);
  return m;
}

function marcaApagar(base, id, marcaId) {
  const { c, m } = buscarMarca(base, id, marcaId);
  const ligada = (base.propostas || []).some((p) => p.marcaId === m.id && p.clienteId === c.id) || (base.contratos || []).some((x) => x.marcaId === m.id && x.clienteId === c.id);
  if (ligada) throw new Error(`a marca ${m.nome} tem proposta ou contrato ligado — arquive em vez de apagar`);
  c.marcas = c.marcas.filter((x) => x !== m);
  espelharEmpresa(c);
  return m;
}

function buscar(base, id) {
  const c = garantir(base).find((x) => x.id === id);
  if (!c) throw new Error(`cliente "${id}" não encontrado — veja a lista com: cliente lista`);
  return c;
}

function encontrar(base, { nome, empresa = '' }) {
  return garantir(base).find((c) => chave(c.nome) === chave(nome) && chave(c.empresa) === chave(empresa)) || null;
}

function proximoId(base) {
  const nums = garantir(base).map((c) => Number(String(c.id).replace(/^c/, ''))).filter(Number.isFinite);
  return `c${nums.length ? Math.max(...nums) + 1 : 1}`;
}

function criar(base, { nome, empresa = '', contato = '', instagram = '', cidade = '', etapa = 'novo', origem = 'manual', pessoal = false, em = tempo.hoje() }) {
  const n = texto(nome);
  if (!n) throw new Error('o cliente precisa de um nome');
  if (!ETAPAS.includes(etapa)) throw new Error(`etapa inválida: "${etapa}" (use ${ETAPAS.join(', ')})`);
  if (encontrar(base, { nome: n, empresa })) throw new Error(`já existe ${n}${texto(empresa) ? ` · ${texto(empresa)}` : ''} na lista`);
  const c = {
    id: proximoId(base),
    nome: n,
    empresa: texto(empresa),
    contato: texto(contato),
    instagram: texto(instagram),
    cidade: texto(cidade),
    etapa,
    origem,
    pessoal: Boolean(pessoal),
    criadoEm: tempo.exigirData(em),
    marcas: texto(empresa) ? [{ id: 'm1', nome: texto(empresa), instagram: texto(instagram), observacao: '', ativo: true, criadoEm: tempo.exigirData(em) }] : [],
    contatos: [],
    notas: [],
  };
  garantir(base).push(c);
  return c;
}

/**
 * O cliente de uma proposta: acha o cadastro ou cria. Chamado pelo `propostas.criar`.
 *
 * Proposta nova leva o cliente para "Proposta enviada" — mas nunca para trás: um cliente já
 * "Fechado" que recebe outra proposta continua fechado. Contato vazio no cadastro é
 * preenchido pelo da proposta; o que já existe não é sobrescrito.
 */
/**
 * O cliente de uma proposta: acha o cadastro ou cria. Chamado pelo `propostas.criar`.
 */
function daProposta(base, { nome, empresa = '', contato = '' }, em = tempo.hoje()) {
  let c = garantir(base).find((x) => chave(x.nome) === chave(nome)) || null;
  let marcaCriada = null;
  if (!c) {
    c = criar(base, { nome, empresa, contato, etapa: 'proposta', origem: 'proposta', em });
  } else {
    if (texto(empresa) && !acharMarca(c, empresa)) marcaCriada = garantirMarca(base, c.id, empresa);
    if (!c.contato && texto(contato)) c.contato = texto(contato);
    if (ETAPAS.indexOf(c.etapa) < ETAPAS.indexOf('proposta') || c.etapa === 'perdido') c.etapa = 'proposta';
  }
  const marca = texto(empresa) ? acharMarca(c, empresa) : marcaPrincipal(c);
  return { cliente: c, marca, marcaCriada, id: c.id, etapa: c.etapa };
}

function editar(base, id, campos) {
  const c = buscar(base, id);
  for (const k of ['contato', 'instagram', 'cidade']) if (campos[k] !== undefined) c[k] = texto(campos[k]);
  if (campos.pessoal !== undefined) c.pessoal = Boolean(campos.pessoal);
  if (campos.nome !== undefined || campos.empresa !== undefined) {
    const nome = campos.nome !== undefined ? texto(campos.nome) : c.nome;
    const empresa = campos.empresa !== undefined ? texto(campos.empresa) : c.empresa;
    if (!nome) throw new Error('o cliente precisa de um nome');
    const outro = encontrar(base, { nome, empresa });
    if (outro && outro !== c) throw new Error(`já existe ${nome}${empresa ? ` · ${empresa}` : ''} na lista`);
    c.nome = nome;
    // "Empresa" na ficha é a marca principal: renomear ali renomeia a marca, e preencher
    // quando não havia nenhuma cria a primeira.
    const principal = marcaPrincipal(c);
    if (empresa && principal) principal.nome = empresa;
    else if (empresa) garantirMarca(base, c.id, empresa);
    else if (principal) principal.ativo = false;
    espelharEmpresa(c);
  }
  if (campos.etapa !== undefined) {
    if (!ETAPAS.includes(campos.etapa)) throw new Error(`etapa inválida: "${campos.etapa}" (use ${ETAPAS.join(', ')})`);
    c.etapa = campos.etapa;
  }
  return c;
}

function registrarContato(base, id, { canal = 'whatsapp', nota = '', em = tempo.hoje() } = {}) {
  const c = buscar(base, id);
  if (!CANAIS.includes(canal)) throw new Error(`canal inválido: "${canal}" (use ${CANAIS.join(', ')})`);
  c.contatos.push({ em: tempo.exigirData(em), canal, nota: texto(nota) });
  // Primeiro toque tira o nome da lista de "novos"; o segundo mostra que virou conversa de
  // verdade. Daí para frente quem move é a proposta, não o contato.
  if (c.etapa === 'novo') c.etapa = 'contato';
  return c;
}

function anotar(base, id, nota, em = tempo.agora()) {
  const c = buscar(base, id);
  if (!texto(nota)) throw new Error('a nota está vazia');
  c.notas.push({ em, texto: texto(nota) });
  return c;
}

function diaUtil(data) {
  const [a, m, d] = data.split('-').map(Number);
  const dia = new Date(Date.UTC(a, m - 1, d)).getUTCDay();
  return dia >= 1 && dia <= 5;
}

/**
 * A meta de contatos: os de hoje e da semana (segunda a hoje), contra 2 por dia útil.
 */
function prospeccao(base, { hoje = tempo.hoje() } = {}) {
  const todos = garantir(base).flatMap((c) => c.contatos.map((k) => ({ ...k, cliente: c })));
  const [a, m, d] = hoje.split('-').map(Number);
  const semana = new Date(Date.UTC(a, m - 1, d)).getUTCDay();
  const desdeSegunda = semana === 0 ? 6 : semana - 1;
  const segunda = new Date(Date.UTC(a, m - 1, d - desdeSegunda)).toISOString().slice(0, 10);
  let diasUteis = 0;
  for (let i = 0; i <= desdeSegunda; i++) if (diaUtil(new Date(Date.UTC(a, m - 1, d - desdeSegunda + i)).toISOString().slice(0, 10))) diasUteis++;
  return {
    hoje: todos.filter((k) => k.em === hoje).length,
    metaHoje: diaUtil(hoje) ? META_CONTATOS_DIA : 0,
    semana: todos.filter((k) => k.em >= segunda && k.em <= hoje).length,
    metaSemana: diasUteis * META_CONTATOS_DIA,
    desde: segunda,
  };
}

/** A lista, com as propostas de cada cliente. `propostas` vem de fora para não criar ciclo. */
const simples = (texto) => String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * `ativo` separa quem tem trabalho em andamento de quem já foi: o critério é ter proposta
 * aberta ou ser cliente/projeto hoje. É a pergunta "com quem eu estou envolvido agora".
 *
 * `semResposta` é o cliente que recebeu proposta e não respondeu, que é onde o dinheiro
 * costuma escapar.
 */
function listar(base, { etapa, busca = '', ativo = null, recorrente = null, arquivados = false } = {}) {
  const ligadas = Array.isArray(base.propostas) ? base.propostas : [];
  const termo = simples(busca).trim();

  return garantir(base)
    .map((c) => {
      const minhas = ligadas.filter((p) => p.clienteId === c.id);
      const ultimoContato = c.contatos.length ? c.contatos[c.contatos.length - 1].em : null;
      const ultimaProposta = minhas.length ? minhas[minhas.length - 1] : null;
      return {
        ...c,
        propostas: minhas.map((p) => p.numero),
        ultimoContato,
        ultimaProposta: ultimaProposta ? { numero: ultimaProposta.numero, status: ultimaProposta.status, enviadaEm: ultimaProposta.enviadaEm } : null,
        // Recorrente é quem comprou mais de uma vez: é a base que a pesquisa aponta como o
        // caminho mais barato de faturar de novo.
        recorrente: minhas.filter((p) => p.status === 'aprovada').length > 1,
        ativo: minhas.some((p) => p.status === 'aberta') || ['cliente', 'projeto'].includes(c.etapa),
      };
    })
    .filter((c) => (arquivados ? c.arquivado : !c.arquivado))
    .filter((c) => !etapa || c.etapa === etapa)
    .filter((c) => ativo === null || c.ativo === ativo)
    .filter((c) => recorrente === null || c.recorrente === recorrente)
    .filter((c) => !termo || [c.nome, c.empresa, c.contato, c.instagram, c.cidade, ...c.propostas].some((campo) => simples(campo).includes(termo)))
    .sort((x, y) => ETAPAS.indexOf(x.etapa) - ETAPAS.indexOf(y.etapa) || x.nome.localeCompare(y.nome, 'pt-BR'));
}

/**
 * Move um cliente de etapa, guardando de onde veio.
 */
function mover(base, id, etapa, { em = tempo.agora() } = {}) {
  const c = buscar(base, id);
  if (!ETAPAS.includes(etapa)) throw new Error(`etapa inválida: "${etapa}" (use ${ETAPAS.join(', ')})`);
  if (c.etapa === etapa) return c;
  if (!Array.isArray(c.movimentos)) c.movimentos = [];
  c.movimentos.push({ de: c.etapa, para: etapa, em });
  c.etapa = etapa;
  return c;
}

/**
 * Arquivar em vez de apagar.
 */
function arquivar(base, id, { arquivado = true } = {}) {
  const c = buscar(base, id);
  c.arquivado = arquivado;
  return c;
}

/**
 * Apagar de vez — para o cliente de teste, o duplicado, o que nunca existiu.
 *
 * Quem tem proposta, projeto ou contrato NÃO é apagado: seria arrancar um pedaço do histórico
 * e deixar registros órfãos apontando para um cliente que não existe mais. Para esses, arquivar
 * some da lista e guarda tudo.
 */
function apagar(base, id) {
  const c = buscar(base, id);
  const preso = [
    (Array.isArray(base.propostas) ? base.propostas : []).some((p) => p.clienteId === c.id) ? 'proposta' : '',
    (Array.isArray(base.projetos) ? base.projetos : []).some((p) => p.clienteId === c.id) ? 'projeto' : '',
    (Array.isArray(base.contratos) ? base.contratos : []).some((x) => x.clienteId === c.id) ? 'contrato mensal' : '',
  ].filter(Boolean);
  if (preso.length) throw new Error(`${c.nome} tem ${preso.join(' e ')} ligado — arquive em vez de apagar, para não perder o histórico`);
  // Toque marcado não segura ninguém: é lembrete, não histórico. Some junto.
  if (Array.isArray(base.agenda)) base.agenda = base.agenda.filter((t) => t.clienteId !== c.id);
  base.clientes = garantir(base).filter((x) => x !== c);
  return c;
}

module.exports = { ETAPAS, ROTULOS, ETAPAS_ANTIGAS, CANAIS, META_CONTATOS_DIA, garantir, buscar, encontrar, criar, daProposta, editar, mover, arquivar, apagar, registrarContato, anotar, diaUtil, prospeccao, listar, marcaPrincipal, acharMarca, buscarMarca, garantirMarca, marcaEditar, marcaArquivar, marcaApagar };
