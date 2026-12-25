'use strict';

/**
 * Segredo nunca por argumento (fica no histórico do terminal): sai do teclado sem eco (modo cru do Node,
 * que vale no Mac e no Windows — nada de `stty`) ou da entrada padrão, quando ela não é um terminal.
 */

/** Lê o segredo: do teclado sem eco (modo cru) ou da entrada padrão (cano). Nunca imprime o que leu. */
function lerSegredo(pergunta, { entrada = process.stdin, saida = process.stdout } = {}) {
  return new Promise((resolve, reject) => {
    if (!entrada.isTTY) {
      let t = '';
      entrada.setEncoding('utf8');
      entrada.on('data', (c) => { t += c; });
      entrada.on('end', () => resolve(t.trim()));
      entrada.on('error', reject);
      return;
    }
    saida.write(pergunta);
    let t = '';
    entrada.setRawMode(true);
    entrada.resume();
    entrada.setEncoding('utf8');
    const fim = (valor, erro) => {
      entrada.setRawMode(false);
      entrada.pause();
      entrada.removeListener('data', tecla);
      saida.write('\n');
      if (erro) reject(erro);
      else resolve(valor.trim());
    };
    function tecla(c) {
      for (const ch of c) {
        if (ch === '\r' || ch === '\n') return fim(t);
        if (ch === '\u0003') return fim('', new Error('cancelado'));
        if (ch === '\u007f' || ch === '\b') t = t.slice(0, -1);
        else if (ch >= ' ') t += ch;
      }
      return undefined;
    }
    entrada.on('data', tecla);
  });
}

module.exports = { lerSegredo };
