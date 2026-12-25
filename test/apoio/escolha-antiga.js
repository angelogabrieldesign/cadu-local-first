'use strict';

/**
 * Deixa a base como uma versão anterior, com agentes de IA, a deixava: o briefing com a análise pronta,
 * um caminho escolhido e o bloco de cada tarefa do roteiro na descrição dela. O app não faz mais isso;
 * aqui serve para provar que esse texto continua sem chegar ao cliente.
 */

const crypto = require('node:crypto');
const antigo = require('../../src/core/texto-antigo');

const impressao = (s) => crypto.createHash('sha1').update(String(s)).digest('hex');

function escolher(projeto, b, letra, resultado, { em = '2026-10-01T10:00' } = {}) {
  const caminho = resultado.caminhos.find((c) => c.id === letra);
  const blocos = antigo.montar(resultado, caminho, { em, respostas: b.respostas, briefingId: b.id });
  const antes = [];
  for (const [titulo, { texto, dados }] of Object.entries(blocos)) {
    const d = projeto.demandas.find((x) => x.titulo === titulo);
    if (!d) continue;
    antes.push({ demandaId: d.id, descricao: d.descricao || '' });
    d.descricao = [d.descricao, texto].filter(Boolean).join('\n\n');
    d.risco = { bloco: impressao(texto), texto, dados };
  }
  b.analise = { estado: 'pronta', em: '2026-09-30T18:42', ms: 1, maquina: 'mac', resultado, escolhido: { caminho: letra, em, ms: 2, projetoId: projeto.id, antes } };
}

/** Como ficava depois de desfeita: as descrições de antes, sem marca nas tarefas, e a escolha vazia. */
function desfazer(projeto, b) {
  for (const a of b.analise.escolhido.antes) {
    const d = projeto.demandas.find((x) => x.id === a.demandaId);
    d.descricao = a.descricao;
    delete d.risco;
  }
  b.analise.escolhido = { caminho: null, em: '2026-10-01T12:00', ms: 3 };
}

module.exports = { escolher, desfazer };
