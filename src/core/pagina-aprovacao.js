'use strict';

const pagina = require('./pagina');
const { paraCliente } = require('./bloco-risco');
const paginaBriefing = require('./pagina-briefing');

/**
 * O plano é explícito: "quero aprovação individual por peça", mais um "aprovar tudo". Na
 * prática do WhatsApp é isso que acontece — o cliente adora a logo e quer mexer só na
 * papelaria —, e uma aprovação única obrigaria a recomeçar tudo por causa de uma peça.
 */

const esc = pagina.esc;

const CSS = `${paginaBriefing.CSS}
.peca { background: #fff; border-radius: 0 18px 0 18px; margin-bottom: 16px; overflow: hidden; box-shadow: -8px 10px 0 -6px rgba(0,0,0,.08); animation: entrar .5s var(--suave) both; animation-delay: calc(var(--i) * 60ms); }
.peca .arte { display: block; width: 100%; background: #ebebed; }
/* Carrossel: um card embaixo do outro, numerado, na ordem em que vai ao ar. */
.peca .artes { display: grid; gap: 2px; background: #ebebed; }
.peca .carta { margin: 0; position: relative; }
.peca .carta figcaption { position: absolute; left: 10px; bottom: 10px; background: rgba(23, 23, 25, .82); color: #fff; font-size: 12px; letter-spacing: .04em; padding: 5px 10px; border-radius: 0 10px 0 10px; }
.peca .miolo { padding: 20px 22px 22px; }
.peca h3 { margin: 0; font-size: 18px; font-weight: 800; }
.peca .versao { display: inline-block; margin-top: 6px; font-size: 11px; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; color: var(--verde-escuro); background: var(--verde-claro); padding: 4px 9px; border-radius: 0 8px 0 8px; }
.peca p.descricao { margin: 12px 0 0; color: var(--cinza); font-size: 14.5px; }
.escolhas { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 16px; }
.escolhas button { font: inherit; font-weight: 700; font-size: 14.5px; padding: 13px 10px; border-radius: 0 12px 0 12px; border: 2px solid var(--linha); background: #fff; color: var(--tinta); cursor: pointer; transition: all .18s var(--suave); }
.escolhas button:hover { border-color: #b9b9be; }
.peca[data-escolha="aprovado"] .sim { background: var(--verde); border-color: var(--verde); color: #fff; }
.peca[data-escolha="alteracao"] .nao { background: #fff2f2; border-color: #e35b5b; color: #a32020; }
.peca .recado { margin-top: 12px; display: none; }
.peca[data-escolha="alteracao"] .recado { display: block; }
.peca .recado label { display: block; font-size: 13px; font-weight: 700; margin-bottom: 6px; }
.abrir-link { display: inline-block; margin-top: 12px; font-size: 14px; font-weight: 700; color: var(--verde-escuro); }
.tudo-certo { width: 100%; margin: 20px 0 14px; font: inherit; font-weight: 700; font-size: 15px; padding: 14px; border-radius: 0 14px 0 14px; border: 2px dashed var(--verde); background: var(--verde-claro); color: var(--verde-escuro); cursor: pointer; }
.contagem { text-align: center; color: var(--cinza); font-size: 13.5px; margin: 0 0 10px; }
/* Fundo cheio: com degradê, a contagem saía por cima da arte seguinte e ninguém lia. */
.rodape { z-index: 2; margin: 24px -10px 0; padding: 14px 10px 18px; background: var(--claro); border-top: 1px solid rgba(0,0,0,.14); }
`;

const SCRIPT = `
(function () {
  var corpo = document.body;
  var envio = corpo.dataset.envio;
  var pecas = [].slice.call(document.querySelectorAll('.peca'));
  var enviar = document.getElementById('enviar');
  var contagem = document.getElementById('contagem');
  var salvo = document.getElementById('salvo');
  var chave = 'aprovacao:' + corpo.dataset.aprovacao;

  function estado() {
    var r = {};
    pecas.forEach(function (p) {
      var e = p.dataset.escolha;
      if (e) r[p.dataset.id] = { estado: e, comentario: (p.querySelector('textarea') || {}).value || '' };
    });
    return r;
  }

  function guardar() {
    try { localStorage.setItem(chave, JSON.stringify(estado())); } catch (e) {}
  }

  function conferir() {
    var r = estado();
    var quantas = Object.keys(r).length;
    var faltaTexto = pecas.filter(function (p) {
      return p.dataset.escolha === 'alteracao' && !(p.querySelector('textarea').value || '').trim();
    });
    contagem.textContent = quantas === pecas.length
      ? (faltaTexto.length ? 'Falta dizer o que mudar em ' + faltaTexto.length + (faltaTexto.length === 1 ? ' peça' : ' peças') : 'Tudo respondido — pode enviar')
      : quantas + ' de ' + pecas.length + ' respondidas';
    enviar.disabled = quantas === 0 || faltaTexto.length > 0;
    guardar();
  }

  pecas.forEach(function (p) {
    p.querySelector('.sim').addEventListener('click', function () { p.dataset.escolha = 'aprovado'; conferir(); });
    p.querySelector('.nao').addEventListener('click', function () {
      p.dataset.escolha = 'alteracao';
      conferir();
      var t = p.querySelector('textarea');
      t.focus();
    });
    p.querySelector('textarea').addEventListener('input', conferir);
  });

  var tudo = document.getElementById('tudo-certo');
  if (tudo) {
    tudo.addEventListener('click', function () {
      pecas.forEach(function (p) { p.dataset.escolha = 'aprovado'; });
      conferir();
      enviar.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  // Volta o que ele já tinha marcado: responder arte no celular é atividade interrompida.
  try {
    var antes = JSON.parse(localStorage.getItem(chave) || '{}');
    pecas.forEach(function (p) {
      var a = antes[p.dataset.id];
      if (!a) return;
      p.dataset.escolha = a.estado;
      if (a.comentario) p.querySelector('textarea').value = a.comentario;
    });
  } catch (e) {}
  conferir();

  enviar.addEventListener('click', function () {
    enviar.disabled = true;
    enviar.textContent = 'Enviando…';
    fetch(envio, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ respostas: estado() }),
    })
      .then(function (r) {
        if (!r.ok) throw new Error('falhou');
        try { localStorage.removeItem(chave); } catch (e) {}
        document.getElementById('form').innerHTML =
          '<div class="obrigado"><div class="marca-fim">✓</div><h2>Recebido!</h2><p>Já estou com a sua resposta aqui. O que precisar de ajuste eu refaço e te mando de novo.</p>' +
          (corpo.dataset.wa ? '<a href="' + corpo.dataset.wa + '">Falar comigo</a>' : '') + '</div>';
        window.scrollTo({ top: 0, behavior: 'smooth' });
      })
      .catch(function () {
        enviar.disabled = false;
        enviar.textContent = 'Tentar de novo';
        salvo.textContent = 'Não consegui enviar. Confira a internet e tente de novo — nada do que você marcou se perdeu.';
      });
  });
})();
`;

function artes(p, raiz) {
  const lista = Array.isArray(p.imagens) && p.imagens.length ? p.imagens : p.imagem ? [p.imagem] : [];
  if (!lista.length) return '';
  if (lista.length === 1) return `<img class="arte" src="${esc(raiz + lista[0])}" alt="${esc(p.titulo)}" loading="lazy">`;
  return `<div class="artes">${lista
    .map(
      (arquivo, n) => `<figure class="carta">
    <img class="arte" src="${esc(raiz + arquivo)}" alt="${esc(`${p.titulo} — ${n + 1} de ${lista.length}`)}" loading="lazy">
    <figcaption>${n + 1} de ${lista.length}</figcaption>
  </figure>`,
    )
    .join('')}</div>`;
}

function peca(p, i, raiz) {
  const arte = artes(p, raiz);
  const link = p.link ? `<a class="abrir-link" href="${esc(p.link)}" target="_blank" rel="noopener">Abrir o arquivo ↗</a>` : '';
  return `<section class="peca" data-id="${esc(p.id)}" data-escolha="" style="--i:${Math.min(i, 8)}">
  ${arte}
  <div class="miolo">
    <h3>${esc(p.titulo)}</h3>
    <div class="versao">Versão ${p.versao}</div>
    ${paraCliente(p.descricao).descricao ? `<p class="descricao">${esc(paraCliente(p.descricao).descricao)}</p>` : ''}
    ${link}
    <div class="escolhas">
      <button type="button" class="sim">Aprovar</button>
      <button type="button" class="nao">Pedir alteração</button>
    </div>
    <div class="recado">
      <label for="c-${esc(p.id)}">O que você quer mudar?</label>
      <textarea id="c-${esc(p.id)}" placeholder="Ex.: o símbolo pode ser um pouco menor, e prefiro o tom mais fechado."></textarea>
    </div>
  </div>
</section>`;
}

function html(dados, { marca, raiz = '/', envioUrl, id = '' }) {
  const wa = pagina.numeroWa(marca.whatsapp);
  const primeiroNome = String(dados.cliente || '').trim().split(/\s+/)[0] || '';
  const quantas = dados.pecas.length;

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noai, noimageai">
<meta name="robots" content="noindex, nofollow">
<title>Aprovação · ${esc(dados.titulo)}</title>
<style>${CSS.replace(/\{\{raiz\}\}/g, raiz)}</style>
</head>
<body data-aprovacao="${esc(id)}" data-envio="${esc(envioUrl)}" data-wa="${wa ? `https://wa.me/${wa}` : ''}">
<div id="tudo">
  <header class="capa">
    <canvas aria-hidden="true"></canvas>
    <small>${esc(dados.marca || dados.titulo)}</small>
    <h1>${primeiroNome ? `${esc(primeiroNome)}, ficou assim` : 'Ficou assim'}</h1>
    <p>${quantas === 1 ? 'Uma peça para você olhar com calma.' : `São ${quantas} peças.`} Aprove o que estiver bom e, no que não estiver, me diga o que mudar — eu refaço e te mando de novo.${dados.recado ? ` ${esc(dados.recado)}` : ''}</p>
  </header>

  <main id="form">
    ${quantas > 1 ? '<button type="button" class="tudo-certo" id="tudo-certo">Está tudo certo — aprovar todas</button>' : ''}
    ${dados.pecas.map((p, i) => peca(p, i, raiz)).join('\n')}
    <div class="rodape">
      <p class="contagem" id="contagem"></p>
      <button class="enviar" id="enviar" type="button" disabled>Enviar a minha resposta</button>
      <div class="aviso-salvo" id="salvo">Pode responder aos poucos: fica salvo neste aparelho até você enviar.</div>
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
      TOPO.desenhar(ctx, r.width, r.height, (agora - inicio) / 1000 + 12, Math.max(r.width / 1920, r.height / 1088));
      canvas.classList.add('pronta');
    } catch (e) { canvas.remove(); }
  }
  requestAnimationFrame(quadro);
})();
${SCRIPT}</script>
</body>
</html>`;
}

/** O link que já foi respondido, ou que saiu do ar. */
function encerrada(marca, { respondido = false } = {}) {
  const wa = pagina.numeroWa(marca.whatsapp);
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noai, noimageai">
<meta name="robots" content="noindex, nofollow"><title>Aprovação</title>
<style>${CSS.replace(/\{\{raiz\}\}/g, '/')}</style></head>
<body><div class="obrigado" style="padding-top:120px">
  <div class="marca-fim">${respondido ? '✓' : '⌛'}</div>
  <h2>${respondido ? 'Você já respondeu estas peças' : 'Este link não está mais ativo'}</h2>
  <p>${respondido ? 'Obrigado! Se lembrou de mais alguma coisa, é só me chamar.' : 'Me chame no WhatsApp que eu te mando o link novo.'}</p>
  ${wa ? `<a href="https://wa.me/${wa}">Falar comigo</a>` : ''}
</div></body></html>`;
}

module.exports = { html, encerrada, CSS };
