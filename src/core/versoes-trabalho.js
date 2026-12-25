'use strict';

const path = require('node:path');
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');

const ACOES = new Set(['atualizar']);

/** Roda `versoes[acao](...args)` numa thread e devolve o resultado (ou o erro, com a mensagem). */
function emOutraThread(acao, args = [], { env } = {}) {
  if (!ACOES.has(acao)) return Promise.reject(new Error(`ação desconhecida: ${acao}`));
  return new Promise((resolve, reject) => {
    const w = new Worker(__filename, { workerData: { acao, args }, env: env ? { ...process.env, ...env } : process.env });
    w.once('message', (m) => (m.ok ? resolve(m.valor) : reject(new Error(m.erro))));
    w.once('error', reject);
    w.once('exit', (codigo) => { if (codigo !== 0) reject(new Error(`a thread de ${acao} saiu com código ${codigo}`)); });
  });
}

if (!isMainThread && workerData && ACOES.has(workerData.acao)) {
  const versoes = require(path.join(__dirname, 'versoes'));
  Promise.resolve()
    .then(() => versoes[workerData.acao](...workerData.args))
    .then((valor) => parentPort.postMessage({ ok: true, valor: valor === undefined ? null : valor }))
    .catch((erro) => parentPort.postMessage({ ok: false, erro: erro && erro.message ? erro.message : String(erro) }));
}

module.exports = { emOutraThread };
