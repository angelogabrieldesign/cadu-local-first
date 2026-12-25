'use strict';

const pagina = require('./pagina');

/**
 * A página do briefing — o formulário que o cliente abre pelo link e responde sem criar conta.
 *
 * Mesma identidade da proposta (grafite, Montserrat, verde do botão, canto recortado), porque
 * é a mesma marca falando: quem acabou de aceitar a proposta abre isto no minuto seguinte.
 */

const esc = pagina.esc;

const CSS = `
@font-face { font-family: 'Montserrat'; font-style: normal; font-weight: 100 900; font-display: swap; src: url('{{raiz}}fontes/montserrat-normal.woff2') format('woff2'); }
:root {
  --escuro: #202123; --claro: #dbdbdb; --papel: #f4f4f4; --tinta: #1b1b1d; --cinza: #6b6b70;
  --linha: #d6d6d9; --verde: #1fae55; --verde-escuro: #12813d; --verde-claro: #e3f7ea;
  --suave: cubic-bezier(.2, .8, .2, 1);
}
* { box-sizing: border-box; }
body { margin: 0; background: var(--claro); color: var(--tinta); font: 500 16px/1.6 'Montserrat', system-ui, sans-serif; -webkit-font-smoothing: antialiased; }
.capa { position: relative; overflow: hidden; background: var(--escuro); color: #fff; padding: 56px 24px 48px; text-align: center; }
.capa canvas { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; transition: opacity 1.2s ease; }
.capa canvas.pronta { opacity: 1; }
.capa > *:not(canvas) { position: relative; }
.capa small { letter-spacing: .28em; text-transform: uppercase; font-size: 11px; color: #a9a9ae; }
.capa h1 { margin: 10px 0 0; font-size: clamp(26px, 6vw, 40px); font-weight: 800; line-height: 1.15; }
.capa p { margin: 12px auto 0; max-width: 560px; color: #cfcfd3; font-size: 15px; }
main { max-width: 720px; margin: -28px auto 0; padding: 0 16px 120px; }
.secao { margin: 34px 4px 12px; font-size: 12px; font-weight: 800; letter-spacing: .16em; text-transform: uppercase; color: #5a5a60; display: flex; align-items: center; gap: 10px; }
.secao::after { content: ''; flex: 1; height: 2px; background: linear-gradient(90deg, #b9b9be, transparent); }
.secao:first-child { margin-top: 44px; }
.progresso { position: sticky; top: 0; z-index: 5; height: 5px; background: rgba(0,0,0,.08); }
.progresso i { display: block; height: 100%; width: 0; background: linear-gradient(90deg, var(--verde-escuro), var(--verde)); transition: width .3s var(--suave); }
.cartao { background: #fff; border-radius: 0 18px 0 18px; padding: 22px 22px 24px; margin-bottom: 14px; box-shadow: -8px 10px 0 -6px rgba(0,0,0,.08); animation: entrar .5s var(--suave) both; animation-delay: calc(var(--i) * 45ms); }
.cartao h3 { margin: 0 0 6px; font-size: 17px; font-weight: 700; line-height: 1.35; }
.cartao .obrigatoria { color: var(--verde-escuro); font-size: 12px; font-weight: 700; }
.cartao .dica { margin: 0 0 12px; color: var(--cinza); font-size: 13.5px; }
input[type="text"], textarea { width: 100%; border: 1.5px solid var(--linha); border-radius: 0 10px 0 10px; padding: 11px 13px; font: inherit; font-size: 15px; background: #fff; outline: none; transition: border-color .2s, box-shadow .2s; }
textarea { min-height: 96px; resize: vertical; }
input:focus, textarea:focus { border-color: var(--verde); box-shadow: 0 0 0 3px rgba(31,174,85,.16); }
.opcoes { display: grid; gap: 8px; }
.opcoes.duas { grid-template-columns: 1fr 1fr; }
.opcoes.duas .opcao { padding: 9px 10px; font-size: 14px; gap: 8px; }
.opcoes.duas .opcao input { width: 17px; height: 17px; }
.opcao { display: flex; align-items: center; gap: 10px; padding: 11px 13px; background: #f6f6f7; border-radius: 0 12px 0 12px; border: 2px solid transparent; cursor: pointer; transition: background .2s, border-color .2s; }
.opcao:has(input:checked) { background: var(--verde-claro); border-color: var(--verde); }
.opcao input { width: 19px; height: 19px; accent-color: var(--verde); flex: none; }
.regua { display: grid; gap: 14px; }
.regua .linha-escala { display: grid; grid-template-columns: 1fr; gap: 6px; }
.regua .pontas { display: flex; justify-content: space-between; font-size: 13px; color: var(--cinza); font-weight: 600; }
.regua .bolinhas { display: flex; gap: 6px; }
.regua label { flex: 1; }
.regua label input { position: absolute; opacity: 0; }
.regua label span { display: block; text-align: center; padding: 10px 0; background: #f6f6f7; border-radius: 0 10px 0 10px; border: 2px solid transparent; cursor: pointer; font-weight: 700; font-size: 14px; transition: background .2s, border-color .2s; }
.regua label:has(input:checked) span { background: var(--verde-claro); border-color: var(--verde); color: var(--verde-escuro); }
.rodape { position: sticky; bottom: 0; background: linear-gradient(transparent, var(--claro) 28%); padding: 22px 0 18px; text-align: center; }
.enviar { display: inline-flex; align-items: center; gap: 10px; border: 0; cursor: pointer; font: inherit; font-weight: 700; font-size: 17px; color: #fff; background: var(--verde); padding: 15px 34px; border-radius: 0 18px 0 18px; box-shadow: 0 10px 26px rgba(18,129,61,.32); transition: background .2s, transform .15s; }
.enviar:hover { background: var(--verde-escuro); transform: translateY(-1px); }
.enviar[disabled] { opacity: .6; pointer-events: none; }
.aviso-salvo { margin-top: 10px; font-size: 13px; color: var(--cinza); }
.obrigado { text-align: center; padding: 60px 20px; animation: entrar .5s var(--suave) both; }
.obrigado .marca-fim { font-size: 44px; }
.obrigado h2 { margin: 14px 0 6px; font-size: 24px; font-weight: 800; }
.obrigado p { color: var(--cinza); margin: 0 auto; max-width: 420px; }
.obrigado a { display: inline-flex; margin-top: 22px; text-decoration: none; font-weight: 700; color: #fff; background: var(--verde); padding: 13px 26px; border-radius: 0 16px 0 16px; }
@keyframes entrar { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { * { animation-duration: .01ms !important; transition-duration: .01ms !important; } }
`;

function campo(p) {
  const nome = esc(p.id);
  if (p.tipo === 'longa') return `<textarea data-p="${nome}" rows="4"></textarea>`;
  if (p.tipo === 'links') return `<textarea data-p="${nome}" rows="3" placeholder="Um por linha"></textarea>`;
  if (p.tipo === 'varias' || p.tipo === 'escolha') {
    const t = p.tipo === 'varias' ? 'checkbox' : 'radio';
    // Mais de 10 opções: duas colunas.
    const colunas = (p.opcoes || []).length > 10 ? ' duas' : '';
    return `<div class="opcoes${colunas}">${(p.opcoes || [])
      .map((o) => `<label class="opcao"><input type="${t}" name="${nome}" value="${esc(o)}" data-p="${nome}"> <span>${esc(o)}</span></label>`)
      .join('')}</div>`;
  }
  if (p.tipo === 'escala') {
    return `<div class="regua">${(p.escalas || [])
      .map(
        (e) => `<div class="linha-escala">
          <div class="pontas"><span>${esc(e.esquerda)}</span><span>${esc(e.direita)}</span></div>
          <div class="bolinhas">${[1, 2, 3, 4, 5]
            .map((n) => `<label><input type="radio" name="${nome}-${esc(e.id)}" value="${n}" data-p="${nome}" data-e="${esc(e.id)}"><span>${n}</span></label>`)
            .join('')}</div>
        </div>`,
      )
      .join('')}</div>`;
  }
  return `<input type="text" data-p="${nome}">`;
}

/**
 * O script da página. Em texto puro pelo mesmo motivo do script da proposta: o empacotador do
 * Worker renomeia funções, e o que vai para o navegador precisa ser exatamente isto.
 */
const SCRIPT = `
(function () {
  var chave = 'briefing:' + document.body.dataset.briefing;
  var form = document.getElementById('form');
  var botao = document.getElementById('enviar');
  var aviso = document.getElementById('salvo');

  function ler() {
    var r = {};
    var campos = form.querySelectorAll('[data-p]');
    for (var i = 0; i < campos.length; i++) {
      var el = campos[i], id = el.dataset.p;
      if (el.type === 'checkbox') { if (el.checked) { (r[id] = r[id] || []).push(el.value); } }
      else if (el.type === 'radio') {
        if (!el.checked) continue;
        if (el.dataset.e) { r[id] = r[id] || {}; r[id][el.dataset.e] = Number(el.value); }
        else r[id] = el.value;
      } else if (el.value.trim()) r[id] = el.value;
    }
    return r;
  }

  // Guarda no próprio aparelho a cada tecla: briefing se responde em pedaços, e fechar a aba
  // não pode apagar o que já foi escrito.
  function guardar() {
    try { localStorage.setItem(chave, JSON.stringify(ler())); } catch (e) {}
    aviso.textContent = 'Salvo neste aparelho. Você pode fechar e voltar depois.';
    progresso();
  }

  function restaurar() {
    var salvo;
    try { salvo = JSON.parse(localStorage.getItem(chave) || '{}'); } catch (e) { salvo = {}; }
    var campos = form.querySelectorAll('[data-p]');
    for (var i = 0; i < campos.length; i++) {
      var el = campos[i], v = salvo[el.dataset.p];
      if (v === undefined) continue;
      if (el.type === 'checkbox') el.checked = [].concat(v).indexOf(el.value) >= 0;
      else if (el.type === 'radio') {
        var alvo = el.dataset.e ? (v || {})[el.dataset.e] : v;
        el.checked = String(alvo) === el.value;
      } else el.value = v;
    }
  }

  var barra = document.getElementById('barra');
  // A lista vem no corpo da página: o script é texto puro, montado uma vez, e não pode
  // interpolar nada do briefing.
  var obrigatorias = JSON.parse(document.body.dataset.obrigatorias || '[]');
  function progresso() {
    var r = ler(), feitas = 0;
    for (var i = 0; i < obrigatorias.length; i++) {
      var v = r[obrigatorias[i]];
      if (v && (!Array.isArray(v) || v.length)) feitas++;
    }
    barra.style.width = Math.round((feitas / obrigatorias.length) * 100) + '%';
  }

  form.addEventListener('input', guardar);
  form.addEventListener('change', guardar);
  restaurar();
  progresso();

  botao.addEventListener('click', function () {
    botao.disabled = true;
    botao.textContent = 'Enviando…';
    var corpo = JSON.stringify({ respostas: ler() });
    fetch(document.body.dataset.envio, { method: 'POST', headers: { 'content-type': 'application/json' }, body: corpo })
      .then(function (r) {
        if (!r.ok) throw new Error('falhou');
        try { localStorage.removeItem(chave); } catch (e) {}
        document.getElementById('tudo').innerHTML =
          '<div class="obrigado"><div class="marca-fim">✓</div><h2>Recebi tudo, obrigado!</h2>' +
          '<p>Vou ler com calma e te chamo no WhatsApp com os próximos passos.</p>' +
          (document.body.dataset.wa ? '<a href="' + document.body.dataset.wa + '">Falar comigo agora</a>' : '') +
          '</div>';
        window.scrollTo({ top: 0, behavior: 'smooth' });
      })
      .catch(function () {
        botao.disabled = false;
        botao.textContent = 'Tentar de novo';
        aviso.textContent = 'Não consegui enviar. Confira a internet e tente de novo — o que você escreveu está salvo.';
      });
  });
})();
`;

/** A página inteira. `raiz` é onde estão as fontes; `envioUrl` é para onde as respostas vão. */
function html(b, { marca, raiz = '/', envioUrl }) {
  let secaoAtual = null;
  const perguntas = b.perguntas
    .map((p, i) => {
      // O título da seção entra quando ela muda: é o que dá noção de "estou na metade" num
      // formulário de 30 perguntas, sem quebrar em páginas (que perde resposta no celular).
      const cabecalho = p.secao && p.secao !== secaoAtual ? `<h2 class="secao">${esc((secaoAtual = p.secao))}</h2>` : '';
      return cabecalho + `<section class="cartao" style="--i:${Math.min(i, 8)}">
  <h3>${esc(p.titulo)}${p.obrigatoria ? ' <span class="obrigatoria">• obrigatória</span>' : ''}</h3>
  ${p.dica ? `<p class="dica">${esc(p.dica)}</p>` : ''}
  ${campo(p)}
</section>`;
    })
    .join('\n');

  const wa = pagina.numeroWa(marca.whatsapp);
  // A página serve tanto o briefing da base (cliente é objeto) quanto o payload que o Worker
  // guarda (cliente é texto) — e o serviço aparece pelo nome, nunca pelo código interno.
  const nomeCliente = typeof b.cliente === 'string' ? b.cliente : (b.cliente && b.cliente.nome) || '';
  const servico = b.servicoNome || b.servico || 'Projeto';
  const primeiroNome = nomeCliente.trim().split(/\s+/)[0] || '';

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noai, noimageai">
<meta name="robots" content="noindex, nofollow">
<title>Briefing · ${esc(servico)}</title>
<style>${CSS.replace(/\{\{raiz\}\}/g, raiz)}</style>
</head>
<body data-briefing="${esc(b.id)}" data-envio="${esc(envioUrl)}" data-wa="${wa ? `https://wa.me/${wa}` : ''}" data-obrigatorias='${JSON.stringify(b.perguntas.filter((p) => p.obrigatoria).map((p) => p.id))}'>
<div id="tudo">
  <div class="progresso"><i id="barra"></i></div>
  <header class="capa">
    <canvas aria-hidden="true"></canvas>
    <small>${esc(servico)}</small>
    <h1>${primeiroNome ? `${esc(primeiroNome)}, bora começar?` : 'Bora começar?'}</h1>
    <p>São ${b.perguntas.length} perguntas, divididas em blocos. Elas são o que faz o projeto sair com a sua cara, e não com a minha. Leva uns 15 minutos — e vai salvando sozinho, então pode responder em partes.</p>
  </header>

  <main id="form">
    ${perguntas}
    <div class="rodape">
      <button class="enviar" id="enviar" type="button">Enviar respostas</button>
      <div class="aviso-salvo" id="salvo">Pode responder em partes: salva sozinho neste aparelho.</div>
    </div>
  </main>
</div>

<script>${pagina.TOPO_NUCLEO}
(function () {
  var tela = document.querySelector('.capa');
  var canvas = tela && tela.querySelector('canvas');
  if (!canvas || !canvas.getContext || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var ctx = canvas.getContext('2d');
  var inicio = null, ultimo = 0;
  function quadro(agora) {
    requestAnimationFrame(quadro);
    if (document.hidden || agora - ultimo < 40) return;
    ultimo = agora;
    if (inicio === null) inicio = agora;
    var r = tela.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    if (canvas.width !== Math.round(r.width * dpr)) {
      canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    try {
      TOPO.desenhar(ctx, r.width, r.height, (agora - inicio) / 1000 + 40, Math.max(r.width / 1920, r.height / 1088));
      canvas.classList.add('pronta');
    } catch (e) { canvas.remove(); }
  }
  requestAnimationFrame(quadro);
})();
${SCRIPT}</script>
</body>
</html>`;
}

/** O que o link mostra quando o briefing já foi respondido ou saiu do ar. */
function encerrada(marca, { respondido = false } = {}) {
  const wa = pagina.numeroWa(marca.whatsapp);
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noai, noimageai">
<meta name="robots" content="noindex, nofollow"><title>Briefing</title>
<style>${CSS.replace(/\{\{raiz\}\}/g, '/')}</style></head>
<body><div class="obrigado" style="padding-top:120px">
  <div class="marca-fim">${respondido ? '✓' : '⌛'}</div>
  <h2>${respondido ? 'Este briefing já foi respondido' : 'Este link não está mais ativo'}</h2>
  <p>${respondido ? 'Obrigado! Se precisar mudar alguma resposta, é só me chamar.' : 'Me chame no WhatsApp que eu te mando um novo.'}</p>
  ${wa ? `<a href="https://wa.me/${wa}">Falar comigo</a>` : ''}
</div></body></html>`;
}

module.exports = { html, encerrada, CSS };
