'use strict';

/**
 * A proposta DIRETA — o segundo formato, ao lado da Completa.
 *
 * Uma página curta: capa, "O que está incluído", "Como vocês participam", "Investimento" e as
 * observações. No investimento o cliente marca os itens:
 *  - com TODOS marcados vale o preço do pacote, e a página mostra a soma cheia riscada com
 *    "Economia de R$ X";
 *  - com menos itens vale a soma avulsa (o desconto é do pacote inteiro, como na referência);
 *  - as parcelas são 50% + 50% do total que estiver valendo.
 *
 * Roda nos três lugares que a Completa roda (app, prévia e Worker): sem `process`, `fs` nem
 * relógio. `totalDireta` vai também para o navegador do cliente com `toString()`, como o
 * `montarAceite` da Completa — por isso ela é autocontida.
 */

const servicos = require('./servicos');

const FORMATOS = ['completa', 'direta'];

/** O nome da opção única que a Direta guarda em `p.opcoes` (ver `opcaoSintetica`). */
const NOME_OPCAO = 'Projeto completo';

/** Texto padrão do "Como vocês participam" — genérico de propósito: serve para qualquer cliente. */
const PARTICIPACAO_PADRAO = {
  titulo: 'Como vocês participam',
  intro: 'Vocês veem opções e escolhem em cada etapa. Alinhamentos curtos, sempre com imagem na mesa.',
  etapas: [
    { titulo: 'Caminhos', texto: 'Apresento as primeiras ideias. Vocês escolhem a direção.' },
    { titulo: 'Ajustes', texto: 'Refinamos juntos o caminho escolhido até ficar do jeito certo.' },
    { titulo: 'Entrega', texto: 'Arquivos finais organizados, prontos para usar.' },
  ],
};

const INTRO_PADRAO = 'Tudo o que este projeto precisa, num pacote só.';

/**
 * Conta em centavos para as parcelas fecharem sempre no total (R$ 1.500,01 vira 750,00 +
 * 750,01, nunca 750,01 + 750,01). Índice repetido ou fora da lista é ignorado aqui; quem
 * recusa é `escolhaValida`, do lado do servidor.
 */
function totalDireta(d, indices) {
  var itens = d.itens || [];
  var vistos = [];
  for (var i = 0; i < (indices || []).length; i++) {
    var k = indices[i];
    if (typeof k === 'number' && k >= 0 && k < itens.length && k % 1 === 0 && vistos.indexOf(k) === -1) vistos.push(k);
  }
  var cent = function (v) { return Math.round(Number(v || 0) * 100); };
  var somaC = 0;
  for (var j = 0; j < vistos.length; j++) somaC += cent(itens[vistos[j]].valor);
  var cheioC = 0;
  for (var m = 0; m < itens.length; m++) cheioC += cent(itens[m].valor);
  var pacote = itens.length > 0 && vistos.length === itens.length && d.pacoteValor !== null && d.pacoteValor !== undefined;
  var totalC = pacote ? cent(d.pacoteValor) : somaC;
  var primeiraC = Math.floor(totalC / 2);
  var pixC = d.descontoPix ? Math.round(totalC * (100 - d.descontoPix) / 100) : null;
  return {
    marcados: vistos.sort(function (a, b) { return a - b; }),
    soma: somaC / 100,
    cheio: cheioC / 100,
    total: totalC / 100,
    pacote: pacote,
    economia: pacote ? (somaC - totalC) / 100 : 0,
    parcelas: [primeiraC / 100, (totalC - primeiraC) / 100],
    pix: pixC === null ? null : pixC / 100,
  };
}

/** `R$ 1.500` quando é inteiro, `R$ 1.500,50` quando tem centavos. AUTOCONTIDA (vai ao navegador). */
function brl(v) {
  var n = Number(v || 0);
  var inteiro = Math.round(n * 100) % 100 === 0;
  return 'R$ ' + n.toLocaleString('pt-BR', { minimumFractionDigits: inteiro ? 0 : 2, maximumFractionDigits: inteiro ? 0 : 2 });
}

/** `"Nome|valor|descrição"` — a forma da CLI (`--item`). A descrição pode ter `|` dentro. */
function itemDoTexto(t) {
  const [nome, valor, ...resto] = String(t).split('|');
  return { nome, valor, descricao: resto.join('|') };
}

/** Lê um valor em reais — o mesmo leitor da tabela de serviços, para `1.500` e `1500,00` valerem igual. */
function lerValor(v, rotulo) {
  try {
    return servicos.lerValor(v);
  } catch {
    throw new Error(`${rotulo}: valor inválido "${v}"`);
  }
}

const texto = (v) => String(v ?? '').trim();
const linhas = (v) => [].concat(v ?? []).flatMap((x) => String(x).split('\n')).map((x) => x.trim()).filter(Boolean);

/**
 * Monta e confere o bloco `direta` de uma proposta.
 *
 * O pacote não pode custar mais que a soma avulsa: a página escreveria "Economia de R$ -200"
 * e o cliente pagaria mais por marcar tudo. Pacote igual à soma é permitido (sem economia, a
 * tag some) — é o caso de converter uma Completa sem dar desconto.
 */
function montar({ titulo = '', subtitulo = '', intro = '', itens = [], pacoteValor = null, participacao = null, etapas = null, observacoes = [], descontoPix = null } = {}) {
  const lista = (itens || []).map((it, i) => {
    const nome = texto(it && it.nome);
    if (!nome) throw new Error(`o item ${i + 1} da proposta direta está sem nome`);
    if (it.valor === undefined || it.valor === null || texto(it.valor) === '') throw new Error(`o item "${nome}" precisa de valor`);
    return { nome, descricao: texto(it.descricao), valor: lerValor(it.valor, `o item "${nome}"`) };
  });
  if (!lista.length) throw new Error('a proposta direta precisa de pelo menos um item (--item "Nome|valor|descrição")');
  const soma = Math.round(lista.reduce((s, x) => s + x.valor, 0) * 100) / 100;
  const pacote = pacoteValor === null || pacoteValor === undefined || texto(pacoteValor) === '' ? soma : lerValor(pacoteValor, 'o valor do pacote');
  if (pacote > soma) throw new Error(`o pacote (${brl(pacote)}) custa mais que os itens avulsos somados (${brl(soma)})`);
  if (pacote <= 0) throw new Error('o valor do pacote precisa ser maior que zero');

  let pix = null;
  if (descontoPix !== null && descontoPix !== undefined && texto(descontoPix) !== '') {
    pix = Number(String(descontoPix).replace(',', '.').replace('%', ''));
    if (!Number.isFinite(pix) || pix <= 0 || pix >= 100) throw new Error(`desconto de Pix inválido: "${descontoPix}" (porcentagem entre 0 e 100)`);
  }

  const part = participacao && typeof participacao === 'object' ? participacao : { intro: participacao };
  const etapasLidas = (etapas || part.etapas || []).map((e) => (typeof e === 'string' ? (([t, ...r]) => ({ titulo: t, texto: r.join('|') }))(e.split('|')) : e)).map((e) => ({ titulo: texto(e.titulo), texto: texto(e.texto) })).filter((e) => e.titulo);
  return {
    titulo: texto(titulo),
    subtitulo: texto(subtitulo),
    intro: texto(intro) || INTRO_PADRAO,
    itens: lista,
    pacoteValor: pacote,
    participacao: {
      titulo: texto(part.titulo) || PARTICIPACAO_PADRAO.titulo,
      intro: texto(part.intro) || PARTICIPACAO_PADRAO.intro,
      etapas: etapasLidas.length ? etapasLidas : PARTICIPACAO_PADRAO.etapas.map((e) => ({ ...e })),
    },
    observacoes: linhas(observacoes),
    descontoPix: pix,
  };
}

/**
 * A opção única que a Direta guarda em `p.opcoes`.
 *
 * Tudo o que vem depois da proposta (painel, faixa, recebido, funil, contrato, projeto) lê
 * `p.opcoes`. Uma opção "Projeto completo" com o valor do pacote e os itens como blocos faz
 * essas partes funcionarem sem saber que a Direta existe — e faz um Worker antigo, ainda sem
 * a página nova, mostrar a proposta como Completa em vez de quebrar.
 */
function opcaoSintetica(direta, { prazoDias = null } = {}) {
  const soma = Math.round(direta.itens.reduce((s, x) => s + x.valor, 0) * 100) / 100;
  return {
    servicoIds: [],
    nome: NOME_OPCAO,
    resumo: direta.intro,
    blocos: direta.itens.map((i) => ({ titulo: i.nome, itens: i.descricao ? [i.descricao] : [] })),
    precoTabela: soma,
    valor: direta.pacoteValor,
    recorrencia: 'unica',
    prazoDias,
    modelos: ['geral'],
    provisorio: false,
  };
}

function itensDaCompleta(p) {
  const itens = [];
  for (const o of p.opcoes || []) if (o.valor !== null && o.valor !== undefined) itens.push({ nome: o.nome, valor: o.valor, descricao: o.resumo || (o.blocos || []).flatMap((b) => b.itens).slice(0, 2).join(' · ') });
  for (const a of p.adicionais || []) if (a.valor !== null && a.valor !== undefined) itens.push({ nome: a.nome, valor: a.valor, descricao: '' });
  return itens;
}

/** O que a página e o aceite precisam — e só isso (é o que vai ao navegador e ao KV). */
function dadosPublicos(direta) {
  return {
    itens: direta.itens.map((i) => ({ nome: i.nome, descricao: i.descricao, valor: i.valor })),
    pacoteValor: direta.pacoteValor,
    descontoPix: direta.descontoPix || null,
  };
}

/**
 * Confere o corpo do aceite que veio do navegador: `{ itens: [índices] }`. Recusa índice
 * repetido, fora da lista, de outro tipo ou nenhum item — o total é sempre refeito aqui com os
 * dados da proposta, nunca lido do corpo.
 */
function escolhaValida(direta, corpo) {
  const c = corpo && typeof corpo === 'object' ? corpo : {};
  const lista = c.itens;
  if (!Array.isArray(lista) || !lista.length || lista.length > direta.itens.length) throw new Error('itens inválidos');
  if (!lista.every((i) => Number.isInteger(i) && i >= 0 && i < direta.itens.length)) throw new Error('itens inválidos');
  if (new Set(lista).size !== lista.length) throw new Error('itens repetidos');
  return [...lista].sort((a, b) => a - b);
}

/** A mensagem do WhatsApp e o resumo que o app grava. Mesmo texto no navegador e no servidor. */
function textoDoAceite(numero, direta, indices) {
  var t = totalDireta(direta, indices);
  var nomes = t.marcados.map(function (i) { return direta.itens[i].nome; });
  var oque = t.pacote ? 'o projeto completo (' + nomes.length + ' itens)' : nomes.join(' + ');
  return 'Olá! Vamos seguir: eu aceito a proposta ' + numero + ' — ' + oque + '. Total: ' + brl(t.total) + ' (50% no início e 50% na entrega).';
}

function registroAceite(p, { corpo, agora }) {
  const indices = escolhaValida(p.direta, corpo);
  const t = totalDireta(p.direta, indices);
  const nomes = t.marcados.map((i) => p.direta.itens[i].nome);
  return {
    em: agora,
    opcao: (p.opcoes && p.opcoes[0] && p.opcoes[0].nome) || NOME_OPCAO,
    itens: nomes,
    pacote: t.pacote,
    adicionais: t.pacote ? [] : nomes,
    pedidos: [],
    unico: t.total,
    mensal: 0,
    texto: textoDoAceite(p.numero, p.direta, indices),
  };
}

module.exports = { FORMATOS, NOME_OPCAO, PARTICIPACAO_PADRAO, INTRO_PADRAO, totalDireta, brl, itemDoTexto, montar, opcaoSintetica, itensDaCompleta, dadosPublicos, escolhaValida, textoDoAceite, registroAceite };
