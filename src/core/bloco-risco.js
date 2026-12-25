'use strict';

/**
 * Módulo separado e sem dependência: a aprovação e as páginas públicas não precisam carregar o
 * risco, os briefings e os projetos só para limpar um texto.
 */

const guia = require('./bloco-guia');

const INICIO = /^— risco · caminho [A-Z] · \d{2}\/\d{2} —$/;
const FIM = '— fim do risco —';

const normal = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const inicioFrouxo = (l) => /\brisco\b/.test(normal(l)) && /\bcaminho\b/.test(normal(l));
const fimFrouxo = (l) => /\bfim do risco\b/.test(normal(l));
const ASSINATURAS = /negative prompt|pra gerar|por que funciona|cuidado com|magic[_ ]prompt|style:?\s*design|prompt gen[eé]rico|ideogram|n[aã]o pode entrar|cores proibidas|em uma cor s[oó]|tem que aguentar|a frase [uú]nica|exig[eê]ncias t[eé]cnicas|^as cores$|^a letra$|^o sistema$/im;

function limpar(texto, { risco = null } = {}) {
  const linhas = String(texto ?? '').split('\n');
  let fica = [];
  let cortou = false;
  const temConteudo = (xs) => xs.some((x) => x.trim());
  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i];
    if (inicioFrouxo(l)) {
      let j = i + 1;
      while (j < linhas.length && !fimFrouxo(linhas[j])) j++;
      const exato = INICIO.test(l.trim()) && j < linhas.length && linhas[j].trim() === FIM;
      if (!exato) cortou = true;
      i = j; // sem fim, j = fim do texto: corta até o final
      continue;
    }
    if (fimFrouxo(l)) {
      if (temConteudo(fica)) cortou = true;
      fica = []; // fim sem início: o bloco começava em algum lugar acima
      continue;
    }
    fica.push(l);
  }
  const gravadas = risco && typeof risco.texto === 'string' ? new Set(risco.texto.split('\n').map((x) => x.trim()).filter(Boolean)) : null;
  if (gravadas) fica = fica.filter((l) => !gravadas.has(l.trim()));
  return { texto: fica.join('\n').replace(/\n{3,}/g, '\n\n').trim(), cortou };
}

const semBloco = (texto, opcoes) => limpar(texto, opcoes).texto;

function integro(texto, { esperado = null } = {}) {
  const linhas = String(texto ?? '').split('\n');
  let aberto = false;
  let pares = 0;
  const dentro = new Set();
  for (const l of linhas) {
    if (inicioFrouxo(l)) {
      if (aberto || !INICIO.test(l.trim())) return false;
      aberto = true;
    } else if (fimFrouxo(l)) {
      if (!aberto || l.trim() !== FIM) return false;
      aberto = false;
      pares++;
      dentro.add(l.trim());
      continue;
    }
    if (aberto) dentro.add(l.trim());
  }
  if (aberto || !pares) return false;
  if (typeof esperado === 'string') return esperado.split('\n').map((l) => l.trim()).filter(Boolean).every((l) => dentro.has(l));
  return true;
}

const linhaNormal = (l) => normal(l).replace(/[^a-z0-9]+/g, ' ').trim();
const HEX = /(?:#|\b)([0-9a-f]{6})\b/gi;
const hexesDe = (s) => [...String(s ?? '').matchAll(HEX)].map((m) => m[1].toLowerCase()).filter((h) => /\d/.test(h));

const trechoQuePesa = (n) => n.split(' ').length >= 3 || n.length >= 20;

function sinaisDe(textos, { fortes = [], ignorar = [] } = {}) {
  const linhas = new Set();
  const hex = new Set();
  const semIgnorar = new Set(ignorar.map(linhaNormal).filter(Boolean));
  for (const t of textos) {
    if (typeof t !== 'string' || !t.trim()) continue;
    for (const h of hexesDe(t)) hex.add(h);
    for (const pedaco of [t, ...t.split(/\n|[.;!?](?:\s|$)/)]) {
      const n = linhaNormal(pedaco);
      if (trechoQuePesa(n) && !semIgnorar.has(n)) linhas.add(n);
    }
  }
  const fortesN = new Set(fortes.flatMap((x) => [x, ...String(x ?? '').split('/')]).map(linhaNormal).filter((n) => n.length >= 3 && !semIgnorar.has(n)));
  return { linhas, longas: [...linhas].filter((n) => n.length >= 20), hex, fortes: fortesN, ignorar: semIgnorar };
}

function vestigio(texto, sinais) {
  if (!sinais) return false;
  for (const l of String(texto ?? '').split('\n')) {
    const n = linhaNormal(l);
    if (!n || (sinais.ignorar && sinais.ignorar.has(n))) continue;
    if (sinais.fortes && sinais.fortes.has(n)) return true;
    if (sinais.linhas.has(n)) return true;
    if (hexesDe(l).some((h) => sinais.hex.has(h))) return true;
    if (n.length >= 20 && sinais.longas.some((x) => x.includes(n) || n.includes(x))) return true;
  }
  return false;
}

const MOTIVOS = {
  retida: 'sobrou texto do bloco do risco: a descrição ficou fora',
  cortada: 'parte do texto foi cortada por parecer o bloco do risco',
  editado: "o bloco do risco desta tarefa foi editado: escreva o 'o que mudou' da versão",
  vestigio: "tem texto da análise do risco fora do bloco desta tarefa: escreva o 'o que mudou' da versão",
};

/**
 * O que vai ao cliente: `{ descricao, retida, cortada, motivo }`. Retida (d): sobrou assinatura do
 * bloco e nada vai. Cortada: a camada (a) ou (b) tirou texto por adivinhação — vai o que sobrou, e
 * o publicar avisa. `tocada` (e): a tarefa recebeu o risco e o bloco não está íntegro — nada vai.
 */
function paraCliente(texto, { risco = null, tocada = false, sinais = null, origem = null, blocoDoGuia = origem && origem.bloco, liberadoDoGuia = origem && origem.liberado } = {}) {
  const g = guia.paraCliente(texto, { origem, bloco: blocoDoGuia, liberado: liberadoDoGuia });
  if (g.retida) return { descricao: '', retida: true, cortada: g.cortada, motivo: g.motivo };
  if (!g.mexeu) return doRisco(texto, { risco, tocada, sinais });
  const r = doRisco(g.descricao, { risco, tocada, sinais });
  return { ...r, cortada: r.cortada || g.cortada, motivo: r.motivo || g.motivo };
}

function doRisco(texto, { risco = null, tocada = false, sinais = null } = {}) {
  const { texto: descricao, cortou } = limpar(texto, { risco });
  if (ASSINATURAS.test(descricao)) return { descricao: '', retida: true, cortada: cortou, motivo: MOTIVOS.retida };
  const esperado = risco && typeof risco.texto === 'string' ? risco.texto : null;
  if (tocada && !integro(texto, { esperado })) {
    const semMarcador = !String(texto ?? '').split('\n').some((l) => inicioFrouxo(l) || fimFrouxo(l));
    return { descricao: '', retida: true, cortada: cortou, motivo: semMarcador && vestigio(texto, sinais) ? MOTIVOS.vestigio : MOTIVOS.editado };
  }
  if (tocada && vestigio(descricao, sinais)) return { descricao: '', retida: true, cortada: cortou, motivo: MOTIVOS.vestigio };
  return { descricao, retida: false, cortada: cortou, motivo: cortou ? MOTIVOS.cortada : null };
}

module.exports = { INICIO, FIM, ASSINATURAS, MOTIVOS, limpar, semBloco, integro, sinaisDe, vestigio, inicioFrouxo, fimFrouxo, paraCliente };
