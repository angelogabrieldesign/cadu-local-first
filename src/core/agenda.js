'use strict';

const tempo = require('./tempo');

/**
 * **Depois da entrega** (D+7 depoimento, D+45 como está indo, D+180 reativar): vender para
 * quem já comprou converte muito mais que abrir um cliente novo, e 41% do trabalho de
 * freelancer vem da base antiga. Sem data, isso vira "um dia eu chamo" — e não chama.
 */

const TIPOS = {
  'proposta-d1': { rotulo: 'Lembrete do dia seguinte', dias: 1, mensagem: 'abriu' },
  'proposta-d3': { rotulo: 'Segundo toque', dias: 3, mensagem: 'abriu' },
  'proposta-d7': { rotulo: 'Uma semana sem resposta', dias: 7, mensagem: 'abriu' },
  'proposta-d14': { rotulo: 'Duas semanas', dias: 14, mensagem: 'abriu' },
  'proposta-d30': { rotulo: 'Último toque do mês', dias: 30, mensagem: 'venceu' },
  depoimento: { rotulo: 'Pedir depoimento e indicação', dias: 7, mensagem: 'depoimento' },
  oportunidade: { rotulo: 'Ver como está indo e oferecer o próximo passo', dias: 45, mensagem: 'oportunidade' },
  reativar: { rotulo: 'Reativar: faz tempo que não conversam', dias: 180, mensagem: 'reativar' },
  mensalidade: { rotulo: 'Cobrar a mensalidade', dias: 0, mensagem: 'mensalidade' },

  /**
   * O primeiro toque é no dia seguinte, porque é aí que a pessoa ainda lembra do link. Depois
   * espaça: quem não respondeu em três dias não vai responder por insistência diária, e sim
   * porque alguém ofereceu ajuda — que é o que a mensagem faz.
   */
  'briefing-d1': { rotulo: 'Briefing parado desde ontem', dias: 1, mensagem: 'briefing-cobrar' },
  'briefing-d3': { rotulo: 'Briefing parado há 3 dias', dias: 3, mensagem: 'briefing-cobrar' },
  'briefing-d7': { rotulo: 'Briefing parado há uma semana', dias: 7, mensagem: 'briefing-cobrar' },
  'briefing-recebido': { rotulo: 'Briefing chegou: agradeça e combine o prazo', dias: 0, mensagem: 'briefing-recebido' },
};

const CADENCIA_PROPOSTA = ['proposta-d1', 'proposta-d3', 'proposta-d7', 'proposta-d14', 'proposta-d30'];
const CADENCIA_POS_VENDA = ['depoimento', 'oportunidade', 'reativar'];
const CADENCIA_BRIEFING = ['briefing-d1', 'briefing-d3', 'briefing-d7'];

const ESTADOS = { pendente: 'Pendente', feito: 'Feito', cancelado: 'Cancelado' };

function garantir(base) {
  if (!Array.isArray(base.toques)) base.toques = [];
  return base.toques;
}

function buscar(base, id) {
  const t = garantir(base).find((x) => x.id === id);
  if (!t) throw new Error(`toque "${id}" não encontrado — veja com: toque lista`);
  return t;
}

function proximoId(base) {
  const nums = garantir(base).map((t) => Number(String(t.id).replace(/^t/, ''))).filter(Number.isFinite);
  return `t${nums.length ? Math.max(...nums) + 1 : 1}`;
}

const somarDias = (data, n) => {
  const [a, m, d] = tempo.exigirData(data).split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
};

/**
 * Agenda uma régua inteira a partir de uma data.
 *
 * Reagendar a mesma régua não duplica: o toque já existente (e ainda pendente) fica onde
 * está. Publicar a proposta de novo, ou registrar o pagamento duas vezes, não pode encher a
 * lista de repetidos — isso mataria a confiança na própria lista.
 */
function agendar(base, { clienteId, propostaNumero = null, contratoId = null, referencia = null, tipos, desde = tempo.hoje(), motivo = '' }) {
  const criados = [];
  for (const tipo of tipos) {
    const regra = TIPOS[tipo];
    if (!regra) throw new Error(`tipo de toque desconhecido: "${tipo}"`);
    // Com `referencia` (o mês do contrato), o que não pode repetir é o par contrato+mês: a
    // cobrança de setembro e a de outubro são dois toques, mas cada uma nasce uma vez só.
    const jaTem = garantir(base).some((t) =>
      t.tipo === tipo && t.estado === 'pendente' &&
      (referencia === null
        ? t.propostaNumero === propostaNumero && t.clienteId === clienteId
        : t.contratoId === contratoId && t.referencia === referencia));
    if (jaTem) continue;
    const t = {
      id: proximoId(base),
      clienteId,
      propostaNumero,
      contratoId,
      referencia,
      tipo,
      rotulo: regra.rotulo,
      quando: somarDias(desde, regra.dias),
      estado: 'pendente',
      motivo,
      criadoEm: tempo.agora(),
      feitoEm: null,
      nota: '',
    };
    garantir(base).push(t);
    criados.push(t);
  }
  return criados;
}

/**
 * Cancela o que ficou sem sentido — a proposta foi aceita, recusada, ou o cliente respondeu.
 * Cancelar é melhor que apagar: dá para olhar depois e ver que a régua parou porque fechou,
 * e não porque alguém esqueceu.
 */
function cancelar(base, { propostaNumero = null, clienteId = null, contratoId = null, referencia = null, tipos = null, motivo = '' }) {
  const alvo = garantir(base).filter(
    (t) =>
      t.estado === 'pendente' &&
      (propostaNumero === null || t.propostaNumero === propostaNumero) &&
      (clienteId === null || t.clienteId === clienteId) &&
      (contratoId === null || t.contratoId === contratoId) &&
      (referencia === null || t.referencia === referencia) &&
      (tipos === null || tipos.includes(t.tipo)),
  );
  for (const t of alvo) {
    t.estado = 'cancelado';
    t.nota = motivo || t.nota;
  }
  return alvo;
}

function cancelarToque(base, id, { motivo = '' } = {}) {
  const x = buscar(base, id);
  const doBriefing = typeof x.referencia === 'string' && x.referencia.startsWith('briefing:');
  cancelar(base, { clienteId: x.clienteId, propostaNumero: x.propostaNumero, referencia: doBriefing ? x.referencia : null, tipos: [x.tipo], motivo });
  return x;
}

function marcarFeito(base, id, { nota = '', em = tempo.hoje() } = {}) {
  const t = buscar(base, id);
  t.estado = 'feito';
  t.feitoEm = tempo.exigirData(em);
  if (nota) t.nota = String(nota).trim();
  return t;
}

/** Adia. O padrão é três dias: "hoje não dá" quase nunca quer dizer "amanhã". */
function adiar(base, id, { dias = 3, para = null } = {}) {
  const t = buscar(base, id);
  if (t.estado !== 'pendente') throw new Error('só toque pendente se adia');
  t.quando = para ? tempo.exigirData(para) : somarDias(t.quando < tempo.hoje() ? tempo.hoje() : t.quando, Number(dias));
  return t;
}

/**
 * O que está na hora — hoje e o que ficou para trás.
 *
 * Atrasado vem primeiro: um toque de três dias atrás é mais urgente que o de hoje, e enterrar
 * o atraso no meio da lista é como não ter lista.
 */
function pendentes(base, { hoje = tempo.hoje(), ate = null } = {}) {
  const limite = ate || hoje;
  return garantir(base)
    .filter((t) => t.estado === 'pendente' && t.quando <= limite)
    .map((t) => ({ ...t, atrasado: t.quando < hoje, diasDeAtraso: tempo.diasEntre(t.quando, hoje) }))
    .sort((a, b) => a.quando.localeCompare(b.quando));
}

function proximos(base, { hoje = tempo.hoje(), dias = 14 } = {}) {
  const limite = somarDias(hoje, dias);
  return garantir(base)
    .filter((t) => t.estado === 'pendente' && t.quando > hoje && t.quando <= limite)
    .sort((a, b) => a.quando.localeCompare(b.quando));
}

function listar(base, { clienteId = null, estado = null } = {}) {
  return garantir(base)
    .filter((t) => (clienteId === null || t.clienteId === clienteId) && (estado === null || t.estado === estado))
    .slice()
    .sort((a, b) => b.quando.localeCompare(a.quando));
}

module.exports = { TIPOS, CADENCIA_PROPOSTA, CADENCIA_POS_VENDA, CADENCIA_BRIEFING, ESTADOS, garantir, buscar, agendar, cancelar, cancelarToque, marcarFeito, adiar, pendentes, proximos, listar, somarDias };
