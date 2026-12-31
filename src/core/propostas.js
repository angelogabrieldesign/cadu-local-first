'use strict';

const tempo = require('./tempo');
const servicos = require('./servicos');
const portfolio = require('./portfolio');
const clientes = require('./clientes');
const direta = require('./direta');

/**
 * A proposta comercial — o que o cliente recebe.
 */

const VALIDADE_PADRAO_DIAS = 15;
const TIPOS = ['generica', 'personalizada'];

const ESTADOS = {
  aberta: 'Aguardando o cliente',
  vencida: 'Vencida',
  aprovada: 'Aprovada',
  recusada: 'Recusada',
};

const real = (n) => `R$ ${Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function garantir(base) {
  if (!Array.isArray(base.propostas)) base.propostas = [];
  for (const p of base.propostas) {
    if (p.clienteId) continue;
    const { cliente: c, marca } = clientes.daProposta(base, p.cliente, p.enviadaEm);
    if (p.status === 'aprovada') c.etapa = 'cliente';
    p.clienteId = c.id;
    p.marcaId = marca ? marca.id : null;
  }
  return base.propostas;
}

/**
 * Conta pelo maior número do ano, não pela quantidade: se um dia uma proposta sair da
 * base, contar faria o próximo repetir um número que já está na mão de outro cliente.
 */
function proximoNumero(base, ano) {
  const doAno = garantir(base)
    .map((p) => p.numero)
    .filter((n) => n.startsWith(`${ano}-`))
    .map((n) => Number(n.slice(5)));
  const seq = doAno.length ? Math.max(...doAno) + 1 : 1;
  return `${ano}-${String(seq).padStart(3, '0')}`;
}

function validaAteDe(de, dias, uteis) {
  return uteis ? tempo.somarDiasUteis(de, dias) : somarDias(de, dias);
}

function somarDias(data, n) {
  const d = tempo.exigirData(data);
  const [a, m, dia] = d.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, dia + Number(n))).toISOString().slice(0, 10);
}

const preenchido = (v) => v !== undefined && v !== null && v !== '';

function valorPedido({ nome, tabela, pedido, tipo, aPartirDe = false }) {
  if (!preenchido(pedido)) return aPartirDe && tipo !== 'personalizada' ? null : tabela;
  const valor = servicos.lerValor(pedido);
  if (valor !== tabela && tipo !== 'personalizada') {
    throw new Error(
      `"${nome}" custa ${real(tabela)} na tabela. Proposta genérica usa o preço da tabela — ` +
        'para cobrar outro valor, gere a proposta como personalizada.',
    );
  }
  return valor;
}

function servicoAtivo(base, id) {
  const s = servicos.buscar(base, id);
  if (s.ativo === false) throw new Error(`o serviço "${s.id}" foi tirado da tabela`);
  return s;
}

const recorrenciaDe = (s) => (s.recorrencia === 'mensal' ? 'mensal' : 'unica');

function quantidadePedida(s, m, tipo) {
  if (!preenchido(m.quantidade)) return s.quantidade ?? null;
  if (!s.quantidade) throw new Error(`"${s.nome}" não tem quantidade para mudar`);
  const q = servicos.lerDias(m.quantidade, `a quantidade de "${s.nome}"`);
  if (q !== s.quantidade && tipo !== 'personalizada') throw new Error(`"${s.nome}" tem ${s.quantidade} na tabela. Para outra quantidade, gere a proposta como personalizada.`);
  return q;
}

function opcaoDoServico(base, m, { tipo, prazoDias }) {
  const s = servicoAtivo(base, m.id);
  const quantidade = quantidadePedida(s, m, tipo);
  const comQuantidade = (t) => (quantidade === null ? t : t.replace(/\{quantidade\}/g, String(quantidade)));
  return {
    servicoIds: [s.id],
    nome: s.nome,
    resumo: s.resumo || '',
    blocos: (s.blocos || []).map((b) => ({ titulo: b.titulo, itens: b.itens.map(comQuantidade) })),
    ...(quantidade === null ? {} : { quantidade, quantidadeTabela: s.quantidade }),
    precoTabela: s.preco,
    valor: valorPedido({ nome: s.nome, tabela: s.preco, pedido: m.valor, tipo, aPartirDe: Boolean(s.aPartirDe) }),
    recorrencia: recorrenciaDe(s),
    prazoDias: preenchido(prazoDias) ? servicos.lerDias(prazoDias) : s.prazoDias,
    modelos: [s.modelo || 'geral'],
    provisorio: Boolean(s.provisorio),
  };
}

/**
 * Vários serviços numa opção só — o pacote.
 */
function opcaoDoPacote(base, pk, { tipo, prazoDias }) {
  const nome = String(pk.nome ?? '').trim();
  if (!nome) throw new Error('o pacote precisa de um nome');
  const ids = (pk.ids || []).map((x) => String(x).trim()).filter(Boolean);
  if (ids.length < 2) throw new Error(`o pacote "${nome}" precisa de pelo menos dois serviços`);
  if (new Set(ids).size !== ids.length) throw new Error(`o pacote "${nome}" repete serviço`);
  const itens = ids.map((id) => servicoAtivo(base, id));
  const recorrencias = [...new Set(itens.map(recorrenciaDe))];
  if (recorrencias.length > 1) throw new Error(`o pacote "${nome}" mistura serviço mensal com serviço de valor único — separe em opção e adicional`);
  const tabela = Math.round(itens.reduce((soma, s) => soma + s.preco, 0) * 100) / 100;
  return {
    servicoIds: ids,
    nome,
    resumo: String(pk.resumo || '').trim(),
    blocos: itens.map((s) => {
      // dentro de pacote vale a quantidade da tabela (o `{quantidade}` nunca chega cru ao cliente)
      const proprios = (s.blocos || []).flatMap((b) => b.itens).map((t) => (s.quantidade ? t.replace(/\{quantidade\}/g, String(s.quantidade)) : t));
      return { titulo: s.nome, itens: proprios.length ? proprios : s.resumo ? [s.resumo] : [] };
    }),
    precoTabela: tabela,
    valor: valorPedido({ nome, tabela, pedido: pk.valor, tipo }),
    recorrencia: recorrencias[0],
    prazoDias: preenchido(prazoDias) ? servicos.lerDias(prazoDias) : Math.max(...itens.map((s) => s.prazoDias)),
    modelos: [...new Set(itens.map((s) => s.modelo || 'geral'))],
    provisorio: itens.some((s) => s.provisorio),
  };
}

function montarOpcoes(base, { tipo, marcados, pacotes = [], prazoDias }) {
  const opcoes = [...pacotes.map((pk) => opcaoDoPacote(base, pk, { tipo, prazoDias })), ...marcados.map((m) => opcaoDoServico(base, m, { tipo, prazoDias }))];
  // O mesmo serviço como opção avulsa e dentro de um pacote é legítimo (o cliente compara);
  // repetido como avulso, não.
  const avulsos = marcados.map((m) => m.id);
  const repetido = avulsos.find((id, i) => avulsos.indexOf(id) !== i);
  if (repetido) throw new Error(`o serviço "${repetido}" foi marcado duas vezes`);
  return opcoes;
}

const A_CONSULTAR = /^(a\s+)?consultar$/i;

/**
 * Os nomes são COPIADOS: peça nova na tabela depois não muda a proposta que já foi.
 */
function montarGrupos(base, categorias) {
  const vistas = new Set();
  return categorias.map((c) => {
    const nome = String(c ?? '').trim();
    const itens = servicos.daCategoria(base, nome);
    if (!itens.length) {
      const existentes = servicos.categorias(base);
      throw new Error(`nenhum serviço na categoria "${nome}" — as que existem: ${existentes.join(', ') || 'nenhuma'}`);
    }
    const oficial = itens[0].categoria;
    if (vistas.has(oficial)) throw new Error(`a categoria "${oficial}" foi pedida duas vezes`);
    vistas.add(oficial);
    return { nome: oficial, valor: null, subopcoes: itens.map((s) => s.nome) };
  });
}

function montarAdicionais(extras) {
  return extras.map((e) => {
    const nome = String(e.nome ?? '').trim();
    if (!nome) throw new Error('item extra sem descrição');
    if (!preenchido(e.valor)) throw new Error(`o item extra "${nome}" precisa de valor (ou "consultar")`);
    const por = String(e.por ?? '').trim();
    const extra = A_CONSULTAR.test(String(e.valor).trim()) ? { nome, valor: null } : { nome, valor: servicos.lerValor(e.valor) };
    return por ? { ...extra, por } : extra;
  });
}

/**
 * Quais narrativas a página conta: uma por tipo de serviço escolhido, na ordem das opções.
 */
function modelosDe(opcoes) {
  return [...new Set(opcoes.flatMap((o) => o.modelos))].filter((m) => m && m !== 'geral');
}

const SECOES = {
  'quem-sou': 'Quem sou eu',
  'sobre-servico': 'Explicação do serviço (ex.: "Identidade Visual")',
  'por-que': 'Por que investir no serviço',
  etapas: 'Etapas do projeto',
  portfolio: 'Portfólio',
  pagamento: 'Como funciona o pagamento',
  assinatura: 'Tela final com a assinatura',
};

function exigirMeses(v) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1 || n > 60) throw new Error(`contrato mínimo inválido: "${v}" (meses, de 1 a 60)`);
  return n;
}

function exigirSecoes(ocultar) {
  const lista = [...new Set((ocultar || []).map((x) => String(x).trim()).filter(Boolean))];
  const invalidas = lista.filter((x) => !(x in SECOES));
  if (invalidas.length) throw new Error(`seção desconhecida: ${invalidas.join(', ')} — as que dá para tirar: ${Object.keys(SECOES).join(', ')}`);
  return lista;
}

function exigirPersonalizadas(secoes) {
  return (secoes || []).map((sec) => {
    const titulo = String(sec?.titulo ?? '').trim();
    const texto = (sec?.texto || []).map((t) => String(t).trim()).filter(Boolean);
    if (!titulo) throw new Error('seção personalizada sem título');
    if (!texto.length) throw new Error(`a seção "${titulo}" precisa de pelo menos um parágrafo`);
    return { titulo, texto };
  });
}

function criar(
  base,
  { formato = 'completa', direta: paramsDireta = null, cliente, empresa = '', contato = '', tipo = 'generica', marcados = [], pacotes = [], extras = [], outros = [], prazoDias = null, validadeDias = VALIDADE_PADRAO_DIAS, validadeUteis = false, observacao = '', contratoMinimoMeses = null, portfolioIds, ocultar = [], secoesPersonalizadas = [], em = tempo.hoje() },
) {
  const nome = String(cliente ?? '').trim();
  if (!nome) throw new Error('diga para quem é a proposta');
  if (!TIPOS.includes(tipo)) throw new Error(`tipo de proposta inválido: "${tipo}"`);
  if (!direta.FORMATOS.includes(formato || 'completa')) throw new Error(`formato de proposta inválido: "${formato}" (use completa ou direta)`);
  tempo.exigirData(em);

  const eDireta = formato === 'direta';
  const blocoDireto = eDireta ? direta.montar(paramsDireta || {}) : null;
  const prazoDireta = eDireta && preenchido(prazoDias) ? servicos.lerDias(prazoDias) : null;
  const opcoes = eDireta ? [direta.opcaoSintetica(blocoDireto, { prazoDias: prazoDireta })] : montarOpcoes(base, { tipo, marcados, pacotes, prazoDias });
  if (!opcoes.length) throw new Error('marque ao menos um serviço ou pacote — os extras vão por cima de uma opção');
  const adicionais = eDireta ? [] : [...montarAdicionais(extras), ...montarGrupos(base, outros)];
  const projetos = eDireta ? [] : portfolio.paraProposta(base, portfolioIds);
  const semSecoes = eDireta ? [] : exigirSecoes(ocultar);
  const personalizadas = eDireta ? [] : exigirPersonalizadas(secoesPersonalizadas);
  if (eDireta) tipo = 'personalizada';

  const validade = servicos.lerDias(validadeDias ?? VALIDADE_PADRAO_DIAS, 'a validade');
  const lista = garantir(base);
  const proposta = {
    id: `p${lista.length + 1}`,
    numero: proximoNumero(base, em.slice(0, 4)),
    tipo,
    // Só a Direta grava o formato: proposta sem o campo é Completa, e as antigas abrem sem migração.
    ...(eDireta ? { formato: 'direta', direta: blocoDireto } : {}),
    modelos: modelosDe(opcoes),
    cliente: { nome, empresa: String(empresa || '').trim(), contato: String(contato || '').trim() },
    opcoes,
    adicionais,
    portfolio: projetos,
    ocultar: semSecoes,
    secoesPersonalizadas: personalizadas,
    enviadaEm: em,
    validadeDias: validade,
    // Só grava quando é útil: proposta antiga, sem o campo, continua sendo de dias corridos.
    ...(validadeUteis ? { validadeUteis: true } : {}),
    validaAte: validaAteDe(em, validade, validadeUteis),
    observacao: String(observacao || '').trim(),
    contratoMinimoMeses: preenchido(contratoMinimoMeses) ? exigirMeses(contratoMinimoMeses) : null,
    status: 'aberta',
    publicacao: null,
  };
  const ligacao = clientes.daProposta(base, proposta.cliente, em);
  proposta.clienteId = ligacao.cliente.id;
  proposta.marcaId = ligacao.marca ? ligacao.marca.id : null;
  if (ligacao.marcaCriada) proposta.marcaCriada = ligacao.marcaCriada.nome;
  lista.push(proposta);
  return proposta;
}

/**
 * Troca o formato de uma proposta que ainda está aberta — `proposta formato <número> direta|completa`.
 */
function mudarFormato(base, id, formato, params = {}, { agora = new Date().toISOString() } = {}) {
  const p = buscar(base, id);
  if (p.status !== 'aberta') throw new Error(`a proposta ${p.numero} está ${ESTADOS[p.status].toLowerCase()} — só proposta aberta muda de formato`);
  if (!direta.FORMATOS.includes(formato)) throw new Error(`formato inválido: "${formato}" (use completa ou direta)`);
  const atual = p.formato === 'direta' ? 'direta' : 'completa';
  const temParams = Object.keys(params).some((k) => params[k] !== undefined);
  if (formato === atual && !(formato === 'direta' && temParams)) throw new Error(`a proposta ${p.numero} já é ${formato}`);

  if (formato === 'direta') {
    const anterior = p.direta || null;
    const comPreco = (p.opcoes || []).filter((o) => o.valor !== null && o.valor !== undefined);
    const temItens = params.itens && params.itens.length;
    if (!temItens && !anterior && comPreco.length > 1) throw new Error(`a proposta ${p.numero} tem ${comPreco.length} opções alternativas — diga os itens da direta com --item "Nome|valor|descrição"`);
    if (!temItens && !anterior && comPreco.some((o) => o.recorrencia === 'mensal')) throw new Error(`a proposta ${p.numero} tem serviço mensal, e a direta cobra uma vez só — diga os itens com --item "Nome|valor|descrição"`);
    if (!temItens && !anterior && comPreco.some((o) => o.provisorio)) throw new Error(`a proposta ${p.numero} tem preço provisório — confirme o preço na tabela ou diga os itens com --item "Nome|valor|descrição"`);
    const itens = temItens ? params.itens : anterior ? anterior.itens : direta.itensDaCompleta(p);
    const bloco = direta.montar({ ...(anterior || {}), ...Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined)), itens });
    if (atual === 'completa') p.completaAnterior = { tipo: p.tipo, modelos: p.modelos, opcoes: p.opcoes, adicionais: p.adicionais, portfolio: p.portfolio, ocultar: p.ocultar, secoesPersonalizadas: p.secoesPersonalizadas };
    const prazo = preenchido(params.prazoDias) ? servicos.lerDias(params.prazoDias) : (p.opcoes[0] && p.opcoes[0].prazoDias) || null;
    Object.assign(p, { formato: 'direta', direta: bloco, tipo: 'personalizada', modelos: [], opcoes: [direta.opcaoSintetica(bloco, { prazoDias: prazo })], adicionais: [], portfolio: [], ocultar: [], secoesPersonalizadas: [] });
  } else {
    if (p.completaAnterior) Object.assign(p, p.completaAnterior);
    delete p.completaAnterior;
    delete p.formato;
    // `direta` fica guardado: voltar para a Direta recupera os itens e o pacote sem digitar de novo.
  }
  if (p.acompanhamento && p.acompanhamento.aceites && p.acompanhamento.aceites.length) p.acompanhamento.aceites = [];
  // A sincronia usa esta hora para não trazer de volta, do KV, os aceites da página antiga. ISO em
  // UTC (e não tempo.agora, que é a hora de Salvador) porque o Worker grava o `em` do aceite em UTC.
  p.formatoMudouEm = agora;
  return p;
}

/**
 * Quanto custa uma escolha do cliente: uma opção mais os adicionais marcados.
 */
function totalDaEscolha(p, indiceOpcao, indicesAdicionais = []) {
  const opcao = p.opcoes[indiceOpcao];
  if (!opcao) throw new Error('opção inexistente');
  const extras = [...new Set(indicesAdicionais)].map((i) => {
    if (!p.adicionais[i]) throw new Error('adicional inexistente');
    return p.adicionais[i];
  });
  const r2 = (n) => Math.round(n * 100) / 100;
  const mensal = opcao.recorrencia === 'mensal' ? opcao.valor || 0 : 0;
  const unico = (opcao.recorrencia === 'mensal' ? 0 : opcao.valor || 0) + extras.reduce((soma, e) => soma + (e.valor ?? 0), 0);
  const aConsultar = extras.filter((e) => e.valor === null).map((e) => e.nome);
  return { unico: r2(unico), mensal: r2(mensal), aConsultar: opcao.valor === null ? [opcao.nome, ...aConsultar] : aConsultar };
}

/**
 * Registra um pagamento recebido — o sinal ou o restante.
 */
function registrarPagamento(base, id, { parte = 'sinal', valor = null, em = tempo.hoje() } = {}) {
  const p = buscar(base, id);
  if (p.status !== 'aprovada') throw new Error(`a proposta ${p.numero} ainda não foi fechada`);
  if (!['sinal', 'avista', 'final', 'mensalidade'].includes(parte)) throw new Error(`parte inválida: "${parte}" (use sinal, avista, final ou mensalidade)`);
  if (!p.pagamentos) p.pagamentos = [];
  p.pagamentos.push({ parte, valor: valor === null || valor === '' ? null : servicos.lerValor(valor), em: tempo.exigirData(em) });
  return p;
}

/** Quanto já entrou, e o que a proposta esperava receber. */
function recebido(p) {
  const pagos = p.pagamentos || [];
  const total = p.escolha ? p.escolha.unico : faixa(p).de || 0;
  const somado = pagos.reduce((s, x) => s + (x.valor || 0), 0);
  // Mensalidade não abate o valor único: são duas contas (ver totalDaEscolha). Fechada por conversa com
  // opção mensal, o total acima pode ser a própria mensalidade, e aí ela abate, senão nunca ficaria paga.
  const podeSerMensal = !p.escolha && p.opcoes.some((o) => o.recorrencia === 'mensal');
  const abatem = podeSerMensal ? pagos : pagos.filter((x) => x.parte !== 'mensalidade');
  const abatido = Math.round(abatem.reduce((s, x) => s + (x.valor || 0), 0) * 100) / 100;
  const quitado = pagos.some((x) => x.parte === 'final' || x.parte === 'avista') || (total > 0 && abatido >= total);
  // Fechada por conversa com mais de um preço, o total acima é o da opção mais barata, e pagamento sem
  // valor não diz quanto abateu: nos dois casos o que falta é palpite, e palpite não vai para o cliente.
  const umPrecoSo = p.opcoes.length === 1 && p.opcoes[0].recorrencia !== 'mensal' && !(p.adicionais || []).length && p.formato !== 'direta';
  const totalCerto = Boolean(p.escolha || umPrecoSo) && total > 0;
  const sabeOResto = totalCerto && abatem.every((x) => x.valor);
  // Paga de verdade: a conta fecha, ou ele marcou que recebeu o restante ou tudo.
  const quitadoCerto = quitado && (sabeOResto || pagos.some((x) => x.parte === 'final' || x.parte === 'avista'));
  const comecou = pagos.some((x) => ['sinal', 'avista', 'final'].includes(x.parte));
  return {
    pagamentos: pagos,
    // Começou: qualquer entrada destrava o briefing, seja o sinal ou o pagamento inteiro.
    comecou,
    temSinal: pagos.some((x) => x.parte === 'sinal'),
    quitado,
    somado: Math.round(somado * 100) / 100,
    total,
    // O que falta receber. Sem valor lançado, cai no que a proposta esperava.
    restante: quitado ? 0 : Math.round(Math.max(0, total - abatido) * 100) / 100,
    abatido,
    totalCerto,
    sabeOResto,
    quitadoCerto,
    // Venda só mensal não tem restante a cobrar.
    podeCobrarResto: comecou && !quitadoCerto && !(p.escolha && !p.escolha.unico),
  };
}

/**
 * A faixa de preço que a lista mostra: a opção mais barata e a mais cara. Opção a consultar
 * não tem preço; se TODAS forem a consultar, a faixa é nula e quem mostra escreve "a consultar".
 */
function faixa(p) {
  const valores = p.opcoes.map((o) => o.valor).filter((v) => v !== null && v !== undefined);
  if (!valores.length) return { de: null, ate: null };
  return { de: Math.min(...valores), ate: Math.max(...valores) };
}

/**
 * O estado de verdade, com a validade aplicada.
 */
function estadoDe(p, hoje = tempo.hoje()) {
  if (p.status !== 'aberta') return p.status;
  return p.validaAte < hoje ? 'vencida' : 'aberta';
}

function buscar(base, id) {
  const p = garantir(base).find((x) => x.id === id || x.numero === id);
  if (!p) throw new Error(`proposta "${id}" não encontrada`);
  return p;
}

function mudarEtapa(base, p, etapa) {
  const c = p.clienteId && clientes.garantir(base).find((x) => x.id === p.clienteId);
  if (c) c.etapa = etapa;
}

function aprovar(base, id, { em = tempo.hoje(), escolha = null } = {}) {
  const p = buscar(base, id);
  if (p.status !== 'aberta') throw new Error(`esta proposta já está ${ESTADOS[p.status].toLowerCase()}`);
  p.status = 'aprovada';
  p.aprovadaEm = tempo.exigirData(em);
  p.escolha = escolha;
  mudarEtapa(base, p, 'cliente');
  return p;
}

function recusar(base, id, { motivo = '' } = {}) {
  const p = buscar(base, id);
  if (p.status === 'aprovada') throw new Error('proposta aprovada não se recusa');
  p.status = 'recusada';
  p.motivoRecusa = String(motivo || '').trim() || null;
  // Recusou esta, mas já fechou outra antes: continua cliente fechado, não vira perdido.
  const jaFechou = garantir(base).some((x) => x !== p && x.clienteId === p.clienteId && x.status === 'aprovada');
  if (!jaFechou) mudarEtapa(base, p, 'perdido');
  return p;
}

/**
 * Estende a validade a partir de hoje — o cliente pediu mais tempo para decidir.
 *
 * Conta de hoje, e não da validade antiga: renovar uma proposta vencida há um mês somando
 * 15 dias à data velha devolveria outra data já vencida.
 */
function renovar(base, id, { dias = VALIDADE_PADRAO_DIAS, hoje = tempo.hoje() } = {}) {
  const p = buscar(base, id);
  if (p.status !== 'aberta') throw new Error(`proposta ${ESTADOS[p.status].toLowerCase()} não se renova`);
  p.validadeDias = servicos.lerDias(dias, 'a validade');
  // Renova na mesma régua em que nasceu: proposta de dias úteis renova em dias úteis.
  p.validaAte = validaAteDe(hoje, p.validadeDias, p.validadeUteis);
  return p;
}

function listar(base, { hoje = tempo.hoje() } = {}) {
  return garantir(base)
    .map((p) => ({ ...p, estado: estadoDe(p, hoje) }))
    .reverse();
}

function painel(base, { hoje = tempo.hoje() } = {}) {
  const grupos = { ativas: [], aprovadas: [], vencidas: [], recusadas: [] };
  for (const p of listar(base, { hoje })) {
    const noAr = Boolean(p.publicacao && !p.publicacao.retiradaEm) && p.validaAte >= hoje;
    const item = {
      numero: p.numero,
      cliente: [p.cliente.nome, p.cliente.empresa].filter(Boolean).join(' · '),
      estado: p.estado,
      validaAte: p.validaAte,
      diasRestantes: tempo.diasEntre(hoje, p.validaAte),
      publicada: noAr,
      link: noAr ? p.publicacao.url : null,
      faixa: faixa(p),
      mensal: p.opcoes.every((o) => o.recorrencia === 'mensal'),
      // Do acompanhamento (proposta sincronizar): quantas aberturas e se há aceite recebido.
      visitas: (p.acompanhamento && p.acompanhamento.visitas) || null,
      aceites: (p.acompanhamento && p.acompanhamento.aceites) || [],
      escolha: p.escolha || null,
    };
    if (p.estado === 'aberta') grupos.ativas.push(item);
    else if (p.estado === 'aprovada') grupos.aprovadas.push(item);
    else if (p.estado === 'vencida') grupos.vencidas.push(item);
    else grupos.recusadas.push(item);
  }
  // Ativas: a que vence primeiro no topo — é a que pede ação.
  grupos.ativas.sort((a, b) => a.diasRestantes - b.diasRestantes);
  return grupos;
}

/** "vence hoje", "vence amanhã", "vence em 5 dias", "venceu ontem", "venceu há 3 dias". */
function prazoTexto(dias) {
  if (dias === 0) return 'vence hoje';
  if (dias === 1) return 'vence amanhã';
  if (dias > 1) return `vence em ${dias} dias`;
  if (dias === -1) return 'venceu ontem';
  return `venceu há ${-dias} dias`;
}

function apagar(base, id, { mesmoAssim = false } = {}) {
  const p = buscar(base, id);
  if (p.publicacao && !p.publicacao.retiradaEm) throw new Error(`a proposta ${p.numero} está no ar — retire do ar antes de apagar`);
  if (!mesmoAssim) {
    const presos = [];
    if ((base.contratos || []).some((c) => c.propostaNumero === p.numero)) presos.push('um contrato');
    if ((base.projetos || []).some((x) => x.propostaNumero === p.numero)) presos.push('um projeto');
    if ((base.briefings || []).some((b) => b.propostaNumero === p.numero)) presos.push('um briefing');
    if (presos.length) throw new Error(`a proposta ${p.numero} gerou ${presos.join(' e ')} — apague só se quiser mesmo perder esse começo de história`);
  }
  base.propostas = garantir(base).filter((x) => x !== p);
  return p;
}

module.exports = {
  mudarFormato,
  painel,
  apagar,
  prazoTexto,
  VALIDADE_PADRAO_DIAS,
  SECOES,
  TIPOS,
  ESTADOS,
  real,
  garantir,
  proximoNumero,
  somarDias,
  criar,
  totalDaEscolha,
  faixa,
  estadoDe,
  buscar,
  aprovar,
  registrarPagamento,
  recebido,
  recusar,
  renovar,
  listar,
};
