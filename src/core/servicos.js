'use strict';

const { MARCA } = require('./marca');

/**
 * Os textos seguem o modelo, com a ortografia corrigida ("à escolha", "usadas").
 *
 * Os itens aceitam `**trecho**` para negrito, que é como o modelo destaca "08 Aplicações".
 * A página escapa o texto antes de aplicar a marcação, então isso não abre porta para HTML.
 */

/**
 * A tabela nasce vazia: cada um cadastra o que vende e por quanto. Quem quiser começar com uma lista
 * pronta põe em `servicosIniciais`, no marca.local.json; ela entra uma vez, na primeira abertura.
 */
const INICIAIS = MARCA.servicosIniciais || [];

const MODELO_POR_SERVICO = {
  'landing-page-unica': 'landing-page',
  'landing-page-de-vendas': 'landing-page',
  'site-3-paginas': 'site',
  'site-5-paginas': 'site',
  'site-8-paginas': 'site',
  'loja-virtual': 'site',
  'gestao-digital': 'social-media',
  'pacote-10-posts': 'social-media',
};

function copiar(s) {
  return { ...s, blocos: s.blocos.map((b) => ({ titulo: b.titulo, itens: [...b.itens] })) };
}

function garantir(base) {
  if (!Array.isArray(base.servicos)) base.servicos = [];
  if (!base.servicosSemeados) {
    if (base.servicos.length === 0) {
      base.servicos.push(...INICIAIS.map((s) => ({ ...copiar(s), provisorio: false, ativo: true })));
    }
    base.servicosSemeados = true;
  }
  for (const sv of base.servicos) {
    if ((!sv.modelo || sv.modelo === 'geral') && MODELO_POR_SERVICO[sv.id]) sv.modelo = MODELO_POR_SERVICO[sv.id];
  }
  return base.servicos;
}

function lerValor(v) {
  if (typeof v === 'number') return exigirValor(v, v);
  const texto = String(v ?? '').trim().replace(/^R\$\s*/i, '');
  const normal = texto.includes(',') ? texto.replace(/\./g, '').replace(',', '.') : texto.replace(/\.(?=\d{3}(\D|$))/g, '');
  return exigirValor(Number(normal), v);
}

function exigirValor(n, original) {
  if (!Number.isFinite(n) || n < 0) throw new Error(`valor inválido: "${original}"`);
  return Math.round(n * 100) / 100;
}

function lerDias(v, rotulo = 'o prazo') {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1) throw new Error(`${rotulo} precisa ser um número inteiro de dias, a partir de 1 — veio "${v}"`);
  return n;
}

function idDe(nome) {
  return String(nome)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** `"a|b|c"` vira um bloco só. Blocos com título (como os do modelo) moram na base. */
function blocosDe(inclui) {
  const itens = (Array.isArray(inclui) ? inclui : String(inclui ?? '').split('|')).map((x) => String(x).trim()).filter(Boolean);
  return itens.length ? [{ titulo: 'O que inclui', itens }] : [];
}

function blocosComTitulo(blocos) {
  return blocos.map((b) => {
    const titulo = String(b?.titulo ?? '').trim();
    const itens = (b?.itens || []).map((x) => String(x).trim()).filter(Boolean);
    if (!titulo) throw new Error('bloco sem título');
    if (!itens.length) throw new Error(`o bloco "${titulo}" precisa de pelo menos um item`);
    return { titulo, itens };
  });
}

function buscar(base, id) {
  const s = garantir(base).find((x) => x.id === id);
  if (!s) throw new Error(`serviço "${id}" não existe — veja a lista com: servico lista`);
  return s;
}

function criar(base, { nome, preco, prazoDias, resumo = '', inclui = [], blocos = null, modelo = 'geral', mensal = false, categoria = '', aPartirDe = false, id }) {
  const n = String(nome ?? '').trim();
  if (!n) throw new Error('o serviço precisa de um nome');
  const lista = garantir(base);
  const novoId = id ? idDe(id) : idDe(n);
  if (!novoId) throw new Error('não consegui tirar um id desse nome — passe um com --id');
  if (lista.some((s) => s.id === novoId)) throw new Error(`já existe um serviço com o id "${novoId}"`);
  const s = {
    id: novoId,
    nome: n,
    resumo: String(resumo || '').trim(),
    blocos: blocos ? blocosComTitulo(blocos) : blocosDe(inclui),
    preco: lerValor(preco),
    prazoDias: lerDias(prazoDias),
    modelo: String(modelo || 'geral'),
    recorrencia: mensal ? 'mensal' : 'unica',
    categoria: String(categoria || '').trim(),
    aPartirDe: Boolean(aPartirDe),
    provisorio: false,
    ativo: true,
  };
  lista.push(s);
  return s;
}

function editar(base, id, campos) {
  const s = buscar(base, id);
  if (campos.nome !== undefined) {
    const n = String(campos.nome).trim();
    if (!n) throw new Error('o serviço precisa de um nome');
    s.nome = n;
  }
  if (campos.resumo !== undefined) s.resumo = String(campos.resumo).trim();
  if (campos.inclui !== undefined) s.blocos = blocosDe(campos.inclui);
  if (campos.blocos !== undefined) s.blocos = blocosComTitulo(campos.blocos);
  if (campos.prazoDias !== undefined) s.prazoDias = lerDias(campos.prazoDias);
  if (campos.modelo !== undefined) s.modelo = String(campos.modelo);
  if (campos.mensal !== undefined) s.recorrencia = campos.mensal ? 'mensal' : 'unica';
  if (campos.categoria !== undefined) s.categoria = String(campos.categoria).trim();
  if (campos.aPartirDe !== undefined) s.aPartirDe = Boolean(campos.aPartirDe);
  if (campos.preco !== undefined) {
    s.preco = lerValor(campos.preco);
    // Gravar um preço é o ato de decidir o preço: é isso que tira a marca de provisório.
    s.provisorio = false;
  }
  return s;
}

/**
 * Tirar da tabela não apaga: esconde. Uma proposta antiga pode ter vindo deste serviço, e
 * o id precisa continuar reservado para não ser reusado por outra coisa.
 */
function desativar(base, id) {
  const s = buscar(base, id);
  s.ativo = false;
  return s;
}

function listar(base, { todos = false } = {}) {
  return garantir(base).filter((s) => todos || s.ativo !== false);
}

const semAcento = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

function daCategoria(base, categoria) {
  const alvo = semAcento(categoria);
  return listar(base).filter((s) => s.categoria && semAcento(s.categoria) === alvo);
}

/** As categorias em uso, na ordem em que aparecem na tabela. */
function categorias(base) {
  return [...new Set(listar(base).map((s) => s.categoria).filter(Boolean))];
}

module.exports = { INICIAIS, MODELO_POR_SERVICO, garantir, lerValor, lerDias, idDe, blocosDe, buscar, criar, editar, desativar, listar, daCategoria, categorias };
