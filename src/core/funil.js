'use strict';

const tempo = require('./tempo');
const propostas = require('./propostas');
const followup = require('./followup');

/**
 * Tudo aqui lê `p.acompanhamento`, que `proposta sincronizar` traz da Cloudflare. Sem
 * sincronizar, as pendências de abertura e aceite simplesmente não aparecem — o app não
 * inventa que o cliente não abriu.
 */

/** Dias sem resposta depois da última abertura (ou da publicação) até virar pendência. */
const { DIAS_SEM_RESPOSTA } = followup;

/** Data em Salvador de um instante ISO em UTC (o site grava em UTC). */
function diaEmSalvador(iso) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: tempo.FUSO }).format(new Date(iso));
}

const clienteDe = (p) => [p.cliente.nome, p.cliente.empresa].filter(Boolean).join(' · ');
const noAr = (p, hoje) => Boolean(p.publicacao && !p.publicacao.retiradaEm) && p.validaAte >= hoje;

/**
 * As pendências, da mais urgente para a menos. `prioridade`: 1 aceite para confirmar,
 * 2 vence hoje/amanhã, 3 abriu e não respondeu / nunca abriu, 4 venceu há pouco.
 */
function pendencias(base, { hoje = tempo.hoje(), marca = require('./marca').MARCA } = {}) {
  const lista = [];
  for (const p of propostas.listar(base, { hoje })) {
    const ac = p.acompanhamento || {};
    const aceites = Array.isArray(ac.aceites) ? ac.aceites : [];
    const visitas = ac.visitas || null;
    const dias = tempo.diasEntre(hoje, p.validaAte);
    const item = (prioridade, tipo, texto) => lista.push({ prioridade, tipo, numero: p.numero, cliente: clienteDe(p), texto, followup: followup.paraProposta(base, p, { marca, hoje, tipo }) });

    if ((p.estado === 'aberta' || p.estado === 'vencida') && aceites.length) {
      const ultimo = aceites[aceites.length - 1];
      item(1, 'aceite', `aceite recebido em ${tempo.curtaComAno(diaEmSalvador(ultimo.em))}: ${ultimo.opcao} — confirme se fechou`);
      continue;
    }
    if (p.estado === 'aberta' && noAr(p, hoje)) {
      if (dias <= 1) item(2, 'vence', `${propostas.prazoTexto(dias)} — chame antes que saia do ar`);
      if (visitas && visitas.total > 0) {
        const semResposta = tempo.diasEntre(diaEmSalvador(visitas.ultima), hoje);
        if (semResposta >= DIAS_SEM_RESPOSTA) {
          item(3, 'abriu', `abriu ${visitas.total} ${visitas.total === 1 ? 'vez' : 'vezes'}, a última há ${semResposta} dias, e não respondeu`);
        }
      } else if (ac.sincronizadoEm && p.publicacao.publicadaEm) {
        const desde = tempo.diasEntre(p.publicacao.publicadaEm.slice(0, 10), hoje);
        if (desde >= DIAS_SEM_RESPOSTA) item(3, 'nunca-abriu', `publicada há ${desde} dias e ainda não foi aberta — confira se o link chegou`);
      }
    }
    if (p.estado === 'vencida' && dias >= -3) item(4, 'venceu', `${propostas.prazoTexto(dias)} sem resposta — renovar?`);
  }
  juntarToques(base, lista, { hoje, marca });
  juntarDemandas(base, lista, { hoje });
  return lista.sort((a, b) => a.prioridade - b.prioridade);
}

/**
 * Junta a régua de toques (`agenda.js`) às pendências.
 *
 * Toque atrasado sobe para a prioridade 2: passou da data combinada, e a pesquisa é clara de
 * que o segundo e o terceiro toque são onde a venda acontece.
 */
const textoDoToque = (t) =>
  (t.atrasado
    ? `${t.rotulo.toLowerCase()} — combinado para ${tempo.curta(t.quando)}, há ${t.diasDeAtraso} ${t.diasDeAtraso === 1 ? 'dia' : 'dias'}`
    : `${t.rotulo.toLowerCase()} — é hoje`);

function alvoDoToque(base, t, { hoje = tempo.hoje() } = {}) {
  const clientes = Array.isArray(base.clientes) ? base.clientes : [];
  const p = t.propostaNumero ? propostas.garantir(base).find((x) => x.numero === t.propostaNumero) : null;
  const c = clientes.find((x) => x.id === t.clienteId);
  if (!p && !c) return null;

  // Um lembrete sem contrato não pode derrubar a tela inteira: sai sem os dados da cobrança.
  const contratos = require('./contratos');
  const temContrato = t.contratoId && contratos.garantir(base).some((x) => x.id === t.contratoId);
  const cobranca = temContrato ? contratos.dadosDaCobranca(base, t.contratoId, t.referencia, { hoje }) : null;
  const doBriefing = String(t.tipo).startsWith('briefing') ? dadosDoBriefing(base, t, { hoje }) : null;
  const base_ = p || { numero: null, clienteId: c.id, cliente: { nome: c.nome, empresa: c.empresa, contato: c.contato }, publicacao: null, validaAte: hoje, acompanhamento: {} };

  return {
    alvo: { ...base_, mensalidade: cobranca ? cobranca.mensalidade : null, ...(doBriefing || {}) },
    proposta: p,
    cliente: c,
    marcaDaCobranca: cobranca ? cobranca.marca : null,
  };
}

const refDeBriefing = (t) => (typeof t.referencia === 'string' && t.referencia.startsWith('briefing:') ? t.referencia : null);

function juntarToques(base, lista, { hoje, marca }) {
  const agenda = require('./agenda');
  const clientes = Array.isArray(base.clientes) ? base.clientes : [];

  for (const t of agenda.pendentes(base, { hoje })) {
    const doBriefing = refDeBriefing(t);
    const jaTem = doBriefing
      ? lista.find((x) => x.referencia === doBriefing)
      : t.propostaNumero ? lista.find((x) => x.numero === t.propostaNumero && !x.referencia) : null;
    if (jaTem) {
      // Dois toques da mesma proposta (o de ontem e o de três dias atrás) são UMA conversa.
      // Quando a linha já era de um toque, o mais recente manda: dizer "parado desde ontem"
      // quando faz três dias envelhece a lista e tira a razão de acreditar nela.
      if (jaTem.toqueId) {
        jaTem.tipo = t.tipo;
        jaTem.texto = textoDoToque(t);
      }
      jaTem.toqueId = t.id;
      jaTem.toque = t.rotulo;
      if (t.atrasado) jaTem.prioridade = Math.min(jaTem.prioridade, 2);
      continue;
    }
    const montado = alvoDoToque(base, t, { hoje });
    if (!montado) continue;
    const { alvo, proposta: p, cliente: c, marcaDaCobranca } = montado;
    const tipoMensagem = agenda.TIPOS[t.tipo].mensagem;
    lista.push({
      prioridade: t.atrasado ? 2 : 3,
      tipo: t.tipo,
      toqueId: t.id,
      toque: t.rotulo,
      numero: t.propostaNumero,
      referencia: doBriefing,
      // Na cobrança, a empresa é a do CONTRATO: o mesmo cliente pode ter duas.
      cliente: marcaDaCobranca ? [c.nome, marcaDaCobranca.nome].filter(Boolean).join(' · ') : p ? clienteDe(p) : [c.nome, c.empresa].filter(Boolean).join(' · '),
      texto: textoDoToque(t),
      followup: followup.paraProposta(base, alvo, { marca, hoje, tipo: tipoMensagem }),
    });
  }
}

/**
 * A régua de toques cuida do lado comercial; isto cuida da entrega. Prioridade 2 quando
 * atrasou: prazo estourado com o cliente esperando é tão urgente quanto proposta vencendo.
 */
function juntarDemandas(base, lista, { hoje }) {
  const projetos = require('./projetos');
  for (const d of projetos.paraHoje(base, { hoje })) {
    lista.push({
      prioridade: d.atrasada ? 2 : 3,
      tipo: 'demanda',
      projetoId: d.projetoId,
      demandaId: d.demandaId,
      numero: null,
      cliente: d.cliente,
      texto: d.atrasada
        ? `${d.titulo} — ${projetos.ROTULOS[d.etapa].toLowerCase()}, venceu ${tempo.curta(d.prazo)} (há ${d.diasDeAtraso} ${d.diasDeAtraso === 1 ? 'dia' : 'dias'})`
        : `${d.titulo} — ${projetos.ROTULOS[d.etapa].toLowerCase()}, entrega hoje`,
      followup: null,
    });
  }
}

function dadosDoBriefing(base, toque, { hoje }) {
  const briefings = Array.isArray(base.briefings) ? base.briefings : [];
  const ref = refDeBriefing(toque);
  const p = toque.propostaNumero ? propostas.garantir(base).find((x) => x.numero === toque.propostaNumero) : null;
  const b = ref ? briefings.find((x) => x.id === ref.slice(9)) : p ? require('./briefing').briefingDaVenda(base, p) : null;

  const escolhida = p && p.escolha ? p.opcoes.find((o) => o.nome === p.escolha.opcao) : null;
  const prazoDias = escolhida ? escolhida.prazoDias : p ? Math.max(0, ...p.opcoes.map((o) => o.prazoDias || 0)) : 0;
  const enviadoEm = b && b.publicacao ? String(b.publicacao.publicadaEm).slice(0, 10) : null;

  return {
    briefingUrl: b && b.publicacao && !b.publicacao.retiradaEm ? b.publicacao.url : '',
    diasNoBriefing: enviadoEm ? tempo.diasEntre(enviadoEm, hoje) : 0,
    prazoDias,
    entregaPrevista: prazoDias ? tempo.somarDiasUteis(hoje, prazoDias) : null,
  };
}

/** O menor valor da proposta, separado em único e mensal — "quanto está na mesa", por baixo. */
/** A menor opção com preço. Opção "a consultar" não entra: não há valor para somar na mesa. */
function menorOpcao(p) {
  const comPreco = p.opcoes.filter((o) => o.valor !== null && o.valor !== undefined);
  if (!comPreco.length) return { unico: 0, mensal: 0 };
  const menor = comPreco.reduce((m, o) => (o.valor < m.valor ? o : m), comPreco[0]);
  return menor.recorrencia === 'mensal' ? { unico: 0, mensal: menor.valor } : { unico: menor.valor, mensal: 0 };
}

const r2 = (n) => Math.round(n * 100) / 100;

/**
 * Os números do funil. A conversão conta só propostas que já tiveram desfecho (aprovada,
 * recusada ou vencida): uma proposta enviada ontem ainda não perdeu nada.
 */
function numeros(base, { hoje = tempo.hoje() } = {}) {
  const todas = propostas.listar(base, { hoje });
  const por = (estado) => todas.filter((p) => p.estado === estado);
  const aprovadas = por('aprovada');
  const decididas = aprovadas.length + por('recusada').length + por('vencida').length;
  const soma = (lista, fn) => lista.reduce((t, p) => { const v = fn(p); return { unico: t.unico + v.unico, mensal: t.mensal + v.mensal }; }, { unico: 0, mensal: 0 });
  const naMesa = soma(por('aberta'), menorOpcao);
  // Fechado: o que o cliente escolheu, quando o aceite foi confirmado; sem escolha, a menor opção.
  const fechado = soma(aprovadas, (p) => (p.escolha ? { unico: p.escolha.unico, mensal: p.escolha.mensal } : menorOpcao(p)));
  const enviadas = todas.filter((p) => p.publicacao);
  const abertas = enviadas.filter((p) => p.acompanhamento && p.acompanhamento.visitas && p.acompanhamento.visitas.total > 0);
  return {
    total: todas.length,
    enviadas: enviadas.length,
    abertasPeloCliente: abertas.length,
    ativas: por('aberta').length,
    aprovadas: aprovadas.length,
    recusadas: por('recusada').length,
    vencidas: por('vencida').length,
    conversao: decididas ? Math.round((aprovadas.length / decididas) * 100) : null,
    naMesa: { unico: r2(naMesa.unico), mensal: r2(naMesa.mensal) },
    fechado: { unico: r2(fechado.unico), mensal: r2(fechado.mensal) },
    ticketMedioUnico: aprovadas.length && fechado.unico ? r2(fechado.unico / aprovadas.filter((p) => (p.escolha ? p.escolha.unico : menorOpcao(p).unico) > 0).length) : null,
  };
}

function faseDoCliente(base, clienteId) {
  const doCliente = propostas.garantir(base).filter((p) => p.clienteId === clienteId);
  if (!doCliente.length) return null;
  const briefings = Array.isArray(base.briefings) ? base.briefings : [];

  // A proposta mais recente manda: é nela que o trabalho de hoje está.
  const aprovadas = doCliente.filter((p) => p.status === 'aprovada');
  const p = aprovadas[aprovadas.length - 1] || doCliente[doCliente.length - 1];
  const b = briefings.length ? require('./briefing').briefingDaVenda(base, p) : null;
  const r = propostas.recebido(p);

  if (p.status !== 'aprovada') {
    const estado = propostas.estadoDe(p);
    if (estado === 'vencida') return { fase: 'vencida', rotulo: 'Proposta vencida', numero: p.numero };
    if (estado === 'recusada') return { fase: 'recusada', rotulo: 'Proposta recusada', numero: p.numero };
    return { fase: 'proposta', rotulo: 'Proposta enviada', numero: p.numero };
  }
  const projetos = require('./projetos');
  const projeto = projetos.garantir(base).find((x) => x.propostaNumero === p.numero && x.status === 'aberto');
  const andou = projeto ? projetos.andamento(projeto) : null;

  if (!r.comecou) return { fase: 'aguardando-pagamento', rotulo: 'Fechado · aguardando pagamento', numero: p.numero };
  if (!b || !b.respondidoEm) return { fase: 'briefing', rotulo: b && b.publicacao ? 'No briefing' : 'Pago · falta mandar o briefing', numero: p.numero };
  if (briefingIncompleto(b)) return { fase: 'briefing', rotulo: 'Briefing respondido em parte', numero: p.numero };
  if (!r.quitado) return { fase: 'producao', rotulo: andou && andou.total ? `Em produção · ${andou.prontas} de ${andou.total}` : 'Em produção', numero: p.numero, projetoId: projeto ? projeto.id : null };
  return { fase: 'entrega', rotulo: 'Pago por inteiro · entrega', numero: p.numero };
}

/** Sem exigir o módulo de briefing aqui: o que interessa é se sobrou obrigatória sem resposta. */
function briefingIncompleto(b) {
  const respostas = b.respostas || {};
  return (b.perguntas || []).some((pergunta) => {
    if (!pergunta.obrigatoria) return false;
    const v = respostas[pergunta.id];
    if (v === undefined || v === null) return true;
    return Array.isArray(v) ? v.length === 0 : !String(v).trim();
  });
}

module.exports = {
  alvoDoToque,
  faseDoCliente, DIAS_SEM_RESPOSTA, diaEmSalvador, pendencias, numeros, menorOpcao };
