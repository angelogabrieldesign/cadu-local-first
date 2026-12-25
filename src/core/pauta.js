'use strict';

const tempo = require('./tempo');

/**
 * Como cada formato costuma aparecer escrito na pauta.
 */
const FORMATOS = {
  carrossel: ['carrossel', 'carroussel', 'carrosel', 'carrocel'],
  'capa-reels': ['capa de reels', 'capa reels', 'capa de reel', 'capa pra reels', 'capa para reels', 'reels', 'reel'],
  storys: ['storys', 'stories', 'story', 'storie'],
  estatico: ['estatico', 'estático', 'estatica', 'estática', 'feed', 'post unico', 'post único', 'post', 'publicacao', 'publicação'],
};

/**
 * Linhas que são título de documento, não peça.
 *
 * O nome do mês sozinho no alto ("OUTUBRO — BOUTIQUE") é cabeçalho; o mesmo nome no meio de
 * uma linha com número ("10 de outubro - Post") é data. Por isso a regra exige o começo da
 * linha E a ausência de dígitos.
 */
const CABECALHOS = /^(pauta|planejamento|cronograma|conte[úu]do|calend[áa]rio|m[êe]s|semana|janeiro|fevereiro|mar[çc]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b/i;

const semAcento = (t) =>
  String(t || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/**
 * A data da linha, se houver.
 */
function acharData(linha, mesReferencia) {
  const [anoRef, mesRef] = mesReferencia.split('-').map(Number);

  const completa = linha.match(/(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?/);
  if (completa) {
    const dia = Number(completa[1]);
    const mes = Number(completa[2]);
    let ano = completa[3] ? Number(completa[3]) : anoRef;
    if (ano < 100) ano += 2000;
    try {
      return { data: tempo.exigirData(`${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`), texto: completa[0], indice: completa.index, tamanho: completa[0].length };
    } catch {
      return null;
    }
  }

  const porExtenso = semAcento(linha).match(/(\d{1,2})\s*(?:de\s+)?(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)/);
  if (porExtenso) {
    const mes = MESES.indexOf(porExtenso[2]) + 1;
    try {
      return { data: tempo.exigirData(`${anoRef}-${String(mes).padStart(2, '0')}-${String(Number(porExtenso[1])).padStart(2, '0')}`), texto: porExtenso[0], indice: porExtenso.index, tamanho: porExtenso[0].length };
    } catch {
      return null;
    }
  }

  const soDia = linha.match(/\bdia\s+(\d{1,2})\b/i) || linha.match(/^\s*(\d{1,2})\s*[-–—|:)]/);
  if (soDia) {
    try {
      return { data: tempo.exigirData(`${anoRef}-${String(mesRef).padStart(2, '0')}-${String(Number(soDia[1])).padStart(2, '0')}`), texto: soDia[0], indice: soDia.index, tamanho: soDia[0].length };
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * A forma mais longa é procurada primeiro ("capa de reels" antes de "capa", "post único" antes
 * de "post"): a curta casa no meio da longa e classificaria errado. Cada trecho reconhecido é
 * apagado da busca para não ser lido de novo por outro apelido.
 */
function acharFormatos(linha) {
  let restante = semAcento(linha);
  const candidatos = Object.entries(FORMATOS)
    .flatMap(([id, palavras]) => palavras.map((palavra) => ({ id, palavra })))
    .sort((a, b) => b.palavra.length - a.palavra.length);

  const achados = [];
  for (const { id, palavra } of candidatos) {
    if (achados.some((x) => x.formato === id)) continue;
    const achou = restante.match(new RegExp(`(^|[^a-z])(${palavra.replace(/ /g, '\\s+')})([^a-z]|$)`));
    if (!achou) continue;
    const indice = achou.index + achou[1].length;
    // O índice vem do texto SEM acento, e serve no original: tirar o acento não muda o
    // tamanho da string (NFD decompõe e o combinante sai), então as posições batem. É o que
    // permite cortar "Estático" da linha procurando por "estatico".
    achados.push({ formato: id, palavra, indice, tamanho: achou[2].length });
    restante = `${restante.slice(0, indice)}${' '.repeat(achou[2].length)}${restante.slice(indice + achou[2].length)}`;
  }
  return achados.sort((a, b) => a.indice - b.indice);
}

/** O primeiro formato da linha — atalho para quem só quer saber "o que é isso". */
function acharFormato(linha) {
  return acharFormatos(linha)[0] || null;
}

/** Tira numeração, marcadores e separadores soltos das pontas. */
function limparTitulo(texto) {
  const bordas = /^[\s\-–—|:+&/]+|[\s\-–—|:+&/]+$/g;
  return String(texto || '')
    .replace(/^\s*(?:[-–—*•]|\d{1,2}\s*[.)])\s*/, '')
    .replace(bordas, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Esta linha ABRE uma peça, ou é conteúdo da peça anterior?
 *
 * "Criar um carrossel completo sobre o produto" e "Estrutura do carrossel" têm a palavra no
 * MEIO: são frases de roteiro, e viram conteúdo da peça anterior — que é exatamente o que
 * são. É a diferença entre a pauta ("o que vou publicar") e o roteiro ("o que vai dentro").
 */
const ABERTURA_MAXIMA = 4;

/**
 * Formato seguido de número é item de roteiro, não peça nova.
 */
const ITEM_DE_ROTEIRO = /^\s*\d{1,2}\s*[-–—:.)]/;

function abrePeca(data, formatos, linha = '') {
  if (data) return true;
  const primeiro = formatos[0];
  if (!primeiro || primeiro.indice > ABERTURA_MAXIMA) return false;
  return !ITEM_DE_ROTEIRO.test(String(linha).slice(primeiro.indice + primeiro.tamanho));
}

/**
 * Lê o texto colado e devolve as peças.
 */
function interpretar(texto, { mes = tempo.mesAtual(), formatoPadrao = null } = {}) {
  const linhas = String(texto || '').split(/\r?\n/);
  const itens = [];
  const ignoradas = [];
  const soltas = [];

  for (const crua of linhas) {
    const linha = crua.trim();
    if (!linha) continue;
    if (CABECALHOS.test(linha) && !/\d/.test(linha)) {
      ignoradas.push({ linha, porque: 'parece título do documento' });
      continue;
    }

    const data = acharData(linha, mes);
    const formatos = acharFormatos(linha);

    if (!abrePeca(data, formatos, linha)) {
      // Conteúdo: vai para a peça aberta; antes da primeira peça, fica guardado à parte.
      if (itens.length) itens[itens.length - 1].descricao.push(linha);
      else soltas.push(linha);
      continue;
    }

    // O título é o que sobra depois de tirar a data e a palavra do formato. Os dois cortes são
    // por índice, do fim para o começo: tirar um pedaço no meio desloca tudo que vem depois, e
    // cortar de trás para frente mantém os índices do que ainda falta cortar.
    let titulo = linha;
    for (const pedaco of [data, ...formatos].filter(Boolean).sort((x, y) => y.indice - x.indice)) {
      titulo = `${titulo.slice(0, pedaco.indice)} ${titulo.slice(pedaco.indice + pedaco.tamanho)}`;
    }
    titulo = limparTitulo(titulo);

    itens.push({
      titulo: titulo || (data ? tempo.curtaComAno(data.data) : ''),
      prazo: data ? data.data : null,
      formatos: formatos.length ? formatos.map((f) => f.formato) : [].concat(formatoPadrao || []),
      descricao: [],
      linha,
    });
  }

  return {
    itens: itens.map((i) => ({ ...i, descricao: arrumarTexto(i.descricao) })),
    ignoradas,
    soltas: soltas.join('\n'),
    pareceRoteiro: itens.length === 0 && soltas.length > 0,
    semData: itens.filter((i) => !i.prazo).length,
    semFormato: itens.filter((i) => !i.formatos.length).length,
  };
}

/**
 * O texto do roteiro com respiro entre os blocos.
 *
 *  - antes de **Card 1**, **Slide 2**… — é a estrutura do carrossel, e cada card é um bloco;
 *  - antes de uma **linha curta toda em maiúsculas** ("CAPA", "TRAJETÓRIA"), que num roteiro é
 *    sempre título de seção.
 */
const CARD = /^(card|slide|tela)\s*\d+/i;
const LONGA = 60;
const emCaixaAlta = (l) => l.length <= 40 && l === l.toUpperCase() && /[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(l);
const tituloCurto = (l) => Boolean(l) && l.length <= 40 && !/[.:;?!,]$/.test(l);

/**
 * Esta linha abre um bloco novo?
 */
function abreBloco(linha, anterior, proxima) {
  if (CARD.test(linha)) return true;
  if (emCaixaAlta(linha)) return !(emCaixaAlta(anterior || '') || tituloCurto(anterior || ''));
  if (!tituloCurto(linha)) return false;
  return (proxima || '').length >= LONGA || (anterior || '').length >= LONGA;
}

function arrumarTexto(linhasCruas) {
  const linhas = linhasCruas.map((l) => l.trim());
  const saida = [];
  for (let i = 0; i < linhas.length; i += 1) {
    const linha = linhas[i];
    if (!linha) {
      // Duas linhas em branco seguidas viram uma: o documento às vezes vem cheio delas.
      if (saida.length && saida[saida.length - 1] !== '') saida.push('');
      continue;
    }
    const anterior = [...linhas.slice(0, i)].reverse().find(Boolean) || '';
    const proxima = linhas.slice(i + 1).find(Boolean) || '';
    if (abreBloco(linha, anterior, proxima) && saida.length && saida[saida.length - 1] !== '') saida.push('');
    saida.push(linha);
  }
  while (saida.length && saida[saida.length - 1] === '') saida.pop();
  return saida.join('\n');
}

/**
 * Aqui o formato é procurado no texto INTEIRO, e não só no começo da linha: numa peça só,
 * "criar um carrossel sobre o produto" identifica o que é a peça. Era justamente essa busca
 * larga que atrapalhava quando o texto tinha várias peças.
 */
function umaPeca(texto, { mes = tempo.mesAtual() } = {}) {
  const cruas = String(texto || '').split(/\r?\n/);
  const linhas = cruas.map((l) => l.trim()).filter(Boolean);
  if (!linhas.length) return null;

  // Para ler título, data e formato: o texto sem linhas vazias. Para a descrição: o texto com
  // os blocos separados — são duas necessidades diferentes do mesmo conteúdo.
  const inteiro = linhas.join('\n');
  const comRespiro = arrumarTexto(cruas);
  const data = acharData(inteiro, mes);
  const formatos = acharFormatos(inteiro).map((f) => f.formato);

  const primeira = linhas.find((l) => !(CABECALHOS.test(l) && !/\d/.test(l))) || linhas[0];
  const naPrimeira = [acharData(primeira, mes), ...acharFormatos(primeira)].filter(Boolean).sort((a, b) => b.indice - a.indice);
  let titulo = primeira;
  for (const pedaco of naPrimeira) titulo = `${titulo.slice(0, pedaco.indice)} ${titulo.slice(pedaco.indice + pedaco.tamanho)}`;
  titulo = limparTitulo(titulo);

  return {
    titulo: titulo || (data ? `Peça de ${tempo.curtaComAno(data.data)}` : 'Peça sem título'),
    prazo: data ? data.data : null,
    formatos,
    descricao: comRespiro,
    linhas: linhas.length,
  };
}

module.exports = { FORMATOS, ABERTURA_MAXIMA, abrePeca, abreBloco, arrumarTexto, umaPeca, interpretar, acharData, acharFormato, acharFormatos, limparTitulo };
