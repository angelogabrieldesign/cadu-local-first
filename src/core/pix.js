'use strict';

const followup = require('./followup');
const propostas = require('./propostas');
const clientes = require('./clientes');
const { MARCA } = require('./marca');
const { numeroBR } = require('./numero');

/**
 * Vão DUAS mensagens, de propósito. A primeira é a conversa (valor, chave, o que é). A segunda
 * é só o código "Pix copia e cola", que já traz o valor: numa mensagem sozinha o cliente
 * segura o dedo, copia e cola no banco, sem pescar o código no meio de um texto.
 */

const PIX = MARCA.pix || {};
const CHAVE = PIX.chave || '';
// Nome e cidade vão dentro do código (o padrão exige). O banco de quem paga mostra o titular
// de verdade da chave, puxado do cadastro do Pix — estes dois são só a etiqueta.
const NOME = PIX.nome || '';
const CIDADE = PIX.cidade || '';

/** Tira acento e o que o padrão não aceita: o código é ASCII. */
const ascii = (t, max) =>
  String(t || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\x20-\x7E]/g, '')
    .trim()
    .slice(0, max);

const campo = (id, valor) => `${id}${String(valor.length).padStart(2, '0')}${valor}`;

/** CRC16-CCITT (polinômio 0x1021, início 0xFFFF) — o que o Banco Central manda usar. */
function crc16(texto) {
  let crc = 0xffff;
  for (const byte of Buffer.from(texto, 'utf8')) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** O "Pix copia e cola" (BR Code estático) com o valor dentro. */
function copiaECola({ chave = CHAVE, nome = NOME, cidade = CIDADE, valor, txid = '***' } = {}) {
  const v = Number(valor);
  const corpo =
    campo('00', '01') +
    campo('26', campo('00', 'br.gov.bcb.pix') + campo('01', chave)) +
    campo('52', '0000') +
    campo('53', '986') +
    (Number.isFinite(v) && v > 0 ? campo('54', v.toFixed(2)) : '') +
    campo('58', 'BR') +
    campo('59', ascii(nome, 25)) +
    campo('60', ascii(cidade, 15)) +
    campo('62', campo('05', ascii(txid, 25) || '***')) +
    '6304';
  return corpo + crc16(corpo);
}

const reais = (v) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

function mensagem({ nome, pedido, valor, referente }) {
  const n = followup.primeiroNome(nome);
  const ref = String(referente || '').trim();
  return [
    `Olá${n ? `, ${n}` : ''}! Segue o Pix${ref ? ` (${ref})` : ''}${pedido ? ` — ${pedido}` : ''}:`,
    '',
    `💰 Valor: *${reais(valor)}*`,
    `🔑 Chave Pix (${PIX.tipo || 'chave'}): ${CHAVE}`,
    '',
    'Na próxima mensagem vai o código Pix copia e cola, já com o valor. Assim que pagar, me manda o comprovante, por favor 🙏',
  ].join('\n');
}

/**
 * De quem é a cobrança: uma proposta (qualquer estado) ou um cliente direto (a venda que fechou
 * por conversa, o avulso). O número da proposta é o do cadastro do cliente antes do da própria
 * proposta — `followup.contatoDe`, a mesma regra do botão de WhatsApp.
 */
function alvo(base, { numero, clienteId }) {
  if (numero) {
    const p = propostas.buscar(base, numero);
    const r = p.status === 'aprovada' ? propostas.recebido(p) : null;
    return { nome: p.cliente.nome, contato: followup.contatoDe(base, p), pedido: `proposta ${p.numero}`, sugerido: r && r.sabeOResto && !r.quitado && r.restante > 0 ? r.restante : null };
  }
  if (clienteId) {
    const c = clientes.buscar(base, clienteId);
    return { nome: c.nome, contato: c.contato, pedido: null, sugerido: null };
  }
  throw new Error('diga de qual proposta ou cliente é a cobrança');
}

/**
 * A cobrança pronta: as duas mensagens e os dois links do WhatsApp. Sem telefone, os links vêm
 * `null` (com o motivo) — o texto e o código continuam, para copiar e mandar por onde der.
 */
function cobranca(base, { numero, clienteId, valor, referente }) {
  if (!CHAVE) throw new Error('a sua chave Pix não está configurada (marca.local.json)');
  const a = alvo(base, { numero, clienteId });
  const v = Math.round(numeroBR(valor) * 100) / 100;
  if (!Number.isFinite(v) || v <= 0) throw new Error('diga o valor do Pix');
  const texto = mensagem({ nome: a.nome, pedido: a.pedido, valor: v, referente });
  const codigo = copiaECola({ valor: v });
  const link = followup.linkWhatsApp(a.contato, texto);
  return {
    valor: v,
    chave: CHAVE,
    texto,
    codigo,
    link,
    linkCodigo: link ? followup.linkWhatsApp(a.contato, codigo) : null,
    motivo: link ? null : 'este cliente não tem WhatsApp cadastrado',
  };
}

/** O valor que a tela sugere (o saldo da proposta fechada) e se dá para abrir o WhatsApp. */
function sugestao(base, ids) {
  const a = alvo(base, ids);
  return { valor: a.sugerido, nome: a.nome || null, temContato: !!followup.numeroWhatsApp(a.contato), pedido: a.pedido };
}

module.exports = { CHAVE, NOME, CIDADE, crc16, copiaECola, mensagem, cobranca, sugestao };
