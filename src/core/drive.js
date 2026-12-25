'use strict';

const { MARCA } = require('./marca');
const fs = require('node:fs');
const path = require('node:path');

const google = require('./google');

/**
 * O plano pedia a criação automática com estrutura padronizada, e guardar os links: "não
 * armazenar arquivos pesados dentro do Worker/KV — o Drive deve funcionar como local de
 * armazenamento dos arquivos do projeto".
 *
 * Toda criação procura antes pelo nome dentro do pai. Rodar de novo depois de uma falha de
 * rede, ou apertar o botão duas vezes, tem que terminar na mesma pasta — pasta duplicada no
 * Drive é pior que pasta faltando, porque o arquivo vai para a errada em silêncio.
 */

const PASTA = 'application/vnd.google-apps.folder';
const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';

/**
 * O ano e o mês nascem quando são usados, não de uma vez: doze pastas vazias em janeiro são
 * doze lugares errados para alguém salvar arquivo em julho.
 */
const BASE = [
  { nome: '1. Material Apoio', filhas: ['Fotos', 'Vídeos', 'Identidade Visual'] },
  { nome: '2. Criativos', filhas: ['Conteúdo Feed', 'Patrocinados'] },
  { nome: '3. Documentos', filhas: ['Contrato'] },
];

/** Onde cada coisa mora. É o mapa que as ações usam para não espalhar caminho pelo código. */
const CAMINHOS = {
  fotos: ['1. Material Apoio', 'Fotos'],
  videos: ['1. Material Apoio', 'Vídeos'],
  identidade: ['1. Material Apoio', 'Identidade Visual'],
  feed: ['2. Criativos', 'Conteúdo Feed'],
  patrocinado: ['2. Criativos', 'Patrocinados'],
  thumbnails: ['2. Criativos', 'Thumbnails'],
  documentos: ['3. Documentos'],
  contrato: ['3. Documentos', 'Contrato'],
  site: ['3. Documentos', 'Site'],
};

/** "Site" só existe para quem tem site: criada sob demanda, não na árvore base. */
const SOB_DEMANDA = ['site', 'thumbnails'];

/**
 * O app tinha criado `2026 / 09`, e as duas formas convivendo no mesmo Drive é o começo de
 * duas pastas para o mesmo mês.
 */
const NOMES_DOS_MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

const RAIZ_PADRAO = MARCA.nome ? `Clientes · ${MARCA.nome}` : 'Clientes';

const linkDaPasta = (id) => `https://drive.google.com/drive/folders/${id}`;

/** Nome de pasta que não quebra a busca do Drive nem o próprio Drive. */
function nomeLimpo(nome) {
  const n = String(nome || '').replace(/['\\]/g, '').replace(/[/\n\r\t]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!n) throw new Error('a pasta precisa de um nome');
  return n.slice(0, 120);
}

async function chamar(diretorioDados, caminho, { metodo = 'GET', corpo = null, buscar = fetch, base = API } = {}) {
  const chave = await google.token(diretorioDados);
  const r = await buscar(`${base}${caminho}`, {
    method: metodo,
    headers: { authorization: `Bearer ${chave}`, ...(corpo ? { 'content-type': 'application/json' } : {}) },
    ...(corpo ? { body: JSON.stringify(corpo) } : {}),
  });
  if (!r.ok) {
    const detalhe = await r.text().catch(() => '');
    throw new Error(`o Drive respondeu ${r.status}${detalhe ? `: ${String(detalhe).slice(0, 200)}` : ''}`);
  }
  return r.json();
}

/** Procura uma pasta pelo nome dentro do pai. `null` quando não existe (ou não é nossa). */
async function acharPasta(diretorioDados, nome, { paiId = 'root', buscar } = {}) {
  const q = [`mimeType = '${PASTA}'`, `name = '${nomeLimpo(nome)}'`, `'${paiId}' in parents`, 'trashed = false'].join(' and ');
  const params = new URLSearchParams({ q, fields: 'files(id,name,webViewLink)', pageSize: '5' });
  const r = await chamar(diretorioDados, `/files?${params}`, { buscar });
  return (r.files || [])[0] || null;
}

/** A pasta, achando ou criando. É o tijolo de tudo aqui, e é idempotente de propósito. */
async function garantirPasta(diretorioDados, nome, { paiId = 'root', buscar } = {}) {
  const achada = await acharPasta(diretorioDados, nome, { paiId, buscar });
  if (achada) return { ...achada, url: linkDaPasta(achada.id), criada: false };
  const nova = await chamar(diretorioDados, '/files?fields=id,name,webViewLink', {
    metodo: 'POST',
    corpo: { name: nomeLimpo(nome), mimeType: PASTA, parents: [paiId] },
    buscar,
  });
  return { ...nova, url: linkDaPasta(nova.id), criada: true };
}

/**
 * A árvore de um cliente: PESSOA › MARCA › as três áreas.
 *
 * Cliente sem empresa não ganha um nível vazio — a árvore nasce direto na pasta da pessoa.
 */
async function criarDoCliente(diretorioDados, { pessoa, marca = null, raizId = 'root', buscar } = {}) {
  google.exigirEscrita(diretorioDados);
  const pastaPessoa = await garantirPasta(diretorioDados, pessoa, { paiId: raizId, buscar });
  const dono = marca ? await garantirPasta(diretorioDados, marca, { paiId: pastaPessoa.id, buscar }) : pastaPessoa;

  const areas = {};
  for (const area of BASE) {
    const p = await garantirPasta(diretorioDados, area.nome, { paiId: dono.id, buscar });
    areas[area.nome] = { id: p.id, url: p.url, filhas: {} };
    for (const filha of area.filhas) {
      const f = await garantirPasta(diretorioDados, filha, { paiId: p.id, buscar });
      areas[area.nome].filhas[filha] = { id: f.id, url: f.url };
    }
  }
  return {
    pessoaId: pastaPessoa.id,
    pessoaUrl: pastaPessoa.url,
    pastaId: dono.id,
    url: dono.url,
    areas,
    criadaAgora: dono.criada,
  };
}

/**
 * A pasta de um tipo de material dentro do cliente — `fotos`, `identidade`, `feed`,
 * `patrocinado`, `contrato` ou `site`.
 *
 * Com `mes` (AAAA-MM), desce até o mês dentro de Criativos; com `dentro`, cria mais um nível
 * (o nome do projeto dentro de Identidade Visual, por exemplo).
 */
async function pastaPara(diretorioDados, cliente, tipo, { mes = null, dentro = null, buscar } = {}) {
  google.exigirEscrita(diretorioDados);
  const caminho = CAMINHOS[tipo];
  if (!caminho) throw new Error(`não sei onde fica "${tipo}" (use ${Object.keys(CAMINHOS).join(', ')})`);
  // O mês é conferido ANTES de falar com o Drive: errar na metade do caminho deixaria pastas
  // criadas para um endereço que não vai existir.
  const [ano, numeroDoMes] = mes ? String(mes).split('-') : [];
  const nomeDoMes = mes ? NOMES_DOS_MESES[Number(numeroDoMes) - 1] : null;
  if (mes && (!/^\d{4}$/.test(ano) || !nomeDoMes)) throw new Error(`mês inválido: "${mes}". Use AAAA-MM.`);

  let paiId = cliente.pastaId;
  for (const nome of caminho) {
    const p = await garantirPasta(diretorioDados, nome, { paiId, buscar });
    paiId = p.id;
  }
  if (mes) {
    // Ano e mês só nascem quando alguém guarda algo neles.
    const pastaAno = await garantirPasta(diretorioDados, ano, { paiId, buscar });
    const pastaMes = await garantirPasta(diretorioDados, nomeDoMes, { paiId: pastaAno.id, buscar });
    paiId = pastaMes.id;
  }
  if (dentro) {
    const p = await garantirPasta(diretorioDados, dentro, { paiId, buscar });
    paiId = p.id;
  }
  return { id: paiId, url: linkDaPasta(paiId) };
}

/** A pasta-raiz de todos os clientes, guardada na base depois da primeira vez. */
async function garantirRaiz(base, diretorioDados, { nome = RAIZ_PADRAO, buscar } = {}) {
  google.exigirEscrita(diretorioDados);
  if (!base.config) base.config = {};
  if (base.config.driveRaizId) return { id: base.config.driveRaizId, url: linkDaPasta(base.config.driveRaizId), criada: false };
  const raiz = await garantirPasta(diretorioDados, nome, { paiId: 'root', buscar });
  base.config.driveRaizId = raiz.id;
  base.config.driveRaizUrl = raiz.url;
  return raiz;
}

/**
 * Sobe um arquivo para uma pasta.
 */
async function enviarArquivo(diretorioDados, caminho, { pastaId, nome = null, buscar = fetch } = {}) {
  google.exigirEscrita(diretorioDados);
  if (!fs.existsSync(caminho)) throw new Error(`arquivo não encontrado: ${caminho}`);
  const chave = await google.token(diretorioDados);
  const dados = fs.readFileSync(caminho);
  const nomeFinal = nomeLimpo(nome || path.basename(caminho));
  const limite = `-------${Date.now().toString(36)}`;
  const meta = JSON.stringify({ name: nomeFinal, parents: [pastaId] });

  const corpo = Buffer.concat([
    Buffer.from(`--${limite}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${limite}\r\ncontent-type: application/octet-stream\r\n\r\n`),
    dados,
    Buffer.from(`\r\n--${limite}--\r\n`),
  ]);

  const r = await buscar(`${UPLOAD}/files?uploadType=multipart&fields=id,name,webViewLink`, {
    method: 'POST',
    headers: { authorization: `Bearer ${chave}`, 'content-type': `multipart/related; boundary=${limite}` },
    body: corpo,
  });
  if (!r.ok) {
    const detalhe = await r.text().catch(() => '');
    throw new Error(`não consegui subir ${nomeFinal}: o Drive respondeu ${r.status}${detalhe ? ` — ${String(detalhe).slice(0, 200)}` : ''}`);
  }
  return r.json();
}

/**
 * Move um arquivo de pasta — sem copiar.
 */
async function mover(diretorioDados, arquivoId, { paraId, deId = null, nome = null, buscar = fetch } = {}) {
  google.exigirEscrita(diretorioDados);
  const chave = await google.token(diretorioDados);
  const params = new URLSearchParams({ addParents: paraId, fields: 'id,name,parents,webViewLink' });
  if (deId) params.set('removeParents', deId);
  const r = await buscar(`${API}/files/${arquivoId}?${params}`, {
    method: 'PATCH',
    headers: { authorization: `Bearer ${chave}`, 'content-type': 'application/json' },
    // Mudar de pasta e de nome na mesma requisição: a peça aprovada de social media passa a
    // se chamar pela data, e uma segunda chamada seria mais uma chance de falhar no meio.
    body: JSON.stringify(nome ? { name: nomeLimpo(nome) } : {}),
  });
  if (!r.ok) {
    const detalhe = await r.text().catch(() => '');
    throw new Error(`não consegui mover o arquivo: o Drive respondeu ${r.status}${detalhe ? ` — ${String(detalhe).slice(0, 200)}` : ''}`);
  }
  return r.json();
}

async function gravarTexto(diretorioDados, { pastaId, nome, conteudo, arquivoId = null, tipo = 'application/json', buscar = fetch } = {}) {
  google.exigirEscrita(diretorioDados);
  const chave = await google.token(diretorioDados);
  const limite = `-------${Date.now().toString(36)}`;
  const meta = JSON.stringify(arquivoId ? { name: nomeLimpo(nome) } : { name: nomeLimpo(nome), parents: [pastaId], mimeType: tipo });
  const corpo = Buffer.from(`--${limite}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${limite}\r\ncontent-type: ${tipo}; charset=UTF-8\r\n\r\n${conteudo}\r\n--${limite}--\r\n`);
  const url = arquivoId
    ? `${UPLOAD}/files/${encodeURIComponent(arquivoId)}?uploadType=multipart&fields=id,name,webViewLink`
    : `${UPLOAD}/files?uploadType=multipart&fields=id,name,webViewLink`;
  const r = await buscar(url, {
    method: arquivoId ? 'PATCH' : 'POST',
    headers: { authorization: `Bearer ${chave}`, 'content-type': `multipart/related; boundary=${limite}` },
    body: corpo,
  });
  if (!r.ok) {
    const detalhe = await r.text().catch(() => '');
    throw new Error(`não consegui gravar ${nome}: o Drive respondeu ${r.status}${detalhe ? ` — ${String(detalhe).slice(0, 200)}` : ''}`);
  }
  return r.json();
}

/** Manda para a lixeira do Drive (volta de lá por 30 dias) — nunca apaga de vez. */
async function lixeira(diretorioDados, arquivoId, { buscar } = {}) {
  google.exigirEscrita(diretorioDados);
  return chamar(diretorioDados, `/files/${encodeURIComponent(arquivoId)}?fields=id`, { metodo: 'PATCH', corpo: { trashed: true }, buscar });
}

/** O que está numa pasta. Usado para conferir a entrega antes de dar o projeto por encerrado. */
async function listar(diretorioDados, pastaId, { buscar } = {}) {
  const params = new URLSearchParams({
    q: `'${pastaId}' in parents and trashed = false`,
    fields: 'files(id,name,mimeType,size,modifiedTime,webViewLink)',
    orderBy: 'folder,name',
    pageSize: '200',
  });
  const r = await chamar(diretorioDados, `/files?${params}`, { buscar });
  return r.files || [];
}

module.exports = { PASTA, BASE, CAMINHOS, NOMES_DOS_MESES, SOB_DEMANDA, RAIZ_PADRAO, linkDaPasta, nomeLimpo, acharPasta, garantirPasta, criarDoCliente, pastaPara, garantirRaiz, enviarArquivo, mover, listar, gravarTexto, lixeira };
