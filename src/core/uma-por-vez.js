'use strict';

/**
 * Aqui a rodada sempre começa depois da atribuição (`Promise.resolve().then`), e quem chega com uma em
 * curso espera ela acabar e roda a sua — o que mudou durante a rodada também vai.
 */
function umaPorVez(rodada) {
  let emCurso = null;
  return async function chamar(...args) {
    while (emCurso) await emCurso;
    const vez = Promise.resolve().then(() => rodada(...args));
    emCurso = vez.then(() => {}, () => {}).then(() => { emCurso = null; });
    return vez;
  };
}

module.exports = { umaPorVez };
