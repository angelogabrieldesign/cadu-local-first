'use strict';

/**
 * Sem dependência nenhuma, como o irmão: a aprovação e as páginas públicas carregam os dois.
 */

const INICIO = /^— guia · [a-z]+ · \d{2}\/\d{2} —$/;
const FIM = '— fim do guia —';

const normal = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const SEP = '[·•\\-–—|:/]';
/** A linha inteira é "guia <separador> palavra [<separador> dd/mm]", com qualquer enfeite em volta. */
const INICIO_FROUXO = new RegExp(`^[^a-z0-9]*guia\\s*${SEP}\\s*[a-z]+(?:\\s*${SEP}?\\s*\\d{1,2}\\/\\d{1,2})?[^a-z0-9]*$`);
const ENTRE_TRACOS = /^\s*[—–-]+\s.*\bguia\b.*\s[—–-]+\s*$/;
const inicioFrouxo = (l) => INICIO_FROUXO.test(normal(l).trim()) || (ENTRE_TRACOS.test(normal(l)) && !fimFrouxo(l));
const fimFrouxo = (l) => /^[^a-z0-9]*fim do guia[^a-z0-9]*$/.test(normal(l).trim());
const ASSINATURAS = /^\s*(?:(?:[-*•>]+|\d+[.)])\s*)*(passo \d+ de \d+\s*$|por qu[eê]\s*:|pronto quando\s*:|de onde saiu\s*:)/im;

const ASSINATURAS_DA_COPY = /^\s*(?:(?:[-*•>]+|\d+[.)])\s*)*(pe[çc]a\s*:|varia[çc][ãa]o [A-C]\b|[A-C] ·|suposi[çc][ãa]o\s*:)/im;
/** A lacuna da copy: enquanto houver uma no que iria ao cliente, nada vai. */
const LACUNA = /\[PREENCHER:/i;
const INICIO_DO_VERBO = /^— guia · verbo · \d{2}\/\d{2} —$/;
const ASSINATURAS_DA_PRANCHA = /^\s*(?:(?:[-*•>]+|\d+[.)])\s*)*(post\s*:|gancho\s*:|ideia \d+\s*:)/im;
const INICIO_DA_PRANCHA = /^— guia · prancha · \d{2}\/\d{2} —$/;
const ASSINATURAS_DA_NENA = /^\s*(?:(?:[-*•>]+|\d+[.)])\s*)*(tipo\s*:|alvo\s*:|rascunho\s*:)/im;
const INICIO_DA_NENA = /^— guia · nena · \d{2}\/\d{2} —$/;

const marcadorExato = (l) => INICIO.test(l.trim()) || l.trim() === FIM;
const MARCADOR_NO_MEIO = /— guia · [a-z]+ · \d{2}\/\d{2} —|— fim do guia —/;
const eAssuntoDoGuia = (texto, bloco) => linhasDe(bloco).length > 0 || MARCADOR_NO_MEIO.test(String(texto ?? ''));

const linhaNormal = (l) => normal(l).replace(/[^a-z0-9]+/g, ' ').trim();
/** Trecho que pesa sozinho: 3 palavras ou 20 caracteres ("Passo 2 de 5" pesa; "alta" não). */
const trechoQuePesa = (n) => n.split(' ').length >= 3 || n.length >= 20;
/** O conteúdo de cada linha gravada, com e sem o rótulo ("Por quê: X" → "por que x" e "x"), normalizado. */
function conteudosDe(bloco) {
  const saida = new Set();
  for (const l of linhasDe(bloco)) {
    if (marcadorExato(l)) continue;
    for (const pedaco of [l, l.replace(/^[^:]{1,24}:\s*/, '')]) {
      const n = linhaNormal(pedaco);
      if (n && trechoQuePesa(n)) saida.add(n);
    }
  }
  return [...saida];
}
function vestigio(texto, bloco, { isentos = null } = {}) {
  const conteudos = isentos && isentos.size ? conteudosDe(bloco).filter((c) => !isentos.has(c)) : conteudosDe(bloco);
  const angulos = angulosDe(bloco).filter((c) => !(isentos && isentos.has(c)));
  if (!conteudos.length && !angulos.length) return false;
  return String(texto ?? '').split('\n').some((l) => {
    const n = linhaNormal(l);
    return Boolean(n) && (conteudos.some((c) => n.includes(c)) || angulos.some((c) => ` ${n} `.includes(` ${c} `)));
  });
}

/** Os ângulos das variações do verbo gravados no bloco, sem o "Variação X —", normalizados. */
function angulosDe(bloco) {
  const saida = new Set();
  for (const l of linhasDe(bloco)) {
    const m = l.match(/^varia[çc][ãa]o [A-C]\s*[—–-]\s*(.+)$/i);
    const n = m ? linhaNormal(m[1]) : '';
    if (n && trechoQuePesa(n)) saida.add(n);
  }
  return [...saida];
}

/** Uma linha só, sem quebra: texto do modelo não abre nem fecha bloco (o marcador é a linha INTEIRA). */
const emUmaLinha = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

const diaMes = (em) => {
  const m = String(em || '').match(/^\d{4}-(\d{2})-(\d{2})/);
  return m ? `${m[2]}/${m[1]}` : '00/00';
};

/**
 * O bloco escrito pelo app: `linhas` é `[[rotulo, texto] | texto]`. O modelo nunca escreve a
 * descrição direto — o bloco sai sempre igual, e é isso que `paraCliente` reconhece.
 */
function montar({ especialista, em, linhas }) {
  const nome = normal(especialista).replace(/[^a-z]/g, '');
  if (!nome) throw new Error('o bloco do guia precisa do nome do especialista');
  const corpo = (linhas || [])
    .map((l) => (Array.isArray(l) ? (emUmaLinha(l[1]) ? `${l[0]}: ${emUmaLinha(l[1])}` : '') : emUmaLinha(l)))
    .filter(Boolean)
    // uma linha do corpo que, sozinha, parecesse marcador quebraria o par: ganha um prefixo
    .map((l) => (inicioFrouxo(l) || fimFrouxo(l) ? `(texto) ${l}` : l));
  return [`— guia · ${nome} · ${diaMes(em)} —`, ...corpo, FIM].join('\n');
}

const linhasDe = (bloco) => (typeof bloco === 'string' ? bloco.split('\n').map((l) => l.trim()).filter(Boolean) : []);

/**
 * A descrição sem os blocos do guia (camadas a, b e c): `{ texto, cortou, mexeu }`. `cortou`: o
 * corte foi por adivinhação (início frouxo, início sem fim, fim sem início) — vai o que sobrou, e o
 * publicar avisa. `mexeu`: havia alguma coisa do guia no texto (é o que diz ao `paraCliente` se
 * precisa trocar o texto antes de olhar o bloco do risco).
 */
function limpar(texto, { bloco = null } = {}) {
  if (!eAssuntoDoGuia(texto, bloco)) return { texto: String(texto ?? ''), cortou: false, mexeu: false };
  const linhas = String(texto ?? '').split('\n');
  let fica = [];
  let cortou = false;
  let mexeu = false;
  const temConteudo = (xs) => xs.some((x) => x.trim());
  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i];
    if (inicioFrouxo(l)) {
      let j = i + 1;
      while (j < linhas.length && !fimFrouxo(linhas[j])) j++;
      const exato = INICIO.test(l.trim()) && j < linhas.length && linhas[j].trim() === FIM;
      if (!exato) cortou = true;
      mexeu = true;
      i = j;
      continue;
    }
    if (fimFrouxo(l)) {
      if (temConteudo(fica)) cortou = true;
      mexeu = true;
      fica = [];
      continue;
    }
    fica.push(l);
  }
  const gravadas = new Set(linhasDe(bloco));
  if (gravadas.size) {
    const antes = fica.length;
    fica = fica.filter((l) => !gravadas.has(l.trim()));
    if (fica.length !== antes) mexeu = true;
  }
  if (!mexeu) return { texto: String(texto ?? ''), cortou: false, mexeu: false };
  return { texto: fica.join('\n').replace(/\n{3,}/g, '\n\n').trim(), cortou, mexeu };
}

const semBloco = (texto, opcoes) => limpar(texto, opcoes).texto;

function integro(texto, { esperado = null } = {}) {
  let aberto = false;
  let pares = 0;
  const dentro = new Set();
  for (const l of String(texto ?? '').split('\n')) {
    if (inicioFrouxo(l)) {
      if (aberto || !INICIO.test(l.trim())) return false;
      aberto = true;
      continue;
    }
    if (fimFrouxo(l)) {
      if (!aberto || l.trim() !== FIM) return false;
      aberto = false;
      pares++;
      continue;
    }
    if (aberto) dentro.add(l.trim());
  }
  if (aberto || !pares) return false;
  if (typeof esperado === 'string') return linhasDe(esperado).filter((l) => !INICIO.test(l) && l !== FIM).every((l) => dentro.has(l));
  return true;
}

const MOTIVOS = {
  retida: 'sobrou texto do bloco do guia: a descrição ficou fora',
  cortada: 'parte do texto foi cortada por parecer o bloco do guia',
  vestigio: "tem texto do bloco do guia fora do bloco desta tarefa: escreva o 'o que mudou' da versão",
  editado: "o bloco do guia desta tarefa foi editado: escreva o 'o que mudou' da versão",
  copySemLiberar: "esta tarefa guarda uma copy de uma versão anterior do app: escreva o 'o que mudou' da versão com outras palavras",
  lacuna: 'a copy ainda tem lacuna a preencher ([PREENCHER: …]): o cliente só vê depois que você preencher',
};

const daPrancha = (origem, bloco) => Boolean((origem && origem.agente === 'prancha') || INICIO_DA_PRANCHA.test(linhasDe(bloco)[0] || ''));

const daNena = (origem, bloco) => Boolean((origem && origem.agente === 'nena') || INICIO_DA_NENA.test(linhasDe(bloco)[0] || ''));

/** O bloco é do `verbo`? Pela `origem` ou pela primeira linha do texto gravado. */
const doVerbo = (origem, bloco) => Boolean((origem && origem.agente === 'verbo') || INICIO_DO_VERBO.test(linhasDe(bloco)[0] || ''));

function isentosDe(liberado, bloco) {
  const isentos = new Set();
  if (!liberado || typeof liberado !== 'object' || !Array.isArray(liberado.linhas) || !/^[A-C]$/.test(String(liberado.variacao || ''))) return isentos;
  const gravadas = new Set(linhasDe(bloco));
  for (const l of liberado.linhas) {
    if (typeof l !== 'string' || !gravadas.has(`${liberado.variacao} · ${l.trim()}`)) continue;
    for (const pedaco of [l, l.replace(/^[^:]{1,40}:\s*/, '')]) {
      const n = linhaNormal(pedaco);
      if (n) isentos.add(n);
    }
    // a linha gravada inteira ("b headline …") também: ela não é vestígio de nada que não foi liberado
    const n = linhaNormal(`${liberado.variacao} · ${l.trim()}`);
    if (n) isentos.add(n);
  }
  return isentos;
}

function paraCliente(texto, { origem = null, bloco = origem && origem.bloco, liberado = origem && origem.liberado } = {}) {
  // tarefa com `origem` é sempre assunto do guia, mesmo com o texto gravado vazio (base mexida à mão)
  if (!origem && !eAssuntoDoGuia(texto, bloco)) return { descricao: String(texto ?? ''), retida: false, cortada: false, motivo: null, mexeu: false };
  const { texto: descricao, cortou, mexeu } = limpar(texto, { bloco });
  if (ASSINATURAS.test(descricao)) return { descricao: '', retida: true, cortada: cortou, motivo: MOTIVOS.retida, mexeu: true };
  const copy = doVerbo(origem, bloco);
  if (copy && ASSINATURAS_DA_COPY.test(descricao)) return { descricao: '', retida: true, cortada: cortou, motivo: MOTIVOS.copySemLiberar, mexeu: true };
  if (daPrancha(origem, bloco) && ASSINATURAS_DA_PRANCHA.test(descricao)) return { descricao: '', retida: true, cortada: cortou, motivo: MOTIVOS.retida, mexeu: true };
  if (daNena(origem, bloco) && ASSINATURAS_DA_NENA.test(descricao)) return { descricao: '', retida: true, cortada: cortou, motivo: MOTIVOS.retida, mexeu: true };
  const isentos = copy ? isentosDe(liberado, bloco) : null;
  if (vestigio(descricao, bloco, { isentos })) return { descricao: '', retida: true, cortada: cortou, motivo: copy ? MOTIVOS.copySemLiberar : MOTIVOS.vestigio, mexeu: true };
  if (origem && !integro(texto, { esperado: typeof origem.bloco === 'string' ? origem.bloco : null })) {
    return { descricao: '', retida: true, cortada: cortou, motivo: MOTIVOS.editado, mexeu: true };
  }
  if (copy && LACUNA.test(descricao)) return { descricao: '', retida: true, cortada: cortou, motivo: MOTIVOS.lacuna, mexeu: true };
  return { descricao, retida: false, cortada: cortou, motivo: cortou ? MOTIVOS.cortada : null, mexeu };
}

module.exports = { INICIO, FIM, ASSINATURAS, ASSINATURAS_DA_COPY, ASSINATURAS_DA_PRANCHA, ASSINATURAS_DA_NENA, MOTIVOS, linhasDe, doVerbo, daPrancha, daNena, isentosDe, montar, limpar, semBloco, integro, inicioFrouxo, fimFrouxo, emUmaLinha, vestigio, eAssuntoDoGuia, paraCliente };
