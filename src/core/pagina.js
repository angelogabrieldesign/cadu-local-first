'use strict';

const { MARCA } = require('./marca');
const { modelo: modeloDe } = require('./modelos');
const { ICONES } = require('./icones');

/**
 * A proposta como página — o que o cliente abre no celular pelo link do WhatsApp.
 *
 * O mesmo código roda em dois lugares: no Worker da Cloudflare, que monta a página a cada
 * acesso, e na CLI, que gera uma prévia local. Por isso este módulo **não toca em
 * `process`, `fs` nem no relógio**: tudo que muda (hoje, marca, raiz dos arquivos) chega
 * por parâmetro.
 *
 * Tudo entra em cena quando a tela aparece na rolagem. Três regras de segurança, porque
 * uma proposta que abre em branco perde a venda:
 *
 *  1. O conteúdo só começa escondido se o JavaScript de animação RODAR (classe `js` no
 *     `<html>`). Sem JS, tudo aparece parado.
 *  2. Se o script de animação quebrar, ou nenhuma tela for marcada visível, uma trava no
 *     `<head>` tira a classe `js` em 3 s e mostra tudo.
 *  3. Quem pediu ao sistema para reduzir movimento não vê animação nenhuma.
 */

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

function porExtenso(data) {
  const [a, m, d] = data.slice(0, 10).split('-').map(Number);
  return `${d} de ${MESES[m - 1]} de ${a}`;
}

function comPontos(data) {
  const [a, m, d] = data.slice(0, 10).split('-');
  return `${d}.${m}.${a}`;
}

const real = (n) => `R$ ${Number(n || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

/** Escapa e só então aplica `**negrito**` — a marcação nunca abre porta para HTML. */
function fmt(s) {
  return esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
}

/**
 * JSON dentro de `<script>`. `JSON.stringify` sozinho não basta: um nome de cliente com
 * `</script>` fecharia a tag e o resto viraria HTML executável.
 */
function jsonNoScript(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

/**
 * A escolha do cliente vira mensagem de WhatsApp.
 */
function montarAceite(d, indiceOpcao, indicesAdicionais, subescolhas) {
  const opcao = d.opcoes[indiceOpcao];
  if (!opcao) return null;
  const extras = [];
  for (const i of indicesAdicionais) if (d.adicionais[i] && extras.indexOf(d.adicionais[i]) === -1) extras.push(d.adicionais[i]);
  // Três parcelas que não se somam: pago uma vez, mensalidade e o que ficou a consultar.
  const r2 = (n) => Math.round(n * 100) / 100;
  const comPreco = extras.filter((e) => e.valor !== null);
  var aConsultar = extras.filter((e) => e.valor === null).map((e) => e.nome);
  var comQuem = extras
    .filter((e) => e.valor === null)
    .map((e) => {
      const i = d.adicionais.indexOf(e);
      const marcadas = ((subescolhas && subescolhas[i]) || []).map((j) => (e.subopcoes || [])[j]).filter(Boolean);
      const detalhes = [];
      if (e.por) detalhes.push('pelo ' + e.por);
      if (marcadas.length) detalhes.push(marcadas.join(', '));
      return detalhes.length ? e.nome + ' (' + detalhes.join('; ') + ')' : e.nome;
    });
  var opcaoSemPreco = opcao.valor === null || opcao.valor === undefined;
  var mensal = r2(opcao.mensal && !opcaoSemPreco ? opcao.valor : 0);
  var unico = r2((opcao.mensal || opcaoSemPreco ? 0 : opcao.valor) + comPreco.reduce(function (s, e) { return s + e.valor; }, 0));
  if (opcaoSemPreco) {
    aConsultar = [opcao.nome].concat(aConsultar);
    comQuem = [opcao.nome].concat(comQuem);
  }
  const dinheiro = (n) => 'R$ ' + n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const partes = [];
  if (mensal) partes.push(dinheiro(mensal) + ' por mês');
  if (unico || (!mensal && !opcaoSemPreco)) partes.push(dinheiro(unico) + (mensal ? ' de valor único' : ''));
  const totalTexto = partes.length ? partes.join(' + ') : 'a combinar';
  const itens = (opcaoSemPreco ? [] : [opcao.nome]).concat(comPreco.map((e) => e.nome)).join(' + ') || opcao.nome;
  const texto =
    'Olá! Vamos seguir: eu aceito a proposta ' + d.numero + ' — ' + itens + '. Total: ' + totalTexto + '.' +
    (comQuem.length ? ' Também quero orçamento de: ' + comQuem.join(', ') + '.' : '');
  const numero = numeroWa(d.whatsapp);
  return { unico: unico, mensal: mensal, aConsultar: aConsultar, pedidos: comQuem, totalTexto: totalTexto, itens: itens, texto: texto, url: numero ? 'https://wa.me/' + numero + '?text=' + encodeURIComponent(texto) : null };
}

/**
 * O número no formato do wa.me: só dígitos, com o 55 na frente.
 */
/**
 * Campos do padrão EMV do Pix: 00 formato, 26 conta (GUI + chave), 52 categoria, 53 moeda
 * (986 = real), 54 valor, 58 país, 59 nome (até 25), 60 cidade (até 15), 62 txid (até 25,
 * "***" sem txid) e 63 o CRC16-CCITT de tudo. O teste confere contra o exemplo do manual
 * do Banco Central.
 */
function pixCopiaECola(pix, valor, txid) {
  var limpo = function (t, max) {
    return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9 .@_+-]/g, '').trim().slice(0, max);
  };
  var campo = function (id, v) { return id + (v.length < 10 ? '0' : '') + v.length + v; };
  var conta = campo('00', 'br.gov.bcb.pix') + campo('01', String(pix.chave).trim());
  var id = String(txid || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***';
  var corpo = campo('00', '01') + campo('26', conta) + campo('52', '0000') + campo('53', '986') +
    (valor > 0 ? campo('54', (Math.round(valor * 100) / 100).toFixed(2)) : '') +
    campo('58', 'BR') + campo('59', limpo(pix.nome, 25)) + campo('60', limpo(pix.cidade, 15)) + campo('62', campo('05', id)) + '6304';
  var crc = 0xffff;
  for (var i = 0; i < corpo.length; i++) {
    crc ^= corpo.charCodeAt(i) << 8;
    for (var j = 0; j < 8; j++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
  }
  return corpo + ('0000' + crc.toString(16).toUpperCase()).slice(-4);
}

function numeroWa(whatsapp) {
  const digitos = String(whatsapp || '').replace(/\D/g, '');
  if (!digitos) return '';
  return digitos.length >= 12 && digitos.indexOf('55') === 0 ? digitos : '55' + digitos;
}

const CSS = `
@font-face { font-family: 'Montserrat'; font-style: normal; font-weight: 100 900; font-display: swap; src: url('{{raiz}}fontes/montserrat-normal.woff2') format('woff2'); }
@font-face { font-family: 'Montserrat'; font-style: italic; font-weight: 100 900; font-display: swap; src: url('{{raiz}}fontes/montserrat-italic.woff2') format('woff2'); }
:root {
  --u: min(1px, calc(100vw / 1920));
  --escuro: #202123; --claro: #dbdbdb; --azul: #1a2948; --pilula: #313234; --barra: #2d2e31;
  --verde: #1fae55; --verde-escuro: #12813d; --verde-claro: #e3f7ea;
  --titulo: 'Montserrat', system-ui, sans-serif; --titulo-peso: 900;
  --faixa: clamp(24px, calc(47 * var(--u)), 47px);
  --suave: cubic-bezier(.2, .7, .2, 1);
}
* { box-sizing: border-box; }
[hidden] { display: none !important; }
html { -webkit-text-size-adjust: 100%; scroll-behavior: smooth; }
body { margin: 0; font-family: 'Montserrat', system-ui, -apple-system, sans-serif; color: #000; background: var(--escuro); overflow-x: hidden; }
img { max-width: 100%; display: block; }
p { margin: 0; }
strong { font-weight: 700; }

.tela { position: relative; overflow: hidden; min-height: max(100svh, calc(1080 * var(--u))); display: flex; flex-direction: column; justify-content: center; padding: max(64px, calc(120 * var(--u))) max(20px, calc(98 * var(--u))); }
.escura { background: var(--escuro) url('{{raiz}}img/fundo-topografico.png') 50% 50% / max(125%, 1500px) auto; color: #fff; animation: deriva 48s ease-in-out infinite alternate; }
.clara { background: var(--claro) url('{{raiz}}img/fundo-grade-claro.png') center / cover; }
.branca { background: #fff url('{{raiz}}img/fundo-grade-claro.png') center / cover; }
.azul { background: var(--azul); color: #fff; }
.azul::before { content: ''; position: absolute; inset: 0; background: url('{{raiz}}img/fundo-grade-claro.png') center / cover; opacity: .12; filter: invert(1); pointer-events: none; }
.tela > * { position: relative; }
@keyframes deriva { from { background-position: 30% 40%; } to { background-position: 70% 60%; } }
/* O relevo vivo (ver TOPO_NUCLEO): quando a canvas assume, a imagem sai. A imagem fica como
   reserva — sem JS, com movimento reduzido ou se a canvas falhar, é ela que aparece. */
.escura.topo-vivo { background-image: none; animation: none; }
.topografia { position: absolute !important; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 0; transition: opacity 1.2s ease; }
.js .topografia { opacity: 0; }
.js .topografia.pronta { opacity: 1; }

.recorte { position: absolute !important; top: 0; left: 0; right: 0; height: var(--faixa); background: url('{{raiz}}img/topo-recorte.png') right top / max(100%, calc(var(--faixa) * 40.85)) 100% no-repeat; z-index: 2; }
.azul .recorte { filter: brightness(5.2) saturate(0); }
.arroba { position: absolute !important; top: calc(var(--faixa) * .22); right: max(12px, calc(45 * var(--u))); font-weight: 300; font-size: calc(var(--faixa) * .5); letter-spacing: -0.04em; line-height: 1; color: #fff; z-index: 3; white-space: nowrap; }
.azul .arroba { color: var(--azul); }
/* Os @ clicáveis: mesma cara do texto, sublinhado só no toque/hover, e área de toque maior
   que a letra — no celular o @ da faixa tem 12 px de altura. */
.arroba a, .port-titulo .topo a, .fim p a { color: inherit; text-decoration: none; }
.arroba a { display: inline-block; padding: 6px 2px; margin: -6px -2px; }
.arroba a:hover, .port-titulo .topo a:hover, .fim p a:hover, .arroba a:focus-visible, .port-titulo .topo a:focus-visible, .fim p a:focus-visible { text-decoration: underline; text-underline-offset: .2em; }

.titulo-grande { font-family: var(--titulo); font-weight: var(--titulo-peso); line-height: .89; letter-spacing: -0.01em; }
.texto { font-size: max(16px, calc(30 * var(--u))); line-height: 1.22; }
.texto p + p { margin-top: 1.2em; }

/* barra de progresso da leitura */
.progresso { position: fixed; top: 0; left: 0; right: 0; height: 3px; background: var(--verde); transform-origin: 0 50%; transform: scaleX(0); z-index: 50; pointer-events: none; }

/* 01 capa */
.capa { text-align: center; align-items: center; padding-bottom: calc(160 * var(--u)); }
.capa h1 { font-size: max(52px, calc(163.46 * var(--u))); margin: 0; }
.pilula { display: inline-block; background: var(--pilula); border-radius: 0 20px 0 20px; font-weight: 300; font-size: max(14px, calc(34.32 * var(--u))); letter-spacing: -0.05em; padding: .32em 1.8em; margin-top: max(14px, calc(18 * var(--u))); }
.capa .para { position: absolute; bottom: max(64px, calc(78 * var(--u))); left: 0; right: 0; font-weight: 300; font-size: max(15px, calc(34.32 * var(--u))); padding: 0 20px; }
.capa .para strong { font-weight: 600; }
.capa .barra { position: absolute; bottom: 0; left: -2.4%; right: -2.4%; height: max(20px, calc(44 * var(--u))); background: var(--barra); border-radius: 0 20px 0 20px; }

.aviso-interativo { position: absolute !important; top: max(22px, calc(56 * var(--u))); left: 50%; translate: -50% 0; width: max-content; max-width: calc(100% - 32px); display: flex; align-items: center; gap: .75em; text-align: left; font-size: max(13px, calc(24 * var(--u))); line-height: 1.3; padding: .7em 1.2em .7em .8em; background: rgba(255, 255, 255, .08); border: 1px solid rgba(255, 255, 255, .22); border-radius: 0 18px 0 18px; backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); }
.aviso-interativo strong { font-weight: 700; }
.aviso-interativo .verde { color: #4be083; font-weight: 700; }
.toque { flex: none; width: 2.2em; height: 2.2em; border-radius: 50%; background: var(--verde); display: grid; place-content: center; box-shadow: 0 0 0 0 rgba(31, 174, 85, .6); animation: onda 2s ease-out infinite; }
.toque svg { width: 1.2em; height: 1.2em; animation: tocar 2s ease-in-out infinite; }
@keyframes onda { 0% { box-shadow: 0 0 0 0 rgba(31, 174, 85, .55); } 70%, 100% { box-shadow: 0 0 0 .9em rgba(31, 174, 85, 0); } }
@keyframes tocar { 0%, 100% { transform: translateY(0) scale(1); } 45% { transform: translateY(2px) scale(.88); } }
.rolar { position: absolute !important; bottom: max(26px, calc(40 * var(--u))); left: 50%; width: 22px; height: 34px; margin-left: -11px; border: 2px solid rgba(255, 255, 255, .55); border-radius: 12px; z-index: 1; }
.rolar::after { content: ''; position: absolute; left: 50%; top: 6px; width: 4px; height: 7px; margin-left: -2px; border-radius: 2px; background: #fff; animation: rolar 1.8s ease-in-out infinite; }
@keyframes rolar { 0% { transform: translateY(0); opacity: 1; } 80% { transform: translateY(12px); opacity: 0; } 100% { opacity: 0; } }

/* 02 quem sou eu */
.quem { display: grid; grid-template-columns: 1fr; gap: 32px; align-items: center; }
.quem h2 { font-weight: 300; font-size: max(44px, calc(94.84 * var(--u))); letter-spacing: -0.08em; line-height: .89; margin: 0 0 max(24px, calc(47 * var(--u))); }
.quem h2 strong { font-weight: 500; }
.quem ul { margin: 0; padding-left: 1.4em; }
.quem ul.texto { font-size: max(15px, calc(25 * var(--u))); }
.quem li + li { margin-top: 1em; }
.quem li.fecho { font-weight: 700; font-style: italic; }
.quem .foto { width: 100%; max-width: 595px; height: auto; justify-self: center; }

/* 03 sobre o serviço */
.sobre { text-align: center; align-items: center; }
.sobre h2 { font-size: max(40px, calc(117.94 * var(--u))); margin: 0 0 max(28px, calc(58 * var(--u))); }
.sobre .texto { max-width: 1281px; font-size: max(16px, calc(37.3 * var(--u))); }

.personalizada h2 { font-size: max(36px, calc(94.84 * var(--u))); margin: 0 0 max(24px, calc(47 * var(--u))); max-width: 1500px; }
.personalizada .texto { max-width: 1300px; }
.personalizada .texto > * + * { margin-top: 1.1em; }
.lista-personalizada { margin: 0; padding-left: 1.3em; }
.lista-personalizada li + li { margin-top: .45em; }
.escura .lista-personalizada li::marker { color: #4be083; }

/* 04 por quê */
.porque h2 { font-size: max(32px, calc(84 * var(--u))); margin: 0 0 max(24px, calc(47 * var(--u))); }
.motivos { display: grid; gap: 32px; margin-top: max(40px, calc(73 * var(--u))); }
.motivos h3 { font-size: inherit; font-weight: 700; margin: 0 0 1.2em; display: list-item; list-style: disc inside; }
.motivos > div { position: relative; }

/* 05 etapas */
.etapas h2 { font-weight: 600; font-size: max(22px, calc(57.44 * var(--u))); line-height: 1.22; max-width: 1381px; margin: 0 0 max(32px, calc(88 * var(--u))); }
.linha-tempo { list-style: none; margin: 0; padding: 0 0 0 28px; position: relative; display: grid; gap: 18px; }
.linha-tempo::before { content: ''; position: absolute; left: 7px; top: 8px; bottom: 8px; width: 4px; border-radius: 2px; background: linear-gradient(#8a8a8e, #1b1b1d 50%, #9a9aa6); transform-origin: 50% 0; transition: transform 1.4s var(--suave); }
.linha-tempo li { position: relative; }
.linha-tempo li::before { content: ''; position: absolute; left: -28px; top: 50%; translate: 0 -50%; width: 18px; height: 18px; border-radius: 50%; background: #e9e9e9 radial-gradient(circle, #111 26%, transparent 28%); box-shadow: 0 0 0 4px #d1d1d1; transition: scale .5s var(--suave) calc(.25s + var(--i, 0) * .2s); }
.cartao { display: inline-block; background: #f1f1f1; font-size: max(14px, calc(22 * var(--u))); letter-spacing: .04em; padding: .7em 1.6em; box-shadow: -10px 12px 10px -8px rgba(0, 0, 0, .85); }

/* portfólio */
.port-titulo { text-align: center; align-items: center; }
.port-titulo .topo { position: absolute; z-index: 2; top: max(40px, calc(173 * var(--u))); left: 0; right: 0; font-weight: 300; font-size: max(13px, calc(26.17 * var(--u))); }
.port-titulo h2 { font-size: max(52px, calc(163.46 * var(--u))); margin: 0; }
.port-titulo .pilula { margin-top: max(28px, calc(76 * var(--u))); }
.ficha { display: grid; gap: 36px; align-items: center; }
.ficha .cab { width: min(100%, 798px); }
.ficha h3 { font-weight: 300; font-size: max(34px, calc(70 * var(--u))); letter-spacing: -0.04em; margin: 0; }
.ficha .texto { margin-top: 36px; }
.ficha .fotos { display: grid; gap: 10px; justify-items: center; }
.imagem-tela { padding: var(--faixa) 0 0; min-height: 0; background: #fff; }
.imagem-tela .arte { width: 100%; height: auto; }
.site-tela { text-align: center; align-items: center; }
.site-tela h3 { font-weight: 300; font-size: max(30px, calc(70 * var(--u))); letter-spacing: -0.04em; margin: 0 0 max(20px, calc(48 * var(--u))); }
.site-tela .no-ar { display: block; width: min(100%, 1280px); margin: 0 auto; color: inherit; text-decoration: none; }
.site-tela .no-ar img { display: block; width: 100%; height: auto; border-radius: 10px; box-shadow: 0 14px 40px rgba(0, 0, 0, .28); }
.site-tela .endereco { display: inline-block; margin-top: max(16px, calc(36 * var(--u))); font-weight: 300; font-size: max(14px, calc(26 * var(--u))); text-decoration: underline; text-underline-offset: .2em; }

/* investimento */
.invest h2 { font-size: max(52px, calc(163.46 * var(--u))); margin: 0; text-align: center; }
.opcao h2 { font-weight: 300; font-size: max(40px, calc(94.84 * var(--u))); line-height: .89; margin: 0; }
.azul.opcao h2 { font-weight: 600; }
.traco { height: 5px; width: min(405px, 60%); margin: max(20px, calc(36 * var(--u))) 0; background: linear-gradient(90deg, #2d2e31, rgba(45, 46, 49, 0)); transform-origin: 0 50%; }
.azul .traco { background: linear-gradient(90deg, #fff, rgba(255, 255, 255, 0)); }
.opcao .resumo { font-weight: 700; line-height: 1.33; max-width: 438px; margin-bottom: max(24px, calc(58 * var(--u))); }
.blocos { display: grid; gap: 28px; }
.blocos h3 { font-size: inherit; font-weight: 700; margin: 0 0 1em; padding-left: .5em; }
.blocos ul { list-style: none; margin: 0; padding: 0; }
.blocos li + li { margin-top: .45em; }
.blocos li::before { content: '- '; }
.preco { margin-top: max(28px, calc(46 * var(--u))); }
.selo { position: relative; overflow: hidden; display: inline-block; min-width: min(329px, 100%); text-align: center; color: #fff; font-weight: 700; font-size: max(20px, calc(30 * var(--u))); padding: .3em 1.2em; background: radial-gradient(ellipse at center, #3e64ae 0%, #1a2948 100%); font-variant-numeric: tabular-nums; }
.selo::after { content: ''; position: absolute; top: 0; bottom: 0; left: -60%; width: 40%; background: linear-gradient(100deg, transparent, rgba(255, 255, 255, .35), transparent); animation: brilho 4.5s ease-in-out infinite; }
@keyframes brilho { 0%, 60% { left: -60%; } 100% { left: 130%; } }
.selo small { font-size: .6em; font-weight: 600; margin-left: .15em; }
.adicionais .por { display: block; font-size: .7em; font-weight: 500; opacity: .7; margin-top: .15em; }
.consultar { font-style: normal; font-weight: 600; color: var(--verde-escuro); white-space: nowrap; }
.nota { font-weight: 300; font-size: max(12px, calc(17.25 * var(--u))); margin-top: .9em; line-height: 1.3; }
.prazo { font-weight: 300; font-size: max(15px, calc(27.05 * var(--u))); margin-top: max(36px, calc(80 * var(--u))); }

/* Os botões verdes — o que o cliente aperta. */
.escolher { display: inline-flex; align-items: center; gap: .6em; margin-top: 1.2em; cursor: pointer; font-weight: 700; font-size: max(16px, calc(24 * var(--u))); color: #fff; background: var(--verde); padding: .7em 1.3em; border-radius: 0 16px 0 16px; user-select: none; -webkit-tap-highlight-color: transparent; box-shadow: 0 6px 18px rgba(18, 129, 61, .35); animation: chamar 2.4s ease-out infinite; transition: background .25s, transform .15s; }
.escolher:hover { background: var(--verde-escuro); }
.escolher:active { transform: scale(.97); }
.escolher .t-escolhida { display: none; }
.escolher:has(input:checked) { background: var(--verde-escuro); animation: escolhido .45s var(--suave); box-shadow: 0 0 0 3px #fff, 0 0 0 6px var(--verde); }
.escolher:has(input:checked) .t-escolher { display: none; }
.escolher:has(input:checked) .t-escolhida { display: inline; }
@keyframes chamar { 0% { box-shadow: 0 6px 18px rgba(18, 129, 61, .35), 0 0 0 0 rgba(31, 174, 85, .55); } 70%, 100% { box-shadow: 0 6px 18px rgba(18, 129, 61, .35), 0 0 0 14px rgba(31, 174, 85, 0); } }
@keyframes escolhido { 0% { transform: scale(.92); } 60% { transform: scale(1.06); } 100% { transform: scale(1); } }
/* Caixas desenhadas à mão: o WebKit ignora accent-color e mostrava um tique solto, sem
   caixa, que não parece clicável. */
.escolher input, .adicionais input { appearance: none; -webkit-appearance: none; flex: none; width: 1.15em; height: 1.15em; margin: 0; border: 2px solid #fff; background: transparent; cursor: pointer; }
.escolher input { border-radius: 50%; }
.escolher input:checked { background: radial-gradient(circle, #fff 42%, transparent 46%); }
.adicionais input { border-radius: 4px; border-color: var(--verde); background: #fff; transition: background .2s; }
.adicionais input:checked { background: var(--verde) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M3 8.5l3 3 7-7' fill='none' stroke='%23fff' stroke-width='2.4'/%3E%3C/svg%3E") center / 80% no-repeat; }
.escolher input:focus-visible, .adicionais input:focus-visible { outline: 3px solid #7fe0a4; outline-offset: 2px; }
.adicionais ul { list-style: none; padding: 0; margin: max(24px, calc(47 * var(--u))) 0 0; display: grid; gap: 14px; max-width: 900px; }
.adicionais .item { display: flex; gap: .8em; align-items: center; justify-content: space-between; cursor: pointer; background: rgba(255, 255, 255, .8); padding: .8em 1em; border-left: 6px solid var(--verde); transition: background .25s, transform .2s; }
.adicionais .item:hover { transform: translateX(4px); }
.adicionais .item:has(input:checked) { background: var(--verde-claro); }
.adicionais .item span:first-of-type { flex: 1; }
.subopcoes { display: none; flex-wrap: wrap; gap: 8px; padding: .7em 1em 1em; background: rgba(255, 255, 255, .55); border-left: 6px solid var(--verde); font-size: .82em; animation: abrir .35s var(--suave); }
.adicionais li:has(> .item input:checked) > .subopcoes { display: flex; }
.sub-titulo { width: 100%; font-weight: 600; margin: 0 0 .2em; }
.adicionais .sub { display: inline-flex; align-items: center; gap: .45em; padding: .45em .9em; border: 2px solid var(--verde); border-radius: 999px; background: #fff; cursor: pointer; transition: background .2s, color .2s, transform .15s; }
.adicionais .sub:active { transform: scale(.96); }
.adicionais .sub:has(input:checked) { background: var(--verde); color: #fff; }
.adicionais .sub:has(input:checked) input { border-color: #fff; }
@keyframes abrir { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: none; } }

/* pagamento */
.pagamento h2 { font-weight: 700; font-size: max(32px, calc(94.84 * var(--u))); line-height: .95; margin: 0; }
.pagamento .colunas { display: grid; gap: 32px; line-height: 1.33; }
.pagamento .sinal { font-weight: 300; font-size: max(15px, calc(27.05 * var(--u))); }
.pagamento .sinal strong { font-weight: 500; }
.pagamento .obs { margin-top: 1.4em; }

/* obrigado + aceite */
.obrigado { text-align: center; align-items: center; }
.obrigado h2 { font-size: max(52px, calc(163.46 * var(--u))); margin: 0 0 max(36px, calc(60 * var(--u))); }
.resumo-escolha { font-size: max(16px, calc(28 * var(--u))); line-height: 1.4; max-width: 900px; min-height: 2.8em; }
.resumo-escolha strong { font-weight: 700; color: #4be083; }
.resumo-escolha.pulso { animation: pulso .6s var(--suave); }
@keyframes pulso { 0% { transform: scale(.96); opacity: .4; } 100% { transform: none; opacity: 1; } }
.aceitar { display: inline-flex; align-items: center; gap: .6em; margin-top: 28px; color: #fff; text-decoration: none; font-weight: 700; font-size: max(18px, calc(34 * var(--u))); padding: .8em 2em; background: radial-gradient(ellipse at center, #2fd06f 0%, var(--verde-escuro) 100%); border-radius: 0 20px 0 20px; box-shadow: 0 10px 30px rgba(0, 0, 0, .4); transition: transform .15s, opacity .3s; animation: brilhar 2.2s ease-in-out infinite; }
.aceitar svg { width: 1.2em; height: 1.2em; flex: none; }
.aceitar:hover { transform: translateY(-2px); }
.aceitar[aria-disabled="true"] { opacity: .4; pointer-events: none; box-shadow: none; animation: none; }
@keyframes brilhar { 0%, 100% { box-shadow: 0 10px 30px rgba(0, 0, 0, .4), 0 0 0 0 rgba(47, 208, 111, .5); } 50% { box-shadow: 0 10px 30px rgba(0, 0, 0, .4), 0 0 0 12px rgba(47, 208, 111, 0); } }
.pix { margin-top: 28px; width: min(560px, 100%); padding: 1.2em; border: 1px solid rgba(255, 255, 255, .18); border-radius: 0 20px 0 20px; background: rgba(255, 255, 255, .06); animation: abrir .4s var(--suave); }
.pix-titulo { font-size: max(16px, calc(26 * var(--u))); margin-bottom: .7em; }
.pix-titulo strong { color: #4be083; }
.pix textarea { width: 100%; resize: none; font: 13px/1.4 ui-monospace, Menlo, monospace; color: #fff; background: rgba(0, 0, 0, .35); border: 1px solid rgba(255, 255, 255, .15); border-radius: 8px; padding: .7em; word-break: break-all; }
.pix-copiar { border: 0; cursor: pointer; font-family: inherit; margin-top: 14px; font-size: max(16px, calc(24 * var(--u))); }
.pix-nota { font-size: 13px; opacity: .75; margin-top: 12px; }
.validade { font-weight: 300; font-size: max(13px, calc(22 * var(--u))); margin-top: 22px; opacity: .85; }
.assinatura-ano { position: absolute !important; bottom: max(24px, calc(52 * var(--u))); left: 0; right: 0; font-weight: 250; font-size: max(13px, calc(30 * var(--u))); }

/* assinatura */
.fim { background: #1e1e1e; color: #fff; min-height: max(60svh, calc(1080 * var(--u))); }
.fim p { font-size: max(24px, calc(71.3 * var(--u))); letter-spacing: -0.02em; z-index: 1; }
.fim p strong { font-weight: 700; }
.redes { display: flex; flex-wrap: wrap; gap: max(12px, calc(20 * var(--u))); margin-top: max(28px, calc(48 * var(--u))); z-index: 1; max-width: 640px; }
.rede { width: max(52px, calc(84 * var(--u))); height: max(52px, calc(84 * var(--u))); border-radius: 50%; display: grid; place-items: center; color: #fff; background: var(--pilula); border: 1px solid rgba(255, 255, 255, .14); box-shadow: 0 8px 22px rgba(0, 0, 0, .35); transition: background .25s, transform .2s, border-color .25s; }
.rede svg { width: 46%; height: 46%; }
.rede:hover, .rede:focus-visible { background: var(--verde); border-color: var(--verde); transform: translateY(-3px); }
.rede:focus-visible { outline: 3px solid #7fe0a4; outline-offset: 3px; }
.fim img { position: absolute !important; right: -8%; top: 50%; translate: 0 -50%; width: min(1446px, 90%); opacity: .9; pointer-events: none; }

/*
 * Entrada em cena. [data-a] diz o movimento; --i escalona itens de uma mesma tela.
 * Só vale com html.js — ver a regra de segurança no topo do arquivo.
 */
.js [data-a] { opacity: 0; transition: opacity .9s var(--suave), transform .9s var(--suave), clip-path 2.4s var(--suave); transition-delay: calc(var(--i, 0) * 110ms); will-change: opacity, transform; }
.js [data-a="sobe"] { transform: translateY(34px); }
.js [data-a="esquerda"] { transform: translateX(-46px); }
.js [data-a="direita"] { transform: translateX(46px); }
.js [data-a="zoom"] { transform: scale(.9); }
.js [data-a="aproxima"] { transform: scale(1.08); }
.js [data-a="linha"] { transform: scaleX(0); opacity: 1; }
.js [data-a="assinatura"] { opacity: .9; clip-path: inset(0 100% 0 0); }
.js .visivel [data-a] { opacity: 1; transform: none; }
.js .visivel [data-a="assinatura"] { opacity: .9; clip-path: inset(0 0 0 0); }
.js .recorte { transform: translateY(-100%); transition: transform .7s var(--suave); }
.js .visivel .recorte { transform: none; }
.js .linha-tempo::before { transform: scaleY(0); }
.js .visivel .linha-tempo::before { transform: none; }
.js .linha-tempo li::before { scale: 0; }
.js .visivel .linha-tempo li::before { scale: 1; }

@media (min-width: 900px) {
  .quem { grid-template-columns: 1031fr 595fr; gap: calc(54 * var(--u)); }
  .motivos { grid-template-columns: repeat(3, 1fr); gap: calc(144 * var(--u)); }
  .motivos > div + div::before { content: ''; position: absolute; left: calc(-72 * var(--u)); top: calc(96 * var(--u)); height: calc(405 * var(--u)); width: 5px; background: linear-gradient(transparent, #1b1b1d); transform-origin: 50% 0; transition: transform 1.2s var(--suave) .4s; }
  .js .motivos > div + div::before { transform: scaleY(0); }
  .js .visivel .motivos > div + div::before { transform: none; }
  .ficha { grid-template-columns: 798fr 766fr; gap: calc(146 * var(--u)); }
  .ficha .fotos { gap: 0; }
  .ficha .fotos img:nth-child(1), .ficha .fotos img:nth-child(3) { width: 66%; }
  .ficha .fotos img:nth-child(2) { margin: -6% 0; position: relative; z-index: 1; box-shadow: 0 8px 30px rgba(0, 0, 0, .25); }
  .blocos { grid-template-columns: repeat(3, minmax(0, 1fr)); column-gap: calc(100 * var(--u)); max-width: 1481px; }
  .blocos .preco { grid-column: 2; margin-top: 0; }
  .pagamento .colunas { grid-template-columns: 438fr 719fr; gap: calc(227 * var(--u)); }
  .linha-tempo { grid-template-columns: repeat(6, 1fr); padding: calc(150 * var(--u)) 0; gap: 0; }
  .linha-tempo::before { left: -6%; right: -6%; top: 50%; bottom: auto; height: 7px; width: auto; translate: 0 -50%; background: linear-gradient(90deg, rgba(40, 40, 44, 0), #2a2a2d 12%, #111 50%, #6d6d7e 88%, rgba(120, 120, 140, 0)); transform-origin: 0 50%; }
  .js .linha-tempo::before { transform: scaleX(0); }
  .linha-tempo li { height: calc(420 * var(--u)); display: flex; justify-content: center; }
  .linha-tempo li::before { left: 50%; top: 50%; translate: -50% -50%; width: calc(36 * var(--u)); height: calc(36 * var(--u)); box-shadow: 0 0 0 calc(10 * var(--u)) #d9d9d9; }
  .linha-tempo li::after { content: ''; position: absolute; left: 50%; width: 0; border-left: 2px dotted #3b3b8f; height: calc(100 * var(--u)); }
  .linha-tempo li:nth-child(odd) { align-items: flex-end; }
  .linha-tempo li:nth-child(odd)::after { top: calc(50% + 18 * var(--u)); }
  .linha-tempo li:nth-child(even) { align-items: flex-start; }
  .linha-tempo li:nth-child(even)::after { bottom: calc(50% + 18 * var(--u)); }
  .cartao { white-space: nowrap; }
}
@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior: auto; }
  *, *::before, *::after { animation: none !important; transition: none !important; }
}
`;

function cssCom({ raiz, marca }) {
  return CSS.replace(/\{\{raiz\}\}/g, raiz);
}

/**
 * Liga a animação ANTES da primeira pintura, para não piscar o conteúdo.
 *
 * A trava: se em 3 s o script de animação não avisar que rodou, OU nenhuma tela tiver sido
 * marcada como visível, a classe sai e tudo aparece. Sem ela, um erro no script — ou um
 * navegador embutido que não dispara o IntersectionObserver — deixaria a proposta em branco.
 */
const LIGA_ANIMACAO = `<script>(function(){var h=document.documentElement;if(!('IntersectionObserver' in window)||(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches))return;h.classList.add('js');setTimeout(function(){if(!window.__animacao||!document.querySelector('.visivel'))h.classList.remove('js');},3000);})();</script>`;

/**
 * A animação em si: marca cada tela como visível quando ela entra na rolagem, conta os
 * preços de zero até o valor e move a barra de progresso. É texto puro, e não uma função
 * com `toString()` — o empacotador do wrangler não tem como mexer nele (ver o `__name`).
 */
const ANIMACAO = `<script>
(function () {
  window.__animacao = true;
  if (!document.documentElement.classList.contains('js')) return;
  var dinheiro = function (n) { return 'R$ ' + n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  function contar(el) {
    var alvo = Number(el.getAttribute('data-valor'));
    if (!alvo) return;
    var inicio = null;
    function passo(t) {
      if (inicio === null) inicio = t;
      var k = Math.min(1, (t - inicio) / 1100);
      el.textContent = dinheiro(Math.round(alvo * (1 - Math.pow(1 - k, 3)) * 100) / 100);
      if (k < 1) requestAnimationFrame(passo); else el.textContent = dinheiro(alvo);
      // "/mês" não pode sumir na contagem.
      var sufixo = el.getAttribute('data-sufixo');
      if (sufixo) { var pequeno = document.createElement('small'); pequeno.textContent = sufixo; el.appendChild(pequeno); }
    }
    requestAnimationFrame(passo);
  }
  var obs = new IntersectionObserver(function (entradas) {
    entradas.forEach(function (e) {
      if (!e.isIntersecting) return;
      e.target.classList.add('visivel');
      Array.prototype.forEach.call(e.target.querySelectorAll('[data-valor]'), contar);
      obs.unobserve(e.target);
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
  Array.prototype.forEach.call(document.querySelectorAll('.tela'), function (t) { obs.observe(t); });
  var barra = document.querySelector('.progresso');
  if (barra) {
    var agendado = false;
    window.addEventListener('scroll', function () {
      if (agendado) return;
      agendado = true;
      requestAnimationFrame(function () {
        var total = document.documentElement.scrollHeight - innerHeight;
        barra.style.transform = 'scaleX(' + (total > 0 ? Math.min(1, scrollY / total) : 0) + ')';
        agendado = false;
      });
    }, { passive: true });
  }
})();
</script>`;

const TOPO_NUCLEO = `
var TOPO = (function () {
  // Permutação fixa: o mesmo relevo em toda abertura, e nada de Math.random numa conta
  // que os testes precisam repetir.
  var p = new Uint8Array(512);
  var s = 20260916, i, j, tmp;
  for (i = 0; i < 256; i++) p[i] = i;
  for (i = 255; i > 0; i--) { s = (s * 16807) % 2147483647; j = s % (i + 1); tmp = p[i]; p[i] = p[j]; p[j] = tmp; }
  for (i = 0; i < 256; i++) p[i + 256] = p[i];

  function suave(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
  // Gradientes diagonais: o Perlin 2D clássico.
  function grad(h, x, y) {
    switch (h & 3) { case 0: return x + y; case 1: return -x + y; case 2: return x - y; default: return -x - y; }
  }
  function perlin(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y), X = xi & 255, Y = yi & 255;
    x -= xi; y -= yi;
    var u = suave(x), v = suave(y), a = p[X] + Y, b = p[X + 1] + Y;
    var l1 = grad(p[a], x, y) + u * (grad(p[b], x - 1, y) - grad(p[a], x, y));
    var l2 = grad(p[a + 1], x, y - 1) + u * (grad(p[b + 1], x - 1, y - 1) - grad(p[a + 1], x, y - 1));
    return l1 + v * (l2 - l1);
  }
  function relevo(x, y, t) {
    return perlin(x + t * 0.035, y - t * 0.02) + 0.18 * perlin(x * 1.9 - t * 0.05 + 31.7, y * 1.9 + t * 0.04 + 12.3);
  }

  // Marching squares. Cantos: sup-esq 8, sup-dir 4, inf-dir 2, inf-esq 1.
  // Arestas: 0 cima, 1 direita, 2 baixo, 3 esquerda. Os casos 5 e 10 são as selas: dois traços.
  var CASOS = [[], [3, 2], [2, 1], [3, 1], [0, 1], [3, 0, 2, 1], [0, 2], [0, 3], [0, 3], [0, 2], [0, 1, 3, 2], [0, 1], [3, 1], [2, 1], [3, 2], []];
  var NIVEIS = 12, MIN = -1, MAX = 1;

  // escala: 1 = quadro de 1920 do Figma. Uma "ilha" a cada ~620 px de Figma.
  function desenhar(ctx, w, h, t, escala) {
    var passo = Math.max(8, Math.round(w / 150));
    var cols = Math.ceil(w / passo) + 1, lins = Math.ceil(h / passo) + 1;
    var freq = 1 / (620 * escala);
    var v = new Float32Array(cols * lins), ci, cj;
    for (cj = 0; cj < lins; cj++) for (ci = 0; ci < cols; ci++) v[cj * cols + ci] = relevo(ci * passo * freq, cj * passo * freq, t);

    ctx.clearRect(0, 0, w, h);
    ctx.beginPath();
    var segmentos = tracar(ctx, v, cols, lins, passo);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = Math.max(1.1, 3.2 * escala);
    ctx.lineCap = 'round';
    ctx.stroke();
    return segmentos;
  }

  // As curvas de nível de uma grade de valores. Separado de desenhar() para os testes
  // poderem montar à mão as células em sela, que um relevo de verdade quase nunca produz.
  function tracar(ctx, v, cols, lins, passo) {
    var segmentos = 0, d = (MAX - MIN) / NIVEIS, n, nivel, ci, cj;
    for (n = 0; n < NIVEIS; n++) {
      nivel = MIN + d * (n + 0.5);
      for (cj = 0; cj < lins - 1; cj++) {
        for (ci = 0; ci < cols - 1; ci++) {
          var a = v[cj * cols + ci], b = v[cj * cols + ci + 1], c = v[(cj + 1) * cols + ci + 1], e = v[(cj + 1) * cols + ci];
          var caso = (a > nivel ? 8 : 0) | (b > nivel ? 4 : 0) | (c > nivel ? 2 : 0) | (e > nivel ? 1 : 0);
          if (caso === 0 || caso === 15) continue;
          var x0 = ci * passo, y0 = cj * passo, arestas = CASOS[caso], k;
          for (k = 0; k < arestas.length; k += 2) {
            var p1 = ponto(arestas[k]), p2 = ponto(arestas[k + 1]);
            ctx.moveTo(p1[0], p1[1]);
            ctx.lineTo(p2[0], p2[1]);
            segmentos++;
          }
        }
      }
    }
    return segmentos;

    // A aresta só é pedida quando o nível a atravessa, então os dois cantos dela são
    // diferentes e a divisão nunca é por zero. Cada aresta interpola entre OS SEUS dois
    // cantos: em 16/09/2026 a esquerda usou os do topo e o relevo saiu cheio de rebarbas
    // e riscos retos — os testes de fechamento e das selas existem por causa disso.
    function ponto(aresta) {
      if (aresta === 0) return [x0 + passo * (nivel - a) / (b - a), y0];
      if (aresta === 1) return [x0 + passo, y0 + passo * (nivel - b) / (c - b)];
      if (aresta === 2) return [x0 + passo * (nivel - e) / (c - e), y0 + passo];
      return [x0, y0 + passo * (nivel - a) / (e - a)];
    }
  }

  return { perlin: perlin, relevo: relevo, desenhar: desenhar, tracar: tracar, NIVEIS: NIVEIS, MIN: MIN, MAX: MAX };
})();
`;

const TOPO_TELA = `<script>
(function () {
  if (!document.documentElement.classList.contains('js')) return;
${TOPO_NUCLEO}
  var telas = Array.prototype.slice.call(document.querySelectorAll('.escura'));
  var teste = document.createElement('canvas');
  if (!telas.length || !teste.getContext || !teste.getContext('2d')) return;

  var itens = telas.map(function (tela) {
    var canvas = document.createElement('canvas');
    canvas.className = 'topografia';
    canvas.setAttribute('aria-hidden', 'true');
    tela.insertBefore(canvas, tela.firstChild);
    return { tela: tela, canvas: canvas, ctx: canvas.getContext('2d'), visivel: false, w: 0, h: 0 };
  });

  function medir(it) {
    var r = it.tela.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    it.w = Math.round(r.width); it.h = Math.round(r.height);
    it.canvas.width = Math.round(it.w * dpr); it.canvas.height = Math.round(it.h * dpr);
    it.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function quadro(it, t) {
    var r = it.tela.getBoundingClientRect();
    if (Math.round(r.width) !== it.w || Math.round(r.height) !== it.h) medir(it);
    // Como o PNG em "cover": a escala segue o lado que mais cresce.
    TOPO.desenhar(it.ctx, it.w, it.h, t, Math.max(it.w / 1920, it.h / 1088));
    if (!it.pronta) {
      it.pronta = true;
      it.canvas.classList.add('pronta');
      // Só agora a imagem sai: se a canvas não tivesse desenhado, o fundo continuava lá.
      it.tela.classList.add('topo-vivo');
    }
  }

  var obs = new IntersectionObserver(function (entradas) {
    entradas.forEach(function (e) {
      for (var i = 0; i < itens.length; i++) if (itens[i].tela === e.target) itens[i].visivel = e.isIntersecting;
    });
  }, { rootMargin: '80px 0px' });
  itens.forEach(function (it) { obs.observe(it.tela); });

  var inicio = null, ultimo = 0;
  function laco(agora) {
    requestAnimationFrame(laco);
    if (document.hidden) return;
    if (inicio === null) inicio = agora;
    if (agora - ultimo < 33) return;
    ultimo = agora;
    var t = (agora - inicio) / 1000 + 40;
    for (var i = 0; i < itens.length; i++) {
      if (!itens[i].visivel) continue;
      try { quadro(itens[i], t); } catch (erro) {
        // Falhou uma vez, sai de cena de vez: a imagem de reserva volta.
        itens[i].visivel = false;
        itens[i].tela.classList.remove('topo-vivo');
        itens[i].canvas.remove();
        itens.splice(i, 1); i--;
      }
    }
  }
  requestAnimationFrame(laco);
})();
</script>`;

const ICONE_TOQUE ='<svg viewBox="0 0 24 24" fill="#fff" aria-hidden="true"><path d="M9 11.2V5.5a1.5 1.5 0 0 1 3 0v4.6l4.3.9c1 .2 1.7 1.1 1.6 2.2l-.5 5a3 3 0 0 1-3 2.8h-3.6a3 3 0 0 1-2.4-1.2L5 15.4a1.4 1.4 0 0 1 2-2z"/></svg>';
const ICONE_WHATSAPP = '<svg viewBox="0 0 24 24" fill="#fff" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.3-.5 0-1 .2-3.4-.7-2.9-1.1-4.7-4-4.8-4.2-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.3-.3.6-.3.8-.3h.6c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .5l-.4.6-.4.4c-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.7-.1l.9-1.1c.2-.3.4-.2.7-.1l1.9.9c.3.1.5.2.5.3.1.2.1.8-.2 1.4z"/></svg>';

function instagram(marca, conteudo = esc(marca.instagram)) {
  if (!marca.instagramUrl) return conteudo;
  return `<a href="${esc(marca.instagramUrl)}" target="_blank" rel="noopener">${conteudo}</a>`;
}

function recorte(marca) {
  return `<div class="recorte" aria-hidden="true"></div><span class="arroba">${instagram(marca)}</span>`;
}

function telaOpcao(o, i, total, marca, p = {}) {
  const mensal = o.recorrencia === 'mensal';
  const nota = mensal ? (p.contratoMinimoMeses ? [contratoTexto(p.contratoMinimoMeses)] : []) : marca.pagamento.notaPreco;
  const tema = i % 2 === 0 ? 'branca' : 'azul';
  const blocos = (o.blocos || [])
    .map(
      (b, j) =>
        `<div data-a="sobe" style="--i:${j + 2}">${b.titulo ? `<h3>${esc(b.titulo)}</h3>` : ''}<ul>${b.itens.map((x) => `<li>${fmt(x)}</li>`).join('')}</ul></div>`,
    )
    .join('');
  // Com uma opção só não há o que escolher: ela já vem marcada e o controle fica escondido.
  const unica = total === 1;
  const n = (o.blocos || []).length;
  return `
<section class="tela opcao ${tema}" id="opcao-${i}">
  ${recorte(marca)}
  <h2 data-a="esquerda">${esc(o.nome)}</h2>
  <div class="traco" data-a="linha" style="--i:1"></div>
  ${o.resumo ? `<p class="texto resumo" data-a="sobe" style="--i:1">${fmt(o.resumo)}</p>` : ''}
  <div class="texto blocos">${blocos}
    <div class="preco" data-a="zoom" style="--i:${n + 2}">
      ${o.valor === null
        ? '<div class="selo">A consultar</div><p class="nota">O valor sai depois de entender o escopo. Marque esta opção e eu te mando o orçamento.</p>'
        : `<div class="selo" data-valor="${o.valor}"${mensal ? ' data-sufixo="/mês"' : ''}>${real(o.valor)}${mensal ? '<small>/mês</small>' : ''}</div>
      ${nota.length ? `<p class="nota">${nota.map(esc).join('<br>')}</p>` : ''}`}
      <label class="escolher"${unica ? ' hidden' : ''}><input type="radio" name="opcao" value="${i}"${unica ? ' checked' : ''}> <span class="t-escolher">Quero esta opção</span><span class="t-escolhida">Opção escolhida</span></label>
    </div>
  </div>
  ${o.prazoDias ? `<p class="prazo" data-a="sobe" style="--i:${n + 3}">${mensal ? 'Início em até' : 'Entrega em até'} <strong>${o.prazoDias} ${o.prazoDias === 1 ? 'dia</strong> útil' : 'dias</strong> úteis'}${mensal ? ' após a aprovação' : ''}</p>` : ''}
</section>`;
}

const contratoTexto = (meses) => `Contrato mínimo de ${meses} ${meses === 1 ? 'mês' : 'meses'}`;

function formatoPagamento(p, marca) {
  const mensal = p.opcoes.some((o) => o.recorrencia === 'mensal');
  const unica = p.opcoes.some((o) => o.recorrencia !== 'mensal');
  const linhas = [];
  if (unica) linhas.push(marca.pagamento.formato, ...(marca.pagamento.prioridade ? [marca.pagamento.prioridade] : []));
  if (mensal) linhas.push(`${unica ? 'Nos serviços mensais, o' : 'O'} pagamento é mensal.${p.contratoMinimoMeses ? ` **${contratoTexto(p.contratoMinimoMeses)}.**` : ''}`);
  return { linhas, sinal: unica };
}

/**
 * As peças de uma categoria a consultar. Ficam escondidas até o cliente marcar a categoria
 * (CSS com :has, funciona sem JavaScript) e viram botões verdes de marcar, no mesmo código
 * de cor dos outros botões — o aviso da capa diz que verde é o que se toca.
 */
function subopcoesHtml(a, i) {
  if (!a.subopcoes || !a.subopcoes.length) return '';
  return `<div class="subopcoes" role="group" aria-label="O que você precisa em ${esc(a.nome)}"><p class="sub-titulo">O que você precisa?</p>${a.subopcoes
    .map((sub, j) => `<label class="sub"><input type="checkbox" name="sub-${i}" value="${j}"><span>${esc(sub)}</span></label>`)
    .join('')}</div>`;
}

function pixHtml(p, marca) {
  if (!marca.pix || !marca.pix.chave || !p.opcoes.some((o) => o.recorrencia !== 'mensal')) return '';
  return `<div class="pix" id="pix" hidden>
    <p class="pix-titulo">Para começarmos, o sinal de 50%: <strong id="pix-valor"></strong></p>
    <textarea id="pix-codigo" readonly rows="3" aria-label="Código Pix copia e cola"></textarea>
    <button type="button" class="aceitar pix-copiar" id="pix-copiar">Copiar código Pix</button>
    <p class="pix-nota">No app do seu banco: Pix → Pix Copia e Cola. Chave: ${esc(marca.pix.chave)}</p>
  </div>`;
}

function telaAdicionais(p, marca) {
  if (!p.adicionais || !p.adicionais.length) return '';
  const itens = p.adicionais
    .map(
      (a, i) =>
        `<li data-a="direita" style="--i:${i + 2}"><label class="item"><input type="checkbox" name="adicional" value="${i}"><span>${esc(a.nome)}${a.por ? `<small class="por">orçamento pelo ${esc(a.por)}</small>` : ''}</span><span>${a.valor === null ? '<em class="consultar">valor a consultar</em>' : `<strong>+ ${real(a.valor)}</strong>`}</span></label>${subopcoesHtml(a, i)}</li>`,
    )
    .join('');
  return `
<section class="tela adicionais clara">
  ${recorte(marca)}
  <h2 class="titulo-grande" data-a="esquerda" style="font-size:max(40px,calc(94.84 * var(--u)));margin:0">Quer incluir algo mais?</h2>
  <p class="texto" data-a="sobe" style="margin-top:1em;--i:1">Toque nos que devem entrar junto com a opção escolhida.</p>
  <ul class="texto">${itens}</ul>
</section>`;
}

/** O endereço do site sem `https://` e sem a barra final — é o que se lê embaixo do print. */
const enderecoLegivel = (url) => String(url).replace(/^https:\/\//, '').replace(/\/$/, '');

function telaPortfolio(item, marca, raiz) {
  if (item.tipo === 'site') {
    const url = /^https:\/\//.test(String(item.url || '')) ? item.url : null;
    const imagem = item.imagens && item.imagens[0] ? `<img src="${raiz}${esc(item.imagens[0])}" alt="Site ${esc(item.nome)}" loading="lazy">` : '';
    const link = (conteudo, classe) => (url ? `<a class="${classe}" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${conteudo}</a>` : `<span class="${classe}">${conteudo}</span>`);
    return `
<section class="tela branca site-tela" aria-label="Site ${esc(item.nome)}">
  ${recorte(marca)}
  <h3 data-a="sobe">${esc(item.nome)}</h3>
  ${imagem ? link(imagem, 'no-ar') : ''}
  ${url ? link(esc(enderecoLegivel(url)), 'endereco') : ''}
</section>`;
  }
  if (item.tipo === 'imagem') {
    return `
<section class="tela imagem-tela" aria-label="Projeto ${esc(item.nome)}">
  ${recorte(marca)}
  <img class="arte" data-a="aproxima" src="${raiz}${esc(item.imagens[0])}" alt="Projeto ${esc(item.nome)}" loading="lazy">
</section>`;
  }
  const cabeca = item.cabecalho
    ? `<img class="cab" data-a="esquerda" src="${raiz}${esc(item.cabecalho)}" alt="${esc(item.nome)}" loading="lazy">`
    : `<h3 data-a="esquerda">${esc(item.nome)}</h3>`;
  return `
<section class="tela branca">
  ${recorte(marca)}
  <div class="ficha">
    <div>
      ${cabeca}
      <div class="texto">${item.texto.map((t, i) => `<p data-a="sobe" style="--i:${i + 1}">${fmt(t)}</p>`).join('')}</div>
    </div>
    <div class="fotos">${item.imagens.map((src, i) => `<img data-a="direita" style="--i:${i + 2}" src="${raiz}${esc(src)}" alt="${esc(item.nome)} — aplicação ${i + 1}" loading="lazy">`).join('')}</div>
  </div>
</section>`;
}

function telaPersonalizada(sec, i, marca) {
  const escura = i % 2 === 0;
  const blocos = [];
  for (const linha of sec.texto) {
    if (linha.startsWith('- ')) {
      const ultimo = blocos[blocos.length - 1];
      if (ultimo && ultimo.lista) ultimo.itens.push(linha.slice(2));
      else blocos.push({ lista: true, itens: [linha.slice(2)] });
    } else blocos.push({ lista: false, texto: linha });
  }
  const corpo = blocos
    .map((b, j) =>
      b.lista
        ? `<ul class="lista-personalizada" data-a="sobe" style="--i:${j + 1}">${b.itens.map((x) => `<li>${fmt(x)}</li>`).join('')}</ul>`
        : `<p data-a="sobe" style="--i:${j + 1}">${fmt(b.texto)}</p>`,
    )
    .join('');
  return `
<section class="tela ${escura ? 'escura' : 'clara'} personalizada">
  ${escura ? '' : recorte(marca)}
  <h2 class="titulo-grande" data-a="${escura ? 'zoom' : 'esquerda'}">${esc(sec.titulo)}</h2>
  <div class="texto">${corpo}</div>
</section>`;
}

function redesHtml(marca) {
  // O WhatsApp sai do número da marca, com a mesma regra do botão de aceite (numeroWa).
  const comUrl = (marca.redes || []).map((r) => (r.rede === 'whatsapp' && !r.url && numeroWa(marca.whatsapp) ? { ...r, url: `https://wa.me/${numeroWa(marca.whatsapp)}` } : r));
  const itens = comUrl.filter((r) => r.url && !r.oculta && ICONES[r.rede]);
  if (!itens.length) return '';
  return `<nav class="redes" aria-label="Redes sociais">${itens
    .map((r, i) => `<a class="rede" data-a="zoom" style="--i:${i + 2}" href="${esc(r.url)}" target="_blank" rel="noopener" aria-label="${ICONES[r.rede].nome}" title="${ICONES[r.rede].nome}">${ICONES[r.rede].svg}</a>`)
    .join('')}</nav>`;
}

function cabecalhoHtml({ titulo, raiz, marca }) {
  return `<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noai, noimageai">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#202123">
<title>${titulo}</title>
<link rel="preload" href="${raiz}fontes/montserrat-normal.woff2" as="font" type="font/woff2" crossorigin>
${LIGA_ANIMACAO}
<style>${cssCom({ raiz, marca })}</style>`;
}

/**
 * A página inteira.
 */
/**
 * O que o navegador recebe para montar o aceite. Mora numa função porque o site na Cloudflare
 * usa exatamente os mesmos dados para conferir o aceite gravado (acompanhamento.js): se os
 * dois montassem por conta própria, o app registraria uma escolha e o WhatsApp mandaria outra.
 */
function dadosDoAceite(p, marca = MARCA) {
  return {
    numero: p.numero,
    whatsapp: marca.whatsapp,
    opcoes: p.opcoes.map((o) => ({ nome: o.nome, valor: o.valor, mensal: o.recorrencia === 'mensal' })),
    adicionais: (p.adicionais || []).map((a) => ({ nome: a.nome, valor: a.valor, ...(a.por ? { por: a.por } : {}), ...(a.subopcoes ? { subopcoes: a.subopcoes } : {}) })),
    pix: marca.pix && marca.pix.chave ? marca.pix : null,
  };
}

/**
 * `aceiteUrl`: para onde o toque em "confirmar" manda a escolha do cliente, além do WhatsApp.
 * Só o site passa; a prévia local não grava nada.
 */
function html(p, { hoje, marca = MARCA, raiz = '/', aceiteUrl = null } = {}) {
  if (!hoje) throw new Error('pagina.html precisa de "hoje"');
  if (p.formato === 'direta') return require('./pagina-direta').html(p, { hoje, marca, raiz, aceiteUrl });
  const quemSou = marca.quemSou || [];
  const vencida = p.status !== 'aberta' || p.validaAte < hoje;
  const ano = p.enviadaEm.slice(0, 4);
  const ocultar = new Set(p.ocultar || []);
  const mostra = (secao) => !ocultar.has(secao);
  // Proposta gerada antes de existir a lista de modelos guardava um só, em `modelo`.
  const modelos = Array.isArray(p.modelos) ? p.modelos : p.modelo && p.modelo !== 'geral' ? [p.modelo] : [];
  const projetos = mostra('portfolio') && Array.isArray(p.portfolio) ? p.portfolio : [];

  const dados = dadosDoAceite(p, marca);
  const semBotao = !numeroWa(marca.whatsapp);

  const telasServico = modelos
    .map((nome) => modeloDe(nome).servico)
    .filter(Boolean)
    .map((s) =>
      [
        mostra('sobre-servico') && s.texto
          ? `
<section class="tela escura sobre">
  <h2 class="titulo-grande" data-a="zoom">${esc(s.titulo)}</h2>
  <div class="texto">${s.texto.map((t, i) => `<p data-a="sobe" style="--i:${i + 1}">${fmt(t)}</p>`).join('')}</div>
</section>`
          : '',
        mostra('por-que') && s.porque
          ? `
<section class="tela clara porque">
  <h2 class="titulo-grande" data-a="esquerda">${esc(s.porque.titulo)}</h2>
  <div class="texto">${s.porque.texto.map((t, i) => `<p data-a="sobe" style="--i:${i + 1}">${fmt(t)}</p>`).join('')}</div>
  <div class="texto motivos">${s.porque.motivos.map((x, i) => `<div data-a="sobe" style="--i:${i + 3}"><h3>${esc(x.titulo)}</h3><p>${fmt(x.texto)}</p></div>`).join('')}</div>
</section>`
          : '',
        mostra('etapas') && s.etapas
          ? `
<section class="tela clara etapas">
  <h2 data-a="esquerda">${esc(s.etapas.titulo)}</h2>
  <ol class="linha-tempo">${s.etapas.lista.map((e, i) => `<li style="--i:${i}"><span class="cartao" data-a="${i % 2 ? 'sobe' : 'zoom'}" style="--i:${i + 3}">${esc(e)}</span></li>`).join('')}</ol>
</section>`
          : '',
      ].join(''),
    )
    .join('\n');

  const telasPersonalizadas = (p.secoesPersonalizadas || []).map((sec, i) => telaPersonalizada(sec, i, marca)).join('\n');

  const telasPortfolio = projetos.length
    ? `
<section class="tela escura port-titulo">
  <p class="topo" data-a="sobe">${instagram(marca)}</p>
  <h2 class="titulo-grande" data-a="zoom" style="--i:1">Portfólio<br>de projetos</h2>
  <span class="pilula" data-a="sobe" style="--i:3">Confira alguns projetos autorais.</span>
</section>
${projetos.map((item) => telaPortfolio(item, marca, raiz)).join('\n')}`
    : '';

  const aceite = vencida
    ? `<p class="resumo-escolha" data-a="sobe" style="--i:2">Esta proposta ${p.status === 'aberta' ? `venceu em <strong>${porExtenso(p.validaAte)}</strong>` : 'não está mais disponível'}. Fale comigo para atualizarmos os valores.</p>
       ${semBotao ? '' : `<a class="aceitar" data-a="zoom" style="--i:3" href="${esc(`https://wa.me/${numeroWa(marca.whatsapp)}?text=${encodeURIComponent(`Olá! Vi a proposta ${p.numero} e gostaria de conversar sobre ela.`)}`)}">${ICONE_WHATSAPP} Conversar sobre a proposta</a>`}`
    : `<p class="resumo-escolha" id="resumo" data-a="sobe" style="--i:2">${p.opcoes.length > 1 ? 'Escolha uma das opções acima no botão verde <strong>Quero esta opção</strong>.' : ''}</p>
       ${semBotao ? '' : `<a class="aceitar" id="aceitar" data-a="zoom" style="--i:3" href="#opcao-0" aria-disabled="true" target="_blank" rel="noopener">${ICONE_WHATSAPP} Confirmar proposta pelo WhatsApp</a>`}
       ${pixHtml(p, marca)}
       <p class="validade" data-a="sobe" style="--i:4">Proposta nº ${esc(p.numero)} · válida até ${porExtenso(p.validaAte)}</p>`;

  const scriptAceite = vencida
    ? ''
    : `<script type="application/json" id="dados">${jsonNoScript(dados)}</script>
<script>
(function () {
  // O empacotador do wrangler insere __name(...) dentro das funções, e o toString() abaixo
  // traz essas chamadas para o navegador, onde __name não existe. Aconteceu em 16/09/2026:
  // o script quebrava calado e o botão de aceite nunca ativava. O wrangler.jsonc desliga
  // isso (keep_names); esta linha garante mesmo se a configuração mudar.
  var __name = function (f) { return f; };
  var numeroWa = ${numeroWa.toString()};
  var pixCopiaECola = ${pixCopiaECola.toString()};
  var montarAceite = ${montarAceite.toString()};
  var d = JSON.parse(document.getElementById('dados').textContent);
  var resumo = document.getElementById('resumo');
  var botao = document.getElementById('aceitar');
  var aceiteUrl = ${jsonNoScript(aceiteUrl)};
  var escolha = null;
  // O toque em confirmar grava a escolha antes de abrir o WhatsApp. sendBeacon sobrevive à
  // troca de página — um fetch comum seria cancelado quando o WhatsApp abre.
  if (botao && aceiteUrl) botao.addEventListener('click', function () {
    if (!escolha || !navigator.sendBeacon) return;
    try { navigator.sendBeacon(aceiteUrl, new Blob([JSON.stringify(escolha)], { type: 'application/json' })); } catch (e) {}
  });
  // Depois do toque em confirmar, o Pix do sinal: 50% do valor único da escolha. Mensalidade
  // sozinha não tem sinal de projeto, então não mostra.
  var ultimo = null;
  var caixaPix = document.getElementById('pix');
  if (botao && caixaPix && d.pix) botao.addEventListener('click', function () {
    if (!ultimo || !(ultimo.unico > 0)) return;
    var sinal = Math.round(ultimo.unico * 50) / 100;
    document.getElementById('pix-valor').textContent = 'R$ ' + sinal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    document.getElementById('pix-codigo').value = pixCopiaECola(d.pix, sinal, d.numero);
    caixaPix.hidden = false;
  });
  var copiar = document.getElementById('pix-copiar');
  if (copiar) copiar.addEventListener('click', function () {
    var campo = document.getElementById('pix-codigo');
    var feito = function () { copiar.textContent = 'Código copiado ✓'; };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(campo.value).then(feito, function () { campo.select(); document.execCommand('copy'); feito(); });
    else { campo.select(); document.execCommand('copy'); feito(); }
  });
  function atualizar(animar) {
    var marcada = document.querySelector('input[name="opcao"]:checked');
    var extras = Array.prototype.map.call(document.querySelectorAll('input[name="adicional"]:checked'), function (i) { return Number(i.value); });
    if (!marcada) return;
    var subs = {};
    extras.forEach(function (i) { subs[i] = Array.prototype.map.call(document.querySelectorAll('input[name="sub-' + i + '"]:checked'), function (x) { return Number(x.value); }); });
    var a = montarAceite(d, Number(marcada.value), extras, subs);
    if (!a) return;
    escolha = { opcao: Number(marcada.value), adicionais: extras, subescolhas: subs };
    ultimo = a;
    resumo.textContent = '';
    resumo.appendChild(document.createTextNode('Você escolheu: '));
    var forte = document.createElement('strong');
    forte.textContent = a.itens;
    resumo.appendChild(forte);
    resumo.appendChild(document.createTextNode(' — total de ' + a.totalTexto + (a.pedidos.length ? ', e orçamento de ' + a.pedidos.join(', ') : '')));
    if (animar) { resumo.classList.remove('pulso'); void resumo.offsetWidth; resumo.classList.add('pulso'); }
    if (botao && a.url) { botao.href = a.url; botao.setAttribute('aria-disabled', 'false'); }
  }
  document.addEventListener('change', function (e) { if (e.target.name === 'opcao' || e.target.name === 'adicional' || String(e.target.name).indexOf('sub-') === 0) atualizar(true); });
  atualizar(false);
})();
</script>`;

  const nomeCapa = [p.cliente.nome, p.cliente.empresa].filter(Boolean).map(esc).join(' · ');
  const avisoInterativo = vencida
    ? ''
    : `<div class="aviso-interativo" data-a="sobe" style="--i:6" role="note"><span class="toque">${ICONE_TOQUE}</span><span><strong>Esta proposta é interativa.</strong> Toque nos <span class="verde">botões verdes</span> para escolher o que você quer.</span></div>`;

  return `<!doctype html>
<html lang="pt-BR">
<head>
${cabecalhoHtml({ titulo: `Proposta ${esc(p.numero)} — ${esc(p.cliente.nome)} · ${esc(marca.nome)}`, raiz, marca })}
</head>
<body>
<div class="progresso" aria-hidden="true"></div>
<main>
<section class="tela escura capa">
  ${avisoInterativo}
  <h1 class="titulo-grande" data-a="zoom" style="--i:1">Proposta<br>Comercial</h1>
  <span class="pilula" data-a="sobe" style="--i:3">Proposta Comercial - ${ano}</span>
  <p class="para" data-a="sobe" style="--i:4"><strong>Cliente:</strong> ${nomeCapa} - <strong>Data:</strong> ${comPontos(p.enviadaEm)}</p>
  <div class="rolar" aria-hidden="true"></div>
  <div class="barra" aria-hidden="true"></div>
</section>

${
  mostra('quem-sou')
    && quemSou.length ? `<section class="tela clara">
  ${recorte(marca)}
  <div class="quem">
    <div>
      <h2 data-a="esquerda">Quem sou <strong>eu</strong>?</h2>
      <ul class="texto">${quemSou.map((t, i) => `<li data-a="sobe" style="--i:${i + 1}">${fmt(t)}</li>`).join('')}<li class="fecho" data-a="sobe" style="--i:${quemSou.length + 1}">${esc(marca.fechoQuemSou || '')}</li></ul>
    </div>
    ${marca.foto ? `<img class="foto" data-a="direita" style="--i:2" src="${raiz}${esc(marca.foto)}" alt="${esc(marca.nome)}">` : ''}
  </div>
</section>`
    : ''
}
${telasServico}
${telasPersonalizadas}
${telasPortfolio}

<section class="tela escura invest"><h2 class="titulo-grande" data-a="zoom">Investimento</h2></section>
${p.opcoes.map((o, i) => telaOpcao(o, i, p.opcoes.length, marca, p)).join('\n')}
${telaAdicionais(p, marca)}
${
  mostra('pagamento')
    ? `<section class="tela clara pagamento">
  <h2 data-a="esquerda">Como funciona o pagamento?</h2>
  <div class="traco" data-a="linha" style="--i:1"></div>
  <div class="texto colunas">
    <div data-a="sobe" style="--i:2"><p><strong>Feito através de:</strong></p><p>${marca.pagamento.meios.map(esc).join('<br>')}</p></div>
    <div data-a="sobe" style="--i:3"><p><strong>Formato:</strong></p>${formatoPagamento(p, marca).linhas.map((l) => `<p>${fmt(l)}</p>`).join('')}${p.observacao ? `<p class="obs">${fmt(p.observacao)}</p>` : ''}</div>
  </div>
  ${formatoPagamento(p, marca).sinal ? `<div class="traco" data-a="linha" style="--i:4"></div>
  <p class="sinal" data-a="sobe" style="--i:5">${fmt(marca.pagamento.sinal)}</p>` : ''}
</section>`
    : ''
}

<section class="tela escura obrigado" id="confirmar">
  <h2 class="titulo-grande" data-a="zoom">Obrigado!</h2>
  ${!mostra('pagamento') && p.observacao ? `<p class="resumo-escolha obs-final" data-a="sobe" style="--i:1">${fmt(p.observacao)}</p>` : ''}
  ${aceite}
  <p class="assinatura-ano">${esc(marca.nome)} - ${ano}</p>
</section>
${
  mostra('assinatura')
    ? `
<section class="tela fim">
  <p data-a="esquerda">${instagram(marca)}</p>
  ${redesHtml(marca)}
  ${marca.assinatura ? `<img data-a="assinatura" src="${raiz}${esc(marca.assinatura)}" alt="" aria-hidden="true">` : ''}
</section>`
    : ''
}
</main>
${scriptAceite}
${ANIMACAO}
${TOPO_TELA}
</body>
</html>
`;
}

/** Link que não existe mais: a proposta venceu e a Cloudflare apagou, ou foi retirada. */
function expirada({ marca = MARCA, raiz = '/' } = {}) {
  const numero = numeroWa(marca.whatsapp);
  const link = numero
    ? `<a class="aceitar" data-a="zoom" style="--i:3" href="${esc(`https://wa.me/${numero}?text=${encodeURIComponent('Olá! Recebi uma proposta sua, mas o link não abre mais. Podemos conversar?')}`)}">${ICONE_WHATSAPP} Falar comigo pelo WhatsApp</a>`
    : '';
  return `<!doctype html>
<html lang="pt-BR">
<head>
${cabecalhoHtml({ titulo: `Proposta indisponível · ${esc(marca.nome)}`, raiz, marca })}
</head>
<body>
<section class="tela escura obrigado">
  <h2 class="titulo-grande" data-a="zoom" style="font-size:max(40px,calc(117.94 * var(--u)))">Esta proposta expirou</h2>
  <p class="resumo-escolha" data-a="sobe" style="--i:2">O prazo desta proposta terminou. Os valores podem ter mudado — fale comigo que eu preparo uma atualizada.</p>
  ${link}
  <p class="assinatura-ano">${esc(marca.nome)}</p>
</section>
${ANIMACAO}
${TOPO_TELA}
</body>
</html>
`;
}

module.exports = { TOPO_NUCLEO, dadosDoAceite, pixCopiaECola, html, expirada, montarAceite, numeroWa, esc, fmt, jsonNoScript, porExtenso, comPontos };
