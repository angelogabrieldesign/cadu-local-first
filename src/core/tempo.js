'use strict';

/**
 * O tempo, num lugar só.
 *
 * Tudo que precisa saber "quando" passa por aqui. `DESIGN_HOJE` permite congelar o
 * relógio nos testes, que é o que torna possível testar prazo de verdade em vez de
 * afirmar coisas que passam em qualquer implementação.
 */

const FUSO = 'America/Bahia';

function hoje() {
  if (process.env.DESIGN_HOJE) return process.env.DESIGN_HOJE.slice(0, 10);
  return new Intl.DateTimeFormat('sv-SE', { timeZone: FUSO }).format(new Date());
}

/** Agora, com hora: AAAA-MM-DDTHH:MM. */
function agora() {
  if (process.env.DESIGN_HOJE) return process.env.DESIGN_HOJE;
  const f = new Intl.DateTimeFormat('sv-SE', {
    timeZone: FUSO,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return f.format(new Date()).replace(' ', 'T');
}

function mesAtual() {
  return hoje().slice(0, 7);
}

/** Dias de `de` até `ate`. Negativo quer dizer que já passou. */
function diasEntre(de, ate) {
  const a = Date.UTC(...de.slice(0, 10).split('-').map(Number).map((v, i) => (i === 1 ? v - 1 : v)));
  const b = Date.UTC(...ate.slice(0, 10).split('-').map(Number).map((v, i) => (i === 1 ? v - 1 : v)));
  return Math.round((b - a) / 86400000);
}

const diasAte = (data) => diasEntre(hoje(), data);

/**
 * Quando um vencimento que cai no dia N deste mês acontece.
 *
 * Se o dia já passou neste mês, o próximo é no mês que vem. E se o mês não tem esse dia
 * — dia 31 em fevereiro —, cai no último dia do mês, que é o que os bancos fazem.
 */
function proximoDiaDoMes(dia, referencia = hoje()) {
  const [a, m] = referencia.split('-').map(Number);
  const diaHoje = Number(referencia.slice(8, 10));
  const avanca = dia < diaHoje ? 1 : 0;
  const total = a * 12 + (m - 1) + avanca;
  const ano = Math.floor(total / 12);
  const mes = (total % 12) + 1;
  const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const d = Math.min(dia, ultimo);
  return `${ano}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/**
 * O mês seguinte a `mes` (AAAA-MM). Sem argumento, o mês seguinte ao de hoje.
 */
function mesSeguinte(mes = mesAtual()) {
  const [a, m] = mes.slice(0, 7).split('-').map(Number);
  const total = a * 12 + (m - 1) + 1;
  const ano = Math.floor(total / 12);
  const proximo = (total % 12) + 1;
  return `${ano}-${String(proximo).padStart(2, '0')}`;
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

function curta(data) {
  const [, m, d] = data.slice(0, 10).split('-');
  return `${d}/${m}`;
}

function curtaComAno(data) {
  const [a, m, d] = data.slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
}

function mesCurto(mes) {
  const [a, m] = mes.split('-').map(Number);
  return `${MESES[m - 1]}/${String(a).slice(2)}`;
}

/**
 * Como um humano diria a distância até uma data.
 */
function quando(data) {
  const d = diasAte(data);
  if (d === 0) return 'hoje';
  if (d === 1) return 'amanhã';
  if (d === -1) return 'ontem';
  if (d < 0) return `há ${-d} dias`;
  if (d < 7) return `em ${d} dias`;
  if (d < 14) return 'na semana que vem';
  if (d < 31) return `em ${Math.round(d / 7)} semanas`;
  if (d < 365) return `em ${Math.round(d / 30)} meses`;
  return `em ${Math.round(d / 365)} ${Math.round(d / 365) === 1 ? 'ano' : 'anos'}`;
}

function somarDiasUteis(data, dias) {
  const [a, m, d] = exigirData(data).split('-').map(Number);
  const dt = new Date(Date.UTC(a, m - 1, d));
  let faltam = Math.max(0, Number(dias) || 0);
  while (faltam > 0) {
    dt.setUTCDate(dt.getUTCDate() + 1);
    const dia = dt.getUTCDay();
    if (dia >= 1 && dia <= 5) faltam -= 1;
  }
  return dt.toISOString().slice(0, 10);
}

/**
 * A urgência de um vencimento.
 *
 * Os cortes existem para a tela poder ordenar e colorir sem repetir a regra: vencido é
 * problema, hoje e amanhã pedem ação, a semana pede atenção, o resto é informação.
 */
function urgencia(data) {
  const d = diasAte(data);
  if (d < 0) return 'vencido';
  if (d <= 1) return 'agora';
  if (d <= 7) return 'semana';
  if (d <= 31) return 'mes';
  return 'longe';
}

/**
 * Soma `n` meses a uma data ISO completa. Aceita `n` negativo.
 *
 * Quando o dia não existe no mês de destino — 31 de janeiro + 1 mês, e fevereiro não tem
 * dia 31 —, cai no ÚLTIMO dia do mês de destino. É a mesma borda que `proximoDiaDoMes()`
 * já resolve logo acima, e repetir a regra aqui é de propósito: um segundo comportamento
 * de borda no mesmo módulo seria pior que a repetição.
 */
function somarMeses(data, n) {
  const d = exigirData(data);
  const [a, m, dia] = d.split('-').map(Number);
  const total = a * 12 + (m - 1) + Number(n);
  const ano = Math.floor(total / 12);
  const mes = (total % 12) + 1;
  const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const diaFinal = Math.min(dia, ultimo);
  return `${ano}-${String(mes).padStart(2, '0')}-${String(diaFinal).padStart(2, '0')}`;
}

/**
 * A data existe mesmo?
 *
 * Mora aqui porque a mesma validação já estava escrita à mão em `payback.adicionarGanho`,
 * e data inválida ali contamina a média mensal do zero a zero em silêncio.
 */
function exigirData(data) {
  const d = String(data ?? '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) {
    throw new Error(`data inválida: "${data}". Use AAAA-MM-DD.`);
  }
  const [ano, mes, dia] = d.split('-').map(Number);
  const dt = new Date(Date.UTC(ano, mes - 1, dia));
  if (
    dt.getUTCFullYear() !== ano ||
    dt.getUTCMonth() !== mes - 1 ||
    dt.getUTCDate() !== dia
  ) {
    throw new Error(`data inexistente: "${data}".`);
  }
  return d;
}

function minutosEntre(de, ate) {
  const ms = (t) => {
    const m = String(t || '').match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)) : NaN;
  };
  const d = (ms(ate) - ms(de)) / 60000;
  return Number.isFinite(d) ? d : Infinity;
}

module.exports = {
  FUSO,
  minutosEntre,
  hoje,
  agora,
  mesAtual,
  diasEntre,
  diasAte,
  proximoDiaDoMes,
  mesSeguinte,
  curta,
  curtaComAno,
  mesCurto,
  quando,
  urgencia,
  exigirData,
  somarMeses,
  somarDiasUteis,
};
