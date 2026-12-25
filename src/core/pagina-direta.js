'use strict';

const { MARCA } = require('./marca');
const { esc, fmt, jsonNoScript, numeroWa, porExtenso } = require('./pagina');
const direta = require('./direta');

/**
 * Diferenças de propósito em relação às referências:
 *  - fontes e texturas saem do próprio site (`site/fontes`, `site/img`) em vez de embutidas em
 *    base64: a CSP do Worker (`img-src 'self'; font-src 'self'`) recusa `data:`, e 750 KB por
 *    proposta no KV seriam 750 KB a mais em cada abertura no 4G do cliente;
 *  - todo texto que vem da proposta passa por `esc`/`fmt`: a referência tinha `<b>` escrito à
 *    mão, aqui negrito é `**assim**`;
 *  - o confirmar usa o MESMO fluxo de aceite da Completa: grava a escolha em `/p/<slug>/aceite`
 *    (sendBeacon) e abre o WhatsApp com a mensagem pronta.
 *
 * Como a Completa, não toca em `process`, `fs` nem no relógio: roda no Worker, na prévia e no app.
 */

const ICONE_WHATSAPP = '<svg viewBox="0 0 24 24" fill="#fff" aria-hidden="true" width="22" height="22"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.3-.5 0-1 .2-3.4-.7-2.9-1.1-4.7-4-4.8-4.2-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.3-.3.6-.3.8-.3h.6c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .5l-.4.6-.4.4c-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.7-.1l.9-1.1c.2-.3.4-.2.7-.1l1.9.9c.3.1.5.2.5.3.1.2.1.8-.2 1.4z"/></svg>';

const css = (raiz) => `
@font-face{font-family:'Montserrat';font-style:normal;font-weight:100 900;font-display:swap;src:url('${raiz}fontes/montserrat-normal.woff2') format('woff2')}
:root{--escuro:#202123;--claro:#dbdbdb;--pilula:#313234;--verde:#1fae55;--verde-escuro:#12813d;--canto:0 20px 0 20px}
*{box-sizing:border-box;margin:0}
body{font-family:'Montserrat',system-ui,sans-serif;background:var(--escuro);color:#fff;line-height:1.45;overflow-x:hidden}
.escura{background:var(--escuro) url('${raiz}img/fundo-topografico.png') 50% 50%/max(125%,1500px) auto;color:#fff}
.clara{background:var(--claro) url('${raiz}img/fundo-grade-claro.png') center/cover;color:#000}
section,header{position:relative;padding:110px 40px 100px}
.in{max-width:1100px;margin:0 auto}
.recorte{position:absolute;top:0;left:0;right:0;height:40px;background:url('${raiz}img/topo-recorte.png') right top/max(100%,1634px) 100% no-repeat;z-index:3}
.arroba{position:absolute;top:9px;right:40px;font-weight:300;font-size:20px;letter-spacing:-.04em;color:#fff;z-index:4}
.arroba a{color:inherit;text-decoration:none}
.capa{min-height:92svh;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:120px 24px 90px}
.capa small{font-weight:700;letter-spacing:.2em;color:var(--verde);font-size:14px;margin-bottom:12px;text-transform:uppercase}
h1,h2{font-weight:900;line-height:.89;letter-spacing:-.01em}
h1{font-size:clamp(56px,11vw,150px);overflow-wrap:anywhere}
h2{font-size:clamp(34px,5vw,64px);margin-bottom:26px}
h2 small{display:block;font-size:15px;font-weight:700;letter-spacing:.18em;color:var(--verde);margin-bottom:14px;line-height:1}
h3{font-weight:900;font-size:22px;line-height:1.05;margin-bottom:6px}
h4{font-weight:900;font-size:19px;margin:10px 0 6px}
.pilula{display:inline-block;background:var(--pilula);color:#fff;border-radius:var(--canto);font-weight:300;font-size:clamp(15px,1.8vw,24px);letter-spacing:-.04em;padding:.4em 1.8em;margin-top:22px}
.intro{font-size:19px;margin-bottom:36px;max-width:720px;opacity:.8}
.itens{display:grid;grid-template-columns:repeat(2,1fr);gap:16px}
.it{display:flex;gap:18px;background:#fff;border-radius:var(--canto);padding:22px;box-shadow:0 10px 30px rgba(0,0,0,.1)}
.it .n,.et .n{flex:none;display:grid;place-items:center;width:46px;height:46px;border-radius:var(--canto);background:var(--verde);color:#fff;font-weight:900}
.it p{font-size:15px;opacity:.8}
.etapas{display:grid;grid-template-columns:repeat(var(--colunas,4),1fr);gap:16px}
.et{background:rgba(49,50,52,.9);border-radius:var(--canto);padding:22px}
.et p{font-size:14px;opacity:.8}
.dica{background:var(--pilula);color:#fff;border-radius:var(--canto);padding:14px 22px;font-size:15px;margin-bottom:18px}
.dica b{color:var(--verde)}
.sel{display:grid;gap:12px;margin-top:8px}
.op{position:relative;display:flex;align-items:center;gap:18px;background:#fff;color:#000;border-radius:var(--canto);padding:18px 22px;cursor:pointer;border:3px solid transparent;transition:border-color .15s,opacity .15s;user-select:none}
.op input{position:absolute;opacity:0;pointer-events:none}
.op .ck{flex:none;width:30px;height:30px;border-radius:0 10px 0 10px;border:3px solid #bbb;display:grid;place-items:center;font-weight:900;color:#fff}
.op.on{border-color:var(--verde)} .op.on .ck{background:var(--verde);border-color:var(--verde)} .op.on .ck::after{content:"✓"}
.op:not(.on){opacity:.6}
.op:focus-within{outline:3px solid var(--verde-escuro);outline-offset:2px}
.op .tx{flex:1} .op .tx b{display:block;font-size:18px;font-weight:900} .op .tx span{font-size:14px;opacity:.7}
.op .pr{font-weight:900;font-size:22px;white-space:nowrap}
.preco{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-top:24px}
.total{background:var(--pilula);color:#fff;border-radius:var(--canto);padding:36px;display:flex;flex-direction:column;justify-content:center}
.total small{font-weight:700;letter-spacing:.16em;color:var(--verde);font-size:13px}
.total .de{font-size:18px;opacity:.6;text-decoration:line-through;min-height:1.2em}
.total .v{font-weight:900;font-size:clamp(56px,8vw,96px);line-height:1;margin:12px 0}
.total p{opacity:.8}
.total .tag{display:inline-block;background:var(--verde);color:#fff;font-weight:700;font-size:13px;letter-spacing:.1em;padding:6px 14px;border-radius:var(--canto);margin-top:10px;align-self:flex-start}
.parc{display:grid;gap:16px}
.pc{background:#fff;color:#000;border-radius:var(--canto);padding:26px 28px;display:flex;justify-content:space-between;align-items:center;gap:16px}
.pc b{display:block;font-size:20px;font-weight:900} .pc span{font-size:14px;opacity:.7}
.pc .v{font-weight:900;font-size:32px;color:var(--verde-escuro);white-space:nowrap}
.pix{margin-top:16px;font-size:15px;font-weight:700}
.obs{margin-top:34px;font-size:15px;opacity:.85;padding-left:1.2em} .obs li{margin:8px 0}
.fecho{margin-top:40px;text-align:center}
.resumo{font-size:17px;margin-bottom:18px}
.aceitar{display:inline-flex;align-items:center;gap:10px;background:var(--verde);color:#fff;font-weight:900;font-size:18px;text-decoration:none;padding:18px 32px;border-radius:var(--canto)}
.aceitar[aria-disabled="true"]{opacity:.45;pointer-events:none}
.validade{margin-top:16px;font-size:14px;opacity:.7}
footer{background:var(--escuro);padding:40px 24px;text-align:center;font-size:13px;color:#bbb} footer a{color:#fff}
footer img{height:46px;margin:0 auto 14px;display:block;filter:brightness(0) invert(1)}
@media (max-width:900px){.itens,.preco{grid-template-columns:1fr} .etapas{grid-template-columns:1fr 1fr} section,header{padding:80px 16px 64px} .arroba{right:16px;font-size:15px} .recorte{height:32px}}
@media (max-width:520px){.etapas{grid-template-columns:1fr} .pc{flex-direction:column;align-items:flex-start}}
@media print{.op:not(.on){display:none}.dica,.aceitar{display:none}}
`;

/** Escapa e só depois quebra a linha: um `\n` no título vira `<br>`, um `<br>` digitado não. */
const comQuebras = (s) => esc(s).replace(/\n/g, '<br>');

function recorte(marca) {
  const arroba = marca.instagramUrl ? `<a href="${esc(marca.instagramUrl)}" target="_blank" rel="noopener">${esc(marca.instagram)}</a>` : esc(marca.instagram);
  return `<div class="recorte" aria-hidden="true"></div><span class="arroba">${arroba}</span>`;
}

const doisDigitos = (n) => String(n).padStart(2, '0');

/**
 * A página inteira. Mesma assinatura de `pagina.html`, que encaminha para cá quando
 * `p.formato === 'direta'`.
 */
function html(p, { hoje, marca = MARCA, raiz = '/', aceiteUrl = null } = {}) {
  if (!hoje) throw new Error('pagina.html precisa de "hoje"');
  const d = p.direta;
  if (!d || !Array.isArray(d.itens) || !d.itens.length) throw new Error(`a proposta ${p.numero} é direta, mas está sem itens`);
  const vencida = p.status !== 'aberta' || p.validaAte < hoje;
  const dados = direta.dadosPublicos(d);
  const n = d.itens.length;
  const todos = d.itens.map((_, i) => i);
  // A página já nasce com a conta do pacote feita: sem JavaScript, o cliente vê o preço certo.
  const t = direta.totalDireta(dados, todos);
  const temPacote = t.economia > 0;
  const semBotao = !numeroWa(marca.whatsapp);

  const titulo = d.titulo || p.cliente.empresa || p.cliente.nome;
  const quem = p.cliente.empresa && titulo !== p.cliente.nome ? p.cliente.nome : '';
  const part = d.participacao || direta.PARTICIPACAO_PADRAO;
  const observacoes = [...(d.observacoes || []), ...(p.observacao ? [p.observacao] : [])];
  if (temPacote) observacoes.unshift(`Itens avulsos têm o valor cheio. O desconto vale para o pacote com ${n === 1 ? 'o item' : `os ${n} itens`}.`);

  const itensHtml = d.itens
    .map((it, i) => `<div class="it"><span class="n">${doisDigitos(i + 1)}</span><div><h3>${esc(it.nome)}</h3>${it.descricao ? `<p>${fmt(it.descricao)}</p>` : ''}</div></div>`)
    .join('');
  const etapasHtml = part.etapas
    .map((e, i) => `<div class="et"><span class="n">${i + 1}</span><h4>${esc(e.titulo)}</h4>${e.texto ? `<p>${fmt(e.texto)}</p>` : ''}</div>`)
    .join('');
  // Vencida: a lista continua (o cliente relê), mas não se marca nada.
  const opsHtml = d.itens
    .map((it, i) => `<label class="op on"><input type="checkbox" name="item" value="${i}" checked${vencida ? ' disabled' : ''}><span class="ck"></span><span class="tx"><b>${esc(it.nome)}</b><span>Avulso</span></span><span class="pr">${direta.brl(it.valor)}</span></label>`)
    .join('');

  const fecho = vencida
    ? `<div class="fecho"><p class="resumo">Esta proposta ${p.status === 'aberta' ? `venceu em <strong>${porExtenso(p.validaAte)}</strong>` : 'não está mais disponível'}. Fale comigo para atualizarmos os valores.</p>
${semBotao ? '' : `<a class="aceitar" href="${esc(`https://wa.me/${numeroWa(marca.whatsapp)}?text=${encodeURIComponent(`Olá! Vi a proposta ${p.numero} e gostaria de conversar sobre ela.`)}`)}">${ICONE_WHATSAPP} Conversar sobre a proposta</a>`}</div>`
    : `<div class="fecho" id="confirmar"><p class="resumo" id="resumo">${temPacote ? 'Projeto completo' : `${n} ${n === 1 ? 'item' : 'itens'}`} — total de <strong>${direta.brl(t.total)}</strong>.</p>
${semBotao ? '' : `<a class="aceitar" id="aceitar" href="${esc(`https://wa.me/${numeroWa(marca.whatsapp)}?text=${encodeURIComponent(direta.textoDoAceite(p.numero, dados, todos))}`)}" target="_blank" rel="noopener">${ICONE_WHATSAPP} Confirmar proposta pelo WhatsApp</a>`}
<p class="validade">Proposta nº ${esc(p.numero)} · válida até ${porExtenso(p.validaAte)}</p></div>`;

  const script = vencida
    ? ''
    : `<script type="application/json" id="dados">${jsonNoScript({ numero: p.numero, whatsapp: numeroWa(marca.whatsapp), d: dados })}</script>
<script>
(function () {
  // Mesmo cuidado da Completa: o empacotador do wrangler pode inserir __name(...) no código copiado.
  var __name = function (f) { return f; };
  var totalDireta = ${direta.totalDireta.toString()};
  var brl = ${direta.brl.toString()};
  var textoDoAceite = ${direta.textoDoAceite.toString()};
  var cfg = JSON.parse(document.getElementById('dados').textContent);
  var d = cfg.d, n = d.itens.length;
  var aceiteUrl = ${jsonNoScript(aceiteUrl)};
  var botao = document.getElementById('aceitar');
  var caixas = [].slice.call(document.querySelectorAll('input[name="item"]'));
  var escolha = null;
  function poe(id, texto) { var el = document.getElementById(id); if (el) el.textContent = texto; }
  function calc() {
    // A classe, e não :has(), porque :has só chegou ao Safari 15.4 e ao Chrome 105.
    caixas.forEach(function (c) { c.parentNode.classList.toggle('on', c.checked); });
    var marcados = caixas.filter(function (c) { return c.checked; }).map(function (c) { return Number(c.value); });
    var t = totalDireta(d, marcados);
    var k = t.marcados.length;
    poe('rot', t.pacote ? 'PROJETO COMPLETO' : (k ? 'SEU PACOTE' : 'NENHUM ITEM'));
    poe('de', t.pacote && t.economia > 0 ? brl(t.cheio) : '');
    poe('tot', brl(t.total));
    poe('txt', t.pacote ? (n === 1 ? 'O item, do começo ao fim.' : 'Os ' + n + ' itens, do começo ao fim.') : (k ? k + (k > 1 ? ' itens avulsos.' : ' item avulso.') + (d.pacoteValor < t.cheio ? ' Marque os ' + n + ' e feche por ' + brl(d.pacoteValor) + '.' : '') : 'Toque nos itens acima.'));
    var eco = document.getElementById('eco');
    if (eco) { eco.style.display = t.pacote && t.economia > 0 ? '' : 'none'; eco.textContent = 'Economia de ' + brl(t.economia); }
    poe('p1', brl(t.parcelas[0]));
    poe('p2', brl(t.parcelas[1]));
    if (t.pix !== null) poe('pix', 'No Pix à vista: ' + brl(t.pix) + ' (' + d.descontoPix + '% de desconto).');
    poe('resumo', k ? (t.pacote ? 'Projeto completo' : k + (k > 1 ? ' itens' : ' item')) + ' — total de ' + brl(t.total) + '.' : 'Marque pelo menos um item para confirmar.');
    escolha = k ? { itens: t.marcados } : null;
    if (botao) {
      if (k && cfg.whatsapp) { botao.href = 'https://wa.me/' + cfg.whatsapp + '?text=' + encodeURIComponent(textoDoAceite(cfg.numero, d, t.marcados)); botao.setAttribute('aria-disabled', 'false'); }
      else botao.setAttribute('aria-disabled', 'true');
    }
  }
  // O toque em confirmar grava a escolha antes de abrir o WhatsApp — o mesmo /aceite da Completa.
  // sendBeacon sobrevive à troca de página; um fetch comum seria cancelado quando o WhatsApp abre.
  if (botao && aceiteUrl) botao.addEventListener('click', function () {
    if (!escolha || !navigator.sendBeacon) return;
    try { navigator.sendBeacon(aceiteUrl, new Blob([JSON.stringify(escolha)], { type: 'application/json' })); } catch (e) {}
  });
  caixas.forEach(function (c) { c.addEventListener('change', calc); });
  calc();
})();
</script>`;

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noai, noimageai">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#202123">
<title>${esc(titulo.replace(/\n/g, ' '))} — proposta · ${esc(marca.nome)}</title>
<link rel="preload" href="${raiz}fontes/montserrat-normal.woff2" as="font" type="font/woff2" crossorigin>
<style>${css(raiz)}</style>
</head>
<body>
<header class="capa escura">${recorte(marca)}
<small>Proposta${quem ? ` · ${esc(quem)}` : ''}</small><h1>${comQuebras(titulo)}</h1>${d.subtitulo ? `<span class="pilula">${esc(d.subtitulo)}</span>` : ''}</header>

<section class="clara">${recorte(marca)}<div class="in">
<h2><small>01</small>O que está incluído</h2>
<p class="intro">${fmt(d.intro)}</p>
<div class="itens">${itensHtml}</div>
</div></section>

<section class="escura">${recorte(marca)}<div class="in">
<h2><small>02</small>${esc(part.titulo)}</h2>
<p class="intro">${fmt(part.intro)}</p>
<div class="etapas" style="--colunas:${Math.min(4, Math.max(1, part.etapas.length))}">${etapasHtml}</div>
</div></section>

<section class="clara">${recorte(marca)}<div class="in">
<h2><small>03</small>Investimento</h2>
${vencida ? '' : `<div class="dica">Toque nos itens para montar o seu pacote.${temPacote ? ` <b>Com ${n === 1 ? 'o item marcado' : `os ${n} itens marcados`}, o projeto completo sai por ${direta.brl(d.pacoteValor)}.</b>` : ''}</div>`}
<div class="sel" id="sel">${opsHtml}</div>
<div class="preco">
 <div class="total"><small id="rot">PROJETO COMPLETO</small><div class="de" id="de">${temPacote ? direta.brl(t.cheio) : ''}</div><div class="v" id="tot">${direta.brl(t.total)}</div><p id="txt">${n === 1 ? 'O item, do começo ao fim.' : `Os ${n} itens, do começo ao fim.`}</p>${temPacote ? `<span class="tag" id="eco">Economia de ${direta.brl(t.economia)}</span>` : ''}</div>
 <div class="parc">
  <div class="pc"><div><b>50% no início</b><span>Na aprovação, para começar o projeto</span></div><div class="v" id="p1">${direta.brl(t.parcelas[0])}</div></div>
  <div class="pc"><div><b>50% na entrega</b><span>Na entrega final dos arquivos</span></div><div class="v" id="p2">${direta.brl(t.parcelas[1])}</div></div>
 </div>
</div>
${t.pix !== null ? `<p class="pix" id="pix">No Pix à vista: ${direta.brl(t.pix)} (${esc(d.descontoPix)}% de desconto).</p>` : ''}
${observacoes.length ? `<ul class="obs">${observacoes.map((o) => `<li>${fmt(o)}</li>`).join('')}</ul>` : ''}
${fecho}
</div></section>
${script}
<footer>${marca.assinatura ? `<img src="${raiz}${esc(marca.assinatura)}" alt="${esc(marca.nome)}">` : ''}
Desenvolvido por ${marca.instagramUrl ? `<a href="${esc(marca.instagramUrl)}" target="_blank" rel="noopener">${esc(marca.nome)}</a>` : esc(marca.nome)}</footer>
</body>
</html>
`;
}

module.exports = { html };
