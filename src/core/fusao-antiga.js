'use strict';

/**
 * A fusão da sincronia para o que uma versão anterior, com agentes de IA, deixou na base: a análise do
 * briefing, as rodadas do projeto, as pautas e os dias de prospecção. O app não cria mais nada disso,
 * mas a cópia de um computador não pode apagar o que o outro guardou. Sem esses dados, cada função
 * devolve `vindo`: o MESMO objeto diz ao `sincronia.aplicar` que não há nada a subir de volta.
 */

const crypto = require('node:crypto');

const tempo = require('./tempo');
const projetos = require('./projetos');

const obj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const lista = (v) => (Array.isArray(v) ? v : []);
const sha1 = (v) => crypto.createHash('sha1').update(JSON.stringify(v)).digest('hex');

/** Trabalho em andamento mais velho que isto é de um computador que parou no meio. */
const ANALISE_MINUTOS = 25;
const RODADA_MINUTOS = 12;
const analiseVelha = (a, em) => tempo.minutosEntre(a.em, em) >= ANALISE_MINUTOS;
const rodadaVelha = (r, em) => tempo.minutosEntre(r.em, em) >= RODADA_MINUTOS;

// ── a análise do briefing ────────────────────────────────────────────────────

const POSTO_DA_ANALISE = { pronta: 4, analisando: 3, erro: 2, fila: 1 };
function mesclarAnalise(local, vindo, opcoes = {}) {
  const fica = mesclarEstado(local, vindo, opcoes);
  return mesclarEscolha(fica, fica === vindo ? local : vindo);
}

function mesclarEscolha(fica, outro) {
  if (!obj(fica) || !obj(outro) || fica.estado !== 'pronta' || outro.estado !== 'pronta') return fica;
  if (fica.em !== outro.em || (fica.maquina || null) !== (outro.maquina || null)) return fica;
  const a = fica.escolhido;
  const b = outro.escolhido;
  if (obj(b) && (!obj(a) || (Number(b.ms) || 0) > (Number(a.ms) || 0))) return { ...fica, escolhido: b };
  return fica;
}

function mesclarEstado(local, vindo, { agora = tempo.agora() } = {}) {
  if (!obj(local) || !local.estado) return vindo;
  if (!obj(vindo) || !vindo.estado) return local;
  const posto = (a) => (a.estado === 'analisando' && analiseVelha(a, agora) ? 1 : POSTO_DA_ANALISE[a.estado] || 0);
  const mesma = (s, y) => obj(s) && s.estado === y.estado && s.em === y.em && (s.maquina || null) === (y.maquina || null) && (s.ms || null) === (y.ms || null);
  const pedido = (x, y) => x.estado === 'fila' && x.refazer && (mesma(x.sobre, y) || (x.ms && y.ms ? x.ms > y.ms : String(x.em || '') > String(y.em || '')));
  if (pedido(vindo, local)) return vindo;
  if (pedido(local, vindo)) return local;
  const d = posto(vindo) - posto(local);
  if (d) return d > 0 ? vindo : local;
  return String(vindo.em || '') >= String(local.em || '') ? vindo : local;
}

// ── as rodadas do projeto ────────────────────────────────────────────────────

function proximoIdDaRodada(rodadas) {
  const nums = rodadas.map((r) => Number(String(r.id).replace(/^rd/, ''))).filter(Number.isFinite);
  return `rd${nums.length ? Math.max(...nums) + 1 : 1}`;
}

const impressaoDaTarefa = (d) => sha1([d.titulo, d.prazo || null, d.descricao || '', d.prioridade || 'normal']);

function porQueFica(d, registro, { rodadaId = null, envios = [] } = {}) {
  if (rodadaId && (!d.origem || d.origem.rodada !== rodadaId)) return 'não é mais desta rodada';
  if (d.origem && d.origem.liberado) return 'você já liberou a copy';
  if (d.origem && d.origem.enviadoEm) return 'você já marcou o rascunho como enviado';
  if (d.etapa !== 'a-fazer') return `você já moveu para ${projetos.ROTULOS[d.etapa] || d.etapa}`;
  if (lista(d.versoes).length) return 'já tem arte';
  if (lista(d.comentarios).length) return 'você já comentou';
  if (lista(d.arquivos).length) return 'já tem arquivo';
  if (d.designerId || String(d.responsavel || '').trim()) return 'já tem designer';
  if (d.custo !== null && d.custo !== undefined) return 'já tem custo';
  if (lista(d.formatos).length && !(registro && Array.isArray(registro.formatos) && [...d.formatos].sort().join(',') === [...registro.formatos].sort().join(','))) return 'já tem formato';
  if (d.risco) return 'recebeu o caminho do risco';
  if (envios.some((e) => lista(e.pecas).some((p) => p.demandaId === d.id))) return 'está num envio de aprovação';
  if (registro && registro.titulo !== undefined && d.titulo !== registro.titulo) return 'você mudou o título';
  if (registro && registro.impressao && impressaoDaTarefa(d) !== registro.impressao) return 'você mudou o prazo, a prioridade ou a descrição';
  return null;
}

const enviosDo = (base, projetoId) => lista(base && base.aprovacoes).filter((e) => e.projetoId === projetoId);

const POSTO_DA_RODADA = { pronta: 4, desfeita: 4, pensando: 3, erro: 2 };
const identidade = (r) => `${r.maquina || ''}|${r.ms || ''}|${r.em || ''}`;
const fechada = (r) => r.estado === 'pronta' || r.estado === 'desfeita';

/** A rodada que fica quando as duas cópias têm a MESMA rodada em estados diferentes. */
function mesclarRodada(local, vindo, agora) {
  const posto = (r) => (r.estado === 'pensando' && rodadaVelha(r, agora) ? 1 : POSTO_DA_RODADA[r.estado] || 0);
  const d = posto(vindo) - posto(local);
  if (d) return d > 0 ? vindo : local;
  if (fechada(local) && fechada(vindo) && local.estado !== vindo.estado) return local.estado === 'desfeita' ? local : vindo;
  // mesmo estado dos dois lados: vale a que vem, como em todo o resto do projeto
  return vindo;
}

/**
 * Devolve `vindo` (o mesmo objeto) quando não há nada a juntar: é o que diz ao `sincronia.aplicar`
 * que não precisa subir nada de volta.
 */
function mesclarProjeto(atual, vindo, { agora = tempo.agora(), base = null } = {}) {
  if (!obj(atual) || !obj(vindo)) return vindo;
  const daqui = lista(atual.rodadas).filter(obj);
  if (!daqui.length) return vindo;
  const dela = lista(vindo.rodadas).filter(obj);
  const porIdentidade = new Map(dela.map((r) => [identidade(r), r]));

  const rodadas = dela.map((r) => ({ ...r }));
  let demandas = lista(vindo.demandas);
  let copiada = false;
  const copiarDemandas = () => {
    if (copiada) return;
    demandas = [...lista(vindo.demandas)];
    copiada = true;
  };
  const proximoIdDeTarefa = () => {
    const nums = [...demandas, ...lista(atual.demandas)].map((d) => Number(String(d.id).replace(/^d/, ''))).filter(Number.isFinite);
    return `d${nums.length ? Math.max(...nums) + 1 : 1}`;
  };
  const envios = enviosDo(base, atual.id);

  for (const local of daqui) {
    const igual = porIdentidade.get(identidade(local));
    const i = igual ? rodadas.findIndex((r) => identidade(r) === identidade(local)) : -1;
    const fica = igual ? mesclarRodada(local, igual, agora) : local;
    let rodada;
    if (igual) {
      // a rodada é a mesma: fica o estado que vence, com o id que veio (a outra máquina pode tê-la renumerado)
      rodada = { ...fica, id: igual.id };
      rodadas[i] = rodada;
    } else {
      rodada = { ...local };
      // mesmo id, outra rodada (as duas máquinas criaram sem se ver): a daqui ganha o próximo livre
      if (rodadas.some((r) => r.id === rodada.id)) rodada.id = proximoIdDaRodada([...rodadas, ...daqui]);
      rodadas.push(rodada);
    }
    const trocouDeId = rodada.id !== local.id;

    const elaNaoConheceFechada = !igual || !fechada(igual);
    if (fica === local && (local.estado === 'pronta' || (local.estado === 'desfeita' && elaNaoConheceFechada))) {
      const tarefas = lista(local.tarefas).map((t) => ({ ...t }));
      for (const t of tarefas) {
        const d = lista(atual.demandas).find((x) => x.id === t.demandaId && x.origem && x.origem.rodada === local.id);
        if (!d) continue;
        const jaVeio = demandas.find((x) => x.id === d.id);
        // a mesma tarefa já veio (a cópia tem a rodada, ainda sem saber que ficou pronta): vale a que veio.
        // Sem a rodada do lado de lá (`igual`), tarefa com o mesmo id é OUTRA tarefa, mesmo dizendo "rd2"
        if (igual && jaVeio && jaVeio.origem && jaVeio.origem.rodada === igual.id) {
          if (trocouDeId) {
            copiarDemandas();
            demandas[demandas.indexOf(jaVeio)] = { ...jaVeio, origem: { ...jaVeio.origem, rodada: rodada.id } };
          }
          continue;
        }
        copiarDemandas();
        const nova = { ...d, origem: { ...d.origem, rodada: rodada.id } };
        if (jaVeio) {
          const antigo = nova.id;
          nova.id = proximoIdDeTarefa();
          t.demandaId = nova.id;
          // a lista de mantidas da rodada desfeita acompanha o id novo
          if (Array.isArray(rodada.mantidas)) rodada.mantidas = rodada.mantidas.map((m) => (m && m.demandaId === antigo ? { ...m, demandaId: nova.id } : m));
        }
        demandas.push(nova);
      }
      rodada.tarefas = tarefas;
    }

    // a rodada daqui já foi desfeita e a cópia ainda a tem pronta: o que o desfazer apagou sai de novo
    if (fica === local && local.estado === 'desfeita' && igual && igual.estado === 'pronta') {
      const apagadas = [];
      const mantidas = lista(local.mantidas).map((x) => ({ ...x }));
      for (const a of lista(local.apagadas)) {
        const d = demandas.find((x) => x.id === a.demandaId && x.origem && x.origem.rodada === igual.id);
        const t = lista(igual.tarefas).find((x) => x.demandaId === a.demandaId) || lista(local.tarefas).find((x) => x.demandaId === a.demandaId);
        const motivo = d ? porQueFica(d, t, { envios }) : null;
        if (d && motivo) {
          mantidas.push({ demandaId: d.id, titulo: d.titulo, motivo: `${motivo} (no outro computador)` });
          continue;
        }
        apagadas.push(a);
        if (d) {
          copiarDemandas();
          demandas.splice(demandas.indexOf(d), 1);
        }
      }
      rodada.apagadas = apagadas;
      rodada.mantidas = mantidas;
    }
  }

  const mudouRodadas = JSON.stringify(rodadas) !== JSON.stringify(dela);
  const mudouDemandas = copiada && JSON.stringify(demandas) !== JSON.stringify(lista(vindo.demandas));
  if (!mudouRodadas && !mudouDemandas) return vindo;
  return { ...vindo, demandas: mudouDemandas ? demandas : vindo.demandas, rodadas };
}

// ── as pautas e os dias de prospecção ────────────────────────────────────────

const POSTO_DA_SEGUNDA = { desfeita: 7, pronta: 6, erro: 5, cedida: 5, solta: 5, rodando: 3, reivindicada: 2 };

/**
 * A MESMA reivindicação nas duas cópias (o registro voltou do outro computador): fica a de estado mais
 * adiante; empate, a que veio (como em todo o resto). Devolve `vindo` (o mesmo objeto) quando ela
 * vence — é o que diz ao `sincronia.aplicar` que não há nada a subir de volta.
 */
function mesclarSegunda(atual, vindo) {
  if (!obj(atual) || !obj(vindo)) return vindo;
  return (POSTO_DA_SEGUNDA[atual.estado] || 0) > (POSTO_DA_SEGUNDA[vindo.estado] || 0) ? atual : vindo;
}

function mesclarDia(atual, vindo) {
  if (!obj(atual) || !obj(vindo) || !Array.isArray(vindo.leads)) return vindo;
  const daqui = new Map(lista(atual.leads).filter(obj).map((l) => [l.id, l]));
  let mudou = false;
  const leads = vindo.leads.map((l) => {
    const local = obj(l) ? daqui.get(l.id) : null;
    if (local && (l.estado || 'novo') === 'novo' && (local.estado || 'novo') !== 'novo') {
      mudou = true;
      return local;
    }
    return l;
  });
  const ids = new Set(vindo.leads.filter(obj).map((l) => l.id));
  for (const l of daqui.values()) {
    if (!ids.has(l.id)) {
      leads.push(l);
      mudou = true;
    }
  }
  return mudou ? { ...vindo, leads } : vindo;
}

module.exports = { mesclarAnalise, mesclarProjeto, mesclarSegunda, mesclarDia };
