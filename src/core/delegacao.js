'use strict';

const tempo = require('./tempo');
const projetos = require('./projetos');
const designers = require('./designers');
const followup = require('./followup');
const referencias = require('./referencias');

function linhaDaReferencia(r, i) {
  const o = r.tipo === 'imagem' ? `imagem "${r.nome || 'sem nome'}"` : r.url;
  return `${i + 1}. ${o}${r.aproveitar ? ` — ${r.aproveitar}` : ''}`;
}

function mensagem({ designer, projeto, cliente, demanda, refs }) {
  const n = followup.primeiroNome(designer.nome);
  return [
    `Olá${n ? `, ${n}` : ''}! Uma demanda para você:`,
    '',
    `*${demanda.titulo}* — ${projeto.nome}${cliente ? ` (${cliente})` : ''}`,
    `Prazo: ${demanda.prazo ? tempo.curtaComAno(demanda.prazo) : 'a combinar'}`,
    ...(demanda.descricao ? ['', demanda.descricao] : []),
    ...(refs.length ? ['', 'Referências:', ...refs.map(linhaDaReferencia)] : []),
  ].join('\n');
}

function paraODesigner(base, projetoId, demandaId) {
  const { projeto, demanda } = projetos.buscarDemanda(base, projetoId, demandaId);
  if (!demanda.designerId) throw new Error(`"${demanda.titulo}" está com você — atribua a um designer antes de mandar`);
  const designer = designers.buscar(base, demanda.designerId);
  const [linha] = projetos.listar(base, { status: null }).filter((x) => x.id === projeto.id);
  const refs = referencias.deProjeto(projeto);
  const texto = mensagem({ designer, projeto, cliente: linha ? linha.cliente : null, demanda, refs });
  const link = followup.linkWhatsApp(designer.contato, texto);
  return {
    texto,
    link,
    motivo: link ? null : `${designer.nome} não tem WhatsApp cadastrado — copie e mande por onde der`,
    designer: designer.nome,
    referencias: refs.length,
  };
}

/**
 * Dois cliques no mesmo minuto são um envio só: a linha igual com o mesmo minuto não se repete.
 */
function mandar(base, projetoId, demandaId, { em = tempo.agora() } = {}) {
  const m = paraODesigner(base, projetoId, demandaId);
  const { demanda } = projetos.buscarDemanda(base, projetoId, demandaId);
  // "para" e não "ao/à": a equipe tem designer homem e mulher, e o app não sabe qual é qual.
  const texto = `enviada para ${followup.primeiroNome(m.designer) || m.designer} em ${tempo.curta(em)}`;
  const ultima = demanda.historico[demanda.historico.length - 1];
  const repetida = ultima && ultima.texto === texto && String(ultima.em).slice(0, 16) === String(em).slice(0, 16);
  if (!repetida) demanda.historico.push({ texto, em });
  return { ...m, anotado: !repetida };
}

module.exports = { mensagem, paraODesigner, mandar };
