'use strict';

const tempo = require('./tempo');
const { numeroBR } = require('./numero');
const propostas = require('./propostas');

/**
 * Projeto tem começo e fim; social media não. O app inteiro até aqui foi desenhado para a
 * venda que acaba na entrega, e é por isso que o cliente mensal não cabia nele: a proposta
 * dizia "R$ 900/mês" e o app repetia esse número três meses à frente, sem saber o que já
 * tinha sido pago, quando vence, nem quando o contrato termina.
 *
 * A base grava o contrato e o que foi **pago** (e o que foi **entregue**). Os meses saem de
 * conta: início, dia de cobrança e duração. Assim não existe "gerar os ciclos do mês", que é
 * a rotina que ninguém roda e que, quando esquecida, some com a cobrança — o mês aparece
 * sozinho quando o calendário chega nele.
 */

const STATUS = { ativo: 'Ativo', pausado: 'Pausado', encerrado: 'Encerrado' };

/** Quanto tempo à frente projetar quando o contrato não tem fim combinado. */
const MESES_SEM_FIM = 3;

/** Depois de cobrar, quantos dias até lembrar de novo enquanto o mês segue em aberto. */
const DIAS_ENTRE_COBRANCAS = 7;

function garantir(base) {
  if (!Array.isArray(base.contratos)) base.contratos = [];
  return base.contratos;
}

function buscar(base, id) {
  const c = garantir(base).find((x) => x.id === id);
  if (!c) throw new Error(`contrato "${id}" não encontrado — veja com: contrato lista`);
  return c;
}

function proximoId(base) {
  const ids = [...garantir(base).map((c) => c.id), ...(base.toques || []).map((t) => t.contratoId).filter(Boolean)];
  const nums = ids.map((id) => Number(String(id).replace(/^ct/, ''))).filter(Number.isFinite);
  return `ct${nums.length ? Math.max(...nums) + 1 : 1}`;
}

const mesDe = (data) => String(data).slice(0, 7);
const r2 = (n) => Math.round(n * 100) / 100;

/** Soma meses a um AAAA-MM. */
function somarMes(mes, n) {
  const [a, m] = mes.split('-').map(Number);
  const total = a * 12 + (m - 1) + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

/**
 * O vencimento do ciclo de um mês.
 *
 * O dia 31 em fevereiro cai no último dia do mês — o mesmo que os bancos fazem, e o mesmo que
 * `tempo.proximoDiaDoMes` já resolve para os vencimentos do app de finanças. E o primeiro
 * ciclo nunca vence antes do contrato começar: contrato que começa dia 20 com cobrança no dia
 * 5 cobra no dia 20, e só no mês seguinte entra no dia 5.
 */
function vencimentoDo(contrato, mes) {
  const [a, m] = mes.split('-').map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const dia = Math.min(contrato.diaCobranca, ultimo);
  const data = `${mes}-${String(dia).padStart(2, '0')}`;
  return data < contrato.inicio ? contrato.inicio : data;
}

function criar(base, { clienteId, marcaId = null, propostaNumero = null, servico, valor, entregasPorCiclo = null, diaCobranca = 5, inicio = tempo.hoje(), meses = null, observacao = '' }) {
  if (!clienteId) throw new Error('contrato precisa de cliente');
  const v = numeroBR(valor);
  if (!Number.isFinite(v) || v <= 0) throw new Error('contrato precisa de um valor mensal maior que zero');
  const dia = Number(diaCobranca);
  if (!Number.isInteger(dia) || dia < 1 || dia > 31) throw new Error('dia de cobrança precisa ser de 1 a 31');
  const c = {
    id: proximoId(base),
    clienteId,
    marcaId,
    propostaNumero,
    servico: String(servico || 'Serviço mensal').trim(),
    valor: r2(v),
    entregasPorCiclo: entregasPorCiclo === null || entregasPorCiclo === undefined ? null : Number(entregasPorCiclo),
    diaCobranca: dia,
    inicio: tempo.exigirData(inicio),
    meses: meses === null || meses === undefined ? null : Number(meses),
    status: 'ativo',
    observacao: String(observacao || '').trim(),
    pagamentos: [],
    entregas: [],
    historico: [],
    criadoEm: tempo.agora(),
    encerradoEm: null,
    motivo: null,
  };
  garantir(base).push(c);
  return c;
}

/**
 * O contrato que nasce de uma proposta mensal fechada.
 */
function daProposta(base, numero, { diaCobranca = 5, inicio = tempo.hoje(), entregasPorCiclo = null } = {}) {
  const p = propostas.buscar(base, numero);
  if (p.status !== 'aprovada') throw new Error(`a proposta ${p.numero} ainda não foi fechada`);
  const jaTem = garantir(base).find((c) => c.propostaNumero === p.numero && c.status !== 'encerrado');
  if (jaTem) return jaTem;

  const mensal = p.escolha && p.escolha.mensal ? p.escolha.mensal : 0;
  if (mensal <= 0) throw new Error(`a proposta ${p.numero} não tem opção mensal — contrato recorrente só nasce de venda mensal`);
  return criar(base, {
    clienteId: p.clienteId,
    marcaId: p.marcaId || null,
    propostaNumero: p.numero,
    servico: (p.escolha && p.escolha.opcao) || 'Serviço mensal',
    valor: mensal,
    entregasPorCiclo,
    diaCobranca,
    inicio,
    meses: p.contratoMinimoMeses || null,
  });
}

/**
 * Os meses do contrato, do primeiro até o horizonte.
 *
 * `estado`: pago, atrasado (venceu e ninguém pagou), aberto (vence neste mês) e futuro. Um
 * contrato pausado não gera cobrança nova, mas os meses que já correram continuam na conta —
 * pausar não apaga o que foi combinado antes.
 */
function ciclos(contrato, { hoje = tempo.hoje(), mesesAFrente = MESES_SEM_FIM } = {}) {
  const primeiro = mesDe(contrato.inicio);
  const mesAtual = mesDe(hoje);
  const limitePorContrato = contrato.meses ? somarMes(primeiro, contrato.meses - 1) : null;
  const limitePorHorizonte = somarMes(mesAtual, mesesAFrente - 1);
  let fim = limitePorContrato && limitePorContrato < limitePorHorizonte ? limitePorContrato : limitePorHorizonte;
  if (contrato.encerradoEm && mesDe(contrato.encerradoEm) < fim) fim = mesDe(contrato.encerradoEm);
  if (fim < primeiro) return [];

  const lista = [];
  for (let mes = primeiro; mes <= fim; mes = somarMes(mes, 1)) {
    const pago = contrato.pagamentos.find((x) => x.mes === mes) || null;
    const vence = vencimentoDo(contrato, mes);
    const entregues = contrato.entregas.filter((e) => mesDe(e.em) === mes).length;
    // Pausado só congela o que ainda não venceu: o passado continua devendo.
    const congelado = contrato.status === 'pausado' && vence > hoje;
    lista.push({
      mes,
      vence,
      valor: contrato.valor,
      pago: Boolean(pago),
      pagoEm: pago ? pago.em : null,
      valorPago: pago ? pago.valor : null,
      entregues,
      entregasPorCiclo: contrato.entregasPorCiclo,
      estado: pago ? 'pago' : congelado ? 'pausado' : vence < hoje ? 'atrasado' : mes === mesAtual ? 'aberto' : 'futuro',
    });
  }
  return lista;
}

/** O ciclo de um mês (o atual, por padrão), ou `null` se o contrato não cobre esse mês. */
function cicloDo(contrato, mes, { hoje = tempo.hoje() } = {}) {
  return ciclos(contrato, { hoje, mesesAFrente: 12 }).find((c) => c.mes === mes) || null;
}

function registrarPagamento(base, id, { mes = tempo.mesAtual(), valor = null, em = tempo.hoje() } = {}) {
  const c = buscar(base, id);
  if (!/^\d{4}-\d{2}$/.test(String(mes))) throw new Error(`mês inválido: "${mes}". Use AAAA-MM.`);
  if (c.pagamentos.some((x) => x.mes === mes)) throw new Error(`a mensalidade de ${tempo.mesCurto(mes)} já está registrada`);
  const v = valor === null || valor === undefined || valor === '' ? c.valor : numeroBR(valor);
  if (!Number.isFinite(v) || v <= 0) throw new Error('valor do pagamento inválido');
  c.pagamentos.push({ mes, valor: r2(v), em: tempo.exigirData(em) });
  c.pagamentos.sort((a, b) => a.mes.localeCompare(b.mes));
  return c;
}

function registrarEntrega(base, id, { titulo, em = tempo.hoje(), tipo = 'post', link = '' } = {}) {
  const c = buscar(base, id);
  const t = String(titulo || '').trim();
  if (!t) throw new Error('a entrega precisa de um título — é assim que você a reconhece depois');
  const e = { titulo: t, tipo: String(tipo || 'post').trim(), em: tempo.exigirData(em), link: String(link || '').trim() };
  c.entregas.push(e);
  c.entregas.sort((a, b) => a.em.localeCompare(b.em));
  return e;
}

/** Mais meses no mesmo contrato. Sem duração combinada, renovar é só registrar a conversa. */
function renovar(base, id, { meses = 6, em = tempo.hoje() } = {}) {
  const c = buscar(base, id);
  const n = Number(meses);
  if (!Number.isInteger(n) || n <= 0) throw new Error('renovação precisa de um número de meses maior que zero');
  // mesesAFrente: 1 → só o que já correu, do início até o mês de hoje. Com o horizonte
  // padrão (3), renovar por 6 virava 9 meses de contrato.
  c.meses = (c.meses || ciclos(c, { hoje: em, mesesAFrente: 1 }).length) + n;
  c.status = 'ativo';
  c.encerradoEm = null;
  c.historico.push({ texto: `renovado por ${n} ${n === 1 ? 'mês' : 'meses'}`, em: tempo.exigirData(em) });
  return c;
}

function pausar(base, id, { em = tempo.hoje(), motivo = '' } = {}) {
  const c = buscar(base, id);
  c.status = 'pausado';
  c.historico.push({ texto: `pausado${motivo ? ` — ${motivo}` : ''}`, em: tempo.exigirData(em) });
  return c;
}

function retomar(base, id, { em = tempo.hoje() } = {}) {
  const c = buscar(base, id);
  c.status = 'ativo';
  c.encerradoEm = null;
  c.historico.push({ texto: 'retomado', em: tempo.exigirData(em) });
  return c;
}

function encerrar(base, id, { em = tempo.hoje(), motivo = '' } = {}) {
  const c = buscar(base, id);
  c.status = 'encerrado';
  c.encerradoEm = tempo.exigirData(em);
  c.motivo = String(motivo || '').trim() || null;
  c.historico.push({ texto: `encerrado${motivo ? ` — ${motivo}` : ''}`, em: c.encerradoEm });
  return c;
}

/**
 * A receita recorrente — o número que o plano pede ("visão de receita recorrente").
 *
 * `ativo` é o que se repete todo mês enquanto os contratos correrem: é o piso do faturamento,
 * o dinheiro que não precisa ser vendido de novo. `emAtraso` é o que venceu e não entrou, que
 * é a outra metade da mesma pergunta.
 */
function receita(base, { hoje = tempo.hoje() } = {}) {
  const mesAtual = mesDe(hoje);
  let ativo = 0;
  let previstoNoMes = 0;
  let recebidoNoMes = 0;
  let emAtraso = 0;
  let atrasados = 0;
  const ativos = garantir(base).filter((c) => c.status === 'ativo');

  for (const c of garantir(base)) {
    if (c.status === 'ativo') ativo = r2(ativo + c.valor);
    for (const ciclo of ciclos(c, { hoje, mesesAFrente: 1 })) {
      if (ciclo.mes === mesAtual) {
        previstoNoMes = r2(previstoNoMes + ciclo.valor);
        if (ciclo.pago) recebidoNoMes = r2(recebidoNoMes + (ciclo.valorPago || ciclo.valor));
      }
      if (ciclo.estado === 'atrasado') {
        emAtraso = r2(emAtraso + ciclo.valor);
        atrasados += 1;
      }
    }
  }
  return { ativo, contratos: ativos.length, clientes: new Set(ativos.map((c) => c.clienteId)).size, previstoNoMes, recebidoNoMes, faltaNoMes: r2(previstoNoMes - recebidoNoMes), emAtraso, atrasados };
}

/** Os contratos, com o ciclo do mês já resolvido — é o que a lista e a tela mostram. */
function listar(base, { clienteId = null, status = null, hoje = tempo.hoje() } = {}) {
  const clientes = Array.isArray(base.clientes) ? base.clientes : [];
  return garantir(base)
    .filter((c) => (clienteId === null || c.clienteId === clienteId) && (status === null || c.status === status))
    .map((c) => {
      const cliente = clientes.find((x) => x.id === c.clienteId);
      const doMes = cicloDo(c, mesDe(hoje), { hoje });
      const marca = cliente && c.marcaId ? (cliente.marcas || []).find((m) => m.id === c.marcaId) : null;
      const corridos = ciclos(c, { hoje, mesesAFrente: 1 });
      return {
        ...c,
        cliente: cliente ? [cliente.nome, marca ? marca.nome : cliente.empresa].filter(Boolean).join(' · ') : c.clienteId,
        marca: marca ? marca.nome : null,
        cicloDoMes: doMes,
        ciclosCorridos: corridos.length,
        atrasados: corridos.filter((x) => x.estado === 'atrasado').length,
        entreguesNoMes: doMes ? doMes.entregues : 0,
        terminaEm: c.meses ? somarMes(mesDe(c.inicio), c.meses - 1) : null,
      };
    })
    .sort((a, b) => ['ativo', 'pausado', 'encerrado'].indexOf(a.status) - ['ativo', 'pausado', 'encerrado'].indexOf(b.status) || a.cliente.localeCompare(b.cliente, 'pt-BR'));
}

/**
 * A cobrança do mês entra na mesma régua de toques do resto (agenda.js).
 *
 * Roda na abertura da base: o dia 5 chega e a cobrança está lá, sem ninguém ter que "gerar as
 * cobranças do mês". Só nasce quando o ciclo VENCE — cobrar antes do combinado é ruído — e
 * morre sozinha quando o pagamento é registrado.
 *
 * Nada é enviado: vira uma linha em "O que fazer hoje", com a mensagem pronta.
 */
function marcarCobrancas(base, { hoje = tempo.hoje() } = {}) {
  const agenda = require('./agenda');
  const criados = [];
  const existentes = new Set(garantir(base).map((c) => c.id));
  for (const t of agenda.listar(base, { estado: 'pendente' })) {
    if (t.contratoId && !existentes.has(t.contratoId)) agenda.cancelar(base, { contratoId: t.contratoId, motivo: 'contrato apagado' });
  }
  for (const c of garantir(base)) {
    for (const ciclo of ciclos(c, { hoje, mesesAFrente: 1 })) {
      if (ciclo.pago) {
        agenda.cancelar(base, { contratoId: c.id, referencia: ciclo.mes, tipos: ['mensalidade'], motivo: 'mensalidade paga' });
        continue;
      }
      if (c.status !== 'ativo' || ciclo.vence > hoje) continue;
      const cobradoHaPouco = agenda.listar(base, { estado: 'feito' }).some(
        (x) => x.contratoId === c.id && x.referencia === ciclo.mes && x.feitoEm && tempo.diasEntre(x.feitoEm, hoje) < DIAS_ENTRE_COBRANCAS,
      );
      if (cobradoHaPouco) continue;
      criados.push(...agenda.agendar(base, {
        clienteId: c.clienteId,
        contratoId: c.id,
        referencia: ciclo.mes,
        tipos: ['mensalidade'],
        desde: ciclo.vence,
        motivo: `${c.servico} · ${tempo.mesCurto(ciclo.mes)}`,
      }));
    }
  }
  return criados;
}

function marcaDo(base, contrato) {
  const cliente = (base.clientes || []).find((x) => x.id === contrato.clienteId);
  if (!cliente) return null;
  return (cliente.marcas || []).find((m) => m.id === contrato.marcaId) || null;
}

/** O que a mensagem de cobrança precisa saber — usado pelo funil e pela CLI. */
function dadosDaCobranca(base, contratoId, mes, { hoje = tempo.hoje() } = {}) {
  const c = buscar(base, contratoId);
  const ciclo = cicloDo(c, mes, { hoje }) || { valor: c.valor, entregues: 0, entregasPorCiclo: c.entregasPorCiclo };
  const marca = marcaDo(base, c);
  return {
    contrato: c,
    marca,
    mensalidade: { valor: ciclo.valor, mes, mesTexto: tempo.mesCurto(mes), servico: c.servico, entregues: ciclo.entregues, entregasPorCiclo: ciclo.entregasPorCiclo },
  };
}

function apagar(base, id, { mesmoAssim = false } = {}) {
  const c = buscar(base, id);
  if (!mesmoAssim && (c.pagamentos || []).length) {
    throw new Error(`o contrato de ${c.servico || c.id} tem ${c.pagamentos.length} mês(es) pago(s) — encerre em vez de apagar, ou apague mesmo assim`);
  }
  base.contratos = garantir(base).filter((x) => x !== c);
  require('./agenda').cancelar(base, { contratoId: c.id, motivo: 'contrato apagado' });
  return c;
}

module.exports = {
  STATUS,
  apagar,
  MESES_SEM_FIM,
  DIAS_ENTRE_COBRANCAS,
  garantir,
  buscar,
  criar,
  daProposta,
  ciclos,
  cicloDo,
  vencimentoDo,
  somarMes,
  registrarPagamento,
  registrarEntrega,
  renovar,
  pausar,
  retomar,
  encerrar,
  receita,
  listar,
  marcarCobrancas,
  dadosDaCobranca,
  marcaDo,
};
