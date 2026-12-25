'use strict';

/**
 * Toda curva aqui recebe p de 0 a 1 (o progresso do trecho) e devolve 0 em p=0 e 1 em p=1
 * EXATOS — é o que deixa o loop fechar sem emenda e o trecho parado idêntico à logo. Fora de
 * [0, 1] o p é travado nas pontas.
 */

const limitar = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

const suave = (p) => {
  const v = limitar(p);
  return v < 0.5 ? 4 * v * v * v : 1 - (-2 * v + 2) ** 3 / 2;
};
/** Meia volta de cosseno: o movimento mais "respirado" (flutuar, pulso). */
const seno = (p) => (1 - Math.cos(Math.PI * limitar(p))) / 2;
/** Acelera (queda, saída): começa parada e sai rápida. */
const entra = (p, n = 3) => limitar(p) ** n;
/** Desacelera (chegada): começa rápida e termina parada. */
const sai = (p, n = 3) => 1 - (1 - limitar(p)) ** n;
/** Chegada exponencial: muito rápida no começo e assentando devagar (revelação). */
const saiExpo = (p) => {
  const v = limitar(p);
  if (v === 1) return 1;
  // normalizada para dar 1 exato em p=1 (a fórmula crua dá 1 - 2^-10)
  return (1 - 2 ** (-10 * v)) / (1 - 2 ** -10);
};

/**
 * PASSA DO PONTO e volta (easeOutBack). `forca` 1,70158 é o padrão de mercado (Penner): ~10% de
 * overshoot. Mais força, mais passa.
 */
const saiVolta = (p, forca = 1.70158) => {
  const v = limitar(p);
  if (v === 0 || v === 1) return v; // a fórmula dá 2e-16 em p=0: o loop não fecharia no texto
  const c3 = forca + 1;
  return 1 + c3 * (v - 1) ** 3 + forca * (v - 1) ** 2;
};
/** ANTECIPA: recua um pouco antes de ir (easeInBack) — o "pegar impulso". */
const entraVolta = (p, forca = 1.70158) => {
  const v = limitar(p);
  if (v === 0 || v === 1) return v;
  return (forca + 1) * v ** 3 - forca * v ** 2;
};
/** Antecipa E passa do ponto (easeInOutBack): o "whoosh" de um lado ao outro. */
const entraSaiVolta = (p, forca = 1.70158) => {
  const v = limitar(p);
  if (v === 0 || v === 1) return v;
  const c2 = forca * 1.525;
  return v < 0.5 ? ((2 * v) ** 2 * ((c2 + 1) * 2 * v - c2)) / 2 : ((2 * v - 2) ** 2 * ((c2 + 1) * (v * 2 - 2) + c2) + 2) / 2;
};

/**
 * Mola amortecida: passa do ponto, volta, passa menos… e assenta. `oscilacoes` é quantas meias
 * voltas cabem no trecho; `amortecimento` é quão rápido a oscilação morre. A mola "pura" nunca
 * chega em 1 exato no fim do trecho — o resto que sobra (menos de 0,3% com os padrões) é tirado
 * aos poucos, proporcional a p, para o fim ser 1 EXATO sem degrau.
 */
const mola = (p, { oscilacoes = 3, amortecimento = 6 } = {}) => {
  const v = limitar(p);
  if (v === 0 || v === 1) return v;
  const crua = (x) => 1 - Math.exp(-amortecimento * x) * Math.cos(oscilacoes * Math.PI * x);
  return crua(v) - v * (crua(1) - 1);
};

/** Mistura de `a` a `b` pelo progresso `p` (já passado pela curva). */
const misturar = (a, b, p) => a + (b - a) * p;

/** De 0 a 1 entre os instantes `a` e `b` do loop, com a curva `curva` (0 antes, 1 depois). */
const trecho = (t, a, b, curva = suave) => curva((t - a) / (b - a));

/**
 * Sorteio com semente fixa (mulberry32): o glitch é "aleatório", mas o mesmo `t` tem que dar o
 * mesmo quadro — senão a prévia, o vídeo e a segunda exportação saem diferentes.
 */
function sorteio(semente) {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

const CURVAS = Object.freeze({ suave, seno, entra, sai, saiExpo, saiVolta, entraVolta, entraSaiVolta, mola });

module.exports = { CURVAS, limitar, suave, seno, entra, sai, saiExpo, saiVolta, entraVolta, entraSaiVolta, mola, misturar, trecho, sorteio };
