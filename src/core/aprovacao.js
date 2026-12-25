'use strict';

const { randomBytes } = require('node:crypto');

const tempo = require('./tempo');
const { paraCliente, sinaisDe, vestigio, inicioFrouxo, fimFrouxo } = require('./bloco-risco');
const { semBloco: semBlocoDoGuia } = require('./bloco-guia');
const projetos = require('./projetos');
const publicacao = require('./publicacao');

const ESTADOS = {
  rascunho: 'Rascunho',
  aguardando: 'Aguardando aprovação',
  aprovado: 'Aprovado',
  alteracao: 'Alteração solicitada',
};

function garantir(base) {
  if (!Array.isArray(base.aprovacoes)) base.aprovacoes = [];
  return base.aprovacoes;
}

function buscar(base, id) {
  const e = garantir(base).find((x) => x.id === id);
  if (!e) throw new Error(`envio "${id}" não encontrado — veja com: aprovacao lista`);
  return e;
}

function proximoId(base) {
  const nums = garantir(base).map((e) => Number(String(e.id).replace(/^ap/, ''))).filter(Number.isFinite);
  return `ap${nums.length ? Math.max(...nums) + 1 : 1}`;
}

const texto = (t) => String(t ?? '').trim();

/** As versões de uma demanda, criadas sob demanda para quem veio de antes deste item. */
/**
 * As versões da peça, com as artes sempre em lista.
 */
function versoes(demanda) {
  if (!Array.isArray(demanda.versoes)) demanda.versoes = [];
  for (const v of demanda.versoes) {
    if (!Array.isArray(v.imagens)) v.imagens = v.imagem ? [v.imagem] : [];
    v.imagem = v.imagens[0] || '';
  }
  return demanda.versoes;
}

/** Guarda a lista e mantém `imagem` apontando para a primeira — as duas nunca divergem. */
function firmarArtes(v, lista) {
  v.imagens = lista.map(texto).filter(Boolean);
  v.imagem = v.imagens[0] || '';
  return v;
}

const ultimaVersao = (demanda) => versoes(demanda)[versoes(demanda).length - 1] || null;

/**
 * Uma versão nova da peça — V1, V2, V3…
 *
 * `imagem` é o caminho relativo dentro de `site/` (o mesmo lugar do portfólio): a arte precisa
 * estar no ar para o cliente ver, e o KV não é lugar para guardar imagem. `link` serve para
 * quando a peça mora no Drive e não faz sentido copiar — vídeo, arquivo aberto, pasta.
 */
function novaVersao(base, projetoId, demandaId, { imagem = '', imagens = null, link = '', descricao = '', em = tempo.agora() } = {}) {
  const { demanda } = projetos.buscarDemanda(base, projetoId, demandaId);
  const artes = (imagens ? [].concat(imagens) : [imagem]).map(texto).filter(Boolean);
  if (!artes.length && !texto(link)) throw new Error('a versão precisa da arte: uma imagem ou um link');
  const anterior = ultimaVersao(demanda);
  if (anterior && anterior.estado === 'aguardando') {
    throw new Error(`a V${anterior.numero} está com o cliente — espere a resposta ou retire o envio antes de subir outra versão`);
  }
  const v = {
    numero: versoes(demanda).length + 1,
    imagens: artes,
    imagem: artes[0] || '',
    link: texto(link),
    descricao: texto(descricao),
    estado: 'rascunho',
    criadaEm: em,
    enviadaEm: null,
    respondidoEm: null,
    comentarios: [],
  };
  versoes(demanda).push(v);
  demanda.historico.push({ texto: `versão ${v.numero} criada`, em });
  return v;
}

/**
 * Mais uma arte na versão — o carrossel de oito cards é UMA peça, não oito.
 */
function adicionarArte(base, projetoId, demandaId, numero, { imagem, em = tempo.agora() } = {}) {
  const v = versaoDe(base, projetoId, demandaId, numero);
  if (!texto(imagem)) throw new Error('cadê a arte?');
  if (v.estado !== 'rascunho') throw new Error(`a V${v.numero} já foi para o cliente — suba uma versão nova em vez de mexer nesta`);
  firmarArtes(v, [...v.imagens, imagem]);
  const { demanda } = projetos.buscarDemanda(base, projetoId, demandaId);
  demanda.historico.push({ texto: `arte ${v.imagens.length} na versão ${v.numero}`, em });
  return v;
}

/** Tira uma arte da versão (1 = a primeira). */
function removerArte(base, projetoId, demandaId, numero, posicao) {
  const v = versaoDe(base, projetoId, demandaId, numero);
  if (v.estado !== 'rascunho') throw new Error(`a V${v.numero} já foi para o cliente`);
  const i = Number(posicao) - 1;
  if (!(i >= 0 && i < v.imagens.length)) throw new Error(`essa versão tem ${v.imagens.length} artes — diga um número entre 1 e ${v.imagens.length}`);
  // A mesma regra de `novaVersao`: versão sem arte e sem link é um card vazio indo ao cliente.
  if (v.imagens.length === 1 && !texto(v.link)) throw new Error('essa é a única arte da versão — suba outra antes de tirar esta, ou apague a versão');
  const fora = v.imagens[i];
  firmarArtes(v, v.imagens.filter((_, k) => k !== i));
  return { versao: v, fora };
}

/**
 * Muda a ordem das artes — a ordem da lista é a ordem do carrossel.
 *
 * Card fora de ordem não é detalhe: o cliente lê a capa no meio e acha que o trabalho está
 * errado.
 */
function moverArte(base, projetoId, demandaId, numero, posicao, para) {
  const v = versaoDe(base, projetoId, demandaId, numero);
  if (v.estado !== 'rascunho') throw new Error(`a V${v.numero} já foi para o cliente`);
  const de = Number(posicao) - 1;
  const alvo = Number(para) - 1;
  if (!(de >= 0 && de < v.imagens.length) || !(alvo >= 0 && alvo < v.imagens.length)) {
    throw new Error(`essa versão tem ${v.imagens.length} artes — use números entre 1 e ${v.imagens.length}`);
  }
  const lista = [...v.imagens];
  const [arte] = lista.splice(de, 1);
  lista.splice(alvo, 0, arte);
  return firmarArtes(v, lista);
}

function versaoDe(base, projetoId, demandaId, numero = null) {
  const { demanda } = projetos.buscarDemanda(base, projetoId, demandaId);
  const lista = versoes(demanda);
  const v = numero === null ? ultimaVersao(demanda) : lista.find((x) => x.numero === Number(numero));
  if (!v) throw new Error(numero === null ? 'esta peça ainda não tem versão — suba a arte primeiro' : `a peça não tem V${numero}`);
  return v;
}

/**
 * Prepara o envio: as peças que vão ao cliente de uma vez.
 */
function preparar(base, projetoId, { demandaIds = null, titulo = '', recado = '', em = tempo.agora() } = {}) {
  const projeto = projetos.buscar(base, projetoId);
  const candidatas = projeto.demandas.filter((d) => (demandaIds ? demandaIds.includes(d.id) : true)).filter((d) => ultimaVersao(d));
  if (!candidatas.length) throw new Error('nenhuma peça tem versão para enviar — crie a versão com a arte antes');

  const envio = {
    id: proximoId(base),
    projetoId,
    clienteId: projeto.clienteId,
    marcaId: projeto.marcaId,
    titulo: texto(titulo) || projeto.nome,
    recado: texto(recado),
    pecas: candidatas.map((d) => ({ demandaId: d.id, titulo: d.titulo, versao: ultimaVersao(d).numero })),
    criadoEm: em,
    publicacao: null,
    respondidoEm: null,
  };
  garantir(base).push(envio);
  return envio;
}

/** O que o site precisa mostrar. Sem valor, sem contato, sem nada que o cliente não deva ver. */
function descricaoParaCliente(demanda, v, { tocada = Boolean(demanda && demanda.risco), sinais = null, origem = (demanda && demanda.origem) || null } = {}) {
  const daVersao = paraCliente(v && v.descricao, { risco: demanda.risco, blocoDoGuia: origem && origem.bloco, liberadoDoGuia: origem && origem.liberado });
  if (daVersao.descricao || daVersao.retida || daVersao.cortada) return daVersao;
  return paraCliente(demanda.descricao, { risco: demanda.risco, tocada, sinais, origem });
}

const textosDe = (v) => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(textosDe) : v && typeof v === 'object' ? Object.values(v).flatMap(textosDe) : []);

/**
 * `sinais`: todo texto da análise dos briefings do projeto em que um caminho JÁ foi escolhido (o
 * resultado inteiro, o bloco remontado de cada caminho como o app escrevia) e o texto gravado na
 * tarefa. É com eles que o bloco legado (sem `demanda.risco`) é reconhecido fora dos marcadores.
 *
 * `tocada`: tem `demanda.risco`; ou, num projeto com caminho valendo, é tarefa do mapa pelo título;
 * ou, num projeto em que já houve escolha, tem linha com cara de marcador ou vestígio da análise (a
 * tarefa renomeada, "Paleta de cores (v2)").
 * Nada disso nasce mais no app: é para a base que veio de uma versão com agentes de IA.
 */
function protecaoDoRisco(base, projeto, demanda) {
  if (!demanda) return { tocada: false, sinais: null, origem: null };
  return { ...protecaoSoDoRisco(base, projeto, demanda), origem: demanda.origem || null };
}

function protecaoSoDoRisco(base, projeto, demanda) {
  const antigo = require('./texto-antigo');
  const briefing = require('./briefing');
  // os briefings em que um caminho já foi escolhido (mesmo desfeito depois: o bloco pode ter ficado)
  const comEscolha = projeto ? briefing.briefingsDoProjeto(base, projeto).filter((b) => b.analise && b.analise.escolhido && typeof b.analise.escolhido === 'object') : [];
  const textos = [];
  if (demanda.risco && typeof demanda.risco.texto === 'string') textos.push(demanda.risco.texto);
  for (const b of comEscolha.filter((x) => x.analise.resultado && typeof x.analise.resultado === 'object')) {
    const r = b.analise.resultado;
    textos.push(...textosDe(r));
    for (const c of Array.isArray(r.caminhos) ? r.caminhos : []) {
      try {
        textos.push(...Object.values(antigo.montar(r, c, { respostas: b.respostas, briefingId: b.id })).map((x) => x.texto));
      } catch {
      }
    }
  }
  const comResultado = comEscolha.filter((x) => x.analise.resultado && typeof x.analise.resultado === 'object');
  const travas = comResultado.flatMap((b) => {
    const t = b.analise.resultado.travas || {};
    return [...(Array.isArray(t.cores_proibidas) ? t.cores_proibidas : []), ...(Array.isArray(t.elementos_proibidos) ? t.elementos_proibidos : [])];
  });
  const nomes = comResultado.flatMap((b) => [b.analise.resultado.marca && b.analise.resultado.marca.nome_exato, b.respostas && b.respostas.marca]);
  const sinais = textos.length ? sinaisDe(textos, { fortes: travas.filter((x) => typeof x === 'string'), ignorar: nomes.filter((x) => typeof x === 'string') }) : null;
  if (demanda.risco) return { tocada: true, sinais };
  if (!comEscolha.length) return { tocada: false, sinais: null };
  // pelo título só enquanto há caminho valendo: desfeito até o fim, a tarefa voltou ao texto de antes
  const doMapa = comEscolha.some((b) => antigo.escolhidoDe(b)) && antigo.MAPA.some((m) => antigo.normalTitulo(m.titulo) === antigo.normalTitulo(demanda.titulo));
  const foraDoGuia = semBlocoDoGuia(demanda.descricao, { bloco: demanda.origem && demanda.origem.bloco });
  const marcador = foraDoGuia.split('\n').some((l) => inicioFrouxo(l) || fimFrouxo(l));
  return { tocada: doMapa || marcador || vestigio(foraDoGuia, sinais), sinais };
}

const tocadaPeloRisco = (base, projeto, demanda) => protecaoDoRisco(base, projeto, demanda).tocada;

const descricaoDaPeca = (base, projeto, demanda, v) => descricaoParaCliente(demanda, v, protecaoDoRisco(base, projeto, demanda));

/**
 * As peças do envio cuja descrição ficou de fora (retida) ou foi cortada por parecer o bloco do
 * risco (ressalva L-a), com o motivo — o app avisa ao publicar: `[{ titulo, motivo }]`.
 */
function retidas(base, envio) {
  return envio.pecas.map((p) => {
    const { projeto, demanda } = projetos.buscarDemanda(base, envio.projetoId, p.demandaId);
    const v = versoes(demanda).find((x) => x.numero === p.versao);
    const d = descricaoDaPeca(base, projeto, demanda, v);
    return d.retida || d.cortada ? { titulo: demanda.titulo, motivo: d.motivo } : null;
  }).filter(Boolean);
}

function payload(base, envio, { marca }) {
  const projeto = projetos.buscar(base, envio.projetoId);
  const cliente = (base.clientes || []).find((c) => c.id === envio.clienteId);
  const marcaDoCliente = cliente && envio.marcaId ? (cliente.marcas || []).find((m) => m.id === envio.marcaId) : null;
  return {
    titulo: envio.titulo,
    recado: envio.recado,
    cliente: cliente ? cliente.nome : '',
    marca: marcaDoCliente ? marcaDoCliente.nome : (cliente && cliente.empresa) || '',
    designer: { nome: marca.nome, instagram: marca.instagram, whatsapp: marca.whatsapp || '' },
    pecas: envio.pecas.map((p) => {
      const { demanda } = projetos.buscarDemanda(base, envio.projetoId, p.demandaId);
      const v = versoes(demanda).find((x) => x.numero === p.versao);
      return {
        id: p.demandaId,
        titulo: demanda.titulo,
        descricao: descricaoDaPeca(base, projeto, demanda, v).descricao,
        versao: v.numero,
        imagem: v.imagem,
        // A lista inteira, na ordem: um carrossel é uma peça só, com oito artes em sequência.
        imagens: v.imagens,
        link: v.link,
        estado: v.estado,
      };
    }),
  };
}

/** Marca o envio como no ar e coloca as peças em "com o cliente". */
function marcarEnviado(base, envioId, pub, { em = tempo.agora() } = {}) {
  const envio = buscar(base, envioId);
  envio.publicacao = { slug: pub.slug, url: pub.url, publicadaEm: em, retiradaEm: null };
  for (const p of envio.pecas) {
    const { demanda } = projetos.buscarDemanda(base, envio.projetoId, p.demandaId);
    const v = versoes(demanda).find((x) => x.numero === p.versao);
    v.estado = 'aguardando';
    v.enviadaEm = em;
    if (demanda.etapa !== 'com-cliente') projetos.mover(base, envio.projetoId, demanda.id, 'com-cliente', { em });
  }
  return envio;
}

/**
 * A resposta do cliente, peça por peça.
 *
 * Peça que o cliente não respondeu fica como está: silêncio não é aprovação.
 */
function registrarResposta(base, envioId, respostas, { em = tempo.agora() } = {}) {
  const envio = buscar(base, envioId);
  const aplicadas = [];
  for (const p of envio.pecas) {
    const r = respostas && respostas[p.demandaId];
    if (!r || !['aprovado', 'alteracao'].includes(r.estado)) continue;
    const { demanda } = projetos.buscarDemanda(base, envio.projetoId, p.demandaId);
    const v = versoes(demanda).find((x) => x.numero === p.versao);
    if (!v || v.estado !== 'aguardando') continue;

    v.estado = r.estado;
    v.respondidoEm = r.em || em;
    if (texto(r.comentario)) {
      v.comentarios.push({ texto: texto(r.comentario), quem: 'cliente', em: v.respondidoEm });
      demanda.comentarios.push({ texto: texto(r.comentario), quem: 'cliente', em: v.respondidoEm });
    }
    demanda.historico.push({ texto: `V${v.numero} ${r.estado === 'aprovado' ? 'aprovada pelo cliente' : 'com alteração pedida'}`, em: v.respondidoEm });
    projetos.mover(base, envio.projetoId, demanda.id, r.estado === 'aprovado' ? 'pronto' : 'ajustes', { em: v.respondidoEm });
    aplicadas.push({ demandaId: demanda.id, titulo: demanda.titulo, estado: r.estado, versao: v.numero, comentario: texto(r.comentario) });
  }
  if (aplicadas.length && envio.pecas.every((p) => {
    const { demanda } = projetos.buscarDemanda(base, envio.projetoId, p.demandaId);
    const v = versoes(demanda).find((x) => x.numero === p.versao);
    return v && v.estado !== 'aguardando';
  })) {
    envio.respondidoEm = em;
  }
  return { envio, aplicadas };
}

/**
 * Quanto tempo a peça ficou esperando o cliente — item 12 do plano.
 */
function esperaDe(versao, { agora = tempo.agora() } = {}) {
  if (!versao || !versao.enviadaEm) return null;
  const fim = versao.respondidoEm || agora;
  const minutos = Math.max(0, Math.round((new Date(`${fim}:00`) - new Date(`${versao.enviadaEm}:00`)) / 60000));
  const dias = Math.floor(minutos / 1440);
  const horas = Math.floor((minutos % 1440) / 60);
  const texto = dias ? `${dias} ${dias === 1 ? 'dia' : 'dias'}${horas ? ` e ${horas} ${horas === 1 ? 'hora' : 'horas'}` : ''}` : `${horas || 1} ${horas === 1 || !horas ? 'hora' : 'horas'}`;
  return { minutos, dias, horas, texto, respondido: Boolean(versao.respondidoEm) };
}

function esperaMedia(base, { clienteId = null } = {}) {
  const tempos = [];
  for (const projeto of projetos.garantir(base)) {
    if (clienteId && projeto.clienteId !== clienteId) continue;
    for (const d of projeto.demandas) {
      for (const v of versoes(d)) {
        const e = esperaDe(v);
        if (e && e.respondido) tempos.push(e.minutos);
      }
    }
  }
  if (!tempos.length) return null;
  const media = Math.round(tempos.reduce((s, x) => s + x, 0) / tempos.length);
  const dias = Math.floor(media / 1440);
  const horas = Math.floor((media % 1440) / 60);
  return {
    rodadas: tempos.length,
    minutos: media,
    dias,
    horas,
    texto: dias ? `${dias} ${dias === 1 ? 'dia' : 'dias'}${horas ? ` e ${horas}h` : ''}` : `${horas || 1}h`,
  };
}

function listar(base, { projetoId = null } = {}) {
  return garantir(base)
    .filter((e) => (projetoId === null || e.projetoId === projetoId))
    .map((e) => {
      const projeto = projetos.garantir(base).find((p) => p.id === e.projetoId);
      const pecas = e.pecas.map((p) => {
        const demanda = projeto && projeto.demandas.find((d) => d.id === p.demandaId);
        const v = demanda ? versoes(demanda).find((x) => x.numero === p.versao) : null;
        return { ...p, estado: v ? v.estado : 'rascunho', espera: esperaDe(v) };
      });
      return {
        ...e,
        projeto: projeto ? projeto.nome : e.projetoId,
        noAr: Boolean(e.publicacao && !e.publicacao.retiradaEm),
        pecas,
        aprovadas: pecas.filter((p) => p.estado === 'aprovado').length,
        pedindoAlteracao: pecas.filter((p) => p.estado === 'alteracao').length,
        aguardando: pecas.filter((p) => p.estado === 'aguardando').length,
      };
    })
    .sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm)));
}

const gerarSlug = () => publicacao.gerarSlug();

/**
 * Link no ar não se apaga: o cliente tem esse endereço na mão. Tire do ar antes.
 */
function apagar(base, id) {
  const e = buscar(base, id);
  if (e.publicacao && !e.publicacao.retiradaEm) throw new Error('este envio está no ar — retire do ar antes de apagar');
  base.aprovacoes = garantir(base).filter((x) => x !== e);
  return e;
}

/**
 * O caminho da arte dentro de `site/`. A pasta é servida para quem tiver o endereço, e os ids de projeto
 * e tarefa são sequenciais: sem o trecho aleatório, qualquer um adivinharia a arte de outro cliente.
 */
const caminhoDaArte = (projetoId, demandaId, versao, n) => `aprovacao/${projetoId}-${demandaId}-v${versao}-${n}-${randomBytes(12).toString('hex')}`;

/** O mesmo para as imagens da apresentação de identidade, que também moram em `site/`. */
const caminhoDoSlide = (id, slide, n) => `apresentacao/${id}-${slide}-${n}-${randomBytes(12).toString('hex')}`;

module.exports = { caminhoDaArte, caminhoDoSlide, descricaoParaCliente, tocadaPeloRisco, protecaoDoRisco, retidas, ESTADOS, apagar, garantir, buscar, versoes, ultimaVersao, versaoDe, novaVersao, adicionarArte, removerArte, moverArte, preparar, payload, marcarEnviado, registrarResposta, esperaDe, esperaMedia, listar, gerarSlug };
