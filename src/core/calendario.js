'use strict';

const tempo = require('./tempo');
const projetos = require('./projetos');
const pessoal = require('./pessoal');

const REDES = { instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube' };
const REDES_PADRAO = ['instagram'];
const LIMITES = { instagram: { legenda: 2200 }, tiktok: { legenda: 2200 }, youtube: { titulo: 100, legenda: 5000 } };
const HORA_PADRAO = '18:00';
const HORA_OK = /^([01]\d|2[0-3]):[0-5]\d$/;

const SEM_PROJETO = 'não há projeto Instagram — marque o seu com: projeto editar <id> --papel instagram';

function projetoDoCalendario(base) {
  const { projeto } = pessoal.projetoFixo(base, 'instagram');
  if (!projeto) throw new Error(SEM_PROJETO);
  return projeto;
}

function buscarPeca(base, demandaId) {
  const projeto = projetoDoCalendario(base);
  const demanda = (projeto.demandas || []).find((d) => d.id === demandaId);
  if (!demanda) throw new Error(`a peça "${demandaId}" não está no projeto Instagram (${projeto.id})`);
  return { projeto, demanda };
}

const redesDa = (d) => (Array.isArray(d.redes) && d.redes.length ? d.redes : REDES_PADRAO);

function avisos(d) {
  const f = [];
  for (const rede of redesDa(d)) {
    const legenda = String((d.legendas && d.legendas[rede]) || '');
    const lim = LIMITES[rede];
    if (!legenda.trim()) f.push({ rede, aviso: 'falta a legenda' });
    else if (legenda.length > lim.legenda) f.push({ rede, aviso: `a legenda tem ${legenda.length} caracteres (máximo ${lim.legenda})` });
  }
  return f;
}

const postadoEmTodas = (d) => redesDa(d).every((r) => d.postado && d.postado[r]);

/** A peça como post: o que o calendário e a CLI mostram. */
function comoPost(projeto, d) {
  return {
    projetoId: projeto.id,
    id: d.id,
    titulo: d.titulo,
    dia: d.prazo || null,
    hora: d.hora || HORA_PADRAO,
    formatos: d.formatos || [],
    etapa: d.etapa,
    redes: redesDa(d),
    legendas: { ...(d.legendas || {}) },
    postado: { ...(d.postado || {}) },
    postadoEmTodas: postadoEmTodas(d),
    avisos: avisos(d),
  };
}

function post(base, demandaId) {
  const { projeto, demanda } = buscarPeca(base, demandaId);
  return comoPost(projeto, demanda);
}

/** A semana que contém `dia` (de segunda a domingo), com os posts de cada dia, e os sem data. */
function semana(base, dia = tempo.hoje(), { hoje = tempo.hoje() } = {}) {
  const projeto = projetoDoCalendario(base);
  const [a, m, d] = tempo.exigirData(dia).split('-').map(Number);
  const ref = new Date(Date.UTC(a, m - 1, d));
  const seg = new Date(ref.getTime() - ((ref.getUTCDay() + 6) % 7) * 86400000);
  const dias = Array.from({ length: 7 }, (_, i) => new Date(seg.getTime() + i * 86400000).toISOString().slice(0, 10));
  const todos = (projeto.demandas || []).map((x) => comoPost(projeto, x));
  const quando = (p) => `${p.dia}T${p.hora}`;
  return {
    projetoId: projeto.id,
    inicio: dias[0],
    fim: dias[6],
    hoje,
    dias: dias.map((dataDia) => ({ dia: dataDia, posts: todos.filter((p) => p.dia === dataDia).sort((x, y) => quando(x).localeCompare(quando(y))) })),
    semData: todos.filter((p) => !p.dia),
    atrasados: todos.filter((p) => p.dia && p.dia < hoje && !p.postadoEmTodas).sort((x, y) => quando(x).localeCompare(quando(y))),
  };
}

function moverPara(base, demandaId, dia) {
  const { projeto, demanda } = buscarPeca(base, demandaId);
  const novo = dia === null || dia === undefined || dia === '' ? null : tempo.exigirData(dia);
  projetos.editarDemanda(base, projeto.id, demanda.id, { prazo: novo }, { nota: novo ? `no calendário: ${tempo.curtaComAno(novo)}` : 'no calendário: sem data' });
  return comoPost(projeto, demanda);
}

function definirHora(base, demandaId, hora) {
  const { projeto, demanda } = buscarPeca(base, demandaId);
  if (!HORA_OK.test(String(hora || ''))) throw new Error(`hora "${hora}" inválida — use HH:MM (ex.: 18:00)`);
  demanda.hora = hora;
  return comoPost(projeto, demanda);
}

/** As redes do post. Vazio volta ao padrão (só Instagram). */
function definirRedes(base, demandaId, redes) {
  const { projeto, demanda } = buscarPeca(base, demandaId);
  const lista = [...new Set([].concat(redes || []).map((r) => String(r).trim().toLowerCase()).filter(Boolean))];
  for (const r of lista) if (!REDES[r]) throw new Error(`rede "${r}" — use ${Object.keys(REDES).join(', ')}`);
  if (lista.length) demanda.redes = lista;
  else delete demanda.redes;
  return comoPost(projeto, demanda);
}

function exigirRede(demanda, rede) {
  if (!redesDa(demanda).includes(rede)) throw new Error(`esse post não vai para ${REDES[rede] || rede} — redes dele: ${redesDa(demanda).join(', ')}`);
}

function escreverLegenda(base, demandaId, rede, texto) {
  const { projeto, demanda } = buscarPeca(base, demandaId);
  exigirRede(demanda, rede);
  demanda.legendas = { ...(demanda.legendas || {}), [rede]: String(texto ?? '').trim() };
  return comoPost(projeto, demanda);
}

function kit(base, demandaId, rede) {
  const { demanda } = buscarPeca(base, demandaId);
  exigirRede(demanda, rede);
  return { rede, legenda: String((demanda.legendas && demanda.legendas[rede]) || '') };
}

function marcarPostado(base, demandaId, rede, { em = tempo.agora(), desfazer = false } = {}) {
  const { projeto, demanda } = buscarPeca(base, demandaId);
  exigirRede(demanda, rede);
  const postado = { ...(demanda.postado || {}) };
  if (desfazer) delete postado[rede];
  else postado[rede] = em;
  demanda.postado = postado;
  return comoPost(projeto, demanda);
}

module.exports = { REDES, REDES_PADRAO, LIMITES, HORA_PADRAO, projetoDoCalendario, post, semana, moverPara, definirHora, definirRedes, escreverLegenda, kit, marcarPostado, avisos };
