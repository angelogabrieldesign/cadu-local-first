'use strict';

const fs = require('node:fs');
const path = require('node:path');

const LIMITE = 200 * 1024;
const MARCA = 'sem-aceleracao';

const arquivoDo = (dir, computador) => path.join(dir, 'diagnostico', `design-${String(computador || 'computador').replace(/[^\w.-]/g, '_')}.log`);

/** Uma linha no diário. Passou de 200 KB, fica a metade mais nova. Nunca derruba quem chamou. */
function anotar(dir, computador, oQue, detalhe = null, { em = new Date().toISOString() } = {}) {
  try {
    const arquivo = arquivoDo(dir, computador);
    fs.mkdirSync(path.dirname(arquivo), { recursive: true });
    fs.appendFileSync(arquivo, `${em} ${oQue}${detalhe ? ` ${JSON.stringify(detalhe)}` : ''}\n`);
    const tamanho = fs.statSync(arquivo).size;
    if (tamanho > LIMITE) {
      const texto = fs.readFileSync(arquivo, 'utf8');
      const resto = texto.slice(texto.length - Math.floor(LIMITE / 2));
      fs.writeFileSync(arquivo, resto.slice(resto.indexOf('\n') + 1));
    }
  } catch {
  }
}

/**
 * Um processo filho do Electron que saiu (`child-process-gone`). Saída limpa não é queda; a do
 * processo de vídeo liga o plano B para a próxima abertura.
 */
function registrarProcesso(dir, computador, detalhes) {
  const d = detalhes || {};
  if (d.reason === 'clean-exit') return false;
  anotar(dir, computador, `processo ${d.type || '?'} caiu`, { tipo: d.type, motivo: d.reason, codigo: d.exitCode, nome: d.name });
  if (d.type === 'GPU') {
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, MARCA), new Date().toISOString());
    } catch {
      // sem a marca, a próxima abertura tenta com aceleração de novo
    }
    return true;
  }
  return false;
}

/** A próxima abertura vai sem aceleração de vídeo? */
const semAceleracao = (dir) => fs.existsSync(path.join(dir, MARCA));

module.exports = { MARCA, anotar, registrarProcesso, semAceleracao };
