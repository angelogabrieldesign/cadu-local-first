'use strict';

/**
 * Uma versão anterior tinha agentes de IA que escreviam blocos de trabalho interno na descrição das
 * tarefas. O app não os cria mais, mas uma base antiga pode trazê-los, e a aprovação precisa
 * reconhecê-los para que nenhum chegue ao cliente (`aprovacao.protecaoDoRisco`). Aqui mora só o
 * formato daqueles textos: por isso as frases têm de continuar como estavam.
 */

const tempo = require('./tempo');

const { INICIO, FIM } = require('./bloco-risco');

const normalTitulo = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const obj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const lista = (v) => (Array.isArray(v) ? v : []);
const txt = (v) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim() : typeof v === 'number' ? String(v) : '');
const HEX = /^#[0-9A-Fa-f]{6}$/;
const hex = (h) => (HEX.test(txt(h)) ? txt(h).toUpperCase() : txt(h));
const marcadores = (xs) => xs.map(txt).filter(Boolean).map((x) => `• ${x}`).join('\n');
const secao = (titulo, corpo) => (corpo ? `${titulo}\n${corpo}` : '');
const juntar = (...partes) => partes.filter(Boolean).join('\n\n');

const TIPO_DE_LOGO = {
  logotipo: 'logotipo',
  monograma: 'monograma',
  simbolo_com_nome: 'símbolo com nome',
  simbolo_abstrato_com_nome: 'símbolo abstrato com nome',
  emblema: 'emblema',
};
const tipoDeLogo = (t) => TIPO_DE_LOGO[txt(t)] || txt(t).replace(/_/g, ' ');

const exigenciasDe = (r) => lista(r && r.travas && r.travas.exigencias_tecnicas)
  .map((e) => (typeof e === 'string' ? { aplicacao: '', exigencia: txt(e) } : obj(e) ? { aplicacao: txt(e.aplicacao), exigencia: txt(e.exigencia) } : null))
  .filter((e) => e && (e.aplicacao || e.exigencia));
const linhaExigencia = (e) => [e.aplicacao, e.exigencia].filter(Boolean).join(': ');
const maiuscula = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const juntarE = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} e ${xs.at(-1)}` : xs[0] || '');

// "justificativa ligada" da tipografia: o argumento que fala de letra, ou a que vem do tom e das
// palavras de personalidade (é de lá que a tipografia sai). Nenhuma? A seção não aparece.
const SOBRE_LETRA = /tipograf|fonte|letra|serif|\bsans\b|script|caligraf|manuscrit|caixa[- ]alta|legib|leitura/i;
const CHAVES_DA_LETRA = new Set(['tom', 'palavras', 'personalidade']);
// o que a versão reduzida precisa aguentar: as exigências de tamanho pequeno. Nenhuma bate? Todas.
const DE_TAMANHO_PEQUENO = /compact|pequen|c[ií]rculo|avatar|[ií]cone|reduzid|favicon|carimbo|1 cor|uma cor|cart[aã]o/i;

function citacao(respostas, chave) {
  const v = obj(respostas) ? respostas[chave] : undefined;
  const bruto = typeof v === 'string' ? v : Array.isArray(v) && v.every((x) => typeof x === 'string') ? v.join(', ') : '';
  let t = bruto.replace(/\s+/g, ' ').trim();
  if (!t) return '';
  const fim = t.search(/[.!?](\s|$)/);
  if (fim > 0) t = t.slice(0, fim + 1);
  if (t.length > 120) t = `${t.slice(0, 117).replace(/\s+\S*$/, '')}…`;
  return t;
}
const argumentos = (js, respostas) => js.filter(obj)
  .map((j) => ({ argumento: txt(j.argumento), chave: txt(j.chave), citacao: citacao(respostas, txt(j.chave)) }))
  .filter((j) => j.argumento);
const linhaArgumento = (j) => `${j.argumento}${j.citacao ? ` — “${j.citacao}”` : ''}${j.chave ? ` (${j.chave})` : ''}`;

const VERBO_DO_PAPEL = { principal: 'manda', neutro: 'respira', apoio: 'segura o peso', destaque: 'pontua' };

/** O estilo genérico da letra, tirado da descrição — é o que a tela usa quando a fonte não está instalada. */
function estiloDaLetra(descricao) {
  const d = normalTitulo(descricao);
  if (/script|manuscrit|caligraf|cursiv|letra de mao|pincel/.test(d)) return 'cursive';
  if (/\bsans\b|sem serifa|grotesc|geometric/.test(d)) return 'sans-serif';
  if (/serif/.test(d)) return 'serif';
  return 'sans-serif';
}

/** O Ideogram em partes: cada prompt sozinho (para o botão copiar) e os ajustes como etiquetas. */
function ideogramDe(i) {
  if (!obj(i)) return null;
  const paleta = lista(i.color_palette).map(hex).filter((x) => HEX.test(x));
  return {
    prompt: txt(i.prompt),
    negativo: txt(i.negative_prompt),
    ajustes: [
      `Style ${txt(i.style) || 'Design'}`,
      `Magic Prompt ${txt(i.magic_prompt) || 'Off'}`,
      txt(i.aspect_ratio) || '1:1',
      txt(i.fundo) ? `fundo ${txt(i.fundo)}` : '',
    ].filter(Boolean),
    paleta,
    variacaoComNome: txt(i.variacao_com_nome),
    variacaoSoSimbolo: txt(i.variacao_so_simbolo),
    alerta: txt(i.alerta_texto),
  };
}

const MAPA = [
  {
    titulo: 'Logo principal',
    tipo: 'logo',
    dados: (c, r, { respostas }) => {
      const p = obj(c.prompts) ? c.prompts : {};
      const papel = txt(c.papel).replace(/_/g, ' ');
      const tipo = tipoDeLogo(c.tipo_de_logo);
      return {
        abertura: tipo && papel ? `${maiuscula(tipo)}, no papel de ${papel}.` : '',
        papel,
        tipoDeLogo: tipo,
        ideia: txt(c.ideia),
        forma: txt(c.forma),
        porque: argumentos(lista(c.justificativa), respostas),
        riscos: lista(c.riscos).map(txt).filter(Boolean),
        generico: txt(p.generico),
        ideogram: ideogramDe(p.ideogram),
      };
    },
    texto: (d) => {
      const i = d.ideogram || {};
      return juntar(
        secao('A ideia', d.ideia),
        secao('A forma', d.forma),
        secao('Por que funciona', marcadores(d.porque.map(linhaArgumento))),
        secao('Cuidado com', marcadores(d.riscos)),
        d.generico || i.prompt ? 'Pra gerar' : '',
        secao('Prompt genérico', d.generico),
        secao('Ideogram', i.prompt),
        secao('Negative prompt', i.negativo),
        i.ajustes ? `Ajustes do Ideogram: ${i.ajustes.join(' · ')}${i.paleta.length ? ` · paleta ${i.paleta.join(' ')}` : ''}` : '',
        secao('Variação com o nome', i.variacaoComNome),
        secao('Variação só do símbolo', i.variacaoSoSimbolo),
        i.alerta ? `⚠ ${i.alerta}` : '',
      );
    },
  },
  {
    titulo: 'Logo secundária',
    tipo: 'secundaria',
    dados: (c, r) => {
      const todas = exigenciasDe(r);
      const pequenas = todas.filter((e) => DE_TAMANHO_PEQUENO.test(linhaExigencia(e)));
      const lugares = (pequenas.length ? pequenas : todas).map((e) => e.aplicacao).filter(Boolean);
      return {
        abertura: lugares.length ? `Tem que caber em: ${juntarE(lugares.map((x) => x.toLowerCase()))}.` : '',
        sistema: txt(c.sistema),
        exigencias: pequenas.length ? pequenas : todas,
      };
    },
    texto: (d) => juntar(secao('A versão compacta, a partir do sistema', d.sistema), secao('Tem que aguentar', d.exigencias.map((e) => `☐ ${linhaExigencia(e)}`).join('\n'))),
  },
  {
    titulo: 'Símbolo e variações',
    tipo: 'simbolo',
    dados: (c) => {
      const i = obj(c.prompts) && obj(c.prompts.ideogram) ? c.prompts.ideogram : {};
      const notas = obj(c.notas) ? c.notas : {};
      const nota = (k) => (Number.isFinite(notas[k]) ? notas[k] : null);
      const pequeno = nota('legivel_pequeno');
      const sistema = nota('vira_sistema');
      return {
        abertura: pequeno !== null && sistema !== null ? `Pequeno, ${pequeno} de 5. Como sistema, ${sistema} de 5.` : '',
        sistema: txt(c.sistema),
        forma: txt(c.forma),
        soSimbolo: txt(i.variacao_so_simbolo) || (txt(i.variacao_com_nome) ? txt(i.prompt) : ''),
      };
    },
    texto: (d) => juntar(secao('O sistema', d.sistema), secao('A forma', d.forma), d.soSimbolo ? 'Pra gerar' : '', secao('Ideogram, só o símbolo', d.soSimbolo)),
  },
  {
    titulo: 'Paleta de cores',
    tipo: 'paleta',
    dados: (c, r) => {
      const cores = lista(c.paleta).filter(obj).map((p) => ({ hex: hex(p.hex), nome: txt(p.nome), papel: txt(p.papel) })).filter((p) => p.hex || p.nome);
      const frases = cores.filter((p) => p.nome && VERBO_DO_PAPEL[p.papel]).map((p) => `${p.nome} ${VERBO_DO_PAPEL[p.papel]}`);
      return {
        abertura: cores.some((p) => p.papel === 'principal' && p.nome) ? `${maiuscula(juntarE(frases))}.` : '',
        cores,
        umaCor: txt(c.versao_uma_cor),
        proibidas: lista(r.travas && r.travas.cores_proibidas).map(txt).filter(Boolean),
      };
    },
    texto: (d) => juntar(
      secao('As cores', d.cores.map((p) => `• ${p.hex}  ${[p.nome, p.papel].filter(Boolean).join(' · ')}`).join('\n')),
      secao('Em uma cor só', d.umaCor),
      secao('Não pode entrar', marcadores(d.proibidas)),
    ),
  },
  {
    titulo: 'Tipografia',
    tipo: 'tipografia',
    dados: (c, r, { respostas }) => {
      const t = obj(c.tipografia) ? c.tipografia : {};
      const ligadas = lista(c.justificativa).filter((j) => obj(j) && (SOBRE_LETRA.test(txt(j.argumento)) || CHAVES_DA_LETRA.has(txt(j.chave))));
      const palavras = lista(r.leitura_criativa && r.leitura_criativa.personalidade && r.leitura_criativa.personalidade.tres_palavras).map(txt).filter(Boolean);
      return {
        abertura: palavras.length ? `A letra tem que soar ${juntarE(palavras.map((x) => x.toLowerCase()))}.` : '',
        descricao: txt(t.descricao),
        sugestoes: lista(t.sugestoes).map(txt).filter(Boolean),
        estilo: estiloDaLetra(t.descricao),
        porque: argumentos(ligadas, respostas),
      };
    },
    texto: (d) => juntar(secao('A letra', d.descricao), d.sugestoes.length ? `Sugestões: ${d.sugestoes.join(', ')}` : '', secao('Por que funciona', marcadores(d.porque.map(linhaArgumento)))),
  },
  {
    titulo: 'Aplicações',
    tipo: 'aplicacoes',
    dados: (c, r) => {
      const exigencias = exigenciasDe(r);
      const lugares = exigencias.map((e) => e.aplicacao).filter(Boolean);
      return { abertura: lugares.length ? `${lugares.length} ${lugares.length === 1 ? 'lugar' : 'lugares'} onde a marca tem que funcionar.` : '', exigencias };
    },
    texto: (d) => secao('Tem que aguentar', d.exigencias.map((e) => `☐ ${linhaExigencia(e)}`).join('\n')),
  },
  {
    titulo: 'Apresentação da marca',
    tipo: 'apresentacao',
    dados: (c, r) => {
      const o = obj(r.resumo) && obj(r.resumo.onliness) ? r.resumo.onliness : {};
      const lc = obj(r.leitura_criativa) ? r.leitura_criativa : {};
      const pers = obj(lc.personalidade) ? lc.personalidade : {};
      const nome = (a) => (obj(a) ? txt(a.nome) : '');
      const arquetipos = [nome(pers.arquetipo_principal), nome(pers.arquetipo_secundario)].filter(Boolean);
      return {
        abertura: arquetipos.length ? `${arquetipos.join(', com um pé no ')}.` : '',
        unica: txt(o.frase),
        forca: txt(o.forca),
        palavras: lista(pers.tres_palavras).map(txt).filter(Boolean),
        arquetipo: arquetipos.join(' + '),
        fazer: lista(lc.fazer).map(txt).filter(Boolean),
        evitar: lista(lc.evitar).map(txt).filter(Boolean),
      };
    },
    texto: (d) => juntar(
      secao(`A frase única${d.forca ? ` (${d.forca})` : ''}`, d.unica ? `“${d.unica}”` : ''),
      secao('Personalidade', [d.palavras.join(' · '), d.arquetipo ? `Arquétipo: ${d.arquetipo}` : ''].filter(Boolean).join('\n')),
      secao('Fazer', marcadores(d.fazer)),
      secao('Evitar', marcadores(d.evitar)),
    ),
  },
];

function bloco(c, corpo, em, abertura = '') {
  const seguro = (t) => t.split('\n').map((l) => (INICIO.test(l.trim()) || l.trim() === FIM ? l.replace(/—/g, '-') : l)).join('\n');
  return [`— risco · caminho ${txt(c.id)} · ${tempo.curta(em)} —`, seguro(txt(c.nome).replace(/\n/g, ' ')), abertura ? seguro(abertura) : null, '', seguro(corpo), FIM]
    .filter((x, i) => (i === 1 ? x : x !== null)).join('\n');
}

function montar(r, c, { em = tempo.agora(), respostas = null, briefingId = null } = {}) {
  return Object.fromEntries(MAPA.map((m) => {
    const d = m.dados(c, r, { respostas });
    const corpo = m.texto(d) || 'O risco não trouxe nada para esta tarefa neste caminho.';
    const texto = bloco(c, corpo, em, d.abertura);
    return [m.titulo, { texto, dados: { ...d, tipo: m.tipo, tarefa: m.titulo, caminho: txt(c.id), nome: txt(c.nome), data: tempo.curta(em), briefingId } }];
  }));
}

/** A escolha valendo (`null` quando não há, ou foi desfeita até o fim). */
function escolhidoDe(b) {
  const e = b && b.analise && b.analise.escolhido;
  return obj(e) && e.caminho ? e : null;
}

module.exports = { MAPA, normalTitulo, montar, escolhidoDe };
