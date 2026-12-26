'use strict';

const pagina = require('./pagina');
const { ICONES } = require('./icones');

/**
 * As duas páginas públicas do domínio de propostas: a capa e a política de privacidade.
 */

const esc = pagina.esc;

const CSS = `
@font-face { font-family: 'Montserrat'; font-style: normal; font-weight: 100 900; font-display: swap; src: url('/fontes/montserrat-normal.woff2') format('woff2'); }
* { box-sizing: border-box; }
body { margin: 0; background: #202123; color: #fff; font: 500 16px/1.7 'Montserrat', system-ui, sans-serif; -webkit-font-smoothing: antialiased; }
.capa { position: relative; overflow: hidden; min-height: 60svh; display: grid; place-content: center; text-align: center; padding: 70px 22px 56px; }
.capa canvas { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; transition: opacity 1.2s ease; }
.capa canvas.pronta { opacity: 1; }
.capa > *:not(canvas) { position: relative; }
.assinatura { width: min(280px, 70vw); height: auto; }
.capa p { margin: 18px auto 0; max-width: 520px; color: #cfcfd3; }
.redes { display: flex; flex-wrap: wrap; gap: 12px; justify-content: center; margin-top: 30px; }
.rede { display: grid; place-content: center; width: 46px; height: 46px; border-radius: 50%; border: 1.5px solid rgba(255,255,255,.28); color: #fff; transition: background .2s, border-color .2s, transform .2s; }
.rede:hover { background: #1fae55; border-color: #1fae55; transform: translateY(-3px); }
.rede svg { width: 20px; height: 20px; fill: currentColor; }
main { max-width: 720px; margin: 0 auto; padding: 44px 22px 90px; }
main h1 { font-size: clamp(24px, 5vw, 34px); font-weight: 800; margin: 0 0 6px; }
main h2 { font-size: 15px; letter-spacing: .1em; text-transform: uppercase; color: #a9a9ae; margin: 34px 0 8px; }
main p, main li { color: #dbdbdb; }
main ul { padding-left: 20px; }
main a { color: #4be083; }
.rodape { border-top: 1px solid rgba(255,255,255,.12); margin-top: 40px; padding-top: 18px; color: #8d8d92; font-size: 13.5px; }
@media (prefers-reduced-motion: reduce) { * { transition: none !important; } }
`;

const RELEVO = `<script>${pagina.TOPO_NUCLEO}
(function () {
  var tela = document.querySelector('.capa');
  var canvas = tela && tela.querySelector('canvas');
  if (!canvas || !canvas.getContext || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var ctx = canvas.getContext('2d'), inicio = null, ultimo = 0;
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
</script>`;

function redes(marca) {
  return marca.redes
    .filter((r) => r.url && !r.oculta && ICONES[r.rede])
    .map((r) => `<a class="rede" href="${esc(r.url)}" target="_blank" rel="noopener" title="${esc(r.rede)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONES[r.rede]}"/></svg></a>`)
    .join('');
}

function inicio(marca) {
  const wa = pagina.numeroWa(marca.whatsapp);
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noai, noimageai">
<title>${esc(marca.nome)}</title>
<meta name="description" content="Identidade visual, social media e sites — ${esc(marca.nome)}.">
<style>${CSS}</style></head>
<body>
<header class="capa">
  <canvas aria-hidden="true"></canvas>
  ${marca.assinatura ? `<img class="assinatura" src="/${esc(marca.assinatura)}" alt="${esc(marca.nome)}">` : `<h1>${esc(marca.nome)}</h1>`}
  <p>Identidade visual, social media e sites. Proposta, briefing e entrega num link só.</p>
  <div class="redes">${redes(marca)}${wa ? `<a class="rede" href="https://wa.me/${wa}" target="_blank" rel="noopener" title="WhatsApp"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONES.whatsapp}"/></svg></a>` : ''}</div>
</header>
<main>
  <h2>Como trabalho</h2>
  <p>Cada cliente recebe uma proposta interativa por link, escolhe o que quer e confirma pelo WhatsApp. Depois responde o briefing pelo mesmo caminho, e o projeto começa.</p>
  <div class="rodape">${esc(marca.nome)} · <a href="/privacidade">Política de privacidade</a></div>
</main>
${RELEVO}
</body></html>`;
}

/**
 * A política de privacidade.
 */
function privacidade(marca) {
  const wa = pagina.numeroWa(marca.whatsapp);
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noai, noimageai">
<title>Política de privacidade · ${esc(marca.nome)}</title><style>${CSS}</style></head>
<body>
<main>
  <h1>Política de privacidade</h1>
  <p>Modelo gerado pelo aplicativo de propostas.</p>

  <h2>Quem sou</h2>
  <p>${esc(marca.nome)}${marca.contrato && marca.contrato.nome ? ` (${esc(marca.contrato.nome)})` : ''}${marca.profissao ? `, ${esc(marca.profissao)}` : ''}${marca.cidade ? `, ${esc(marca.cidade)}` : ''}.${wa ? ` Contato: <a href="https://wa.me/${wa}">${esc(marca.whatsapp)}</a>.` : ''}</p>

  <h2>O que eu guardo</h2>
  <ul>
    <li><strong>De clientes:</strong> nome, empresa, contato, o que foi proposto e as respostas do briefing que você mesmo escreve.</li>
    <li><strong>Da proposta no link:</strong> quantas vezes foi aberta e o aceite, quando você aperta o botão. Sem rastreador, sem cookie de publicidade, sem pixel de rede social.</li>
    <li><strong>Contra abuso:</strong> um código gerado do seu endereço de internet, quando você envia uma resposta, para limitar envios repetidos. Ele é apagado na primeira resposta que chegar depois de um dia.</li>
  </ul>

  <h2>Onde isso fica</h2>
  <p>O sistema que uso roda no meu próprio computador e guarda os dados nele. As páginas que você abre (proposta e briefing) ficam na Cloudflare pelo tempo do prazo — a proposta até a validade, o briefing por até 60 dias — e depois somem sozinhas.</p>

  <h2>Acesso ao Google</h2>
  <p>O aplicativo que uso pode se ligar ao Google Drive da <em>minha</em> conta para duas coisas: ler a transcrição das reuniões que eu gravo no Google Meet, e criar as pastas do projeto e guardar nelas os arquivos dele. Ele só altera o que ele mesmo criou. Nenhum dado do Google é usado para publicidade nem vendido. A autorização pode ser retirada a qualquer momento em <a href="https://myaccount.google.com/permissions" target="_blank" rel="noopener">myaccount.google.com/permissions</a>.</p>

  <h2>Uso de inteligência artificial</h2>
  <p>Para me ajudar no trabalho, posso colar no Claude, um assistente da Anthropic, um texto montado pelo aplicativo com os dados do atendimento: nome, empresa, cidade e Instagram, o que você respondeu no briefing, as propostas e contratos com os valores, o andamento do projeto, as minhas notas e as anotações e transcrições das nossas reuniões. Numa pergunta sobre a minha operação, o texto também pode incluir nomes e andamento de projetos, demandas, equipe e pendências comerciais. O aplicativo só monta e copia o texto. Nada vai para a IA sozinho: sou eu que colo, quando preciso. Se você não quiser isso, me avise.</p>

  <h2>Com quem eu compartilho</h2>
  <p>Só com o que o trabalho precisa para existir: a Cloudflare hospeda as páginas, o Google guarda as pastas do projeto, o WhatsApp entrega as mensagens que você me manda, e o Claude, da Anthropic, recebe o texto que eu colar nele. Não vendo e não cedo dados para publicidade.</p>

  <h2>Seus direitos</h2>
  <p>Você pode pedir para ver, corrigir ou apagar o que eu tenho sobre você. É só me chamar no WhatsApp; faço em até 7 dias.</p>

  <div class="rodape"><a href="/">Voltar</a> · ${esc(marca.nome)}</div>
</main>
</body></html>`;
}

module.exports = { inicio, privacidade };
