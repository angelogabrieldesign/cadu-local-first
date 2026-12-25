'use strict';

const fs = require('node:fs');

const tempo = require('./tempo');
const clientes = require('./clientes');

/**
 * "Geralmente eu marco alguma reunião pelo Google Meet e essa reunião gera uma transcrição.
 * Seria interessante eu conseguir colocar o material dessa transcrição e você já ter um
 * contexto maior do projeto."
 */

const TIPOS = { meet: 'Google Meet', presencial: 'Presencial', ligacao: 'Ligação', whatsapp: 'WhatsApp' };

function garantir(base) {
  if (!Array.isArray(base.reunioes)) base.reunioes = [];
  return base.reunioes;
}

function buscar(base, id) {
  const r = garantir(base).find((x) => x.id === id);
  if (!r) throw new Error(`reunião "${id}" não encontrada — veja com: reuniao lista`);
  return r;
}

function proximoId(base) {
  const nums = garantir(base).map((r) => Number(String(r.id).replace(/^r/, ''))).filter(Number.isFinite);
  return `r${nums.length ? Math.max(...nums) + 1 : 1}`;
}

const texto = (v) => String(v ?? '').trim();

/**
 * Limpa a transcrição do Meet.
 */
function limparTranscricao(bruto) {
  const linhas = String(bruto || '').split('\n');
  const limpas = [];
  for (const linha of linhas) {
    const l = linha.replace(/\r/g, '').trim();
    if (!l) continue;
    // "00:03:12 Fulano: falou" ou "Fulano (00:03): falou" → "Fulano: falou"
    const semHora = l
      .replace(/^\d{1,2}:\d{2}(:\d{2})?\s*[-–]?\s*/, '')
      .replace(/\s*\((\d{1,2}:\d{2}(:\d{2})?)\)\s*:/, ':')
      .trim();
    if (/^(transcri|gravação|participantes|este documento|convidados)/i.test(semHora)) continue;
    limpas.push(semHora);
  }
  return limpas.join('\n');
}

/** Quem falou e quanto — o suficiente para saber se foi conversa ou monólogo. */
function quemFalou(transcricao) {
  const contagem = new Map();
  for (const linha of String(transcricao || '').split('\n')) {
    const m = linha.match(/^([\p{L}][\p{L}\s.'-]{1,40}):\s/u);
    if (!m) continue;
    const nome = m[1].trim();
    contagem.set(nome, (contagem.get(nome) || 0) + 1);
  }
  // Empate no número de falas cai para ordem alfabética: lista estável é lista confiável.
  return [...contagem.entries()]
    .map(([nome, falas]) => ({ nome, falas }))
    .sort((a, b) => b.falas - a.falas || a.nome.localeCompare(b.nome, 'pt-BR'));
}

function registrar(base, { clienteId, propostaNumero = null, quando = tempo.hoje(), tipo = 'meet', titulo = '', link = '', transcricao = '', anotacao = '' }) {
  const c = clientes.buscar(base, clienteId);
  if (!TIPOS[tipo]) throw new Error(`tipo de reunião inválido: "${tipo}" (use ${Object.keys(TIPOS).join(', ')})`);
  const limpa = limparTranscricao(transcricao);
  if (!limpa && !texto(anotacao)) throw new Error('a reunião precisa da transcrição ou de uma anotação sua');

  const r = {
    id: proximoId(base),
    clienteId: c.id,
    propostaNumero,
    quando: tempo.exigirData(quando),
    tipo,
    titulo: texto(titulo) || `${TIPOS[tipo]} com ${c.nome}`,
    link: texto(link),
    anotacao: texto(anotacao),
    transcricao: limpa,
    participantes: quemFalou(limpa),
    registradaEm: tempo.agora(),
  };
  garantir(base).push(r);
  clientes.anotar(base, c.id, `${r.titulo} (${tempo.curta(r.quando)})${limpa ? ' — com transcrição' : ''}`);
  return r;
}

/**
 * O título a partir do nome do documento do Drive.
 */
function tituloDoDocumento(nome, cliente) {
  const limpo = String(nome || '')
    .replace(/\s*-\s*(Anotações do Gemini|Notas da reunião|Transcript|Transcrição)\s*$/i, '')
    .replace(/^Reunião iniciada às\s+[\d/]+\s+[\d:]+(\s+GMT[+-]\d{2}:\d{2})?$/i, '')
    .trim();
  return limpo || `Reunião com ${cliente}`;
}

/** Lê a transcrição de um arquivo (.txt, .md, .vtt ou o que o Meet baixar). */
function doArquivo(caminho) {
  if (!fs.existsSync(caminho)) throw new Error(`arquivo não encontrado: ${caminho}`);
  const bruto = fs.readFileSync(caminho, 'utf8');
  if (!bruto.trim()) throw new Error('o arquivo está vazio');
  return bruto;
}

function listar(base, { clienteId } = {}) {
  return garantir(base)
    .filter((r) => !clienteId || r.clienteId === clienteId)
    .slice()
    .sort((a, b) => b.quando.localeCompare(a.quando));
}

/**
 * O contexto do projeto num texto só: o que foi conversado e o que o cliente respondeu.
 */
function contexto(base, clienteId, { briefing = null, limiteTranscricao = 6000 } = {}) {
  const c = clientes.buscar(base, clienteId);
  const partes = [`# ${c.nome}${c.empresa ? ` · ${c.empresa}` : ''}`];

  if (briefing && briefing.respostas) {
    partes.push(`\n## Briefing — ${briefing.servicoNome}`);
    for (const p of briefing.perguntas) {
      const v = briefing.respostas[p.id];
      if (v === undefined || v === null || (Array.isArray(v) && !v.length)) continue;
      const valor = Array.isArray(v)
        ? v.join(', ')
        : typeof v === 'object'
          ? Object.entries(v).map(([k, n]) => `${k} ${n}/5`).join(' · ')
          : String(v);
      partes.push(`**${p.titulo}**\n${valor}`);
    }
  }

  for (const r of listar(base, { clienteId })) {
    partes.push(`\n## ${r.titulo} — ${tempo.curtaComAno(r.quando)} (${TIPOS[r.tipo]})`);
    if (r.anotacao) partes.push(`Anotação: ${r.anotacao}`);
    if (r.transcricao) {
      const corte = r.transcricao.length > limiteTranscricao;
      partes.push(corte ? `${r.transcricao.slice(0, limiteTranscricao)}\n[…transcrição cortada]` : r.transcricao);
    }
  }
  return partes.join('\n');
}

function apagar(base, id) {
  const r = buscar(base, id);
  base.reunioes = garantir(base).filter((x) => x !== r);
  return r;
}

module.exports = { TIPOS, apagar, garantir, buscar, registrar, tituloDoDocumento, doArquivo, limparTranscricao, quemFalou, listar, contexto };
