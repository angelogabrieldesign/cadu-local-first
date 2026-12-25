'use strict';

/**
 * Número digitado em português → Number: "1.200" → 1200, "1.200,50" → 1200.5, "19,99" → 19.99.
 *
 * Mantém o que os parsers antigos faziam com o resto: número passa direto, vazio vira 0 e
 * lixo vira NaN — quem chama decide se isso é erro.
 */
function numeroBR(v) {
  if (typeof v === 'number') return v;
  const t = String(v ?? '').replace(/R\$|\s/g, '');
  if (t.includes(',')) return Number(t.replace(/\./g, '').replace(',', '.'));
  if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(t)) return Number(t.replace(/\./g, ''));
  return Number(t);
}

module.exports = { numeroBR };
