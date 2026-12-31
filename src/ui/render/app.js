'use strict';

/**
 * Todo conteúdo que veio da base entra na página como TEXTO (`h()` usa textContent), nunca
 * como HTML: nome de cliente com "<" não pode virar código na janela que tem a base aberta.
 */

// ── utilidades ───────────────────────────────────────────────────────────────

function h(tag, props, ...filhos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'dados') Object.assign(el.dataset, v);
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const f of filhos.flat(Infinity)) {
    if (f === null || f === undefined || f === false) continue;
    el.append(f instanceof Node ? f : document.createTextNode(String(f)));
  }
  return el;
}

/** Ícones de traço, os mesmos da barra lateral. Caminho fixo daqui, nunca vindo da base. */
const ICONES = {
  mais: 'M12 5v14M5 12h14',
  olho: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  copiar: 'M9 9h11v11H9zM5 15H4V4h11v1',
  abrir: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  lista: 'M4 7h16M4 12h16M4 17h16',
  engrenagem: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1A1.6 1.6 0 0 0 9 19.4a1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1A1.6 1.6 0 0 0 4.6 9a1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z',
  fechar: 'M6 6l12 12M18 6 6 18',
  voltar: 'M15 18l-6-6 6-6',
  check: 'M4 12.5l5 5L20 6.5',
  subir: 'M12 19V5M5 12l7-7 7 7',
  descer: 'M12 5v14M5 12l7 7 7-7',
  esquerda: 'M15 18l-6-6 6-6',
  direita: 'M9 18l6-6-6-6',
  relogio: 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
  dinheiro: 'M12 3v18M17 7.5c-.8-1.5-2.6-2.5-5-2.5-3 0-4.8 1.5-4.8 3.5 0 4.7 10 2.4 10 7 0 2-1.9 3.5-5.2 3.5-2.6 0-4.4-1-5.2-2.7',
  chat: 'M4 5h16v11H9l-5 4z',
  refazer: 'M20 12a8 8 0 0 1-14.3 4.9M4 12a8 8 0 0 1 14.3-4.9M18.5 3v4.5H14',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  documento: 'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6',
  lixo: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
};
function icone(nome) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', ICONES[nome]);
  svg.append(p);
  return svg;
}

// ── peças que toda tela usa (a aparência está no alto do estilo.css) ─────────

/** Quadradinho e texto. `cor`: atrasada, cliente, pronta, fila, ou nada (em produção). */
const situacao = (cor, texto) => h('span', { class: `situacao ${cor}` }, h('i', { 'aria-hidden': 'true' }), texto);

/** Título, uma contagem ao lado, algo no fim da linha, e o conteúdo. */
const grupo = (titulo, conteudo, { conta = null, fim = null } = {}) =>
  h('section', { class: 'grupo' }, h('h2', {}, titulo, conta === null ? null : h('span', { class: 'conta' }, conta), fim ? h('span', { class: 'fim' }, fim) : null), conteudo);

/** Cada item é a lista de partes de uma linha; `.estica` é a que cresce, `.fim` a do canto. */
const emLinhas = (itens) => h('ul', { class: 'linhas' }, itens.map((partes) => h('li', { class: 'linha' }, partes)));

const nomeLink = (texto, aoClicar) => h('button', { class: 'nome-link', dados: { foco: `nome-${texto}` }, onclick: aoClicar }, texto);

const numerosEmFila = (pares) => h('div', { class: 'numeros' }, pares.map(([rotulo, valor]) => h('div', {}, h('span', {}, rotulo), h('strong', {}, valor))));

/** `resumo` conta, com a parte fechada, o que há dentro dela. */
const abreEFecha = (titulo, conteudo, aberto = false, resumo = null) =>
  h('details', { class: 'mais', open: aberto, dados: { secao: titulo } }, h('summary', {}, icone('direita'), titulo, resumo ? h('span', { class: 'resumo' }, resumo) : null), h('div', {}, conteudo));

/** `opcoes`: `[valor, rótulo, quantos, cor da situação]`. O escolhido fica marcado também para o leitor de tela. */
const filtrosComConta = (opcoes, atual, aoEscolher) =>
  h('div', { class: 'filtros-conta' }, opcoes.map(([valor, rotulo, quantos, cor]) =>
    h('button', { 'aria-pressed': String(valor === atual), dados: { foco: `filtro-${valor}` }, onclick: () => aoEscolher(valor) },
      cor ? situacao(cor, rotulo) : rotulo, h('b', {}, String(quantos)))));

/** Poucas opções lado a lado, uma acesa. `opcoes`: `[valor, rótulo, quantos]`. */
const seletor = (nome, opcoes, atual, aoEscolher) =>
  h('div', { class: 'abas', role: 'group', 'aria-label': nome }, opcoes.map(([valor, rotulo, quantos]) =>
    h('button', { class: valor === atual ? 'ativo' : '', 'aria-pressed': String(valor === atual), dados: { foco: `${nome}-${valor}` }, onclick: () => aoEscolher(valor) },
      rotulo, quantos === undefined ? null : h('b', {}, String(quantos)))));

const focoEm = (raiz) => (raiz.contains(document.activeElement) ? document.activeElement.dataset.foco : null);
function devolverFoco(raiz, foco) {
  const novo = foco ? [...raiz.querySelectorAll('[data-foco]')].find((x) => x.dataset.foco === foco) : null;
  if (novo) novo.focus({ preventScroll: true });
}
/** Redesenha sem tirar o foco de quem usa o teclado: o elemento novo de mesmo `data-foco` o recebe. */
function mantendoFoco(raiz, desenhar) {
  const antes = focoEm(raiz);
  desenhar();
  devolverFoco(raiz, antes);
}

/** O núcleo diz "demanda" e a tela diz "tarefa". O que está entre aspas é da pessoa e não muda. */
const emTarefas = (texto) => String(texto ?? '').split(/("[^"]*")/).map((parte, i) => (i % 2 ? parte : parte.replace(/\b([Dd])emanda(s?)\b/g, (_, d, s) => `${d === 'D' ? 'T' : 't'}arefa${s}`))).join('');
/**
 * Frase do núcleo que vai para a tela: sai o comando de terminal, que serve à CLI, e o travessão vira
 * dois-pontos (o primeiro) ou vírgula. O que está entre aspas é da pessoa e não muda.
 */
function emFala(texto) {
  if (/conta do Google ainda não está conectada/.test(texto)) return 'A conta do Google ainda não está conectada. Conecte em Ajustes, na aba Contas ligadas.';
  const semComando = String(texto ?? '').replace(/ — (rode|veja com): .*$/, '').replace(/(renove antes): proposta renovar \S+/, '$1');
  let jaTem = /: /.test(semComando);
  return emTarefas(semComando).split(/("[^"]*")/).map((parte, i) => (i % 2 ? parte : parte.replace(/\s+—\s+/g, () => {
    const sinal = jaTem ? ', ' : ': ';
    jaTem = true;
    return sinal;
  }))).join('');
}

/** Tela ou lista vazia. `pet`: parado (ainda não começou), feliz (está em dia), pensativo (não achei). */
const nada = (pet, titulo, texto, ...acoes) =>
  h('div', { class: 'nada' }, h('img', { src: `pets/${pet}.svg`, alt: '' }), h('h2', {}, titulo), h('p', {}, texto), acoes.length ? h('div', { class: 'botoes' }, acoes) : null);

/** Valor redondo sem os centavos, onde ele é resumo e não cobrança. */
const semCentavos = (s) => s.replace(/,00(?!\d)/g, '');
const maiuscula = (s) => String(s || '').replace(/^./, (c) => c.toUpperCase());

/** Quem usa o app (`marca.local.json`), lido uma vez na abertura. Sem marca, o app funciona igual. */
let MARCA_DO_APP = { nome: '', primeiroNome: '', instagram: '', instagramUrl: '', recursos: {}, eu: 'Eu' };

async function chamar(canal, dados) {
  const r = await window.design[canal](dados);
  if (!r.ok) throw new Error(emFala(r.erro));
  return r.dados;
}

function aviso(texto, tipo = 'ok') {
  const el = h('div', { class: `aviso ${tipo === 'erro' ? 'erro' : ''}` }, tipo === 'erro' ? maiuscula(texto) : texto);
  document.getElementById('avisos').append(el);
  setTimeout(() => {
    el.classList.add('saindo');
    setTimeout(() => el.remove(), 400);
  }, tipo === 'erro' ? 8000 : 3800);
}

/**
 * Um aviso que oferece o próximo passo — "mandar agora pelo WhatsApp".
 */
function avisoComAcao(texto, rotulo, aoClicar, nomeIcone = 'chat') {
  const botao = h('button', { class: 'botao pequeno' }, icone(nomeIcone), rotulo);
  const el = h('div', { class: 'aviso com-acao' }, h('span', {}, texto), botao);
  botao.addEventListener('click', () => {
    aoClicar();
    el.classList.add('saindo');
    setTimeout(() => el.remove(), 400);
  });
  document.getElementById('avisos').append(el);
  setTimeout(() => {
    el.classList.add('saindo');
    setTimeout(() => el.remove(), 400);
  }, 12000);
}

/** Roda uma ação com o botão girando; erro vira aviso com a frase do núcleo. */
async function executar(botao, fn, sucesso) {
  if (botao) botao.classList.add('carregando');
  try {
    const r = await fn();
    const texto = typeof sucesso === 'function' ? sucesso(r) : sucesso;
    if (texto) aviso(texto);
    // Ação que deu certo e não devolve nada (publicar o site) ainda precisa ser distinguível de erro.
    return r === undefined ? true : r;
  } catch (erro) {
    aviso(erro.message, 'erro');
    return undefined;
  } finally {
    if (botao) botao.classList.remove('carregando');
  }
}

/**
 * Duas perguntas, nunca uma só: a primeira é a confirmação normal; a segunda aparece apenas
 * quando o núcleo recusou por haver dinheiro ou trabalho ligado àquilo, e repete o motivo antes
 * de insistir. É o que separa "apaguei sem querer" de "apaguei porque quis".
 */
function botaoApagar(rotulo, canal, dados, depois, { pergunta = null, pequeno = true, soIcone = false } = {}) {
  const botao = soIcone
    ? h('button', { class: 'icone apagar', title: `Apagar ${rotulo}`, 'aria-label': `Apagar ${rotulo}` }, icone('lixo'))
    : h('button', { class: `botao ${pequeno ? 'pequeno ' : ''}perigo` }, icone('lixo'), `Apagar ${rotulo}`);
  botao.addEventListener('click', async (e) => {
    e.stopPropagation();
    if (!await confirmarNaTela(pergunta || `Apagar ${rotulo.toLowerCase()}? Isso não volta.`, { sim: `Apagar ${rotulo}`, perigo: true })) return;
    botao.classList.add('carregando');
    try {
      await chamar(canal, dados);
    } catch (erro) {
      if (!/mesmo assim/i.test(erro.message) || !await confirmarNaTela(`${erro.message}\n\nApagar mesmo assim?`, { sim: 'Apagar mesmo assim', perigo: true })) {
        aviso(erro.message, 'erro');
        botao.classList.remove('carregando');
        return;
      }
      try {
        await chamar(canal, { ...dados, mesmoAssim: true });
      } catch (erro2) {
        aviso(erro2.message, 'erro');
        botao.classList.remove('carregando');
        return;
      }
    }
    botao.classList.remove('carregando');
    aviso('Apagado');
    if (typeof depois === 'function') await depois();
  });
  return botao;
}

const DDI = '+55 ';
const campoWhatsApp = (valor) => h('input', { type: 'tel', value: valor || DDI, placeholder: '+55 74 99999-9999' });
const soDigitos = (el) => el.value.replace(/\D/g, '');
function lerWhatsApp(el) {
  const texto = el.value.trim();
  let d = soDigitos(el);
  if (!d || d === '55') return '';
  while (d.length > 13 && d.startsWith('5555')) d = d.slice(2);
  if (!texto.startsWith('+') && (d.length === 10 || d.length === 11)) d = `55${d}`;
  if (!((d.length === 12 || d.length === 13) && d.startsWith('55'))) throw new Error(`WhatsApp incompleto: "${texto}". Escreva +55, o DDD e o número.`);
  return `+55 ${d.slice(2, 4)} ${d.slice(4, -4)}-${d.slice(-4)}`;
}

function botoesFollowup(f, ler = () => f.texto, tamanho = 'pequeno') {
  const copiar = h('button', { class: `botao ${tamanho} ${f.numero ? 'secundario' : ''}`, title: 'Copia a mensagem para colar no WhatsApp' }, icone('copiar'), 'Copiar mensagem');
  copiar.addEventListener('click', (e) => {
    e.stopPropagation();
    executar(copiar, () => chamar('copiar', { texto: ler() }), 'Mensagem copiada. É só colar na conversa.');
  });
  const zap = f.numero
    ? h('button', { class: `botao ${tamanho}`, title: 'Abre a conversa com a mensagem escrita' }, icone('chat'), 'Abrir no WhatsApp')
    : null;
  if (zap) {
    zap.addEventListener('click', (e) => {
      e.stopPropagation();
      chamar('abrirLink', { url: `https://wa.me/${f.numero}?text=${encodeURIComponent(ler())}` });
    });
  }
  return h('div', { class: 'botoes', style: { 'margin-top': '8px' } }, zap, copiar);
}

/**
 * A mensagem que cobra o restante. Quando o app não sabe quanto falta, ela só aparece depois que ele
 * escreve o valor: vai para o cliente, e um palpite aqui vira cobrança errada.
 */
function mensagemDoSaldo(numero, r) {
  const texto = h('textarea', { rows: 8, value: r.mensagem ? r.mensagem.texto : '', 'aria-label': 'Mensagem para o WhatsApp' });
  if (r.mensagem) return [texto, botoesFollowup(r.mensagem, () => texto.value)];
  const valor = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'R$' });
  const pronta = h('div', { hidden: true });
  let vez = 0;
  valor.addEventListener('input', async () => {
    const pedido = valor.value;
    const esta = ++vez;
    pronta.hidden = true; // a mensagem do número anterior não fica à mão enquanto ele digita
    let x = null;
    try { x = pedido.trim() ? await chamar('cobrarSaldo', { numero, valor: pedido }) : null; } catch { x = null; }
    if (esta !== vez) return; // chegou depois de ele mudar o número
    pronta.hidden = !x;
    if (!x) return;
    texto.value = x.mensagem.texto;
    pronta.replaceChildren(texto, botoesFollowup(x.mensagem, () => texto.value));
  });
  return [h('p', { class: 'dica' }, 'O app não sabe quanto falta nesta proposta. Escreva o valor para a mensagem aparecer.'), h('label', { class: 'campo' }, 'Quanto falta', valor), pronta];
}

function botaoPix(ids) {
  const b = h('button', { class: 'botao secundario', title: 'Mandar o Pix com o valor pelo WhatsApp' }, icone('dinheiro'), 'Pix');
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    void cobrarPix(ids);
  });
  return b;
}

async function cobrarPix(ids) {
  const s = await executar(null, () => chamar('pixSugestao', ids));
  if (!s) return;
  const valor = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'R$', value: s.valor ? String(s.valor).replace('.', ',') : '' });
  const referente = h('input', { type: 'text', placeholder: 'sinal de 50%' });
  const texto = h('div', { class: 'texto-pronto' });
  const codigo = h('code', { class: 'texto-pronto' });
  const dados = () => ({ ...ids, valor: valor.value, referente: referente.value });
  let atual = null;

  // Com WhatsApp: as duas mensagens em sequência, e o código só destrava depois da conversa.
  // Sem WhatsApp: copiar e mandar por onde der, nunca um link quebrado.
  const primeiro = h('button', { class: 'botao chamar', disabled: true }, icone(s.temContato ? 'chat' : 'copiar'), s.temContato ? '1. Enviar a mensagem' : 'Copiar a mensagem');
  const segundo = h('button', { class: 'botao secundario', disabled: true }, icone(s.temContato ? 'chat' : 'copiar'), s.temContato ? '2. Enviar o código' : 'Copiar o código');
  let mandou = false;
  const destravar = () => {
    primeiro.disabled = !atual;
    segundo.disabled = !atual || (s.temContato && !mandou);
  };
  const previa = async () => {
    const pedido = JSON.stringify(dados());
    const r = await chamar('pixPrevia', dados()).catch(() => null);
    // Digitar rápido devolve fora de ordem: só vale a resposta do que está escrito agora.
    if (pedido !== JSON.stringify(dados())) return;
    atual = r;
    texto.textContent = r ? r.texto : 'Digite o valor.';
    codigo.textContent = r ? r.codigo : 'Digite o valor.';
    destravar();
  };
  valor.addEventListener('input', previa);
  referente.addEventListener('input', previa);
  if (s.temContato) {
    primeiro.addEventListener('click', () =>
      executar(primeiro, () => chamar('pixEnviar', { ...dados(), parte: 'mensagem' }), 'Mensagem aberta no WhatsApp. Agora, o código.').then((r) => {
        if (!r) return;
        mandou = true;
        primeiro.classList.replace('chamar', 'secundario');
        segundo.classList.replace('secundario', 'chamar');
        destravar();
      }));
    segundo.addEventListener('click', () => executar(segundo, () => chamar('pixEnviar', { ...dados(), parte: 'codigo' }), 'Código aberto no WhatsApp'));
  } else {
    primeiro.addEventListener('click', () => executar(primeiro, () => chamar('copiar', { texto: atual.texto }), 'Mensagem copiada'));
    segundo.addEventListener('click', () => executar(segundo, () => chamar('copiar', { texto: atual.codigo }), 'Código copiado'));
  }

  abrirGaveta({
    titulo: 'Cobrar no Pix',
    subtitulo: [s.nome || 'cliente sem nome', s.pedido, s.temContato ? '' : 'sem WhatsApp no cadastro'].filter(Boolean).join(', '),
    miolo: [
      h('div', { class: 'linha-campos campos-da-tarefa' }, h('label', { class: 'campo' }, 'Valor', valor), h('label', { class: 'campo' }, 'Referente a (opcional)', referente)),
      grupo('Mensagem', texto),
      grupo('Pix copia e cola', codigo),
    ],
    pe: [primeiro, segundo],
  });
  void previa();
  valor.focus();
}

const real = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const hojeISO = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Bahia' });
/** O dia no fuso de casa. O que o site grava vem em UTC, com `Z`: depois das 21h, cortar o texto daria o dia seguinte. */
const oDia = (d) => (/T.*Z$/.test(d) ? new Date(d).toLocaleDateString('sv-SE', { timeZone: 'America/Bahia' }) : String(d));
const dataCurta = (iso) => { const d = iso ? oDia(iso) : ''; return d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : ''; };
const mesCurto = (m) => `${MESES[Number(m.slice(5, 7)) - 1].slice(0, 3)}/${m.slice(2, 4)}`;
/** Prazo como se fala: "há 3 dias", "hoje", "amanhã", "21 ago". */
function prazoFalado(d, hoje) {
  if (!d) return 'sem prazo';
  const n = Math.round((Date.parse(`${d}T12:00Z`) - Date.parse(`${hoje}T12:00Z`)) / 86400000);
  if (n < 0) return `há ${-n} ${n === -1 ? 'dia' : 'dias'}`;
  return n === 0 ? 'hoje' : n === 1 ? 'amanhã' : diaEMes(d);
}
const diaEMes = (iso) => { const d = iso ? oDia(iso) : ''; return d ? `${Number(d.slice(8, 10))} ${MESES[Number(d.slice(5, 7)) - 1].slice(0, 3)}` : ''; };
const quando = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Bahia', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');
const dinheiroDuplo = (v) => [v.unico ? real(v.unico) : '', v.mensal ? `${real(v.mensal)}/mês` : ''].filter(Boolean).join(' + ') || real(0);
const faixaTexto = (p) => {
  if (p.faixa.de === null) return 'a consultar';
  const mes = p.opcoes.every((o) => o.recorrencia === 'mensal') ? '/mês' : '';
  return p.faixa.de === p.faixa.ate ? real(p.faixa.de) + mes : `${real(p.faixa.de)} a ${real(p.faixa.ate)}${mes}`;
};
/** O que o CLIENTE vê numa opção: "a consultar" quando o valor sai depois do escopo. */
const valorDaOpcao = (o) => (o.valor === null ? 'a consultar' : real(o.valor) + (o.recorrencia === 'mensal' ? '/mês' : ''));

/** Um número no elemento, já no formato dele. */

let enderecoLocal = null;

// ── gaveta ───────────────────────────────────────────────────────────────────

let aoFecharGaveta = null;
/** A ficha de cima pode ter mudado o que a de baixo mostra: `aoVoltar` deixa a de baixo se atualizar. */
let aoVoltarGaveta = null;
/** Quem abriu a ficha: é para lá que o teclado volta quando ela fecha. */
let quemAbriuFicha = null;
/** As fichas que ficaram por baixo, da primeira à última: `{ ficha, classe, partes, rolagem, aoVoltar }`. */
let fichasPorBaixo = [];

function fecharGaveta() {
  const aviso = aoFecharGaveta;
  aoFecharGaveta = null;
  aoVoltarGaveta = null;
  fichasPorBaixo = [];
  if (aviso) aviso();
  const g = document.getElementById('gaveta');
  g.hidden = true;
  g.replaceChildren();
  document.getElementById('fundo-gaveta').hidden = true;
  pararFundo(false);
}

/** Com a ficha aberta, o teclado e o leitor de tela ficam nela: o que está atrás para de responder. */
function pararFundo(parado) {
  for (const el of document.querySelectorAll('.lateral, #conteudo')) el.inert = parado;
  if (parado) return;
  const volta = quemAbriuFicha;
  quemAbriuFicha = null;
  if (volta && volta.isConnected) return volta.focus({ preventScroll: true });
  // A tela de trás se redesenhou: vale o botão novo de mesmo nome e, sem ele, o começo da tela.
  if (volta) devolverFoco(conteudo, volta.dataset.foco);
  if (document.activeElement === document.body) conteudo.focus({ preventScroll: true });
}

/** Volta à ficha de baixo do jeito que ela estava; sem nenhuma, fecha. */
function voltarGaveta() {
  const antes = fichasPorBaixo.pop();
  if (!antes) return fecharGaveta();
  const aviso = aoFecharGaveta;
  aoFecharGaveta = null;
  if (aviso) aviso();
  const g = document.getElementById('gaveta');
  g.className = `${antes.classe} quieta`;
  g.dataset.ficha = antes.ficha;
  g.replaceChildren(...antes.partes);
  const miolo = g.querySelector('.miolo');
  if (miolo) miolo.scrollTop = antes.rolagem;
  if (!g.contains(document.activeElement)) g.focus({ preventScroll: true });
  aoVoltarGaveta = antes.aoVoltar;
  if (aoVoltarGaveta) aoVoltarGaveta();
}

/**
 * Uma pergunta curta, na gaveta. Com uma ficha por baixo, responder volta para ela quando
 * `voltar` pede; `escolha.falta` é o aviso de quem confirma sem marcar nada.
 */
function perguntar({ titulo, rotulo, valor = '', dica = '', multilinha = false, confirmar = 'Confirmar', permitirVazio = false, escolha = null, chave = null, voltar = false }) {
  return new Promise((resolve) => {
    const campo = multilinha
      ? h('textarea', { rows: multilinha === true ? 4 : multilinha, placeholder: dica }, valor)
      : h('input', { type: 'text', value: valor, placeholder: dica });
    const marcadas = new Set([].concat(escolha && escolha.valor ? escolha.valor : []));
    const caixas = escolha
      ? escolha.opcoes.map(([v, rot]) => {
          const caixa = h('input', { type: 'checkbox', checked: marcadas.has(v) });
          caixa.addEventListener('change', () => (caixa.checked ? marcadas.add(v) : marcadas.delete(v)));
          return h('label', { class: 'escolha' }, caixa, h('div', { class: 'texto' }, h('strong', {}, rot)));
        })
      : null;

    const rascunho = chave ? ligarRascunho(chave, { campo }) : null;

    let respondido = false;
    const responder = (texto) => {
      if (respondido) return;
      respondido = true;
      if (voltar) voltarGaveta();
      else fecharGaveta();
      resolve(texto);
    };
    // Fechar a gaveta também passa por aqui, inclusive depois de responder: sem a guarda, o nulo chegava antes do texto.
    const desistir = () => {
      if (respondido) return;
      respondido = true;
      resolve(null);
    };

    const ok = h('button', { class: 'botao chamar' }, icone('check'), confirmar);
    ok.addEventListener('click', () => {
      const texto = campo.value.trim();
      if (!texto && !permitirVazio) return campo.focus();
      if (escolha && escolha.falta && !marcadas.size) return aviso(escolha.falta, 'erro');
      responder(escolha ? { texto, escolhas: [...marcadas] } : texto);
    });
    const cancelar = h('button', { class: 'botao secundario' }, 'Cancelar');
    cancelar.addEventListener('click', voltarGaveta);

    campo.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (!multilinha || e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        ok.click();
      }
    });

    abrirGaveta({
      rotulo: null,
      titulo,
      miolo: [
        h('div', { class: 'formulario' },
          caixas ? h('div', { class: 'campo' }, escolha.rotulo, h('div', { class: 'opcoes-empilhadas' }, caixas)) : null,
          h('label', { class: 'campo' }, rotulo, campo),
          rascunho ? avisoDeRascunho(rascunho) : null),
      ],
      pe: [cancelar, ok],
      aoFechar: desistir,
    });
    setTimeout(() => campo.focus(), 60);
  });
}

/**
 * Devolve `true` ou `false`.
 */
function confirmarNaTela(texto, { sim = 'Confirmar', nao = 'Cancelar', perigo = false } = {}) {
  return new Promise((resolve) => {
    const antes = document.activeElement;
    const ok = h('button', { class: `botao ${perigo ? 'perigo' : 'chamar'}` }, icone(perigo ? 'lixo' : 'check'), sim);
    const cancelar = h('button', { class: 'botao secundario' }, nao);
    const caixa = h('div', { class: 'confirmar-caixa', role: 'alertdialog', 'aria-modal': 'true' },
      h('p', {}, texto),
      h('div', { class: 'botoes' }, cancelar, ok));
    const fundo = h('div', { class: 'confirmar-fundo' }, caixa);

    const responder = (valor) => {
      document.removeEventListener('keydown', teclas, true);
      fundo.remove();
      if (antes && typeof antes.focus === 'function' && document.contains(antes)) antes.focus();
      resolve(valor);
    };
    // Na captura e parando ali: o Esc não pode chegar à gaveta de baixo e fechá-la junto.
    function teclas(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        responder(false);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        responder(document.activeElement !== cancelar);
      }
    }
    ok.addEventListener('click', () => responder(true));
    cancelar.addEventListener('click', () => responder(false));
    fundo.addEventListener('click', (e) => e.target === fundo && responder(false));
    document.addEventListener('keydown', teclas, true);
    document.body.append(fundo);
    setTimeout(() => ok.focus(), 30);
  });
}

/**
 * "Quando a pessoa está escrevendo as informações pro card, se sair perde tudo." Acontecia
 * porque a gaveta fecha com Esc, com clique fora e ao trocar de tela — e o que estava no campo
 * só existia no campo. Agora cada tecla guarda um rascunho local, e reabrir a mesma ficha
 * devolve o texto.
 *
 * Duas regras que evitam o rascunho atrapalhar:
 */
const RASCUNHOS = new Map();
const CHAVE_RASCUNHO = 'rascunho:';

const guardaLocal = {
  ler(chave) {
    try {
      const cru = localStorage.getItem(CHAVE_RASCUNHO + chave);
      if (cru) return JSON.parse(cru);
    } catch {
      /* janela sem localStorage: fica só o que está em memória */
    }
    return RASCUNHOS.get(chave) || null;
  },
  gravar(chave, valor) {
    RASCUNHOS.set(chave, valor);
    try {
      localStorage.setItem(CHAVE_RASCUNHO + chave, JSON.stringify(valor));
    } catch {
      /* idem */
    }
  },
  apagar(chave) {
    RASCUNHOS.delete(chave);
    try {
      localStorage.removeItem(CHAVE_RASCUNHO + chave);
    } catch {
      /* idem */
    }
  },
};

/**
 * Liga o rascunho a um conjunto de campos.
 *
 * Cada campo é um elemento (input, textarea, select) ou `{ el, ler, aplicar }` para o que não
 * cabe em `.value` — as caixas de formato, por exemplo.
 */
function ligarRascunho(chave, campos, { volateis = [], mudamPorFora = [] } = {}) {
  const nomes = Object.keys(campos);
  const partes = (n) => (campos[n] && campos[n].el ? campos[n] : { el: campos[n] });
  const ler = () => Object.fromEntries(nomes.map((n) => [n, partes(n).ler ? partes(n).ler() : partes(n).el.value]));
  const aplicar = (dados) => {
    for (const n of nomes) {
      if (!(n in dados)) continue;
      const c = partes(n);
      if (c.aplicar) c.aplicar(dados[n]);
      else c.el.value = dados[n];
    }
  };
  // Campo volátil (o prazo que nasce com a data de hoje) não entra na comparação: senão o
  // rascunho morria à meia-noite, quando o "original" mudava sozinho.
  const semVolateis = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => !volateis.includes(k)));
  const igual = (a, b) => JSON.stringify(semVolateis(a)) === JSON.stringify(semVolateis(b));
  // Campo que outra ação da mesma ficha muda (o custo, ao trocar quem faz) não invalida o que foi escrito nos outros.
  const semOsDeFora = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => !mudamPorFora.includes(k)));
  const original = ler();

  const salvo = guardaLocal.ler(chave);
  const DIAS = 7 * 24 * 60 * 60 * 1000;
  let recuperado = false;
  if (salvo && salvo.em && Date.now() - salvo.em > DIAS) {
    // Rascunho de semana passada não é rascunho: é lembrança de outra conversa.
    guardaLocal.apagar(chave);
  } else if (salvo && salvo.original && igual(semOsDeFora(salvo.original), semOsDeFora(original)) && !igual(salvo.dados, salvo.original)) {
    // Só o que a pessoa mexeu: o resto pode ter mudado na base desde então.
    aplicar(Object.fromEntries(Object.entries(salvo.dados).filter(([n, v]) => JSON.stringify(v) !== JSON.stringify(salvo.original[n]))));
    recuperado = true;
  } else if (salvo) {
    guardaLocal.apagar(chave);
  }

  let espera = null;
  let encerrado = false;
  const gravarJa = () => {
    clearTimeout(espera);
    if (encerrado) return;
    const dados = ler();
    if (igual(dados, original)) guardaLocal.apagar(chave);
    else guardaLocal.gravar(chave, { em: Date.now(), original, dados });
  };
  const guardar = () => {
    if (encerrado) return;
    clearTimeout(espera);
    espera = setTimeout(gravarJa, 300);
  };
  for (const n of nomes) {
    const el = partes(n).el;
    el.addEventListener('input', guardar);
    el.addEventListener('change', guardar);
  }

  return {
    recuperado,
    /** Grava já: quem vai redesenhar a ficha não pode esperar a pausa da digitação. */
    agora: gravarJa,
    limpar() {
      encerrado = true;
      clearTimeout(espera);
      guardaLocal.apagar(chave);
    },
  };
}

/** Apaga um rascunho de fora — quem consome o texto do `perguntar` chama isto ao dar certo. */
const limparRascunho = (chave) => guardaLocal.apagar(chave);

const avisoDeRascunho = (r) =>
  r.recuperado
    ? h('p', { class: 'dica', style: { color: 'var(--verde-texto)' } }, 'Recuperei o que você estava escrevendo da última vez. Salve para guardar de verdade.')
    : null;

/**
 * Uma ficha por cima da outra guarda a de baixo e ganha o Voltar. Não guarda a que esperava uma
 * resposta (`aoFechar`): ela já foi respondida como "fechada". Abrir de novo uma ficha que está na
 * pilha volta até ela, com o conteúdo novo. `chave` identifica a ficha cujo título a pessoa edita:
 * sem ela, a ficha com o título novo empilharia sobre a antiga.
 */
function abrirGaveta({ rotulo, titulo, subtitulo, miolo, pe, larga = false, aoFechar = null, aoVoltar = null, chave = null }) {
  const g = document.getElementById('gaveta');
  if (g.hidden) quemAbriuFicha = document.activeElement;
  const ficha = chave || `${rotulo || ''}|${titulo}`;
  const anterior = aoFecharGaveta;
  aoFecharGaveta = null;
  const naPilha = fichasPorBaixo.findIndex((x) => x.ficha === ficha);
  const mesma = !g.hidden && g.dataset.ficha === ficha;
  if (naPilha >= 0) fichasPorBaixo.length = naPilha;
  else if (!g.hidden && !anterior && !mesma) {
    const antes = g.querySelector('.miolo');
    fichasPorBaixo.push({ ficha: g.dataset.ficha, classe: g.className, partes: [...g.childNodes], rolagem: antes ? antes.scrollTop : 0, aoVoltar: aoVoltarGaveta });
  }
  if (anterior) anterior();
  const rodape = [].concat(pe ?? []).filter(Boolean);
  g.className = `gaveta ${larga ? 'larga' : ''} ${mesma || naPilha >= 0 ? 'quieta' : ''}`;
  g.dataset.ficha = ficha;
  g.setAttribute('aria-label', titulo);
  g.replaceChildren(
    ...[
      h('header', { class: 'topo-gaveta' },
        h('div', { class: 'texto' }, rotulo && h('small', {}, rotulo), h('h2', {}, titulo), subtitulo && h('p', {}, subtitulo)),
        fichasPorBaixo.length ? h('button', { class: 'icone', title: 'Voltar', 'aria-label': 'Voltar', onclick: voltarGaveta }, icone('voltar')) : null,
        h('button', { class: 'icone fechar', title: 'Fechar', 'aria-label': 'Fechar', onclick: fecharGaveta }, icone('fechar'))),
      h('div', { class: 'miolo' }, miolo),
      rodape.length ? h('footer', { class: 'pe' }, rodape) : null,
    ].filter(Boolean),
  );
  g.hidden = false;
  document.getElementById('fundo-gaveta').hidden = false;
  aoFecharGaveta = aoFechar;
  aoVoltarGaveta = aoVoltar;
  pararFundo(true);
  if (!g.contains(document.activeElement)) g.focus({ preventScroll: true });
  return g;
}

document.getElementById('fundo-gaveta').addEventListener('click', fecharGaveta);
new ResizeObserver(([x]) => document.body.style.setProperty('--avisos', `${Math.ceil(x.contentRect.height)}px`)).observe(document.getElementById('avisos'));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !document.getElementById('gaveta').hidden) voltarGaveta();
});

const fichaAberta = (chave) => {
  const g = document.getElementById('gaveta');
  return !g.hidden && g.dataset.ficha === chave;
};

/**
 * Chame antes de redesenhar a ficha que está aberta e use o que volta depois: devolve a rolagem, as
 * partes abertas, o foco (`data-foco`) e o que estava escrito nos campos `data-solto`, que nenhum rascunho guarda.
 */
function guardarFicha(chave) {
  if (!fichaAberta(chave)) return () => {};
  const g = document.getElementById('gaveta');
  const dentro = g.contains(document.activeElement);
  const abertas = new Set([...g.querySelectorAll('details[open]')].map((x) => x.dataset.secao));
  const rolagem = g.querySelector('.miolo').scrollTop;
  const foco = dentro ? document.activeElement.dataset.foco : null;
  const escritos = [...g.querySelectorAll('[data-solto]')].filter((x) => x.value).map((x) => [x.dataset.solto, x.value]);
  return () => {
    for (const x of g.querySelectorAll('details')) if (abertas.has(x.dataset.secao)) x.open = true;
    for (const [nome, valor] of escritos) {
      const campo = [...g.querySelectorAll('[data-solto]')].find((x) => x.dataset.solto === nome);
      if (campo) campo.value = valor;
    }
    g.querySelector('.miolo').scrollTop = rolagem;
    if (!dentro) return;
    const novo = foco ? [...g.querySelectorAll('[data-foco]')].find((x) => x.dataset.foco === foco) : null;
    (novo || g.querySelector('.fechar')).focus({ preventScroll: true });
  };
}

// ── busca ⌘K ─────────────────────────────────────────────────────────────────

/**
 * Aqui a lista nasce do que EXISTE na hora — as telas do menu, os botões à vista na tela e na
 * ficha aberta, os projetos e os clientes —, e não de uma lista escrita à mão: botão novo entra
 * sozinho, e nenhum comando aponta para uma coisa que não está ali.
 */
const semAcento = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Cada palavra da busca precisa aparecer no nome ou no grupo — sem acento, sem caixa. */
function filtrarComandos(lista, busca) {
  const palavras = semAcento(busca).trim().split(/\s+/).filter(Boolean);
  if (!palavras.length) return lista;
  return lista.filter((x) => {
    const onde = semAcento(`${x.nome} ${x.grupo}`);
    return palavras.every((p) => onde.includes(p));
  });
}

/** O `aria-label` vem antes: numa lista, só ele diz de quem é cada "Recebi" ou "Abrir". */
const nomeDoBotao = (b) => b.getAttribute('aria-label') || (b.textContent || '').replace(/\s+/g, ' ').trim() || b.getAttribute('title') || '';

async function comandosAgora() {
  const lista = [];
  const vistos = new Set();
  const por = (grupo, nome, fazer) => {
    const chave = `${grupo}|${nome}`;
    if (!nome || vistos.has(chave)) return;
    vistos.add(chave);
    lista.push({ grupo, nome, fazer });
  };
  // Os botões primeiro: é o "não achei o botão". A ficha aberta vem antes da tela de baixo.
  const gaveta = document.getElementById('gaveta');
  if (gaveta && !gaveta.hidden) {
    for (const b of document.querySelectorAll('#gaveta button')) if (!b.disabled && b.offsetParent !== null) por('Na ficha aberta', nomeDoBotao(b), () => b.click());
  }
  for (const b of document.querySelectorAll('#conteudo button')) if (!b.disabled && b.offsetParent !== null) por('Nesta tela', nomeDoBotao(b), () => b.click());
  for (const b of document.querySelectorAll('.lateral button[data-tela]')) por('Ir para', b.title, () => irPara(b.dataset.tela));
  for (const [tela, nome] of OPERACAO.slice(1)) por('Ir para', nome, () => irPara(tela));
  for (const b of document.querySelectorAll('.lateral button[data-link]')) por('Ir para', b.title, () => b.click());
  const [pj, cl, pp] = await Promise.all([chamar('projetos', { status: null }).catch(() => null), chamar('clientes', {}).catch(() => null), chamar('propostas').catch(() => null)]);
  for (const p of (pj && pj.lista) || []) por('Projeto', p.nome, () => irPara('projetos').then(() => abrirProjeto(p.id)));
  for (const c of (cl && cl.lista) || []) por('Cliente', c.empresa ? `${c.nome} · ${c.empresa}` : c.nome, () => irPara('clientes').then(() => abrirCliente(c.id)));
  for (const p of Array.isArray(pp) ? pp : []) por('Proposta', `${p.numero}, ${[p.cliente.nome, p.cliente.empresa].filter(Boolean).join(' · ')}`, () => irPara('propostas').then(() => abrirProposta(p.numero)));
  return lista;
}

let buscaAberta = null;

async function abrirBusca() {
  if (buscaAberta) return buscaAberta.campo.focus();
  const antes = document.activeElement;
  const campo = h('input', { type: 'text', placeholder: 'Buscar projeto, cliente, proposta, tela ou botão', 'aria-label': 'Buscar em tudo' });
  const lista = h('div', { class: 'busca-lista', role: 'listbox' });
  const fundo = h('div', { class: 'busca-fundo' }, h('div', { class: 'busca-caixa', role: 'dialog', 'aria-modal': 'true' }, campo, lista));
  let todos = [];
  let vistos = [];
  let sel = 0;

  const fechar = () => {
    document.removeEventListener('keydown', teclas, true);
    fundo.remove();
    buscaAberta = null;
    if (antes && typeof antes.focus === 'function' && document.contains(antes)) antes.focus();
  };
  const fazer = (x) => {
    fechar();
    try {
      const r = x.fazer();
      if (r && typeof r.catch === 'function') r.catch((erro) => aviso(erro.message, 'erro'));
    } catch (erro) {
      aviso(erro.message, 'erro');
    }
  };
  const desenhar = () => {
    vistos = filtrarComandos(todos, campo.value).slice(0, 40);
    if (sel >= vistos.length) sel = 0;
    lista.replaceChildren(...(vistos.length
      ? vistos.map((x, i) => {
          const b = h('button', { class: `busca-item${i === sel ? ' sel' : ''}`, type: 'button' }, h('span', {}, x.nome), h('small', {}, x.grupo));
          b.addEventListener('click', () => fazer(x));
          return b;
        })
      : [h('p', { class: 'dica', style: { margin: '10px 12px' } }, todos.length ? 'Nada com esse nome.' : 'Procurando…')]));
    const atual = lista.querySelector('.sel');
    if (atual) atual.scrollIntoView({ block: 'nearest' });
  };
  // Na captura e parando ali: o Esc não chega à gaveta de baixo, e as setas não rolam a tela.
  function teclas(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(vistos.length - 1, sel + 1); desenhar(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); desenhar(); }
    else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (vistos[sel]) fazer(vistos[sel]); }
  }
  campo.addEventListener('input', () => { sel = 0; desenhar(); });
  fundo.addEventListener('click', (e) => e.target === fundo && fechar());
  document.addEventListener('keydown', teclas, true);
  // A lista é lida ANTES de a caixa entrar na tela: senão os botões da própria busca entrariam nela.
  const carregando = comandosAgora();
  document.body.append(fundo);
  buscaAberta = { campo };
  desenhar();
  campo.focus();
  todos = await carregando.catch(() => []);
  if (buscaAberta) desenhar();
}

document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && !e.shiftKey && !e.altKey) {
    e.preventDefault();
    void abrirBusca();
  }
});

// ── navegação ────────────────────────────────────────────────────────────────

const conteudo = document.getElementById('conteudo');
let telaAtual = 'inicio';

/** As áreas da Operação: cada uma é uma tela, e a fileira de abas liga todas. */
const OPERACAO = [['operacao', 'Resumo'], ['mensais', 'Mensais'], ['portfolio', 'Portfólio'], ['apresentacoes', 'Apresentações'], ['briefing', 'Briefings'], ['documentos', 'Documentos'], ['servicos', 'Serviços']];

function marcarNoMenu(nome) {
  const item = OPERACAO.some(([t]) => t === nome) ? 'operacao' : nome;
  for (const b of document.querySelectorAll('.lateral button[data-tela]')) {
    b.classList.toggle('ativo', b.dataset.tela === item);
    if (b.dataset.tela === item) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
}

/** Os números do menu: o que pede você hoje e quantos projetos estão abertos. */
async function contarNoMenu() {
  const d = await chamar('inicio').catch(() => null);
  if (!d) return;
  const contas = { hoje: d.pendencias.length, projetos: d.painel.projetos.ativos };
  for (const b of document.querySelectorAll('.lateral [data-conta]')) b.textContent = contas[b.dataset.conta] || '';
}

async function montarTela(nome, extra) {
  const tela = await TELAS[nome](extra);
  const topo = OPERACAO.some(([t]) => t === nome) && tela.querySelector('.cabeca');
  if (topo) {
    topo.after(h('div', { class: 'abas-tela' }, OPERACAO.map(([t, rotulo]) => h('button', { 'aria-current': t === nome ? 'page' : null, dados: { foco: `area-${t}` }, onclick: () => irPara(t) }, rotulo))));
  }
  return tela;
}

async function irPara(nome, extra, { ficarOnde = false, doMenu = false } = {}) {
  // O menu leva à lista de projetos; o projeto aberto só volta por quem o pediu.
  if (doMenu) filtroProjetos.aberto = null;
  telaAtual = nome;
  marcarNoMenu(nome);
  const rolagem = ficarOnde ? conteudo.scrollTop : 0;
  const foco = focoEm(conteudo);
  if (!ficarOnde) conteudo.replaceChildren(h('div', { class: 'carregando-tela' }));
  try {
    const tela = await montarTela(nome, extra);
    if (telaAtual !== nome) return;
    // Quem mudou de lugar enquanto a tela carregava fica onde está.
    const solto = document.activeElement === document.body || conteudo.contains(document.activeElement);
    conteudo.replaceChildren(tela);
    conteudo.scrollTop = rolagem;
    if (solto) devolverFoco(conteudo, foco);
  } catch (erro) {
    conteudo.replaceChildren(h('div', { class: 'tela' }, cabeca('Não consegui abrir esta tela'), nada('pensativo', 'Alguma coisa deu errado', erro.message)));
  }
  void contarNoMenu();
}

/** A mesma tela com os dados novos, sem piscar nem voltar para o alto. */
const recarregar = () => irPara(telaAtual, undefined, { ficarOnde: true });

function cabeca(titulo, subtitulo, acoes, antes = null) {
  return h('header', { class: 'cabeca' }, antes, h('div', { class: 'titulo' }, h('h1', {}, titulo), subtitulo && h('p', {}, subtitulo)), acoes && h('div', { class: 'acoes-cabeca' }, acoes));
}

function faixaSitePendente() {
  const botao = h('button', { class: 'botao escuro pequeno' }, icone('subir'), 'Publicar site');
  botao.addEventListener('click', () => executar(botao, () => chamar('publicarSite'), 'Site publicado: as imagens novas já aparecem no link do cliente').then((r) => r !== undefined && recarregar()));
  return h('div', { class: 'faixa-aviso' }, h('span', {}, h('strong', {}, 'Imagem nova no portfólio. '), 'Ela só aparece no link do cliente depois de publicar o site.'), botao);
}

// ── HOJE ─────────────────────────────────────────────────────────────────────

const ROTULO_TOQUE = { 'proposta-d1': 'Dia seguinte', 'proposta-d3': '2º toque', 'proposta-d7': '1 semana', 'proposta-d14': '2 semanas', 'proposta-d30': 'Último toque', depoimento: 'Depoimento e indicação', oportunidade: 'Como está indo', reativar: 'Reativar' };

function botoesToque(toqueId, depois, tamanho = 'pequeno') {
  const feito = h('button', { class: `botao ${tamanho} secundario`, title: 'Já falei com essa pessoa' }, icone('check'), 'Feito');
  feito.addEventListener('click', (e) => {
    e.stopPropagation();
    executar(feito, () => chamar('toqueFeito', { id: toqueId }), 'Contato marcado como feito').then((r) => r !== undefined && depois());
  });
  const adiar = h('button', { class: `botao ${tamanho} secundario`, title: 'Empurra três dias' }, icone('relogio'), 'Adiar');
  adiar.addEventListener('click', (e) => {
    e.stopPropagation();
    executar(adiar, () => chamar('toqueAdiar', { id: toqueId, dias: 3 }), (q) => `Adiado para ${dataCurta(q)}`).then((r) => r !== undefined && depois());
  });
  return [feito, adiar];
}

/** Qual conversa está aberta em "Agora"; sem escolha, a primeira. */
let conversaDeHoje = null;
/** Quantas conversas aparecem embaixo da aberta antes do "Mostrar mais". */
const CONVERSAS_A_VISTA = 2;
const chaveDaConversa = (x) => `${x.tipo}|${x.toqueId || ''}|${x.numero || ''}`;
const tituloDaConversa = (x) => (x.tipo === 'aceite' ? `Confirmar o fechamento: ${x.cliente}` : x.tipo === 'mensalidade' ? `Cobrar ${x.cliente}` : `Falar com ${x.cliente}`);

function situacaoDaTarefa(t, rotulos) {
  if (t.atrasada) return situacao('atrasada', t.etapa === 'com-cliente' ? 'Não respondeu' : 'Atrasada');
  return situacao({ 'com-cliente': 'cliente', pronto: 'pronta', 'a-fazer': 'fila' }[t.etapa] || '', rotulos[t.etapa]);
}

/** Uma tarefa em linha: concluir, abrir, situação e prazo. `sub` troca o que vai embaixo do nome. */
function linhaDaTarefa(t, { hoje, rotulos, sub = null }) {
  const abrir_ = () => abrirDemanda(t.projetoId, t.id);
  const concluir = h('button', { class: 'concluir', title: 'Concluir', 'aria-label': `Concluir ${t.titulo}` }, h('i', {}, icone('check')));
  concluir.addEventListener('click', () => executar(concluir, () => chamar('projetoMover', { id: t.projetoId, demandaId: t.id, etapa: 'pronto' })).then((r) => {
    if (!r) return;
    avisoComAcao(`Concluída: ${t.titulo}`, 'Abrir a tarefa', abrir_, 'abrir');
    recarregar();
  }));
  const pronta = t.etapa === 'pronto';
  return h('li', { class: `linha tarefa ${pronta ? 'feita' : ''}` },
    pronta ? h('span', { class: 'concluir' }, h('i', {}, icone('check'))) : concluir,
    h('div', {}, nomeLink(t.titulo, abrir_),
      h('small', {}, (sub || [t.cliente, t.projeto, t.designerId ? t.quemFaz : '', t.prioridade !== 'normal' ? `prioridade ${t.prioridade}` : '']).filter(Boolean).join(' · '))),
    situacaoDaTarefa(t, rotulos),
    h('span', { class: `prazo ${t.atrasada ? 'perigo-texto' : ''}` }, pronta && t.prazo ? diaEMes(t.prazo) : prazoFalado(t.prazo, hoje)),
    h('button', { class: 'botao pequeno secundario', onclick: abrir_ }, 'Abrir'));
}

function blocoAgora(x) {
  const verProposta = x.numero ? h('button', { class: 'botao secundario', onclick: () => abrirProposta(x.numero) }, 'Ver a proposta') : null;
  const confirmar = x.tipo === 'aceite' ? h('button', { class: 'botao' }, icone('check'), 'Confirmar') : null;
  if (confirmar) confirmar.addEventListener('click', () => executar(confirmar, () => chamar('confirmar', { numero: x.numero, fechouPorFora: false }), 'Proposta aprovada').then((r) => r !== undefined && recarregar()));
  // No aceite a ação é confirmar; a mensagem dele fica na ficha da proposta.
  const mensagem = x.followup && !confirmar ? x.followup : null;
  return h('div', { class: 'agora' },
    h('h3', { tabindex: '-1' }, tituloDaConversa(x)),
    h('p', { class: 'sub', style: { margin: 0 } }, `${maiuscula(emFala(x.texto))}${/[.?!]$/.test(x.texto) ? '' : '.'}`),
    mensagem ? h('blockquote', {}, mensagem.texto) : null,
    h('div', { class: 'botoes' }, confirmar, mensagem ? [...botoesFollowup(mensagem, undefined, '').children] : null, x.toqueId ? botoesToque(x.toqueId, recarregar, '') : null, verProposta));
}

function ladoDeHoje(d, pj, todas) {
  const entregas = pj.lista.filter((p) => p.prazo && p.prazo >= d.hoje).sort((a, b) => a.prazo.localeCompare(b.prazo)).slice(0, 5);
  const mesa = todas.filter((p) => p.estado === 'aberta').sort((a, b) => b.aceites.length - a.aceites.length || a.validaAte.localeCompare(b.validaAte));
  const n = d.numeros;
  const comDesfecho = n.aprovadas + n.recusadas + n.vencidas;
  const pr = d.prospeccao;
  return h('aside', { class: 'lado' },
    entregas.length ? grupo('Próximas entregas', emLinhas(entregas.map((p) => [
      h('span', { class: 'data' }, diaEMes(p.prazo)),
      h('div', { class: 'estica' }, nomeLink(p.cliente.split(' · ').pop(), () => abrirProjeto(p.id))),
      h('span', { class: 'fim', title: 'tarefas prontas' }, `${p.andamento.prontas}/${p.andamento.total}`)]))) : null,
    mesa.length ? grupo('Propostas na mesa', emLinhas(mesa.slice(0, 3).map((p) => [
      h('div', { class: 'estica' }, nomeLink(p.cliente.empresa || p.cliente.nome, () => abrirProposta(p.numero)), h('small', {}, p.aceites.length ? 'aceitou' : p.prazoTexto)),
      h('strong', { class: 'fim' }, semCentavos(faixaTexto(p)))])), { fim: semCentavos(dinheiroDuplo(n.naMesa)) }) : null,
    d.recentes.some((x) => x.total) ? grupo('Continue de onde parou', emLinhas(d.recentes.filter((x) => x.total).slice(0, 2).map((x) => [
      h('div', { class: 'estica' }, nomeLink(x.nome, () => abrirProjeto(x.id)), h('small', {}, x.cliente)),
      h('span', { class: 'fim', title: 'tarefas prontas' }, `${x.prontas}/${x.total}`)]))) : null,
    grupo('Vendas até aqui', emLinhas([
      [h('span', { class: 'estica' }, 'Fechado'), h('strong', { class: 'fim' }, semCentavos(dinheiroDuplo(n.fechado)))],
      comDesfecho ? [h('span', { class: 'estica' }, 'Aprovadas'), h('strong', { class: 'fim' }, `${n.aprovadas} de ${comDesfecho}`)] : null,
    ].filter(Boolean))),
    grupo('Contatos', emLinhas([
      [h('span', { class: 'estica' }, 'Hoje'), h('strong', { class: 'fim' }, pr.metaHoje ? `${pr.hoje} de ${pr.metaHoje}` : String(pr.hoje))],
      [h('span', { class: 'estica' }, 'Na semana'), h('strong', { class: 'fim' }, `${pr.semana} de ${pr.metaSemana}`)],
    ]), { fim: h('button', { class: 'link-suave', onclick: () => irPara('clientes') }, 'Registrar') }));
}

async function telaInicio() {
  const [d, pj, todas] = await Promise.all([chamar('inicio'), chamar('projetos'), chamar('propostas')]);
  const conversas = d.pendencias.filter((x) => x.tipo !== 'demanda');
  // A régua do que é "para hoje" é a do núcleo; aqui só se busca a tarefa inteira.
  const deHoje = new Set(d.pendencias.filter((x) => x.tipo === 'demanda').map((x) => `${x.projetoId}/${x.demandaId}`));
  const tarefas = pj.todasDemandas.filter((t) => deHoje.has(`${t.projetoId}/${t.id}`));
  const semana = new Date(`${d.hoje}T12:00Z`).toLocaleDateString('pt-BR', { weekday: 'long', timeZone: 'UTC' }).replace('-feira', '');

  const busca = h('input', { type: 'search', placeholder: 'Buscar', 'aria-label': 'Buscar nesta tela' });
  const miolo = h('div', {});
  let todasAsConversas = false;
  const casa = (...partes) => {
    const onde = semAcento(partes.join(' '));
    return semAcento(busca.value).trim().split(/\s+/).every((p) => onde.includes(p));
  };
  const desenhar = () => {
    const falar = conversas.filter((x) => casa(tituloDaConversa(x), x.texto, x.numero));
    const vistas = tarefas.filter((t) => casa(t.titulo, t.cliente, t.projeto));
    const aberta = falar.find((x) => chaveDaConversa(x) === conversaDeHoje) || falar[0];
    const outras = falar.filter((x) => x !== aberta);
    const aVista = todasAsConversas ? outras : outras.slice(0, CONVERSAS_A_VISTA);
    const lista = (titulo, quais) => (quais.length ? grupo(titulo, h('ul', { class: 'linhas' }, quais.map((t) => linhaDaTarefa(t, { hoje: d.hoje, rotulos: pj.rotulos }))), { conta: String(quais.length) }) : null);
    const partes = [
      aberta ? grupo('Agora', [
        blocoAgora(aberta),
        outras.length ? h('ul', { class: 'linhas', style: { 'margin-top': '10px' } }, aVista.map((x) => h('li', { class: 'linha' },
          h('div', { class: 'estica' }, h('strong', {}, tituloDaConversa(x)), h('small', {}, maiuscula(emFala(x.texto)))),
          h('button', {
            class: 'botao pequeno secundario',
            'aria-label': `Abrir: ${tituloDaConversa(x)}`,
            onclick: () => { conversaDeHoje = chaveDaConversa(x); desenhar(); miolo.querySelector('.agora h3').focus(); },
          }, 'Abrir')))) : null,
        outras.length > aVista.length ? h('button', { class: 'link-suave', style: { 'margin-top': '6px' }, onclick: () => { todasAsConversas = true; desenhar(); } }, `Mostrar mais ${outras.length - aVista.length}`) : null,
      ], { conta: falar.length > 1 ? String(falar.length) : null }) : null,
      lista('Atrasadas', vistas.filter((t) => t.atrasada)),
      lista('Para hoje', vistas.filter((t) => !t.atrasada)),
    ].filter(Boolean);
    if (partes.length) return miolo.replaceChildren(...partes);
    const entrega = pj.lista.filter((p) => p.prazo && p.prazo >= d.hoje).sort((a, b) => a.prazo.localeCompare(b.prazo))[0];
    miolo.replaceChildren(busca.value.trim()
      ? nada('pensativo', 'Nada com esse nome hoje.', 'Procure em tudo com ⌘K ou Ctrl+K, ou limpe a busca.', h('button', { class: 'botao secundario', onclick: () => { busca.value = ''; desenhar(); busca.focus(); } }, 'Limpar a busca'))
      : !todas.length && !pj.lista.length
        ? nada('parado', 'Comece pela primeira proposta.', 'Quando o cliente fecha, o projeto nasce e as tarefas aparecem aqui.', h('button', { class: 'botao', onclick: () => novaProposta() }, 'Nova proposta'))
        : nada('feliz', 'Tudo resolvido por hoje.', entrega ? `A próxima entrega é ${entrega.nome}, de ${entrega.cliente}: ${prazoFalado(entrega.prazo, d.hoje)}.` : 'Aberturas e aceites chegam quando você sincroniza.'));
  };
  busca.addEventListener('input', desenhar);
  desenhar();

  return h('div', { class: 'tela' },
    cabeca('Hoje', `${semana}, ${Number(d.hoje.slice(8))} de ${MESES[Number(d.hoje.slice(5, 7)) - 1]}`, [
      busca,
      h('button', { class: 'botao secundario', onclick: () => registrarVenda() }, 'Fechou por fora'),
      h('button', { class: 'botao chamar', onclick: () => novaProposta() }, icone('mais'), 'Nova proposta'),
    ]),
    MARCA_DO_APP.nome ? null : h('section', { class: 'cartao', style: { 'margin-bottom': '18px' } },
      h('h2', {}, 'Comece pela sua marca'),
      h('p', { class: 'dica', style: { margin: 0 } }, 'Nome, WhatsApp, Pix e Instagram ainda estão em branco. Copie marca.exemplo.json para marca.local.json, na pasta do app, preencha e abra de novo. O GUIA-DA-IA.md mostra o passo a passo.')),
    h('div', { class: 'duas-colunas' }, miolo, ladoDeHoje(d, pj, todas)));
}

// ── PROPOSTAS ────────────────────────────────────────────────────────────────

const GRUPOS = [['aberta', 'Ativas'], ['aprovada', 'Aprovadas'], ['vencida', 'Vencidas'], ['recusada', 'Recusadas']];
const filtroPropostas = { grupo: 'aberta', busca: '' };

const PARTES_DO_PAGAMENTO = { sinal: 'Sinal', avista: 'Tudo, à vista', final: 'Restante', mensalidade: 'Mensalidade' };
const nomeDaParte = (parte) => PARTES_DO_PAGAMENTO[parte] || 'Pagamento';

/** Só mensalidade, sem valor único: "falta o restante" não faz sentido nela. Fechada por conversa não tem escolha: vale se todas as opções forem mensais. */
const soMensal = (p) => (p.escolha ? Boolean(!p.escolha.unico && p.escolha.mensal) : (p.opcoes || []).length > 0 && p.opcoes.every((o) => o.recorrencia === 'mensal'));
/**
 * O que a tela pode sugerir no pagamento. Fechada por conversa, o app não sabe qual opção ficou, e o
 * total do núcleo é o da mais barata: aí não se sugere valor nenhum, porque um clique gravaria o errado.
 */
function contaDoRecebimento(p) {
  const r = p.recebido;
  const [so] = p.opcoes.length === 1 && !p.adicionais.length && p.formato !== 'direta' ? p.opcoes : [];
  const fechado = p.escolha || (so && so.valor ? (so.recorrencia === 'mensal' ? { unico: 0, mensal: so.valor } : { unico: so.valor, mensal: 0 }) : null);
  // pagamento lançado sem valor: não dá para saber quanto falta
  const sabeOResto = Boolean(fechado && fechado.unico) && r.sabeOResto;
  const resto = sabeOResto ? r.restante : 0;
  return {
    sabeOResto,
    sugerido: { sinal: fechado ? Math.round(fechado.unico * 50) / 100 : 0, avista: resto, final: resto, mensalidade: (fechado && fechado.mensal) || 0 },
    falta: r.quitado || sabeOResto ? semCentavos(real(r.restante)) : 'confira',
  };
}
const valorDaProposta = (p) => semCentavos(p.escolha && (p.escolha.unico || p.escolha.mensal) ? dinheiroDuplo(p.escolha) : faixaTexto(p));
const emCampo = (v) => (v ? String(v).replace('.', ',') : '');

/** A cor e as palavras da situação: o que falta acontecer com a proposta. */
function situacaoDaProposta(p) {
  if (p.estado === 'recusada') return ['fila', 'Recusada'];
  if (p.estado === 'aprovada') {
    if (p.recebido.quitado) return ['pronta', 'Paga'];
    if (soMensal(p) && p.recebido.pagamentos.length) return ['pronta', 'Mensalidade recebida'];
    return p.recebido.comecou ? ['cliente', 'Falta o restante'] : ['fila', 'Falta o pagamento'];
  }
  if (p.aceites.length) return ['pronta', 'Aceite recebido'];
  if (p.estado === 'vencida') return ['atrasada', maiuscula(p.prazoTexto)];
  if (!p.noAr) return ['fila', 'Fora do ar'];
  if (p.visitas && p.visitas.total) return ['cliente', `Aberta ${plural(p.visitas.total, 'vez', 'vezes')}`];
  return ['fila', p.sincronizadoEm ? 'Ainda não abriu' : 'No ar'];
}

/** O que a proposta pede agora. O botão da lista abre a ficha, e a ficha começa por isto. */
function passoDaProposta(p) {
  if (p.estado === 'recusada') return null;
  if (p.estado === 'aprovada') return p.recebido.quitado || (soMensal(p) && p.recebido.pagamentos.length) ? null : 'Receber';
  if (p.aceites.length) return 'Confirmar';
  if (p.estado === 'vencida') return 'Renovar';
  if (!p.noAr) return 'Publicar';
  return p.followup ? 'Lembrar' : null;
}

async function telaPropostas() {
  const [todas, inicio] = await Promise.all([chamar('propostas'), chamar('inicio')]);
  const f = filtroPropostas;
  const tela = h('div', { class: 'tela' });
  const miolo = h('div', {});
  const casa = (p) => {
    const onde = semAcento([p.numero, p.cliente.nome, p.cliente.empresa, ...p.opcoes.map((o) => o.nome)].join(' '));
    return semAcento(f.busca).trim().split(/\s+/).every((x) => onde.includes(x));
  };
  const doGrupo = (grupo) => todas.filter((p) => p.estado === grupo);
  // A que o cliente aceitou vem antes; depois, a que vence primeiro.
  const naOrdem = (lista) => (f.grupo === 'aberta' ? lista.sort((a, b) => b.aceites.length - a.aceites.length || a.validaAte.localeCompare(b.validaAte)) : lista);

  const linha = (p) => {
    const [cor, texto] = situacaoDaProposta(p);
    const passo = passoDaProposta(p);
    return h('tr', { onclick: () => abrirProposta(p.numero) },
      h('td', {}, nomeLink(p.cliente.nome, null), h('small', {}, [p.cliente.empresa, p.opcoes.length > 1 ? `${p.opcoes.length} opções` : p.opcoes[0].nome].filter(Boolean).join(' · '))),
      h('td', {}, situacao(cor, texto), p.estado === 'recusada' && p.motivo ? h('small', {}, p.motivo) : null),
      h('td', {}, p.estado === 'aberta' ? prazoFalado(p.validaAte, inicio.hoje) : diaEMes(p.enviadaEm)),
      h('td', { class: 'n' }, h('strong', {}, valorDaProposta(p))),
      h('td', { class: 'n' }, h('button', { class: 'botao pequeno secundario', 'aria-label': `${passo || 'Abrir'}: proposta de ${p.cliente.nome}` }, passo || 'Abrir')));
  };

  const pintar = () => {
    const vistas = naOrdem(doGrupo(f.grupo).filter(casa));
    if (vistas.length) {
      return miolo.replaceChildren(h('table', { class: 'tabela-nova clicavel propostas' },
        h('thead', {}, h('tr', {}, h('th', {}, 'Cliente'), h('th', {}, 'Situação'), h('th', {}, f.grupo === 'aberta' ? 'Vence' : 'Enviada'), h('th', { class: 'n' }, 'Valor'), h('th', {}, h('span', { class: 'so-leitor' }, 'Próximo passo')))),
        h('tbody', {}, vistas.map(linha))));
    }
    const nova = h('button', { class: 'botao', onclick: () => novaProposta() }, icone('mais'), 'Nova proposta');
    if (!todas.length) return miolo.replaceChildren(nada('parado', 'Nenhuma proposta ainda.', 'Crie a primeira e mande o link para o cliente.', nova));
    if (f.busca.trim()) {
      const emOutro = GRUPOS.filter(([g]) => g !== f.grupo && doGrupo(g).some(casa));
      return miolo.replaceChildren(nada('pensativo', 'Nenhuma proposta com esse nome aqui.', emOutro.length ? 'Achei em outro filtro.' : 'Tente outro nome ou limpe a busca.',
        ...emOutro.map(([g, nome]) => h('button', { class: 'botao', onclick: () => mudar({ grupo: g }) }, `Ver em ${nome}`)),
        h('button', { class: 'botao secundario', onclick: limpar }, 'Limpar a busca')));
    }
    miolo.replaceChildren(f.grupo === 'aberta'
      ? nada('parado', 'Nenhuma proposta na mesa.', 'Crie uma e mande o link para o cliente.', nova)
      : nada(f.grupo === 'vencida' ? 'feliz' : 'parado', { aprovada: 'Nenhuma proposta aprovada ainda.', vencida: 'Nenhuma proposta vencida.', recusada: 'Nenhuma proposta recusada.' }[f.grupo], 'Veja os outros filtros aqui em cima.'));
  };

  const busca = h('input', { type: 'search', placeholder: 'Buscar', value: f.busca, 'aria-label': 'Buscar por cliente, serviço ou número', dados: { foco: 'busca' } });
  busca.addEventListener('input', () => { f.busca = busca.value; pintar(); });
  const limpar = () => { f.busca = ''; busca.value = ''; pintar(); busca.focus(); };
  const naMesa = inicio.numeros.naMesa;
  const desenhar = () => {
    tela.replaceChildren(
      cabeca('Propostas', naMesa.unico || naMesa.mensal ? `${semCentavos(dinheiroDuplo(naMesa))} na mesa` : null, [
        busca,
        h('button', { class: 'botao secundario', onclick: () => registrarVenda() }, 'Fechou por fora'),
        h('button', { class: 'botao chamar', onclick: () => novaProposta() }, icone('mais'), 'Nova proposta'),
      ]),
      filtrosComConta(GRUPOS.map(([grupo, nome]) => [grupo, nome, doGrupo(grupo).length]), f.grupo, (grupo) => mudar({ grupo })),
      miolo);
    pintar();
  };
  const mudar = (campos) => mantendoFoco(tela, () => { Object.assign(f, campos); desenhar(); });
  desenhar();
  return tela;
}

/** A escolha do cliente: a opção, os adicionais marcados e o que ele pediu para orçar à parte. */
function oQueEscolheu(x) {
  const pedidos = x.pedidos || [];
  return [
    emLinhas([[
      h('div', { class: 'estica' }, h('strong', {}, x.opcao), (x.adicionais || []).length ? h('small', {}, `mais ${x.adicionais.join(', ')}`) : null),
      h('strong', { class: 'fim' }, semCentavos(dinheiroDuplo(x)))]]),
    pedidos.length ? h('ul', { class: 'linhas' }, h('li', { class: 'linha' }, h('div', { class: 'estica' }, situacao('cliente', 'Pediu para orçar à parte'), h('small', {}, pedidos.join(', '))))) : null,
  ];
}

const linkParaCopiar = (url, sub = null, principal = false) => h('div', { class: 'link-caixa' },
  h('div', { class: 'estica' }, h('code', {}, url), sub ? h('small', {}, sub) : null),
  h('button', { class: `botao pequeno ${principal ? '' : 'secundario'}`, onclick: () => executar(null, () => chamar('copiar', { texto: url }), 'Link copiado') }, icone('copiar'), 'Copiar'),
  h('button', { class: 'botao pequeno secundario', onclick: () => executar(null, () => chamar('abrirLink', { url })) }, icone('abrir'), 'Abrir'));

async function abrirProposta(numero, { seAberta = false } = {}) {
  const chave = `proposta|${numero}`;
  const todas = await chamar('propostas').catch((e) => aviso(e.message, 'erro'));
  if (seAberta && !fichaAberta(chave)) return;
  const p = todas && todas.find((x) => x.numero === numero);
  if (!p) return;
  const devolver = guardarFicha(chave);
  /** `grupo`: para onde a proposta foi; a lista de trás a acompanha. */
  const atualizar = (grupo = null) => {
    if (grupo) filtroPropostas.grupo = grupo;
    if (fichaAberta(chave)) void abrirProposta(numero, { seAberta: true });
    return recarregar();
  };
  const naMao = p.estado === 'aberta' || p.estado === 'vencida';
  const aprovada = p.estado === 'aprovada';
  const temAceite = p.aceites.length > 0;
  const pix = botaoPix({ numero });
  const partes = [];
  const recolhidas = [];

  const renovar = h('button', { class: `botao ${p.estado === 'vencida' && !temAceite ? 'chamar' : 'secundario'}` }, icone('relogio'), 'Renovar');
  const dias = h('input', { type: 'number', min: '1', value: '7' });
  renovar.addEventListener('click', () => executar(renovar, () => chamar('renovar', { numero, dias: dias.value }), (noAr) => `Validade renovada.${noAr ? ' O link é o mesmo.' : ''}`).then((r) => r !== undefined && atualizar('aberta')));
  const linhaRenovar = h('div', { class: 'linha-acao' }, h('label', { class: 'campo' }, 'Mais dias de validade, a contar de hoje', dias), renovar);

  // O passo da vez, antes de tudo.
  if (naMao && temAceite) {
    const ultimo = p.aceites[p.aceites.length - 1];
    const confirmar = h('button', { class: 'botao chamar' }, icone('check'), 'Confirmar o fechamento');
    confirmar.addEventListener('click', () => executar(confirmar, () => chamar('confirmar', { numero, fechouPorFora: false }), 'Proposta aprovada. O projeto foi aberto.').then((r) => r !== undefined && atualizar('aprovada')));
    partes.push(h('div', { class: 'passo-da-ficha' }, h('p', {}, h('strong', {}, 'O cliente aceitou a proposta.'), ` Foi em ${quando(ultimo.em)}.`), confirmar));
    partes.push(grupo('O que o cliente escolheu', oQueEscolheu(ultimo)));
  }
  if (p.estado === 'aberta' && !p.noAr) {
    const provisorio = p.opcoes.some((o) => o.provisorio);
    const marcar = h('input', { type: 'checkbox' });
    const publicar = h('button', { class: `botao ${temAceite ? 'secundario' : 'chamar'}` }, icone('subir'), 'Publicar e pegar o link');
    publicar.addEventListener('click', () =>
      executar(publicar, () => chamar('publicar', { numero, mesmoProvisorio: marcar.checked }), 'No ar. O link já foi copiado.').then(async (pub) => {
        if (!pub) return;
        await chamar('copiar', { texto: pub.url });
        atualizar('aberta');
      }));
    partes.push(h('div', { class: 'passo-da-ficha' },
      h('p', {}, h('strong', {}, 'Ainda não está no ar.'), p.impedimentos.length ? ' Antes de publicar, resolva:' : ' O cliente só abre depois que você publicar.'),
      p.impedimentos.length ? h('ul', { class: 'impedimentos' }, p.impedimentos.map((m) => h('li', {}, maiuscula(emFala(m))))) : null,
      provisorio ? h('label', { class: 'escolha' }, marcar, h('div', { class: 'texto' }, h('strong', {}, 'Publicar com preço provisório'), h('span', {}, 'O valor ainda não foi confirmado na tabela.'))) : null,
      publicar,
      h('p', { class: 'dica' }, 'Pode levar até um minuto.')));
  }
  if (p.estado === 'vencida' && !temAceite) partes.push(h('div', { class: 'passo-da-ficha' }, h('p', {}, h('strong', {}, `A proposta ${p.prazoTexto}.`), ' Renove e o mesmo link volta a valer.'), linhaRenovar));

  if (aprovada) {
    const r = p.recebido;
    const mensal = (p.escolha && p.escolha.mensal) || 0;
    const { sugerido, sabeOResto } = contaDoRecebimento(p);
    const parte = h('select', {}, [['sinal', 'Sinal (50%)'], ['avista', 'Tudo, à vista'], ['final', 'Restante'], ['mensalidade', 'Mensalidade']].map(([v, nome]) => h('option', { value: v }, nome)));
    parte.value = soMensal(p) || (r.quitado && mensal) ? 'mensalidade' : r.comecou ? 'final' : 'sinal';
    const valor = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'R$', value: emCampo(sugerido[parte.value]) });
    parte.addEventListener('change', () => { valor.value = emCampo(sugerido[parte.value]); });
    const emDia = r.quitado || (soMensal(p) && r.pagamentos.length > 0);
    const receber = h('button', { class: `botao ${emDia ? 'secundario' : 'chamar'}` }, icone('dinheiro'), 'Recebi o pagamento');
    receber.addEventListener('click', () =>
      executar(receber, () => chamar('pagamento', { numero, parte: parte.value, valor: valor.value || null })).then((x) => {
        if (!x) return;
        const texto = h('textarea', { rows: 8, value: x.mensagem.texto, 'aria-label': 'Mensagem para o WhatsApp' });
        recarregar();
        abrirGaveta({
          rotulo: `Proposta ${numero}`,
          titulo: 'Pagamento registrado',
          subtitulo: `O briefing está no ar. Mande o link para ${p.cliente.nome} agora.`,
          miolo: [grupo('Link do briefing', linkParaCopiar(x.url)), grupo('Mensagem para o WhatsApp', [texto, botoesFollowup(x.mensagem, () => texto.value)])],
        });
      }));

    // Material aprovado: a cobrança do que falta, o passo entre aprovar e entregar.
    const cobrar = r.podeCobrarResto ? h('button', { class: 'botao secundario' }, icone('chat'), 'Material aprovado, cobrar o restante') : null;
    if (cobrar) cobrar.addEventListener('click', () =>
      executar(cobrar, () => chamar('cobrarSaldo', { numero })).then((x) => {
        if (!x) return;
        abrirGaveta({
          rotulo: `Proposta ${numero}`,
          titulo: 'Cobrar o restante',
          subtitulo: `${x.mensagem ? `Falta ${real(x.recebido.restante)} de ${real(x.recebido.total)}. ` : ''}Depois que cair, suba os arquivos e mande a pasta.`,
          miolo: [grupo('Mensagem para o WhatsApp', mensagemDoSaldo(numero, x)), h('div', { class: 'botoes' }, botaoPix({ numero }))],
        });
      }));
    const registrar = [
      h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Parte', parte), h('label', { class: 'campo' }, 'Valor', valor)),
      sabeOResto || soMensal(p) || r.quitado ? null : h('p', { class: 'dica' }, p.escolha ? 'Um pagamento está sem valor: escreva quanto entrou agora.' : 'Fechada por conversa: escreva o valor combinado.'),
      h('div', { class: 'botoes' }, receber, pix, cobrar),
    ];
    partes.push(grupo('Recebimento', [
      r.pagamentos.length
        ? emLinhas(r.pagamentos.map((x) => [h('span', { class: 'data' }, diaEMes(x.em)), h('span', { class: 'estica' }, nomeDaParte(x.parte)), h('strong', { class: 'fim' }, x.valor ? semCentavos(real(x.valor)) : 'sem valor')]))
        : h('p', { class: 'dica' }, 'Quando cair, registre aqui: o briefing vai ao ar e a mensagem sai pronta.'),
      emDia ? abreEFecha('Registrar outro pagamento', registrar) : h('div', { class: 'registrar-pagamento' }, registrar),
    ]));

    const opcao = h('select', {}, p.opcoes.map((o, k) => h('option', { value: String(k + 1) }, o.nome)));
    const contrato = h('button', { class: 'botao secundario' }, icone('documento'), 'Gerar contrato');
    contrato.addEventListener('click', () => executar(contrato, () => chamar('contrato', { numero, opcao: p.escolha ? null : opcao.value }), 'Contrato aberto. Preencha o que falta e leia tudo antes de mandar.'));
    partes.push(grupo('Contrato', h('div', { class: 'linha-acao' }, !p.escolha && p.opcoes.length > 1 ? h('label', { class: 'campo' }, 'Qual opção ele fechou?', opcao) : null, contrato)));
    if (p.escolha) partes.push(grupo('O que o cliente escolheu', oQueEscolheu(p.escolha)));
  }

  if (p.estado === 'recusada') partes.push(grupo('Motivo da recusa', h('p', { class: 'dica' }, p.motivo || 'Nenhum motivo anotado.')));

  // A mensagem pronta, que dá para mudar antes de mandar.
  if (p.followup) {
    const texto = h('textarea', { rows: 6, value: p.followup.texto, 'aria-label': 'Mensagem para o cliente' });
    partes.push(grupo('Mensagem para o cliente', [texto, botoesFollowup(p.followup, () => texto.value),
      p.followup.numero ? null : h('p', { class: 'dica', style: { margin: '8px 0 0' } }, 'Ponha o WhatsApp na ficha do cliente para abrir a conversa daqui.')]));
  }
  if (p.noAr) partes.push(grupo('Link do cliente', linkParaCopiar(p.link, `no ar até ${diaEMes(p.validaAte)}`, !p.followup)));

  if (naMao) {
    const conversa = temAceite ? null : h('button', { class: 'botao secundario' }, icone('check'), 'Fechou por conversa');
    if (conversa) conversa.addEventListener('click', async () => {
      if (!await confirmarNaTela('Confirmar que o cliente fechou por conversa, sem apertar o botão da proposta?', { sim: 'Fechou' })) return;
      executar(conversa, () => chamar('confirmar', { numero, fechouPorFora: true }), 'Proposta aprovada. O projeto foi aberto.').then((r) => r !== undefined && atualizar('aprovada'));
    });
    const tirar = p.noAr ? h('button', { class: 'botao secundario' }, 'Tirar do ar') : null;
    if (tirar) tirar.addEventListener('click', async () => {
      if (!await confirmarNaTela('O link passa a dizer que a proposta expirou. Tirar do ar?', { sim: 'Tirar do ar' })) return;
      executar(tirar, () => chamar('retirar', { numero }), 'Proposta fora do ar').then((r) => r !== undefined && atualizar());
    });
    const motivo = h('input', { type: 'text', placeholder: 'achou caro', dados: { solto: 'motivo' } });
    const recusar = h('button', { class: 'botao secundario' }, 'Marcar como recusada');
    recusar.addEventListener('click', async () => {
      if (!await confirmarNaTela(`Marcar a proposta ${numero} como recusada?${p.noAr ? ' Ela também sai do ar.' : ''}`, { sim: 'Marcar como recusada' })) return;
      executar(recusar, () => chamar('recusar', { numero, motivo: motivo.value }), (saiu) => `Recusada${saiu ? ' e fora do ar' : ''}`).then((r) => r !== undefined && atualizar('recusada'));
    });
    const renovarNoAlto = p.estado === 'vencida' && !temAceite;
    recolhidas.push(abreEFecha(renovarNoAlto ? 'Fechou por conversa ou recusou' : temAceite ? 'Renovar ou recusar' : 'Fechou por conversa, renovar ou recusar', [
      h('div', { class: 'botoes' }, conversa, tirar),
      renovarNoAlto ? null : linhaRenovar,
      h('div', { class: 'linha-acao' }, h('label', { class: 'campo' }, 'Motivo da recusa (opcional)', motivo), recusar),
      h('p', { class: 'dica', style: { margin: '12px 0 0' } }, 'Depois de fechada, o contrato aparece aqui já preenchido.'),
    ]));
  }

  const linhas = [
    ...p.opcoes.map((o) => [
      h('div', { class: 'estica' }, h('strong', {}, o.nome), h('small', {}, [o.prazoDias ? `${o.recorrencia === 'mensal' ? 'começa em até' : 'pronto em'} ${plural(o.prazoDias, 'dia útil', 'dias úteis')}` : 'prazo combinado no início', o.provisorio ? 'preço provisório' : ''].filter(Boolean).join(', '))),
      h('div', { class: 'fim' }, h('strong', {}, semCentavos(valorDaOpcao(o))), o.valor !== o.precoTabela ? h('small', {}, `${o.valor === null ? 'a partir de' : 'sugerido'} ${semCentavos(real(o.precoTabela))}`) : null)]),
    ...p.adicionais.map((a) => [
      h('div', { class: 'estica' }, a.nome, h('small', {}, ['adicional', a.por ? `feito por ${a.por}` : ''].filter(Boolean).join(', '))),
      h('span', { class: 'fim' }, a.valor === null ? 'a consultar' : semCentavos(real(a.valor)))]),
  ];
  partes.push(grupo(p.opcoes.length > 1 && !p.escolha ? 'Opções, o cliente escolhe uma' : 'O que foi proposto', [
    emLinhas(linhas),
    h('p', { class: 'dica', style: { margin: '8px 0 0' } }, [
      p.contratoMinimoMeses ? `Contrato mínimo de ${plural(p.contratoMinimoMeses, 'mês', 'meses')}.` : '',
      p.portfolio.length && !p.ocultar.includes('portfolio') ? `Portfólio: ${p.portfolio.join(', ')}.` : 'Sem portfólio.'].filter(Boolean).join(' ')),
  ]));

  if (p.visitas || temAceite) {
    recolhidas.push(abreEFecha('Visitas e aceites', [emLinhas([
      p.visitas ? [h('div', { class: 'estica' }, `Aberta ${plural(p.visitas.total, 'vez', 'vezes')}, ${p.visitas.celular} no celular`, h('small', {}, `primeira ${quando(p.visitas.primeira)}, última ${quando(p.visitas.ultima)}`))] : null,
      ...p.aceites.map((a) => [h('div', { class: 'estica' }, h('strong', {}, `Aceite: ${a.opcao}`), h('small', {}, [quando(a.em), a.pedidos && a.pedidos.length ? `orçar ${a.pedidos.join(', ')}` : ''].filter(Boolean).join(', '))), h('span', { class: 'fim' }, semCentavos(dinheiroDuplo(a)))]),
    ].filter(Boolean)),
    p.sincronizadoEm ? h('p', { class: 'dica', style: { margin: '8px 0 0' } }, `Atualizado em ${quando(p.sincronizadoEm)}. Para trazer o que chegou depois, use Sincronizar no menu.`) : null],
    false, p.visitas ? plural(p.visitas.total, 'visita', 'visitas') : null));
  }

  if (!aprovada) recolhidas.push(abreEFecha('Cobrar no Pix', h('div', { class: 'botoes' }, pix)));

  const nomeModelo = h('input', { type: 'text', placeholder: 'Identidade visual', dados: { solto: 'modelo' } });
  const salvarModelo = h('button', { class: 'botao secundario' }, 'Salvar modelo');
  salvarModelo.addEventListener('click', () => executar(salvarModelo, () => chamar('modeloSalvar', { numero, nome: nomeModelo.value }), (m) => `Modelo "${m.nome}" salvo`).then((m) => { if (m) nomeModelo.value = ''; }));
  recolhidas.push(abreEFecha('Guardar como modelo', h('div', { class: 'linha-acao' }, h('label', { class: 'campo' }, 'Nome do modelo', nomeModelo), salvarModelo)));

  const [cor, texto] = situacaoDaProposta(p);
  abrirGaveta({
    chave,
    rotulo: `Proposta ${p.numero}`,
    titulo: p.cliente.nome,
    subtitulo: p.cliente.empresa || null,
    miolo: [
      h('p', { class: 'situacao-da-ficha' }, situacao(cor, texto), p.clienteId ? h('button', { class: 'link-suave', onclick: () => abrirCliente(p.clienteId) }, 'Ver o cliente') : null),
      numerosEmFila([
        ['Valor', valorDaProposta(p)],
        ['Enviada', diaEMes(p.enviadaEm)],
        ...(aprovada ? [['Recebido', semCentavos(real(p.recebido.somado))], soMensal(p) ? null : ['Falta', contaDoRecebimento(p).falta]]
          : p.estado === 'recusada' ? [] : [[p.estado === 'vencida' ? 'Venceu' : 'Vence', diaEMes(p.validaAte)]]),
      ].filter(Boolean)),
      partes,
      h('div', { class: 'partes-da-ficha' }, recolhidas),
    ],
    pe: [
      botaoApagar('esta proposta', 'propostaApagar', { numero }, () => { voltarGaveta(); return recarregar(); }, { pequeno: false, pergunta: `Apagar a proposta ${numero}? Isso não volta.` }),
      h('button', { class: 'botao secundario', onclick: () => executar(null, () => chamar('previa', { numero })) }, icone('olho'), 'Ver como o cliente vê'),
    ],
    aoVoltar: () => void abrirProposta(numero, { seAberta: true }),
  });
  devolver();
}

// ── VENDA POR FORA ───────────────────────────────────────────────────────────

/** Sem serviço na tabela não há o que oferecer: diz onde cadastrar. */
const semServicos = () => h('div', { class: 'faixa-aviso', style: { margin: 0 } }, h('span', {}, 'Nenhum serviço cadastrado ainda. É da tabela de serviços que saem os nomes, os valores e os prazos.'),
  h('button', { class: 'botao pequeno secundario', onclick: () => { fecharGaveta(); void irPara('servicos'); } }, 'Abrir Serviços'));

async function registrarVenda() {
  let op;
  try {
    op = await chamar('opcoesDeProposta');
  } catch (erro) {
    return aviso(erro.message, 'erro');
  }

  const cliente = h('select', {}, [h('option', { value: '' }, 'Cliente novo (escrever o nome)'), ...op.clientes.map((c) => h('option', { value: c.id }, c.nome))]);
  const nomeNovo = h('input', { type: 'text' });
  const campoNomeNovo = h('label', { class: 'campo' }, 'Nome', nomeNovo);
  const marca = h('select', {});
  const campoMarca = h('label', { class: 'campo' }, 'Empresa', marca);
  const empresaNova = h('input', { type: 'text' });
  const campoEmpresaNova = h('label', { class: 'campo' }, 'Empresa (opcional)', empresaNova);

  /** O projeto: ligar a um que já existe, ou deixar o app abrir um novo. */
  const projeto = h('select', {});
  const campoProjeto = h('label', { class: 'campo' }, 'Projeto', projeto);
  const arrumarProjeto = () => {
    const c = op.clientes.find((x) => x.id === cliente.value);
    const abertos = (c && c.projetos) || [];
    campoProjeto.hidden = !abertos.length;
    if (abertos.length) {
      projeto.replaceChildren(
        h('option', { value: '' }, 'Abrir projeto novo'),
        ...abertos.map((x) => h('option', { value: x.id }, `Ligar a: ${x.nome}`)),
      );
    }
  };

  const OUTRA = '__outra__';
  const arrumarCliente = () => {
    const c = op.clientes.find((x) => x.id === cliente.value);
    const temMarcas = Boolean(c && c.marcas.length);
    campoNomeNovo.hidden = Boolean(c);
    campoMarca.hidden = !temMarcas;
    if (temMarcas) {
      // Com várias, nenhuma vem escolhida: a primeira da lista entrava na venda sem ninguém notar.
      marca.replaceChildren(...[
        c.marcas.length > 1 ? h('option', { value: '' }, 'Escolha a empresa') : null,
        ...c.marcas.map((m) => h('option', { value: m.id }, m.nome)),
        h('option', { value: OUTRA }, 'Outra empresa')].filter(Boolean));
    }
    empresaNova.value = c && !temMarcas ? c.empresa || '' : '';
    arrumarMarca();
    arrumarProjeto();
  };
  const arrumarMarca = () => {
    const c = op.clientes.find((x) => x.id === cliente.value);
    const temMarcas = Boolean(c && c.marcas.length);
    campoEmpresaNova.hidden = temMarcas && marca.value !== OUTRA;
    if (temMarcas && marca.value === OUTRA && !empresaNova.value) empresaNova.focus();
  };
  cliente.addEventListener('change', arrumarCliente);
  marca.addEventListener('change', arrumarMarca);
  arrumarCliente();

  const servico = h('select', {}, op.servicos.map((x) => h('option', { value: x.id }, `${x.nome}${x.preco ? `, ${real(x.preco)}` : ''}`)));
  const valor = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'R$' });
  // Trocar de serviço reescreve o valor sugerido, inclusive quando o novo é "a combinar"
  // (preço nulo): manter o preço do serviço anterior seria pior que deixar em branco.
  const sugerirValor = () => {
    const x = op.servicos.find((y) => y.id === servico.value);
    valor.value = x && x.preco ? String(x.preco).replace('.', ',') : '';
  };
  servico.addEventListener('change', sugerirValor);
  sugerirValor();

  const pago = h('select', {}, [['', 'Ainda não recebi'], ['sinal', 'Recebi o sinal (metade)'], ['tudo', 'Recebi tudo']].map(([v, r]) => h('option', { value: v }, r)));
  const mensal = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'R$' });
  const pecas = h('input', { type: 'number', min: '1', placeholder: 'sem limite' });
  const dia = h('input', { type: 'number', min: '1', max: '28', value: '5' });
  const observacao = h('input', { type: 'text' });

  const registrar = h('button', { class: 'botao chamar' }, icone('check'), 'Registrar venda');
  registrar.addEventListener('click', () => {
    if (!campoMarca.hidden && !marca.value) {
      marca.focus();
      return aviso('Escolha para qual empresa foi a venda.', 'erro');
    }
    return executar(registrar, () => chamar('vendaRegistrar', {
      clienteId: cliente.value || null,
      projetoId: campoProjeto.hidden ? null : projeto.value || null,
      // Marca escolhida da lista; "Outra empresa" manda o nome digitado, e o núcleo cria a marca.
      marcaId: campoMarca.hidden || marca.value === OUTRA ? null : marca.value,
      cliente: cliente.value ? '' : nomeNovo.value,
      empresa: campoEmpresaNova.hidden ? '' : empresaNova.value,
      marcados: [{ id: servico.value }],
      valor: valor.value,
      pago: pago.value || null,
      mensal: mensal.value || null,
      pecasPorMes: pecas.value ? Number(pecas.value) : null,
      diaVencimento: dia.value ? Number(dia.value) : 5,
      observacao: observacao.value,
    }), (r) => `Venda registrada: ${r.cliente}, ${real(r.valor)}. O projeto tem ${r.demandas} ${r.demandas === 1 ? 'tarefa' : 'tarefas'}.`)
      .then((r) => r && (fecharGaveta(), recarregar()));
  });

  abrirGaveta({
    rotulo: 'Fechou por fora',
    titulo: 'Registrar venda',
    subtitulo: 'Sem proposta. O projeto abre e o dinheiro entra na conta do mesmo jeito.',
    miolo: [
      grupo('Para quem', h('div', { class: 'formulario' },
        h('label', { class: 'campo' }, 'Cliente', cliente),
        h('div', { class: 'linha-campos' }, campoNomeNovo, campoMarca, campoEmpresaNova),
        campoProjeto)),
      grupo('O que foi vendido', h('div', { class: 'formulario' },
        op.servicos.length ? h('label', { class: 'campo' }, 'Serviço', servico) : semServicos(),
        h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Valor combinado', valor), h('label', { class: 'campo' }, 'Já recebeu?', pago)),
        h('label', { class: 'campo' }, 'O que ficou combinado (opcional)', observacao))),
      abreEFecha('É pacote mensal?', h('div', { class: 'formulario' },
        h('div', { class: 'linha-campos de-3' }, h('label', { class: 'campo' }, 'Por mês', mensal), h('label', { class: 'campo' }, 'Peças no mês', pecas), h('label', { class: 'campo' }, 'Vence dia', dia)),
        h('p', { class: 'dica' }, 'Com o valor por mês, o contrato nasce junto e a cobrança se repete sozinha.'))),
    ],
    pe: [registrar],
  });
  cliente.focus();
}

// ── NOVA PROPOSTA ────────────────────────────────────────────────────────────

async function novaProposta() {
  let op;
  try {
    op = await chamar('opcoesDeProposta');
  } catch (erro) {
    aviso(erro.message, 'erro');
    return;
  }
  const campo = (rotulo, el) => h('label', { class: 'campo' }, rotulo, el);
  const bloco = (titulo, ...filhos) => h('section', { class: 'bloco-form' }, h('h3', {}, titulo), h('div', { class: 'formulario' }, filhos));
  const caixinha = (el, nome, sub = null) => h('label', { class: 'escolha' }, el, h('div', { class: 'texto' }, h('strong', {}, nome), sub ? h('span', {}, sub) : null));
  /** Tudo que a pessoa preenche mora aqui: é neste elemento que o rascunho escuta. */
  const corpo = h('div', { class: 'editor' });
  const mexeu = () => corpo.dispatchEvent(new Event('input'));
  const botaoTirar = (rotulo, linha, depois = () => {}) => h('button', { class: 'icone', title: 'Tirar', 'aria-label': `Tirar ${rotulo}`, onclick: () => { linha().remove(); depois(); mexeu(); } }, icone('lixo'));

  const cliente = h('input', { type: 'text', list: 'lista-clientes', required: true });
  const empresa = h('input', { type: 'text' });
  const contato = campoWhatsApp();
  const listaClientes = h('datalist', { id: 'lista-clientes' }, op.clientes.map((c) => h('option', { value: c.nome }, c.empresa)));
  cliente.addEventListener('change', () => {
    const c = op.clientes.find((x) => x.nome === cliente.value);
    if (c) {
      if (!empresa.value) empresa.value = c.empresa || '';
      if (soDigitos(contato).length <= 2 && c.contato) contato.value = c.contato;
    }
  });

  const personalizada = h('input', { type: 'checkbox' });
  const servicosEls = new Map();
  const porCategoria = new Map();
  for (const s of op.servicos) {
    const g = s.categoria || 'Outros';
    if (!porCategoria.has(g)) porCategoria.set(g, []);
    porCategoria.get(g).push(s);
  }
  const listaServicos = [...porCategoria].map(([g, itens]) => h('div', {},
    h('div', { class: 'categoria-nome' }, g),
    h('div', { class: 'escolhas de-2' }, itens.map((s) => {
      const marcado = h('input', { type: 'checkbox', value: s.id });
      const valor = h('input', { type: 'text', inputmode: 'decimal', class: 'valor', value: String(s.preco), hidden: true, title: 'Valor nesta proposta', 'aria-label': `Valor de ${s.nome} nesta proposta` });
      const qtd = s.quantidade ? h('input', { type: 'number', min: '1', class: 'valor', value: String(s.quantidade), hidden: true, title: 'Quantidade nesta proposta', 'aria-label': `Quantidade de ${s.nome} nesta proposta` }) : null;
      servicosEls.set(s.id, { marcado, valor, qtd, s });
      return h('label', { class: 'escolha' }, marcado,
        h('div', { class: 'texto' }, h('strong', {}, s.nome), h('span', {}, `${s.aPartirDe ? 'a partir de ' : ''}${semCentavos(real(s.preco))}${s.recorrencia === 'mensal' ? ' por mês' : ''}${s.quantidade ? `, ${s.quantidade} por mês` : ''}, ${plural(s.prazoDias, 'dia', 'dias')}`)),
        valor, qtd);
    }))));
  const mostrarValores = () => {
    for (const { marcado, valor, qtd } of servicosEls.values()) {
      valor.hidden = !(personalizada.checked && marcado.checked);
      if (qtd) qtd.hidden = valor.hidden;
    }
  };
  personalizada.addEventListener('change', mostrarValores);
  for (const { marcado } of servicosEls.values()) marcado.addEventListener('change', mostrarValores);

  // Pacote: vários serviços numa opção só.
  const pacotes = h('div', { class: 'itens-do-editor' });
  const novoPacote = (inicial = {}) => {
    const nome = h('input', { type: 'text', value: inicial.nome || '' });
    const valor = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'vazio soma os serviços', value: inicial.valor !== undefined && inicial.valor !== null ? String(inicial.valor) : '' });
    // A ordem em que se marca é a ordem em que os serviços aparecem na proposta.
    const ids = new Set(inicial.ids || []);
    const servicos = op.servicos.map((s) => {
      const el = h('input', { type: 'checkbox', checked: ids.has(s.id) });
      el.addEventListener('change', () => (el.checked ? ids.add(s.id) : ids.delete(s.id)));
      return caixinha(el, s.nome);
    });
    const linha = h('div', { class: 'caixa pacote' },
      h('div', { class: 'linha-de-item' }, campo('Nome do pacote', nome), campo('Valor', valor), botaoTirar('o pacote', () => linha)),
      h('div', { class: 'categoria-nome' }, 'Serviços do pacote'),
      h('div', { class: 'escolhas' }, servicos));
    linha.lerPacote = () => ({ nome: nome.value, ids: [...ids], valor: valor.value || undefined });
    pacotes.append(linha);
    return nome;
  };

  const outros = op.categorias.map((c) => {
    const el = h('input', { type: 'checkbox', value: c });
    return { el, rotulo: caixinha(el, c) };
  });

  const extras = h('div', { class: 'itens-do-editor' });
  const novoExtra = (inicial = {}) => {
    const nome = h('input', { type: 'text', value: inicial.nome || '' });
    const valor = h('input', { type: 'text', placeholder: 'ou "consultar"', value: inicial.valor === undefined || inicial.valor === null || inicial.valor === 'consultar' ? 'consultar' : String(inicial.valor) });
    const por = h('input', { type: 'text', value: inicial.por || '' });
    const linha = h('div', { class: 'linha-de-item de-3 extra' }, campo('Adicional', nome), campo('Valor', valor), campo('Feito por (opcional)', por), botaoTirar('o adicional', () => linha));
    linha.lerExtra = () => ({ nome: nome.value, valor: valor.value, por: por.value || undefined });
    extras.append(linha);
    return nome;
  };

  const validade = h('input', { type: 'number', min: '1', value: String(op.validadePadrao) });
  const validadeUteis = h('input', { type: 'checkbox' });
  const prazo = h('input', { type: 'number', min: '1', placeholder: 'o do serviço' });
  const minimo = h('input', { type: 'number', min: '1', placeholder: 'só para mensal' });
  const obs = h('textarea', { placeholder: 'Observação que aparece na proposta' });

  const projetos = op.portfolio.map((x) => {
    const el = h('input', { type: 'checkbox', value: x.id, checked: true });
    return { el, rotulo: h('label', { class: 'miniatura', title: x.nome }, el, x.capa ? h('img', { src: x.capa, alt: '' }) : null, h('b', {}, icone('check')), h('span', {}, x.nome)) };
  });

  const secoesEls = Object.entries(op.secoes).map(([id, nome]) => {
    const el = h('input', { type: 'checkbox', value: id, checked: true });
    return { el, id, rotulo: caixinha(el, nome) };
  });
  const secaoTitulo = h('input', { type: 'text' });
  const secaoTexto = h('textarea', { rows: 4, placeholder: 'Um parágrafo por linha. Linha que começa com "- " vira item de lista.' });

  const modelo = h('select', {}, h('option', { value: '' }, 'Começar do zero'), op.modelos.map((m) => h('option', { value: m.id }, m.nome)));
  modelo.addEventListener('change', () => {
    const m = op.modelos.find((x) => x.id === modelo.value);
    if (!m) return;
    const pr = m.params;
    for (const { marcado, valor, qtd, s } of servicosEls.values()) {
      const achado = (pr.marcados || []).find((x) => x.id === s.id);
      marcado.checked = Boolean(achado);
      valor.value = achado && achado.valor !== undefined ? achado.valor : s.preco;
      if (qtd) qtd.value = achado && achado.quantidade !== undefined ? achado.quantidade : s.quantidade;
    }
    personalizada.checked = pr.tipo === 'personalizada';
    for (const o of outros) o.el.checked = (pr.outros || []).includes(o.el.value);
    validade.value = pr.validadeDias || op.validadePadrao;
    validadeUteis.checked = Boolean(pr.validadeUteis);
    minimo.value = pr.contratoMinimoMeses || '';
    for (const x of projetos) x.el.checked = pr.portfolioIds ? pr.portfolioIds.includes(x.el.value) : true;
    prazo.value = pr.prazoDias || '';
    obs.value = pr.observacao || '';
    pacotes.replaceChildren();
    for (const pc of pr.pacotes || []) novoPacote(pc);
    extras.replaceChildren();
    for (const ex of pr.extras || []) novoExtra(ex);
    const sec = (pr.secoesPersonalizadas || [])[0];
    secaoTitulo.value = sec ? sec.titulo || '' : '';
    secaoTexto.value = sec ? (sec.texto || []).join('\n') : '';
    for (const x of secoesEls) x.el.checked = !(pr.ocultar || []).includes(x.id);
    mostrarValores();
    aviso(`Modelo "${m.nome}" aplicado. Confira antes de gerar.`);
  });

  const formatoCompleta = h('input', { type: 'radio', name: 'formato-proposta', value: 'completa', checked: true });
  const formatoDireta = h('input', { type: 'radio', name: 'formato-proposta', value: 'direta' });
  const dTitulo = h('input', { type: 'text', placeholder: 'vazio usa a empresa ou o nome' });
  const dSubtitulo = h('input', { type: 'text' });
  const dIntro = h('textarea', { placeholder: 'vazio usa o texto padrão' });
  const dItens = h('div', { class: 'itens-do-editor' });
  const dPacote = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'vazio = a soma, sem desconto' });
  const dConta = h('p', { class: 'conta-da-direta', 'aria-live': 'polite' });
  const dParticipacao = h('textarea', { placeholder: 'vazio usa o texto padrão' });
  const dEtapas = h('textarea', { rows: 3, placeholder: 'Uma por linha: Título|texto. Vazio usa Caminhos, Ajustes e Entrega.' });
  const dObs = h('textarea', { placeholder: 'Uma por linha' });
  const dPix = h('input', { type: 'number', min: '1', max: '99', placeholder: 'sem desconto' });
  const numeroDe = (t) => {
    // A mesma leitura do núcleo: "1.200" é mil e duzentos.
    const s = String(t || '').replace(/R\$|\s/gi, '');
    return Number(s.includes(',') || /^[1-9]\d{0,2}(\.\d{3})+$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s) || 0;
  };
  const atualizarConta = () => {
    const soma = [...dItens.querySelectorAll('.item-direta')].reduce((s, l) => s + numeroDe(l.lerItem().valor), 0);
    const pacote = dPacote.value.trim() ? numeroDe(dPacote.value) : soma;
    dConta.replaceChildren(h('strong', {}, `Total ${real(pacote)}`), ` com tudo marcado${pacote < soma ? `, economia de ${real(soma - pacote)} sobre a soma de ${real(soma)}` : ''}. Metade no começo e metade na entrega.`);
  };
  const novoItemDireta = (inicial = {}) => {
    const nome = h('input', { type: 'text', value: inicial.nome || '' });
    const valor = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'R$', value: inicial.valor !== undefined ? String(inicial.valor) : '' });
    const descricao = h('input', { type: 'text', value: inicial.descricao || '' });
    const linha = h('div', { class: 'linha-de-item de-3 item-direta' }, campo('Item', nome), campo('Valor avulso', valor), campo('Descrição curta', descricao), botaoTirar('o item', () => linha, atualizarConta));
    linha.lerItem = () => ({ nome: nome.value, valor: valor.value, descricao: descricao.value });
    valor.addEventListener('input', atualizarConta);
    dItens.append(linha);
    atualizarConta();
    return nome;
  };
  dPacote.addEventListener('input', atualizarConta);
  novoItemDireta();
  const linhasDe = (el) => el.value.split('\n').map((l) => l.trim()).filter(Boolean);

  // O rascunho guarda o que foi mexido, não a tabela: serviço ou trabalho novo não o invalida.
  const parte = (ler, aplicar) => ({ el: corpo, ler, aplicar });
  const marca_ = (el) => parte(() => el.checked, (v) => { el.checked = v; });
  const marcadas = (lista) => parte(() => lista.filter((x) => x.el.checked).map((x) => x.el.value), (v) => { for (const x of lista) x.el.checked = v.includes(x.el.value); });
  const tiradas = (lista) => parte(() => lista.filter((x) => !x.el.checked).map((x) => x.el.value), (v) => { for (const x of lista) x.el.checked = !v.includes(x.el.value); });
  const linhasDoRascunho = (onde, ler, nova) => parte(() => [...onde.children].map(ler), (v) => { onde.replaceChildren(); for (const x of v) nova(x); });
  const lerPacotes = () => [...pacotes.children].map((l) => l.lerPacote());
  const rascunho = ligarRascunho('nova-proposta', {
    cliente, empresa, contato, validade, prazo, minimo, obs, secaoTitulo, secaoTexto,
    dTitulo, dSubtitulo, dIntro, dPacote, dPix, dParticipacao, dEtapas, dObs,
    formato: marca_(formatoDireta),
    personalizada: marca_(personalizada),
    validadeUteis: marca_(validadeUteis),
    servicos: parte(
      () => [...servicosEls.values()].filter((x) => x.marcado.checked).map((x) => ({ id: x.s.id, valor: x.valor.value, qtd: x.qtd ? x.qtd.value : null })),
      (v) => { for (const x of servicosEls.values()) { const achado = v.find((y) => y.id === x.s.id); x.marcado.checked = Boolean(achado); if (achado) { x.valor.value = achado.valor; if (x.qtd) x.qtd.value = achado.qtd; } } }),
    pacotes: linhasDoRascunho(pacotes, (l) => l.lerPacote(), novoPacote),
    outros: marcadas(outros),
    extras: linhasDoRascunho(extras, (l) => l.lerExtra(), novoExtra),
    itens: linhasDoRascunho(dItens, (l) => l.lerItem(), novoItemDireta),
    foraDoPortfolio: tiradas(projetos),
    telasTiradas: tiradas(secoesEls),
  });
  mostrarValores();
  atualizarConta();

  const gerar = h('button', { class: 'botao chamar' }, icone('check'), 'Gerar proposta');
  const montarDireta = () => ({
    formato: 'direta',
    cliente: cliente.value,
    empresa: empresa.value,
    contato: lerWhatsApp(contato),
    validadeDias: validade.value,
    ...(validadeUteis.checked ? { validadeUteis: true } : {}),
    ...(prazo.value ? { prazoDias: prazo.value } : {}),
    direta: {
      titulo: dTitulo.value,
      subtitulo: dSubtitulo.value,
      intro: dIntro.value,
      itens: [...dItens.querySelectorAll('.item-direta')].map((l) => l.lerItem()).filter((x) => x.nome || x.valor),
      pacoteValor: dPacote.value,
      participacao: { intro: dParticipacao.value },
      etapas: linhasDe(dEtapas),
      observacoes: linhasDe(dObs),
      descontoPix: dPix.value,
    },
  });
  const montar = () => {
    if (formatoDireta.checked) return montarDireta();
    const marcados = [...servicosEls.values()].filter((x) => x.marcado.checked).map((x) => ({ id: x.s.id, ...(personalizada.checked ? { valor: x.valor.value } : {}), ...(personalizada.checked && x.qtd ? { quantidade: x.qtd.value } : {}) }));
    const texto = linhasDe(secaoTexto);
    return {
      cliente: cliente.value,
      empresa: empresa.value,
      contato: lerWhatsApp(contato),
      tipo: personalizada.checked ? 'personalizada' : 'generica',
      marcados,
      pacotes: lerPacotes().filter((x) => x.nome || x.ids.length),
      outros: outros.filter((o) => o.el.checked).map((o) => o.el.value),
      extras: [...extras.querySelectorAll('.extra')].map((l) => l.lerExtra()).filter((x) => x.nome),
      validadeDias: validade.value,
      ...(validadeUteis.checked ? { validadeUteis: true } : {}),
      ...(prazo.value ? { prazoDias: prazo.value } : {}),
      ...(minimo.value ? { contratoMinimoMeses: minimo.value } : {}),
      observacao: obs.value,
      portfolioIds: projetos.filter((x) => x.el.checked).map((x) => x.el.value),
      ocultar: secoesEls.filter((x) => !x.el.checked).map((x) => x.id),
      secoesPersonalizadas: texto.length ? [{ titulo: secaoTitulo.value, texto }] : [],
    };
  };
  gerar.addEventListener('click', async () => {
    const p = await executar(gerar, () => chamar('propostaNova', montar()), (x) => `Proposta ${x.numero} pronta para ${x.cliente.nome}`);
    if (!p) return;
    rascunho.limpar();
    fecharGaveta();
    Object.assign(filtroPropostas, { grupo: 'aberta', busca: '' });
    await irPara('propostas');
    abrirProposta(p.numero);
  });

  const mais_ = (rotulo, nova) => h('div', {}, h('button', { class: 'botao secundario pequeno', onclick: () => { const primeiro = nova(); mexeu(); primeiro.focus(); } }, icone('mais'), rotulo));
  const blocoFormato = bloco('Formato',
    h('div', { class: 'escolhas de-2' },
      caixinha(formatoCompleta, 'Completa', 'Várias telas, com opções, etapas e portfólio. O cliente escolhe uma opção.'),
      caixinha(formatoDireta, 'Direta', 'Uma página com itens e valores. O cliente marca o que quer.')));
  const deUmFormato = { completa: [], direta: [] };
  const so = (formato, el) => { deUmFormato[formato].push(el); return el; };
  const trocarFormato = () => {
    for (const el of deUmFormato.completa) el.hidden = formatoDireta.checked;
    for (const el of deUmFormato.direta) el.hidden = !formatoDireta.checked;
  };
  formatoCompleta.addEventListener('change', trocarFormato);
  formatoDireta.addEventListener('change', trocarFormato);

  corpo.append(...[
    rascunho.recuperado ? h('div', { class: 'faixa-aviso' }, h('span', {}, 'Recuperei o que você estava escrevendo da última vez.'),
      h('button', { class: 'botao secundario pequeno', onclick: () => { rascunho.limpar(); void novaProposta(); } }, 'Começar do zero')) : null,
    listaClientes,
    blocoFormato,
    op.modelos.length ? so('completa', bloco('Partir de um modelo', h('label', { class: 'campo' }, h('span', { class: 'so-leitor' }, 'Modelo'), modelo))) : null,
    bloco('Cliente', h('div', { class: 'linha-campos de-3' }, campo('Nome', cliente), campo('Empresa ou marca (opcional)', empresa), campo('WhatsApp', contato))),
    so('direta', bloco('Capa', h('div', { class: 'linha-campos' }, campo('Título', dTitulo), campo('Subtítulo (opcional)', dSubtitulo)), campo('O que está incluído, em uma frase', dIntro))),
    so('direta', bloco('Itens', dItens, mais_('Mais um item', novoItemDireta),
      h('div', { class: 'linha-campos' }, campo('Preço do pacote, com tudo marcado', dPacote), campo('Desconto no Pix, em %', dPix)), dConta)),
    so('completa', bloco('Opções, o cliente escolhe uma', op.servicos.length
      ? [caixinha(personalizada, 'Mudar os valores nesta proposta', 'A tabela de serviços não muda.'), listaServicos, pacotes, mais_('Montar pacote', novoPacote)]
      : semServicos())),
    so('completa', bloco('Adicionais', extras, mais_('Adicional avulso', novoExtra),
      outros.length ? h('div', {}, h('div', { class: 'categoria-nome' }, 'Peças a consultar'), h('p', { class: 'dica', style: { margin: '0 0 8px' } }, 'O cliente marca as peças que quer, sem preço. O pedido chega para você orçar à parte.'), h('div', { class: 'escolhas' }, outros.map((o) => o.rotulo))) : null)),
    bloco('Prazos', h('div', { class: 'linha-campos de-3' }, campo('Vale por (dias)', validade), campo('Pronto em (dias úteis)', prazo), so('completa', campo('Contrato mínimo (meses)', minimo))),
      caixinha(validadeUteis, 'Contar a validade em dias úteis'),
      so('completa', campo('Observação (opcional)', obs))),
    so('direta', bloco('Etapas e observações', campo('Como vocês participam', dParticipacao), campo('Etapas', dEtapas), campo('Observações', dObs))),
    so('completa', h('div', {},
      projetos.length ? abreEFecha('Portfólio', [h('p', { class: 'dica', style: { margin: '0 0 10px' } }, 'Desmarque o que não combina com este cliente. Sem nenhum, a tela de portfólio não aparece.'), h('div', { class: 'miniaturas' }, projetos.map((x) => x.rotulo))], false, plural(projetos.length, 'trabalho', 'trabalhos')) : null,
      abreEFecha('Telas da proposta', h('div', { class: 'escolhas' }, secoesEls.map((x) => x.rotulo)), false, plural(secoesEls.length, 'tela', 'telas')),
      abreEFecha('Uma seção sua', h('div', { class: 'formulario' }, campo('Título', secaoTitulo), campo('Texto', secaoTexto)), Boolean(secaoTexto.value)))),
  ].filter(Boolean));

  abrirGaveta({
    larga: true,
    chave: 'nova-proposta',
    titulo: 'Nova proposta',
    subtitulo: 'Depois de gerar, você vê como o cliente vê e publica.',
    miolo: corpo,
    pe: [h('button', { class: 'botao secundario', onclick: voltarGaveta }, 'Cancelar'), gerar],
  });
  trocarFormato();
  cliente.focus();
}

// ── CLIENTES ─────────────────────────────────────────────────────────────────

/**
 * Duas visões dos MESMOS clientes, porque são duas perguntas diferentes: a lista responde
 * "onde está o fulano", e o quadro responde "como está meu funil agora". Filtrar muda as duas.
 *
 * Mudar de etapa grava de onde o cliente veio — é o histórico que depois responde por que
 * alguém ficou parado em negociação desde agosto.
 */
const COR_DA_FASE = { proposta: 'cliente', briefing: 'cliente', producao: '', entrega: 'pronta', 'aguardando-pagamento': 'fila', vencida: 'atrasada', recusada: 'fila' };
const filtroClientes = { vista: 'lista', filtro: 'todos', busca: '', abertas: new Set() };
const temMensal = (c) => (c.contratos || []).some((x) => x.status !== 'encerrado');
const FILTROS_DE_CLIENTE = [
  ['todos', 'Todos', (c) => !c.arquivado],
  ['ativos', 'Ativos', (c) => !c.arquivado && c.ativo],
  ['mensais', 'Mensais', (c) => !c.arquivado && temMensal(c)],
  ['arquivados', 'Arquivados', (c) => Boolean(c.arquivado)],
];
/** Cartões à vista em cada etapa do quadro, antes do "Mostrar mais". */
const CARTOES_POR_ETAPA = 4;

/** Todos os clientes, arquivados também: a ficha abre de qualquer tela, não só do filtro da vez. */
async function lerClientes() {
  const [d, guardados] = await Promise.all([chamar('clientes', {}), chamar('clientes', { arquivados: true })]);
  return { ...d, lista: [...d.lista, ...guardados.lista] };
}

const ultimoContato = (c) => (c.contatos.length ? c.contatos.map((k) => k.em).sort().pop() : null);

/** Em que pé está o trabalho: o projeto aberto manda; sem ele, a proposta. */
function trabalhoDoCliente(c) {
  const fase = c.faseDoTrabalho;
  const projeto = (c.projetos || []).find((p) => p.status === 'aberto');
  if (projeto) return [reguaDaFase(faseDoProjeto(projeto)), fase && fase.fase !== 'producao' ? fase.rotulo.replace(' · ', ', ').toLowerCase() : ''];
  return fase ? [situacao(COR_DA_FASE[fase.fase] || '', fase.rotulo.replace(' · ', ', ')), ''] : [h('span', { class: 'sub' }, 'Nada em andamento'), ''];
}

async function telaClientes() {
  const d = await lerClientes();
  const pr = d.prospeccao;
  const f = filtroClientes;
  const tela = h('div', { class: 'tela' });
  const miolo = h('div', {});
  const casa = (c) => {
    const onde = semAcento([c.nome, c.empresa, ...(c.marcas || []).map((m) => m.nome), c.contato, soDigitos({ value: c.contato || '' }), c.instagram, c.cidade, ...c.propostas].join(' '));
    return semAcento(f.busca).trim().split(/\s+/).every((x) => onde.includes(x));
  };
  const doFiltro = () => d.lista.filter(FILTROS_DE_CLIENTE.find(([valor]) => valor === f.filtro)[2]);

  const linha = (c) => {
    const [trabalho, sub] = trabalhoDoCliente(c);
    const ultimo = ultimoContato(c);
    return h('tr', { onclick: () => abrirCliente(c.id) },
      h('td', {}, nomeLink(c.nome, null), h('small', {}, [c.pessoal ? 'você' : '', c.empresa, c.cidade].filter(Boolean).join(', '))),
      h('td', {}, d.rotulos[c.etapa], temMensal(c) || c.recorrente ? h('small', {}, [temMensal(c) ? 'mensal' : '', c.recorrente ? 'comprou de novo' : ''].filter(Boolean).join(', ')) : null),
      h('td', {}, trabalho, h('small', {}, sub || c.propostas.join(', '))),
      h('td', {}, c.contato || h('span', { class: 'sub' }, 'sem número')),
      h('td', { class: 'n' }, ultimo ? diaEMes(ultimo) : 'nenhum'));
  };

  const cartao = (c) => {
    const el = h('button', { class: 'cartao-do-quadro', draggable: true, onclick: () => abrirCliente(c.id) },
      h('strong', {}, c.nome), c.empresa ? h('small', {}, c.empresa) : null,
      h('span', { class: 'rodape' }, c.faseDoTrabalho && c.faseDoTrabalho.fase !== c.etapa ? h('span', {}, c.faseDoTrabalho.rotulo.replace(' · ', ', ')) : null, h('span', {}, ultimoContato(c) ? diaEMes(ultimoContato(c)) : 'sem contato')));
    el.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/plain', c.id);
      e.dataTransfer.effectAllowed = 'move';
      el.classList.add('arrastando');
    });
    el.addEventListener('dragend', () => el.classList.remove('arrastando'));
    return el;
  };

  const coluna = (etapa, vistos) => {
    const deles = vistos.filter((c) => c.etapa === etapa);
    const aVista = f.abertas.has(etapa) || deles.length <= CARTOES_POR_ETAPA + 1 ? deles : deles.slice(0, CARTOES_POR_ETAPA);
    const el = h('section', { dados: { etapa } }, h('h2', {}, d.rotulos[etapa], h('span', { class: 'conta' }, String(deles.length))),
      aVista.map(cartao),
      aVista.length < deles.length ? h('button', { class: 'link-suave', onclick: () => { f.abertas.add(etapa); pintar(); } }, `Mostrar mais ${deles.length - aVista.length}`) : null,
      deles.length ? null : h('p', { class: 'sub' }, 'Ninguém'));
    el.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      el.classList.add('alvo');
    });
    el.addEventListener('dragleave', (e) => { if (!el.contains(e.relatedTarget)) el.classList.remove('alvo'); });
    el.addEventListener('drop', (e) => {
      e.preventDefault();
      el.classList.remove('alvo');
      const id = e.dataTransfer.getData('text/plain');
      const c = d.lista.find((x) => x.id === id);
      if (!c || c.etapa === etapa) return;
      executar(null, () => chamar('clienteMover', { id, etapa }), `${c.nome}: ${d.rotulos[etapa]}`).then((r) => r && recarregar());
    });
    return el;
  };

  const pintar = () => {
    const base = doFiltro();
    const vistos = base.filter(casa);
    if (vistos.length) {
      return miolo.replaceChildren(...(f.vista === 'quadro'
        ? [h('div', { class: 'quadro-novo de-9' }, d.etapas.map((etapa) => coluna(etapa, vistos))), h('p', { class: 'sub' }, 'Arraste um cliente para mudar de etapa, ou mude na ficha dele.')]
        : [h('table', { class: 'tabela-nova clicavel clientes' },
            h('thead', {}, h('tr', {}, h('th', {}, 'Cliente'), h('th', {}, 'Etapa'), h('th', {}, 'Trabalho'), h('th', {}, 'WhatsApp'), h('th', { class: 'n' }, 'Último contato'))),
            h('tbody', {}, vistos.map(linha)))]));
    }
    if (!d.lista.length) return miolo.replaceChildren(nada('parado', 'Nenhum cliente ainda.', 'Cadastre o primeiro, ou crie uma proposta e ele entra sozinho.', h('button', { class: 'botao', onclick: () => novoCliente() }, icone('mais'), 'Novo cliente')));
    if (f.busca.trim()) {
      const noutro = f.filtro === 'arquivados' ? 'todos' : 'arquivados';
      const ha = d.lista.some((c) => FILTROS_DE_CLIENTE.find(([v]) => v === noutro)[2](c) && casa(c));
      return miolo.replaceChildren(nada('pensativo', 'Ninguém com esse nome aqui.', 'Procure por nome, empresa, cidade, WhatsApp, @ ou número da proposta.',
        ha ? h('button', { class: 'botao', onclick: () => mudar({ filtro: noutro }) }, noutro === 'todos' ? 'Ver em Todos' : 'Ver em Arquivados') : null,
        h('button', { class: 'botao secundario', onclick: limpar }, 'Limpar a busca')));
    }
    miolo.replaceChildren(nada('parado', { mensais: 'Nenhum cliente mensal.', arquivados: 'Nenhum cliente arquivado.', ativos: 'Nenhum trabalho em andamento.' }[f.filtro] || 'Ninguém aqui.', 'Veja os outros filtros aqui em cima.'));
  };

  const busca = h('input', { type: 'search', placeholder: 'Buscar', value: f.busca, 'aria-label': 'Buscar por nome, empresa, WhatsApp, cidade ou número da proposta', dados: { foco: 'busca' } });
  busca.addEventListener('input', () => { f.busca = busca.value; pintar(); });
  const limpar = () => { f.busca = ''; busca.value = ''; pintar(); busca.focus(); };
  const desenhar = () => {
    tela.replaceChildren(
      cabeca('Clientes', `${pr.semana} de ${pr.metaSemana} contatos na semana`, [
        busca,
        seletor('Ver clientes em', [['lista', 'Lista'], ['quadro', 'Quadro']], f.vista, (vista) => mudar({ vista })),
        h('button', { class: 'botao chamar', onclick: () => novoCliente() }, icone('mais'), 'Novo cliente'),
      ]),
      filtrosComConta(FILTROS_DE_CLIENTE.map(([valor, rotulo, serve]) => [valor, rotulo, d.lista.filter(serve).length]), f.filtro, (filtro) => mudar({ filtro })),
      miolo);
    pintar();
  };
  const mudar = (campos) => mantendoFoco(tela, () => { Object.assign(f, campos); desenhar(); });
  desenhar();
  return tela;
}

const NOMES_TIPO_REUNIAO = { meet: 'Google Meet', presencial: 'Presencial', ligacao: 'Ligação', whatsapp: 'WhatsApp' };
const NOMES_CANAL = { whatsapp: 'WhatsApp', instagram: 'Instagram', ligacao: 'Ligação', email: 'E-mail', presencial: 'Presencial', outro: 'Outro' };

/** `eu`: o cadastro de quem usa o app, pedido pelo Calendário; termina de volta nele. */
function novoCliente({ eu = false } = {}) {
  const campos = { nome: h('input', { type: 'text', value: eu ? MARCA_DO_APP.primeiroNome || MARCA_DO_APP.nome || '' : '' }), empresa: h('input', { type: 'text' }), contato: campoWhatsApp(), instagram: h('input', { type: 'text', placeholder: '@' }), cidade: h('input', { type: 'text' }) };
  const salvar = h('button', { class: 'botao chamar' }, icone('check'), 'Cadastrar');
  salvar.addEventListener('click', async () => {
    const c = await executar(salvar, () => chamar('clienteNovo', { ...Object.fromEntries(Object.entries(campos).map(([k, el]) => [k, k === 'contato' ? lerWhatsApp(el) : el.value])), pessoal: eu }), (x) => (eu ? 'Cadastro feito' : `${x.nome} entrou na lista`));
    if (!c) return;
    fecharGaveta();
    if (!eu) Object.assign(filtroClientes, { filtro: 'todos', busca: '' });
    irPara(eu ? 'calendario' : 'clientes');
  });
  abrirGaveta({
    titulo: eu ? 'O seu cadastro' : 'Novo cliente',
    subtitulo: eu ? 'Os projetos que são seus, como o do Instagram, ficam nele. Só o nome é preciso.' : 'Só o nome é preciso. O cliente entra em Novos.',
    miolo: h('div', { class: 'formulario' },
      h('label', { class: 'campo' }, 'Nome', campos.nome),
      h('label', { class: 'campo' }, 'Empresa', campos.empresa),
      h('label', { class: 'campo' }, 'WhatsApp', campos.contato),
      h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Instagram', campos.instagram), h('label', { class: 'campo' }, 'Cidade', campos.cidade))),
    pe: [salvar],
  });
  campos.nome.focus();
}

function novaMarca(c) {
  const nome = h('input', { type: 'text' });
  const instagram = h('input', { type: 'text', placeholder: '@' });
  const salvar = h('button', { class: 'botao chamar' }, icone('check'), 'Adicionar marca');
  salvar.addEventListener('click', () => {
    if (!nome.value.trim()) {
      nome.focus();
      return aviso('Escreva o nome da marca.', 'erro');
    }
    return executar(salvar, () => chamar('clienteMarcaNova', { id: c.id, nome: nome.value, instagram: instagram.value }), 'Marca adicionada').then((r) => r && (voltarGaveta(), recarregar()));
  });
  abrirGaveta({
    rotulo: c.nome,
    titulo: 'Nova marca',
    subtitulo: 'A empresa ou marca para quem você trabalha com este cliente.',
    miolo: h('div', { class: 'formulario' }, h('label', { class: 'campo' }, 'Nome', nome), h('label', { class: 'campo' }, 'Instagram (opcional)', instagram)),
    pe: [salvar],
  });
  nome.focus();
}

function marcarContato(c) {
  const tipo = h('select', {}, [['reativar', 'Chamar de volta'], ['oportunidade', 'Saber como está indo'], ['depoimento', 'Pedir depoimento']].map(([v, rot]) => h('option', { value: v }, rot)));
  const data = h('input', { type: 'date' });
  const marcar = h('button', { class: 'botao chamar' }, icone('check'), 'Marcar');
  marcar.addEventListener('click', () => executar(marcar, () => chamar('toqueNovo', { clienteId: c.id, tipo: tipo.value, data: data.value || null }), (x) => `Marcado para ${diaEMes(x.quando)}`).then((r) => r && (voltarGaveta(), recarregar())));
  abrirGaveta({
    rotulo: c.nome,
    titulo: 'Marcar próximo contato',
    subtitulo: 'No dia certo, ele aparece em Hoje com a mensagem pronta.',
    miolo: h('div', { class: 'formulario' }, h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Motivo', tipo), h('label', { class: 'campo' }, 'Quando (opcional)', data))),
    pe: [marcar],
  });
  tipo.focus();
}

async function abrirCliente(id, { seAberta = false } = {}) {
  const chave = `cliente|${id}`;
  const lido = await Promise.all([lerClientes(), chamar('reunioes', { clienteId: id }), chamar('propostas')]).catch((e) => aviso(e.message, 'erro'));
  if (!lido || (seAberta && !fichaAberta(chave))) return;
  const [d, reunioes, todasAsPropostas] = lido;
  const c = d.lista.find((x) => x.id === id);
  if (!c) return aviso('Este cliente não está mais na lista.', 'erro');
  const devolver = guardarFicha(chave);
  const atualizar = () => {
    if (fichaAberta(chave)) void abrirCliente(id, { seAberta: true });
    return recarregar();
  };
  /** Grava, esvazia os campos usados e redesenha: sem esvaziar, o texto salvo voltava ao campo. */
  const gravar = (botao, fn, sucesso, usados = []) => executar(botao, fn, sucesso).then((r) => {
    if (r === undefined || r === null) return;
    for (const el of usados) el.value = '';
    return atualizar();
  });
  const solto = (nome, props = {}) => h('input', { type: 'text', dados: { solto: nome }, ...props });

  const etapa = h('select', { dados: { foco: 'etapa' } }, d.etapas.map((e) => h('option', { value: e, selected: e === c.etapa }, d.rotulos[e])));
  etapa.addEventListener('change', () => executar(null, () => chamar('clienteMover', { id, etapa: etapa.value }), `${c.nome}: ${d.rotulos[etapa.value]}`).then((r) => {
    if (!r) etapa.value = c.etapa;
    else return atualizar();
  }));

  let numero = '';
  try { numero = lerWhatsApp({ value: c.contato || '' }).replace(/\D/g, ''); } catch { /* número incompleto: fica sem o botão, e o campo está em Dados do cadastro */ }
  const zap = numero ? h('button', { class: 'botao', onclick: () => executar(null, () => chamar('abrirLink', { url: `https://wa.me/${numero}` })) }, icone('chat'), 'Abrir no WhatsApp') : null;
  const falei = h('button', { class: `botao ${zap ? 'secundario' : ''}`, title: 'Registra um contato de hoje pelo WhatsApp', dados: { foco: 'falei' } }, icone('check'), 'Falei hoje');
  falei.addEventListener('click', () => gravar(falei, () => chamar('clienteContato', { id, canal: 'whatsapp', nota: '' }), 'Contato de hoje registrado'));

  // Trabalhos: projetos, mensais e propostas, cada um abre por cima e o Voltar traz de volta.
  const dele = todasAsPropostas.filter((p) => c.propostas.includes(p.numero));
  const trabalhos = [
    ...(c.projetos || []).map((p) => [h('div', { class: 'estica' }, nomeLink(p.nome, () => resumoDoProjeto(p.id))), situacaoDoProjeto(p)]),
    ...(c.contratos || []).map((ct) => [
      h('div', { class: 'estica' }, nomeLink(ct.servico, () => abrirContrato(ct.id)), h('small', {}, [ct.marca, `cobra dia ${ct.diaCobranca}`, ct.status !== 'ativo' ? ct.status : ''].filter(Boolean).join(', '))),
      h('div', { class: 'fim' }, `${semCentavos(real(ct.valor))} por mês`, ct.atrasados ? h('small', { class: 'perigo-texto' }, plural(ct.atrasados, 'mês em atraso', 'meses em atraso')) : null)]),
    ...dele.map((p) => {
      const [cor, texto] = situacaoDaProposta(p);
      return [h('div', { class: 'estica' }, nomeLink(`Proposta ${p.numero}`, () => abrirProposta(p.numero)), h('small', {}, valorDaProposta(p))), situacao(cor, texto)];
    }),
  ];

  const toques = (c.toques || []).map((x) => [
    h('span', { class: 'data' }, diaEMes(x.quando)),
    h('div', { class: 'estica' }, ROTULO_TOQUE[x.tipo] || x.rotulo),
    h('span', { class: 'botoes' }, botoesToque(x.id, atualizar))]);
  const marcar = h('button', { class: 'botao pequeno secundario', onclick: () => marcarContato(c) }, icone('mais'), 'Marcar');

  const canal = h('select', {}, d.canais.map((x) => h('option', { value: x }, NOMES_CANAL[x] || x)));
  const notaContato = solto('nota-contato');
  const registrar = h('button', { class: 'botao secundario' }, 'Registrar contato de hoje');
  registrar.addEventListener('click', () => gravar(registrar, () => chamar('clienteContato', { id, canal: canal.value, nota: notaContato.value }), 'Contato de hoje registrado', [notaContato]));

  const tipoReuniao = h('select', {}, Object.entries(NOMES_TIPO_REUNIAO).map(([v, rot]) => h('option', { value: v }, rot)));
  const quandoReuniao = h('input', { type: 'date', value: hojeISO() });
  const notaReuniao = solto('nota-reuniao');
  const transcricao = h('textarea', { rows: 4, placeholder: 'Cole aqui a transcrição do Meet', dados: { solto: 'transcricao' } });
  const guardar = h('button', { class: 'botao secundario' }, 'Guardar reunião');
  guardar.addEventListener('click', () => gravar(guardar, () => chamar('reuniaoNova', { clienteId: id, tipo: tipoReuniao.value, quando: quandoReuniao.value, anotacao: notaReuniao.value, transcricao: transcricao.value }), 'Reunião guardada', [notaReuniao, transcricao]));
  const copiarContexto = h('button', { class: 'botao secundario' }, icone('copiar'), 'Copiar o contexto');
  copiarContexto.addEventListener('click', () => executar(copiarContexto, async () => chamar('copiar', { texto: await chamar('reuniaoContexto', { clienteId: id }) }), 'Contexto copiado: briefing e reuniões num texto só'));

  const comBiel = MARCA_DO_APP.recursos.geradorDeArtes;
  const marcas = (c.marcas || []).map((m) => {
    const fora = m.ativo === false;
    const arquivar = h('button', { class: 'botao pequeno secundario', 'aria-label': `${fora ? 'Voltar' : 'Arquivar'} a marca ${m.nome}` }, fora ? 'Voltar' : 'Arquivar');
    arquivar.addEventListener('click', () => gravar(arquivar, () => chamar('clienteMarcaArquivar', { id, marcaId: m.id, ativo: fora }), fora ? `${m.nome} voltou` : `${m.nome} arquivada`));
    const propostasDela = (c.propostasPorMarca || {})[m.id] || [];
    return h('li', { class: 'linha marca-do-cliente', dados: { marca: m.id } },
      h('div', { class: 'estica' }, h('strong', {}, m.nome), h('small', {}, [fora ? 'arquivada' : '', m.instagram, propostasDela.length ? `propostas ${propostasDela.join(', ')}` : ''].filter(Boolean).join(', '))),
      arquivar,
      comBiel ? espacoNoBiel(id, m, undefined, atualizar) : null);
  });

  const marcasComPasta = (c.marcas || []).filter((m) => m.ativo !== false);
  const alvo = h('select', {}, marcasComPasta.length ? marcasComPasta.map((m) => h('option', { value: m.id }, m.nome)) : [h('option', { value: '' }, c.nome)]);
  const criarPastas = h('button', { class: 'botao secundario' }, 'Criar as pastas');
  criarPastas.addEventListener('click', () => gravar(criarPastas, () => chamar('drivePastas', { clienteId: id, marcaId: alvo.value || null }), 'Pastas prontas no Drive'));
  const onde = h('select', {}, [['feed', 'Conteúdo Feed'], ['patrocinado', 'Patrocinados'], ['fotos', 'Fotos'], ['identidade', 'Identidade Visual'], ['contrato', 'Contrato'], ['site', 'Site']].map(([v, rot]) => h('option', { value: v }, rot)));
  const subir = h('button', { class: 'botao secundario' }, icone('subir'), 'Mandar arquivo');
  subir.addEventListener('click', () => gravar(subir, () => chamar('driveSubir', { clienteId: id, marcaId: alvo.value || null, onde: onde.value }), (r) => (r ? `${r.nome} no Drive` : 'Nenhum arquivo escolhido')));
  const comPasta = marcasComPasta.filter((m) => m.drive && m.drive.url).concat(c.drive && c.drive.url ? [{ nome: c.nome, drive: c.drive }] : []);

  const nota = solto('nota');
  const anotar = h('button', { class: 'botao secundario' }, 'Anotar');
  anotar.addEventListener('click', () => gravar(anotar, () => chamar('clienteNota', { id, nota: nota.value }), 'Nota salva', [nota]));
  const historico = [
    ...c.contatos.map((k) => ({ em: k.em, titulo: `Contato por ${NOMES_CANAL[k.canal] || k.canal}`, texto: k.nota })),
    ...c.notas.map((n) => ({ em: n.em, titulo: 'Nota', texto: n.texto })),
    ...(c.movimentos || []).map((m) => ({ em: m.em, titulo: `Foi para ${d.rotulos[m.para] || m.para}`, texto: `antes em ${d.rotulos[m.de] || m.de}` })),
  ].sort((a, b) => String(b.em).localeCompare(String(a.em)));

  const campos = {};
  for (const k of ['nome', 'empresa', 'instagram', 'cidade']) campos[k] = h('input', { type: 'text', value: c[k] || '' });
  campos.contato = campoWhatsApp(c.contato);
  const souEu = h('input', { type: 'checkbox', checked: Boolean(c.pessoal) });
  const rascunho = ligarRascunho(chave, { ...campos, souEu: { el: souEu, ler: () => souEu.checked, aplicar: (v) => { souEu.checked = v; } } }, { mudamPorFora: ['empresa'] });
  const salvar = h('button', { class: 'botao secundario' }, 'Salvar dados');
  salvar.addEventListener('click', () => executar(salvar, () => chamar('clienteEditar', { id, campos: { ...Object.fromEntries(Object.entries(campos).map(([k, el]) => [k, k === 'contato' ? lerWhatsApp(el) : el.value])), pessoal: souEu.checked } }), 'Dados salvos').then((r) => {
    if (!r) return;
    rascunho.limpar();
    return atualizar();
  }));

  const arquivarCliente = h('button', { class: 'botao secundario' }, c.arquivado ? 'Tirar do arquivo' : 'Arquivar');
  arquivarCliente.addEventListener('click', () => executar(arquivarCliente, () => chamar('clienteArquivar', { id, arquivado: !c.arquivado }), c.arquivado ? 'De volta à lista' : 'Arquivado. O histórico fica.').then((r) => {
    if (r === undefined) return;
    voltarGaveta();
    return recarregar();
  }));

  const ultimo = ultimoContato(c);
  abrirGaveta({
    chave,
    rotulo: c.arquivado ? 'Arquivado' : c.pessoal ? 'Você' : null,
    titulo: c.nome,
    subtitulo: [c.empresa, c.cidade].filter(Boolean).join(', ') || null,
    miolo: [
      h('div', { class: 'linha-campos campos-da-tarefa' },
        h('label', { class: 'campo' }, 'Etapa', etapa),
        h('div', { class: 'campo-lido' }, 'Último contato', h('strong', {}, ultimo ? diaEMes(ultimo) : 'nenhum'))),
      h('div', { class: 'botoes passo' }, zap, falei, botaoPix({ clienteId: id }),
        h('button', { class: 'botao secundario', onclick: () => executar(null, () => perguntarSobre({ clienteId: id, titulo: c.nome })) }, 'Perguntar ao Claude')),
      trabalhos.length ? grupo('Trabalhos', emLinhas(trabalhos)) : null,
      grupo('Próximos contatos', toques.length ? emLinhas(toques) : h('p', { class: 'dica', style: { margin: 0 } }, 'Nada marcado. Eles nascem sozinhos ao publicar uma proposta e ao receber tudo.'), { fim: marcar }),
      h('div', { class: 'partes-da-ficha' },
        abreEFecha('Anotar um contato', h('div', { class: 'formulario' },
          h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Canal', canal), h('label', { class: 'campo' }, 'O que conversaram (opcional)', notaContato)),
          h('div', { class: 'botoes' }, registrar))),
        abreEFecha('Reuniões', [
          reunioes.length ? emLinhas(reunioes.map((r) => [
            h('div', { class: 'estica' }, h('strong', {}, r.titulo), r.anotacao ? h('div', {}, r.anotacao) : null,
              h('small', {}, [diaEMes(r.quando), NOMES_TIPO_REUNIAO[r.tipo], r.falas ? `${plural(r.falas, 'fala', 'falas')}: ${r.participantes.map((p) => p.nome).join(', ')}` : 'sem transcrição'].filter(Boolean).join(', '))),
            botaoApagar('esta reunião', 'reuniaoApagar', { id: r.id }, atualizar, { soIcone: true })])) : null,
          h('div', { class: 'formulario' },
            h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Tipo', tipoReuniao), h('label', { class: 'campo' }, 'Quando', quandoReuniao)),
            h('label', { class: 'campo' }, 'O que ficou combinado', notaReuniao),
            h('label', { class: 'campo' }, 'Transcrição (opcional)', transcricao),
            h('div', { class: 'botoes' }, guardar, copiarContexto)),
        ], false, reunioes.length ? String(reunioes.length) : null),
        abreEFecha('Marcas', [
          marcas.length ? h('ul', { class: 'linhas' }, marcas) : h('p', { class: 'dica' }, 'Nenhuma marca. É pessoa física, ou falta cadastrar a empresa dele.'),
          // Projeto sem marca usa o espaço do cliente: é o caso do Instagram de quem usa o app.
          comBiel ? espacoNoBiel(id, { id: null, nome: c.nome }, marcas.length ? 'Espaço no Biel dos projetos sem marca' : 'Espaço no Biel', atualizar) : null,
          h('div', { class: 'botoes', style: { 'margin-top': '12px' } }, h('button', { class: 'botao secundario', onclick: () => novaMarca(c) }, icone('mais'), 'Nova marca')),
        ], false, marcasComPasta.length ? marcasComPasta.map((m) => m.nome).join(', ') : null),
        abreEFecha('Pastas e arquivos no Drive', [
          comPasta.length ? h('div', { class: 'botoes', style: { 'margin-bottom': '12px' } }, comPasta.map((m) => h('button', { class: 'botao pequeno secundario', onclick: () => executar(null, () => chamar('abrirLink', { url: m.drive.url })) }, icone('abrir'), m.nome)))
            : h('p', { class: 'dica' }, 'Sem pastas ainda. O app cria Material Apoio, Criativos e Documentos.'),
          h('div', { class: 'formulario' },
            h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Marca', alvo), h('label', { class: 'campo' }, 'Mandar para', onde)),
            h('div', { class: 'botoes' }, subir, criarPastas)),
        ], false, comPasta.length ? 'pasta criada' : null),
        abreEFecha('Notas e histórico', [
          historico.length ? emLinhas(historico.map((x) => [h('span', { class: 'data' }, diaEMes(x.em)), h('div', { class: 'estica' }, x.titulo, x.texto ? h('small', {}, x.texto) : null)])) : null,
          h('div', { class: 'linha-acao' }, h('label', { class: 'campo' }, 'Nova nota', nota), anotar),
        ], false, historico.length ? String(historico.length) : null),
        abreEFecha('Dados do cadastro', h('div', { class: 'formulario' },
          avisoDeRascunho(rascunho),
          h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Nome', campos.nome), h('label', { class: 'campo' }, 'Empresa', campos.empresa)),
          h('label', { class: 'campo' }, 'WhatsApp', campos.contato),
          h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Instagram', campos.instagram), h('label', { class: 'campo' }, 'Cidade', campos.cidade)),
          h('label', { class: 'escolha' }, souEu, h('div', { class: 'texto' }, h('strong', {}, 'Sou eu'), h('span', {}, 'Marca este cliente como você. O que é seu também é cobrado em Hoje.'))),
          h('div', { class: 'botoes' }, salvar)), rascunho.recuperado)),
    ],
    pe: [
      botaoApagar('este cliente', 'clienteApagar', { id }, () => { voltarGaveta(); return recarregar(); }, { pequeno: false, pergunta: `Apagar ${c.nome} de vez? Só dá para apagar quem não tem proposta, projeto nem contrato.` }),
      arquivarCliente,
    ],
    aoVoltar: () => void abrirCliente(id, { seAberta: true }),
  });
  devolver();
}

// ── OPERAÇÃO (o painel do item 12) ───────────────────────────────────────────

/**
 * Para onde cada número leva — o plano exige que clicar em "3 demandas atrasadas" abra
 * exatamente essas três.
 */
function irParaOperacao(l) {
  if (l.destino === 'equipe') {
    Object.assign(filtroProjetos, { visao: 'equipe', aberto: null });
    return irPara('projetos');
  }
  if (l.destino === 'projetos') {
    const f = l.filtro || {};
    Object.assign(filtroProjetos, {
      aberto: null,
      busca: '',
      visao: l.filtro ? 'tarefas' : 'projetos',
      tarefa: f.atrasadas ? 'atrasadas' : f.hoje ? 'hoje' : f.etapa ? `etapa:${f.etapa}` : 'todas',
    });
    return irPara('projetos');
  }
  if (l.destino === 'inicio') return irPara('inicio');
  return irPara(l.destino);
}

/** Pergunte ao app: as perguntas que ele sabe responder com o que está na base. */
async function abrirPerguntas(id = null) {
  const campo = h('input', { type: 'text', placeholder: 'quem precisa de mim hoje?' });
  const resposta = h('div', { 'aria-live': 'polite' });
  const botoesDe = (sugestoes) => h('div', { class: 'opcoes-empilhadas' }, sugestoes.map((s) =>
    h('button', { class: 'botao secundario', onclick: () => chamar('assistente', { id: s.id }).then(mostrar) }, emFala(s.rotulo))));
  const mostrar = (r) => {
    if (!r) return;
    if (!r.entendeu) return resposta.replaceChildren(h('p', { class: 'dica', style: { margin: '0 0 8px' } }, campo.value.trim() ? 'Ainda não sei responder isso. Sei estas:' : 'Sei responder estas:'), botoesDe(r.sugestoes));
    resposta.replaceChildren(grupo(emFala(r.titulo), r.linhas.length
      ? emLinhas(r.linhas.map((l) => [h('div', { class: 'estica' }, l.destino ? nomeLink(emFala(l.texto), () => { fecharGaveta(); irParaOperacao({ destino: l.destino, filtro: l.filtro }); }) : emFala(l.texto))]))
      : h('p', { class: 'dica', style: { margin: 0 } }, emFala(r.vazio))),
    h('button', { class: 'botao pequeno secundario', onclick: () => { campo.value = ''; perguntar_(); } }, 'Outra pergunta'));
  };
  const perguntar_ = () => chamar('assistente', { texto: campo.value }).then(mostrar).catch((erro) => aviso(erro.message, 'erro'));
  campo.addEventListener('keydown', (e) => { if (e.key === 'Enter') perguntar_(); });
  abrirGaveta({
    titulo: 'Perguntar',
    subtitulo: 'O app responde com o que está na sua base',
    miolo: [
      h('div', { class: 'linha-acao', style: { margin: '0 0 18px' } }, h('label', { class: 'campo' }, 'Sua pergunta', campo), h('button', { class: 'botao', onclick: perguntar_ }, 'Perguntar')),
      resposta,
    ],
  });
  if (id) mostrar(await chamar('assistente', { id }));
  else perguntar_();
  campo.focus();
}

async function telaOperacao() {
  const d = await chamar('inicio');
  const p = d.painel;

  const bloco = (titulo, destino, linhas) => {
    const el = h('section', { class: 'cartao bloco-operacao' },
      h('h2', {}, nomeLink(titulo, null)),
      h('ul', { class: 'painel' }, linhas.map(([rotulo, valor, alerta]) =>
        h('li', {}, h('strong', {}, rotulo), h('span', { class: alerta ? 'perigo-texto' : '' }, valor)))));
    el.addEventListener('click', () => irParaOperacao({ destino }));
    return el;
  };

  const blocos = h('div', { class: 'grade tres' },
    bloco('Vendas', 'propostas', [
      ['Propostas abertas', String(p.vendas.abertas)],
      ['Na mesa', p.vendas.naMesa.unico || p.vendas.naMesa.mensal ? dinheiroDuplo(p.vendas.naMesa) : 'nada'],
      ['Aceites para confirmar', String(p.vendas.aguardandoAceite), p.vendas.aguardandoAceite > 0],
      ['Valor médio', d.numeros.ticketMedioUnico ? real(d.numeros.ticketMedioUnico) : 'sem vendas'],
      ['Abertas pelo cliente', `${p.vendas.abertasPeloCliente} de ${p.vendas.enviadas}`],
      ['Conversão', p.vendas.conversao === null ? 'sem vendas' : `${p.vendas.conversao}%`],
      ['Clientes novos na fila', String(p.vendas.clientesNovos)],
    ]),
    bloco('Produção', 'projetos', [
      ['Projetos ativos', String(p.projetos.ativos)],
      ['Tarefas abertas', String(p.projetos.demandasAbertas)],
      ['Para entregar hoje', String(p.projetos.paraHoje), p.projetos.paraHoje > 0],
      ['Atrasadas', String(p.projetos.atrasadas), p.projetos.atrasadas > 0],
      ['Em revisão interna', String(p.projetos.emRevisao)],
      ['Esperando o cliente', String(p.projetos.aguardandoCliente)],
    ]),
    bloco('Equipe', 'equipe', [
      ['Comigo', String(p.delegacao.comigo)],
      ['Com designers', String(p.delegacao.comDesigners)],
      ['Designers ativos', String(p.delegacao.designersAtivos)],
      ['Lotados', String(p.delegacao.lotados), p.delegacao.lotados > 0],
      ['Atrasadas com eles', String(p.delegacao.atrasadasComEles), p.delegacao.atrasadasComEles > 0],
      ['A pagar', real(p.delegacao.aPagar)],
    ]),
    bloco('Dinheiro', 'mensais', [
      ['A receber de projetos', real(p.dinheiro.aReceberDeProjetos)],
      ['Recorrente por mês', real(p.dinheiro.recorrenteAtivo)],
      ['Previsto este mês', real(p.dinheiro.previstoNoMes)],
      ['Recebido este mês', real(p.dinheiro.recebidoNoMes)],
      ['Mensalidades em atraso', real(p.dinheiro.mensalidadesEmAtraso), p.dinheiro.mensalidadesEmAtraso > 0],
    ]),
    bloco('Pós-venda', 'clientes', [
      ['Clientes em pós-venda', String(p.posVenda.emPosVenda)],
      ['Recorrentes', String(p.posVenda.recorrentes)],
      ['Depoimentos para pedir', String(p.posVenda.depoimentos), p.posVenda.depoimentos > 0],
      ['Oportunidades', String(p.posVenda.oportunidades)],
      ['Para reativar', String(p.posVenda.paraReativar)],
    ]),
    bloco('Hoje', 'inicio', [
      ['Pendências do dia', String(p.hojeTem), p.hojeTem > 0],
      ['Contatos hoje', `${d.prospeccao.hoje}/${d.prospeccao.metaHoje}`],
      ['Contatos na semana', `${d.prospeccao.semana}/${d.prospeccao.metaSemana}`],
      ['Envios esperando resposta', String(p.projetos.enviosNoAr)],
    ]),
  );

  const meu = d.meu && d.meu.placar
    ? grupo('Projeto seu', [
        emLinhas(d.meu.projetos.filter((x) => x.status === 'aberto').map((x) => [
          h('div', { class: 'estica' }, nomeLink(x.nome, () => abrirProjeto(x.id)),
            h('small', { class: x.atrasadas || x.parado >= 7 ? 'perigo-texto' : '' }, [x.atrasadas ? plural(x.atrasadas, 'atrasada', 'atrasadas') : '', x.semPrazo ? `${x.semPrazo} sem data` : '', `parado há ${x.parado} ${x.parado === 1 ? 'dia' : 'dias'}`].filter(Boolean).join(' · ')))])),
        h('p', { class: d.meu.placar.entregas ? 'sub' : 'sub perigo-texto', style: { margin: '8px 0 0' } }, emFala(d.meu.placar.frase)),
      ], { fim: h('button', { class: 'link-suave', onclick: () => abrirPerguntas('meu') }, 'Ver os meus') })
    : null;
  const combinados = d.proximosToques.length
    ? grupo('Próximos contatos combinados', emLinhas(d.proximosToques.slice(0, 8).map((x) => [
        h('span', { class: 'data' }, diaEMes(x.quando)),
        h('div', { class: 'estica' }, nomeLink(x.cliente, () => abrirCliente(x.clienteId)), h('small', {}, [ROTULO_TOQUE[x.tipo] || x.rotulo, x.propostaNumero].filter(Boolean).join(' · ')))])))
    : null;

  return h('div', { class: 'tela' },
    cabeca('Operação', 'O que pede você e como estão os números.', [
      h('button', { class: 'botao secundario', onclick: () => perguntarSobre({ titulo: 'Minha operação' }) }, icone('chat'), 'Perguntar ao Claude'),
      h('button', { class: 'botao secundario', onclick: () => abrirPerguntas() }, 'Perguntar'),
    ]),
    d.linhasDoPainel.length
      ? grupo('Pede ação agora', h('div', { class: 'pedindo' }, d.linhasDoPainel.map((l) =>
          h('button', { class: `aviso-painel u${l.urgencia}`, onclick: () => irParaOperacao(l) }, h('b', {}, String(l.valor)), emFala(l.rotulo)))))
      : null,
    numerosEmFila([
      ['Na mesa', semCentavos(dinheiroDuplo(p.vendas.naMesa))],
      ['A receber de projetos', semCentavos(real(p.dinheiro.aReceberDeProjetos))],
      ['Por mês', semCentavos(real(p.dinheiro.recorrenteAtivo))],
      ['Tarefas abertas', String(p.projetos.demandasAbertas)],
    ]),
    meu || combinados ? h('div', { class: 'grade duas' }, combinados, meu) : null,
    abreEFecha('Todos os números', blocos));
}

// ── PROJETOS E TAREFAS (o núcleo chama a tarefa de demanda) ──────────────────

const filtroProjetos = { aberto: null, visao: 'projetos', vista: 'lista', filtro: 'abertos', ordem: 'prazo', tarefa: 'todas', busca: '', aba: 'tarefas', tarefasEm: 'lista' };

/** A página do projeto; com um briefing, já na aba dele e com ele à vista. */
async function abrirProjeto(id, briefingId = null) {
  fecharGaveta();
  Object.assign(filtroProjetos, { aberto: id, visao: 'projetos', aba: briefingId ? 'briefing' : 'tarefas' });
  await irPara('projetos');
  const cartao = briefingId ? document.getElementById(`briefing-${briefingId}`) : null;
  if (!cartao) return;
  cartao.scrollIntoView({ block: 'center' });
}
// Os formatos de peça (social media) e o dono padrão de toda demanda — os mesmos nomes do
// núcleo, escritos aqui porque a janela não alcança o núcleo, só a ponte.
const FORMATOS = { estatico: 'Estático', carrossel: 'Carrossel', 'capa-reels': 'Capa de Reels', storys: 'Storys' };
const formatosDe = (d) => (d.formatos || []).map((f) => FORMATOS[f]).filter(Boolean).join(' + ');
const responsavelPadrao = () => MARCA_DO_APP.eu;
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/** Em que pé o projeto está, contado das tarefas dele: não é um campo, então nunca fica para trás. */
const FASES = ['Na fila', 'Em produção', 'Com o cliente', 'Para entregar'];
function faseDoProjeto(p) {
  const tem = (...etapas) => p.demandas.some((t) => etapas.includes(t.etapa));
  const { total, prontas } = p.andamento;
  if (total && prontas === total) return 3;
  if (tem('fazendo', 'revisao', 'ajustes')) return 1;
  if (tem('com-cliente')) return 2;
  return prontas ? 1 : 0;
}
const reguaDaFase = (fase, comNome = true) =>
  h('span', { class: `regua f${fase}` }, h('span', { 'aria-hidden': 'true' }, FASES.map((_, i) => h('i', { class: i <= fase ? 'cheia' : '' }))), comNome ? FASES[fase] : null);
function situacaoDoProjeto(p) {
  if (p.status === 'concluido') return situacao('pronta', 'Entregue');
  if (p.status === 'pausado') return situacao('fila', 'Pausado');
  return reguaDaFase(faseDoProjeto(p));
}
const atrasoDoProjeto = (p) => (p.status === 'aberto' && p.andamento.atrasadas ? h('small', { class: 'perigo-texto' }, plural(p.andamento.atrasadas, 'tarefa atrasada', 'tarefas atrasadas')) : null);

/** As tarefas de um projeto no formato das listas, que juntam tarefas de vários. */
const tarefasDe = (p, hoje) => p.demandas.map((t) => ({ ...t, projetoId: p.id, projeto: p.nome, cliente: p.cliente, atrasada: Boolean(t.prazo && t.prazo < hoje && t.etapa !== 'pronto') }));
const porPrazo = (a, b) => (a.prazo || '9999').localeCompare(b.prazo || '9999');
const quemFazADe = (t) => (t.designerId || t.responsavel ? t.quemFaz : responsavelPadrao());
const prioridadeFalada = (t) => (t.prioridade && t.prioridade !== 'normal' ? `prioridade ${t.prioridade}` : '');
const custoFalado = (t) => (t.custo ? semCentavos(real(t.custo)) : '');

/** A última arte guardada no projeto. */
function arteDoProjeto(p) {
  const artes = p.demandas.flatMap((t) => (t.versoes || []).map((v) => ({ em: String(v.em || v.criadaEm || ''), arte: (v.imagens && v.imagens[0]) || v.imagem }))).filter((x) => x.arte);
  return artes.length ? artes.sort((a, b) => b.em.localeCompare(a.em))[0].arte : null;
}
const miniDoProjeto = (p) => {
  const arte = arteDoProjeto(p);
  return arte ? h('img', { class: 'mini', src: `${enderecoLocal}/${arte}`, alt: '', loading: 'lazy' }) : h('span', { class: 'mini vazia', 'aria-hidden': 'true' });
};

const FILTROS_DE_PROJETO = [
  ['abertos', 'Abertos', (p) => p.status === 'aberto'],
  ['atrasados', 'Atrasados', (p) => p.status === 'aberto' && (p.andamento.atrasado || p.andamento.atrasadas > 0), 'atrasada'],
  ['cliente', 'Com o cliente', (p) => p.status === 'aberto' && p.andamento.comCliente > 0, 'cliente'],
  ['pausados', 'Pausados', (p) => p.status === 'pausado', 'fila'],
  ['concluidos', 'Concluídos', (p) => p.status === 'concluido', 'pronta'],
  ['todos', 'Todos', () => true],
];

const FILTROS_DE_TAREFA = [
  ['todas', 'Abertas', () => true],
  ['atrasadas', 'Atrasadas', (t) => t.atrasada, 'atrasada'],
  ['hoje', 'Para hoje', (t, hoje) => t.prazo === hoje],
  ['comigo', 'Comigo', (t) => !t.designerId],
  ['designers', 'Com designers', (t) => Boolean(t.designerId)],
  ['etapa:revisao', 'Em revisão', (t) => t.etapa === 'revisao'],
  ['etapa:com-cliente', 'Com o cliente', (t) => t.etapa === 'com-cliente', 'cliente'],
  ['sem-prazo', 'Sem prazo', (t) => !t.prazo],
];

/** O filtro escolhido e a lista dele: o número do botão é sempre o tamanho do que ele abre. */
function filtrosDeTarefa(d) {
  const abertas = d.todasDemandas.filter((t) => t.etapa !== 'pronto');
  const prontas = d.todasDemandas.filter((t) => t.etapa === 'pronto');
  const filtros = FILTROS_DE_TAREFA.map(([valor, rotulo, serve, cor]) => ({ valor, rotulo, cor, lista: abertas.filter((t) => serve(t, d.hoje)) }));
  filtros.push({ valor: 'prontas', rotulo: 'Prontas', cor: 'pronta', lista: prontas });
  const atual = filtroProjetos.tarefa;
  if (!filtros.some((f) => f.valor === atual)) {
    const [tipo, id] = atual.split(':');
    const pessoa = tipo === 'designer' ? d.equipe.find((x) => x.id === id) : null;
    if (pessoa) filtros.push({ valor: atual, rotulo: `Com ${pessoa.nome}`, lista: abertas.filter((t) => t.designerId === id) });
    else if (tipo === 'etapa' && d.rotulos[id]) filtros.push({ valor: atual, rotulo: d.rotulos[id], lista: abertas.filter((t) => t.etapa === id) });
    else filtroProjetos.tarefa = 'todas';
  }
  return filtros.filter((f) => f.lista.length || f.valor === 'todas' || f.valor === filtroProjetos.tarefa);
}

async function telaProjetos() {
  const d = await chamar('projetos', { status: null });
  const aberto = filtroProjetos.aberto ? d.lista.find((p) => p.id === filtroProjetos.aberto) : null;
  if (aberto) return paginaDoProjeto(aberto, d);
  filtroProjetos.aberto = null;

  const f = filtroProjetos;
  const tela = h('div', { class: 'tela' });
  const miolo = h('div', {});
  const casa = (...partes) => {
    const onde = semAcento(partes.join(' '));
    return semAcento(f.busca).trim().split(/\s+/).every((x) => onde.includes(x));
  };
  // Só o miolo muda enquanto se digita: redesenhar o campo tirava o cursor dele a cada letra.
  const pintar = () => miolo.replaceChildren(...[].concat(f.visao === 'equipe' ? tabelaDaEquipe(d) : f.visao === 'tarefas' ? listaDeTarefas(d, casa, limpar) : listaDeProjetos(d, casa, limpar, mudar)).filter(Boolean));
  const busca = h('input', { type: 'search', placeholder: 'Buscar', value: f.busca, 'aria-label': f.visao === 'tarefas' ? 'Buscar tarefa, projeto ou cliente' : 'Buscar projeto ou cliente', dados: { foco: 'busca' } });
  busca.addEventListener('input', () => { f.busca = busca.value; pintar(); });
  const limpar = () => { f.busca = ''; busca.value = ''; pintar(); busca.focus(); };

  const desenhar = () => {
    const abertas = d.todasDemandas.filter((t) => t.etapa !== 'pronto').length;
    const comQuadro = f.visao === 'projetos' && ['abertos', 'atrasados', 'cliente'].includes(f.filtro);
    const acao = f.visao === 'equipe'
      ? h('button', { class: 'botao chamar', onclick: () => novoDesigner() }, icone('mais'), 'Novo designer')
      : h('button', { class: 'botao chamar', onclick: () => novoProjeto(d) }, icone('mais'), 'Novo projeto');
    tela.replaceChildren(
      cabeca('Projetos', null, [
        f.visao === 'equipe' ? null : busca,
        comQuadro ? seletor('Ver projetos em', [['lista', 'Lista'], ['quadro', 'Quadro']], f.vista, (vista) => mudar({ vista })) : null,
        f.visao === 'projetos' ? botaoCriarInstagram(d) : null,
        acao,
      ].filter(Boolean)),
      h('div', { class: 'barra-da-tela' },
        seletor('Ver', [['projetos', 'Projetos'], ['tarefas', 'Tarefas', abertas], ['equipe', 'Equipe']], f.visao, (visao) => mudar({ visao })),
        f.visao === 'projetos' ? filtrosComConta(FILTROS_DE_PROJETO.map(([valor, rotulo, serve, cor]) => [valor, rotulo, d.lista.filter(serve).length, cor]), f.filtro, (filtro) => mudar({ filtro })) : null,
        f.visao === 'tarefas' ? filtrosComConta(filtrosDeTarefa(d).map((x) => [x.valor, x.rotulo, x.lista.length, x.cor]), f.tarefa, (tarefa) => mudar({ tarefa })) : null),
      miolo);
    pintar();
  };
  const mudar = (campos) => mantendoFoco(tela, () => { Object.assign(f, campos); desenhar(); });
  desenhar();
  return tela;
}

const nadaComEsseNome = (o_que, limpar) => nada('pensativo', `${o_que} com esse nome.`, 'Tente outro nome ou limpe a busca.', h('button', { class: 'botao secundario', onclick: limpar }, 'Limpar a busca'));

/** As vendas que ainda não viraram projeto, cada uma com o seu botão. */
function faixaSemProjeto(d) {
  const lista = d.propostasSemProjeto;
  if (!lista.length) return null;
  const botao = (p, rotulo) => {
    const b = h('button', { class: 'botao pequeno secundario' }, rotulo);
    b.addEventListener('click', () => executar(b, () => chamar('projetoDaProposta', { numero: p.numero }), 'Projeto aberto').then((r) => r && recarregar()));
    return b;
  };
  if (lista.length === 1) {
    return h('div', { class: 'faixa-aviso' }, h('span', {}, h('strong', {}, lista[0].cliente), ` fechou a proposta ${lista[0].numero} e ainda não tem projeto.`), botao(lista[0], 'Abrir o projeto'));
  }
  return h('div', { class: `faixa-aviso ${lista.length > 2 ? 'varias' : ''}` }, h('span', {}, h('strong', {}, `${lista.length} propostas fechadas`), ' ainda sem projeto. Abrir o de:'),
    h('div', { class: 'botoes' }, lista.map((p) => botao(p, p.cliente))));
}

function listaDeProjetos(d, casa, limpar, mudar) {
  const f = filtroProjetos;
  const doFiltro = d.lista.filter((FILTROS_DE_PROJETO.find(([valor]) => valor === f.filtro) || FILTROS_DE_PROJETO[0])[2]);
  const vistos = doFiltro.filter((p) => casa(p.nome, p.cliente));
  const ordens = { prazo: porPrazo, nome: (a, b) => a.nome.localeCompare(b.nome, 'pt-BR'), fase: (a, b) => faseDoProjeto(b) - faseDoProjeto(a) || porPrazo(a, b) };
  vistos.sort(ordens[f.ordem]);
  const faixa = faixaSemProjeto(d);

  if (!vistos.length) {
    const novo = h('button', { class: 'botao', onclick: () => novoProjeto(d) }, icone('mais'), 'Novo projeto');
    return [faixa, !d.lista.length
      ? nada('parado', 'Nenhum projeto ainda.', 'O projeto nasce sozinho quando você confirma o fechamento de uma proposta.', novo)
      : f.busca.trim() && doFiltro.length ? nadaComEsseNome('Nenhum projeto', limpar)
        : nada(f.filtro === 'atrasados' ? 'feliz' : 'parado', { atrasados: 'Nenhum projeto atrasado.', cliente: 'Nada esperando o cliente.', pausados: 'Nenhum projeto pausado.', concluidos: 'Nenhum projeto entregue ainda.' }[f.filtro] || 'Nenhum projeto aberto.', f.filtro === 'concluidos' ? 'Os projetos finalizados ficam guardados aqui.' : 'Veja os outros filtros aqui em cima.')];
  }

  // Poucas artes no meio de muitas molduras vazias só atrapalham a leitura.
  const comArte = vistos.filter(arteDoProjeto).length * 2 >= vistos.length;
  if (f.vista === 'quadro' && ['abertos', 'atrasados', 'cliente'].includes(f.filtro)) {
    return [faixa, h('div', { class: 'quadro-novo de-4' }, FASES.map((nome, fase) => {
      const deles = vistos.filter((p) => faseDoProjeto(p) === fase);
      return h('section', {}, h('h2', {}, reguaDaFase(fase, false), nome, h('span', { class: 'conta' }, String(deles.length))),
        deles.map((p) => h('button', { class: 'cartao-do-quadro', onclick: () => resumoDoProjeto(p.id) },
          h('span', { class: 'com-mini' }, comArte ? miniDoProjeto(p) : null, h('span', {}, h('strong', {}, p.nome), h('small', {}, p.cliente))),
          h('span', { class: 'rodape' },
            p.andamento.atrasadas ? h('span', { class: 'perigo-texto' }, plural(p.andamento.atrasadas, 'atrasada', 'atrasadas')) : h('span', {}, `${p.andamento.prontas} de ${p.andamento.total}`),
            h('span', { class: p.andamento.atrasado ? 'perigo-texto' : '' }, prazoFalado(p.prazo, d.hoje))))),
        deles.length ? null : h('p', { class: 'sub' }, 'Nenhum'));
    }))];
  }

  const coluna = (ordem, rotulo, seta, classe = '') => h('th', { class: classe, 'aria-sort': f.ordem === ordem ? (seta === '↓' ? 'descending' : 'ascending') : null },
    h('button', { dados: { foco: `ordem-${ordem}` }, onclick: () => mudar({ ordem }) }, rotulo, f.ordem === ordem ? h('i', { 'aria-hidden': 'true' }, seta) : null));
  const comProxima = vistos.some((p) => p.status !== 'concluido');
  const linha = (p) => {
    const a = p.andamento;
    const proxima = p.status === 'concluido' ? null : tarefasDe(p, d.hoje).filter((t) => t.etapa !== 'pronto').sort(porPrazo)[0];
    // O clique do nome sobe para a linha: a linha inteira é o alvo do mouse, e o nome, o do teclado.
    return h('tr', { onclick: () => resumoDoProjeto(p.id) },
      h('td', {}, h('div', { class: 'com-mini' }, comArte ? miniDoProjeto(p) : null, h('div', {}, nomeLink(p.nome, null), h('small', {}, p.cliente)))),
      h('td', {}, situacaoDoProjeto(p), atrasoDoProjeto(p)),
      !comProxima ? null : h('td', {}, proxima ? [proxima.titulo, h('small', {}, proxima.prazo ? `${proxima.atrasada ? 'venceu ' : ''}${prazoFalado(proxima.prazo, d.hoje)}` : 'sem prazo')]
        : h('small', {}, p.status === 'concluido' ? '' : a.total ? 'Tudo pronto' : 'Nenhuma tarefa ainda')),
      h('td', { class: 'n' }, a.total ? `${a.prontas} de ${a.total}` : ''),
      h('td', { class: `n ${a.atrasado ? 'perigo-texto' : ''}` }, p.prazo ? diaEMes(p.prazo) : 'sem prazo'));
  };
  return [faixa, h('table', { class: 'tabela-nova clicavel projetos' },
    h('thead', {}, h('tr', {}, coluna('nome', 'Projeto', '↑'), coluna('fase', 'Situação', '↓'), comProxima ? h('th', {}, 'Próxima tarefa') : null, h('th', { class: 'n' }, 'Prontas'), coluna('prazo', 'Entrega', '↑', 'n'))),
    h('tbody', {}, vistos.map(linha)))];
}

/** As tarefas de todos os projetos abertos, por prazo. */
function listaDeTarefas(d, casa, limpar) {
  const { lista } = filtrosDeTarefa(d).find((x) => x.valor === filtroProjetos.tarefa);
  const vistas = lista.filter((t) => casa(t.titulo, t.cliente, t.projeto, t.quemFaz));
  if (vistas.length) {
    return h('ul', { class: 'linhas' }, vistas.map((t) => linhaDaTarefa(t, {
      hoje: d.hoje,
      rotulos: d.rotulos,
      sub: [t.cliente, t.projeto, t.designerId || t.responsavel ? t.quemFaz : '', prioridadeFalada(t), custoFalado(t)],
    })));
  }
  if (lista.length) return nadaComEsseNome('Nenhuma tarefa', limpar);
  return filtroProjetos.tarefa === 'todas'
    ? nada('feliz', 'Nenhuma tarefa aberta.', 'As tarefas ficam dentro dos projetos. Abra um projeto para criar a próxima.')
    : nada('feliz', 'Nenhuma tarefa aqui.', 'Nada com esse filtro agora.');
}

/** Olhar o projeto sem sair da lista: em que pé está, e a etapa de cada tarefa à mão. */
async function resumoDoProjeto(id, { seAberta = false } = {}) {
  const chave = `projeto|${id}`;
  const d = await chamar('projetos', { status: null });
  if (seAberta && !fichaAberta(chave)) return;
  const p = d.lista.find((x) => x.id === id);
  if (!p) return;
  const devolver = guardarFicha(chave);
  const a = p.andamento;
  const tarefas = tarefasDe(p, d.hoje).sort((x, y) => Number(x.etapa === 'pronto') - Number(y.etapa === 'pronto') || porPrazo(x, y));
  const atualizar = () => { if (fichaAberta(chave)) void resumoDoProjeto(id, { seAberta: true }); return recarregar(); };
  const linha = (t) => {
    const etapa = seletorDeEtapa(d, t, atualizar);
    etapa.setAttribute('aria-label', `Etapa de ${t.titulo}`);
    etapa.dataset.foco = `etapa-${t.id}`;
    return h('li', { class: 'linha' },
      h('div', { class: 'estica' }, nomeLink(t.titulo, () => abrirDemanda(p.id, t.id)),
        h('small', { class: t.atrasada ? 'perigo-texto' : '' }, t.etapa === 'pronto' ? 'pronta' : `${t.atrasada ? 'venceu ' : ''}${prazoFalado(t.prazo, d.hoje)}`)), etapa);
  };
  const aEntregar = p.status !== 'concluido' && a.total > 0 && a.prontas === a.total;
  abrirGaveta({
    chave,
    rotulo: p.cliente,
    titulo: p.nome,
    miolo: [
      h('p', { class: 'situacao-da-ficha' }, situacaoDoProjeto(p)),
      numerosEmFila([['Entrega', p.prazo ? diaEMes(p.prazo) : 'sem prazo'], ['Prontas', `${a.prontas} de ${a.total}`], ['Atrasadas', String(p.status === 'concluido' ? 0 : a.atrasadas)]]),
      tarefas.length ? h('ul', { class: 'linhas' }, tarefas.map(linha)) : h('p', { class: 'dica' }, 'Nenhuma tarefa ainda. Abra o projeto para criar.'),
    ],
    pe: [
      p.drive && p.drive.url ? h('button', { class: 'botao secundario', onclick: () => chamar('abrirLink', { url: p.drive.url }) }, 'Abrir a pasta') : null,
      p.status === 'concluido' ? botaoReabrir(p) : aEntregar ? h('button', { class: 'botao secundario', onclick: () => finalizarProjeto(p) }, 'Finalizar projeto') : null,
      h('button', { class: 'botao', onclick: () => abrirProjeto(p.id) }, 'Abrir o projeto'),
    ],
    aoVoltar: () => void resumoDoProjeto(id, { seAberta: true }),
  });
  devolver();
}

/** A etapa num campo só, que muda na hora. */
function seletorDeEtapa(d, t, depois) {
  const campo = h('select', {}, d.etapas.map((e) => h('option', { value: e, selected: e === t.etapa }, d.rotulos[e])));
  campo.addEventListener('change', () => executar(null, () => chamar('projetoMover', { id: t.projetoId, demandaId: t.id, etapa: campo.value }), `${t.titulo}: ${d.rotulos[campo.value]}`).then((r) => {
    if (!r) campo.value = t.etapa;
    else return depois();
  }));
  return campo;
}

function botaoReabrir(p) {
  const b = h('button', { class: 'botao secundario' }, icone('refazer'), 'Reabrir projeto');
  b.addEventListener('click', () => executar(b, () => chamar('projetoEditar', { id: p.id, campos: { status: 'aberto' } }), 'Projeto reaberto').then((r) => r && (fecharGaveta(), recarregar())));
  return b;
}

/**
 * Tudo que foi decidido na criação (e que a vida muda depois): nome, tipo, dono, prazo,
 * observação e a etiqueta de projeto seu. Trocar de cliente zera a marca — ela era do dono
 * anterior; se a nova marca for escolhida junto, o app valida que ela é daquele cliente.
 */
function configurarProjeto(p, d) {
  const nome = h('input', { type: 'text', value: p.nome });
  const tipo = h('select', {}, d.tipos.map((t) => h('option', { value: t.id, selected: t.id === p.tipo }, t.rotulo)));
  const prazo = h('input', { type: 'date', value: p.prazo || '' });
  const observacao = h('textarea', { rows: 3 });
  observacao.value = p.observacao || '';

  const cliente = h('select', {}, d.clientes.map((c) => h('option', { value: c.id, selected: c.id === p.clienteId }, c.empresa ? `${c.nome} · ${c.empresa}` : c.nome)));
  const marca = h('select', {});
  const encherMarcas = () => {
    const dono = d.clientes.find((c) => c.id === cliente.value);
    const marcas = (dono && dono.marcas) || [];
    marca.replaceChildren(
      h('option', { value: '' }, marcas.length ? 'Sem marca específica' : 'Este cliente não tem marcas'),
      ...marcas.map((m) => h('option', { value: m.id, selected: m.id === p.marcaId && cliente.value === p.clienteId }, m.nome)),
    );
  };
  encherMarcas();
  cliente.addEventListener('change', encherMarcas);

  const pessoal = h('input', { type: 'checkbox', checked: Boolean(p.pessoal) });
  const status = h('select', {}, Object.entries(d.status).map(([id, rotulo]) => h('option', { value: id, selected: id === p.status }, rotulo)));

  const salvar = h('button', { class: 'botao chamar' }, icone('check'), 'Salvar');
  salvar.addEventListener('click', () =>
    executar(salvar, () => chamar('projetoEditar', {
      id: p.id,
      campos: {
        nome: nome.value,
        tipo: tipo.value,
        prazo: prazo.value || null,
        observacao: observacao.value,
        clienteId: cliente.value,
        marcaId: marca.value || null,
        pessoal: pessoal.checked,
        status: status.value,
      },
    }), 'Projeto salvo').then((r) => r && (fecharGaveta(), recarregar())));

  abrirGaveta({
    rotulo: p.nome,
    titulo: 'Configurar o projeto',
    miolo: h('div', { class: 'formulario' },
      h('label', { class: 'campo' }, 'Nome', nome),
      h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Tipo', tipo), h('label', { class: 'campo' }, 'Situação', status), h('label', { class: 'campo' }, 'Prazo', prazo)),
      h('p', { class: 'dica' }, 'Trocar o tipo não refaz as tarefas que já existem.'),
      h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Cliente', cliente), h('label', { class: 'campo' }, 'Marca', marca)),
      h('p', { class: 'dica' }, 'Trocar de cliente tira a marca antiga, que era do outro.'),
      h('label', { class: 'campo' }, 'Observação', observacao),
      h('label', { class: 'escolha' }, pessoal, h('div', { class: 'texto' }, h('strong', {}, 'É um projeto meu'), h('span', {}, 'O app cobra mais, porque ninguém mais vai cobrar.')))),
    pe: [salvar],
  });
}

/** O que inspira o projeto: links com print e imagens, cada um com o que aproveitar. */
function referenciasDoProjeto(p) {
  const refs = p.referencias || [];
  const REDE = /(^|\.)(instagram\.com|facebook\.com|fb\.com|fb\.me|tiktok\.com|pin\.it|pinterest\.[a-z.]+)$/;
  const rede = (url) => { try { return REDE.test(new URL(url).hostname.toLowerCase()); } catch { return false; } };
  // A miniatura vem do servidor local (rota `/_referencia/`): o arquivo mora na pasta de dados.
  const miniatura = (r) => {
    const arquivo = r.tipo === 'imagem' ? r.arquivo : r.print;
    const nome = arquivo ? String(arquivo).split(/[\\/]/).pop() : null;
    return nome
      ? h('img', { src: `${enderecoLocal}/_referencia/${encodeURIComponent(nome)}`, alt: r.aproveitar || 'referência', loading: 'lazy' })
      : h('div', { class: 'sem-print' }, r.tipo === 'link' && rede(r.url) ? 'Sem foto: a rede pede login' : 'Sem foto');
  };

  const cartao = (r, i) => {
    const aproveitar = h('input', { type: 'text', value: r.aproveitar || '', placeholder: 'O que aproveitar', 'aria-label': 'O que aproveitar' });
    // Salva ao sair do campo, como o resto da ficha — só se mudou.
    aproveitar.addEventListener('change', () =>
      executar(null, () => chamar('projetoReferenciaEditar', { id: p.id, refId: r.id, aproveitar: aproveitar.value }), 'Referência salva'));

    const abrirRef = h('button', { class: 'botao pequeno secundario', title: r.tipo === 'imagem' ? 'Abre a imagem' : 'Abre no navegador' }, r.tipo === 'imagem' ? 'Abrir' : 'Abrir link');
    abrirRef.addEventListener('click', () => executar(abrirRef, () => chamar('projetoReferenciaAbrir', { id: p.id, refId: r.id }), null));

    const print = r.tipo === 'link' && !rede(r.url) ? h('button', { class: 'botao pequeno secundario', title: 'Fotografa a primeira tela do site' }, r.print ? 'Refazer a foto' : 'Tirar a foto') : null;
    if (print) print.addEventListener('click', () => executar(print, () => chamar('projetoReferenciaPrint', { id: p.id, refId: r.id }), 'Foto nova').then((x) => x && recarregar()));

    const tirar = h('button', { class: 'icone apagar', title: 'Tirar das referências', 'aria-label': 'Tirar das referências' }, icone('lixo'));
    tirar.addEventListener('click', async () => {
      if (!await confirmarNaTela(`Tirar esta referência?${r.origem === 'briefing' ? ' Ela veio do briefing e não volta mais de lá.' : ''}`, { sim: 'Tirar', perigo: true })) return;
      executar(tirar, () => chamar('projetoReferenciaRemover', { id: p.id, refId: r.id }), 'Referência tirada').then((x) => x && recarregar());
    });

    return h('div', { class: 'referencia', style: { '--i': i } },
      miniatura(r),
      h('div', { class: 'corpo' },
        h('div', { class: 'linha-ciclo' },
          h('small', { class: 'onde', title: r.url || r.nome }, r.tipo === 'imagem' ? r.nome || 'imagem' : r.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')),
          r.origem === 'briefing' ? h('span', { class: 'etiqueta' }, 'do briefing') : null),
        aproveitar,
        h('div', { class: 'botoes' }, abrirRef, print, tirar)));
  };

  const link = h('button', { class: 'botao pequeno secundario', onclick: () => novaReferencia(p) }, 'Adicionar link');

  const imagem = h('button', { class: 'botao pequeno secundario' }, 'Adicionar imagem');
  imagem.addEventListener('click', () =>
    perguntar({ titulo: 'Referência por imagem', rotulo: 'O que aproveitar nessa imagem?', dica: 'a paleta, a tipografia…', permitirVazio: true, confirmar: 'Escolher a imagem' }).then((aproveitar) => {
      if (aproveitar === null) return;
      executar(imagem, () => chamar('projetoReferenciaImagem', { id: p.id, aproveitar }), (r) => (r ? 'Imagem guardada' : 'Cancelado')).then((r) => r && recarregar());
    }));

  return grupo('Referências', refs.length
    ? h('div', { class: 'referencias' }, refs.map(cartao))
    : h('p', { class: 'dica' }, 'Nenhuma referência ainda. O link de um site ganha uma foto da primeira tela, e os links que o cliente puser no briefing entram aqui sozinhos.'),
  { conta: refs.length || null, fim: h('span', { class: 'botoes' }, link, imagem) });
}

function novaReferencia(p) {
  const url = h('input', { type: 'text', placeholder: 'https://' });
  const aproveitar = h('input', { type: 'text', placeholder: 'A paleta, o topo com vídeo' });
  const guardar = h('button', { class: 'botao' }, icone('check'), 'Adicionar');
  guardar.addEventListener('click', () => executar(guardar, () => chamar('projetoReferenciaLink', { id: p.id, url: url.value.trim(), aproveitar: aproveitar.value }),
    (r) => (r.print ? 'Referência guardada, com a foto da tela' : `Referência guardada. ${maiuscula(emFala(r.motivo))}`)).then((r) => r && (fecharGaveta(), recarregar())));
  abrirGaveta({
    rotulo: p.nome,
    titulo: 'Adicionar link',
    miolo: h('div', { class: 'formulario' }, h('label', { class: 'campo' }, 'Link do site, post ou perfil', url), h('label', { class: 'campo' }, 'O que aproveitar (opcional)', aproveitar)),
    pe: guardar,
  });
  url.focus();
}

/** Os formatos da peça, com o jeito de ler e de repor que o rascunho pede. */
function campoFormatos(iniciais) {
  const marcados = new Set(iniciais);
  const caixas = Object.entries(FORMATOS).map(([valor, rotulo]) => {
    const caixa = h('input', { type: 'checkbox', checked: marcados.has(valor), dados: { valor } });
    caixa.addEventListener('change', () => (caixa.checked ? marcados.add(valor) : marcados.delete(valor)));
    return h('label', { class: 'escolha' }, caixa, h('div', { class: 'texto' }, h('strong', {}, rotulo)));
  });
  const el = h('div', { class: 'opcoes-marcar', role: 'group', 'aria-label': 'Formato' }, caixas);
  return {
    el,
    ler: () => [...marcados],
    aplicar: (lista) => {
      marcados.clear();
      for (const f of lista) marcados.add(f);
      for (const caixa of el.querySelectorAll('input')) caixa.checked = marcados.has(caixa.dataset.valor);
    },
  };
}

/**
 * Quem faz, num campo só: você, alguém da equipe, ou um nome escrito na hora (a gráfica, o primo que
 * ilustra). `ler()` devolve `{ designerId, responsavel }`, e no máximo um dos dois vem preenchido.
 */
function campoQuemFaz(d, { designerId = null, responsavel = '' } = {}, aoMudar = null) {
  const OUTRA = '#outra';
  const solto = !designerId && responsavel && responsavel !== responsavelPadrao() ? responsavel : '';
  const nome = h('input', { type: 'text', value: solto, placeholder: 'O nome de quem faz', 'aria-label': 'O nome de quem faz' });
  const linhaDoNome = h('label', { class: 'campo', hidden: !solto }, 'Nome da pessoa', nome);
  const escolha = h('select', { dados: { foco: 'quem' } },
    h('option', { value: '' }, 'Você'),
    d.equipe.filter((x) => x.ativo || x.id === designerId).map((x) => h('option', { value: x.id, selected: x.id === designerId }, `${x.nome}${x.lotado && x.id !== designerId ? ' (lotado)' : ''}`)),
    h('option', { value: OUTRA, selected: Boolean(solto) }, 'Outra pessoa'));
  const ler = () => (escolha.value === OUTRA ? { designerId: null, responsavel: nome.value.trim() } : { designerId: escolha.value || null, responsavel: '' });
  escolha.addEventListener('change', () => {
    linhaDoNome.hidden = escolha.value !== OUTRA;
    // "Outra pessoa" ainda não diz quem: só vale quando o nome estiver escrito.
    if (escolha.value === OUTRA) return nome.focus();
    if (aoMudar) aoMudar(ler());
  });
  nome.addEventListener('change', () => { if (aoMudar && nome.value.trim()) aoMudar(ler()); });
  return { escolha, linhaDoNome, ler };
}

/** Grava quem faz. Tirar o designer apaga também o nome, por isso o nome solto vai depois. */
async function gravarQuemFaz(projetoId, demandaId, { designerId, responsavel }, antes = null, custo = undefined) {
  if (designerId || antes || custo !== undefined) await chamar('projetoAtribuir', { id: projetoId, demandaId, designerId, custo });
  if (!designerId) await chamar('projetoEditarDemanda', { id: projetoId, demandaId, campos: { responsavel } });
  return true;
}

function novaTarefa(p, d) {
  /**
   * Antes ela perguntava só a data e o formato, e o conteúdo tinha que ser escrito depois,
   * abrindo a peça de novo. Quem está cadastrando conteúdo já tem o assunto e o roteiro na
   * mão: o lugar de escrever é aqui, agora.
   */
  const ehSocial = p.tipo === 'social';
  const titulo = h('input', { type: 'text', placeholder: ehSocial ? 'O assunto do post' : 'Cardápio de mesa' });
  const descricao = h('textarea', { rows: ehSocial ? 7 : 4, placeholder: ehSocial ? 'O roteiro, os cards, a legenda' : 'O que precisa ter' });
  const textoArte = h('textarea', { rows: 4, placeholder: 'Card 1: o texto do primeiro card\nCard 2: …' });
  const prazo = h('input', { type: 'date', value: ehSocial ? d.hoje : '' });
  const quem = campoQuemFaz(d);
  const prioridade = h('select', {}, d.prioridades.map((x) => h('option', { value: x }, maiuscula(x))));
  const formatos = campoFormatos(ehSocial ? ['estatico'] : []);

  const rascunho = ligarRascunho(`nova-demanda:${p.id}`, { titulo, descricao, textoArte, prazo, prioridade, formatos }, { volateis: ['prazo'] });

  const cadastrar = h('button', { class: 'botao chamar' }, icone('check'), 'Cadastrar');
  cadastrar.addEventListener('click', () => {
    const quemFaz = quem.ler();
    return executar(cadastrar, async () => {
      const criada = await chamar('projetoDemanda', {
        id: p.id,
        titulo: titulo.value,
        descricao: descricao.value,
        textoArte: ehSocial ? textoArte.value : '',
        prazo: prazo.value || null,
        responsavel: quemFaz.responsavel,
        prioridade: prioridade.value,
        formatos: formatos.ler(),
      });
      rascunho.limpar();
      if (quemFaz.designerId) {
        // O canal devolve o título, não o número da tarefa: ela é a última do projeto com esse nome.
        const dono = (await chamar('projetos', { status: null })).lista.find((x) => x.id === p.id);
        const nova = dono.demandas.filter((x) => x.titulo === criada).pop();
        await gravarQuemFaz(p.id, nova.id, quemFaz);
      }
      return criada;
    }, (r) => `Tarefa criada: ${r}`).then((r) => r && (fecharGaveta(), recarregar()));
  });

  abrirGaveta({
    rotulo: p.nome,
    titulo: 'Nova tarefa',
    miolo: h('div', { class: 'formulario' },
      avisoDeRascunho(rascunho),
      h('label', { class: 'campo' }, ehSocial ? 'Assunto' : 'Título', titulo),
      h('label', { class: 'campo' }, ehSocial ? 'Roteiro e legenda' : 'Descrição', descricao),
      ehSocial ? h('label', { class: 'campo' }, 'Texto da arte (opcional)', textoArte) : null,
      ehSocial ? h('div', { class: 'campo' }, 'Formato (pode marcar mais de um)', formatos.el) : null,
      h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, ehSocial ? 'Publica em' : 'Prazo', prazo), h('label', { class: 'campo' }, 'Prioridade', prioridade), h('label', { class: 'campo' }, 'Quem faz', quem.escolha)),
      quem.linhaDoNome,
      ehSocial ? h('p', { class: 'dica' }, 'Já tem o texto pronto num documento? Use "Colar conteúdo", na página do projeto.') : null),
    pe: [cadastrar],
  });
  titulo.focus();
}

/** As tarefas com arte guardada que o cliente ainda não viu. */
const prontasParaMandar = (tarefas) => tarefas.filter((t) => (t.versoes || []).some((v) => v.estado === 'rascunho'));

/** Mandar as peças para o cliente aprovar. */
async function mandarParaAprovacao(p, tarefas, { voltar = false, depois = recarregar } = {}) {
  const varias = tarefas.length > 1;
  const resposta = await perguntar({
    titulo: 'Mandar para aprovação',
    rotulo: 'Recado para o cliente (opcional)',
    dica: 'Olha com calma e me diz o que achou.',
    multilinha: true,
    permitirVazio: true,
    confirmar: 'Criar o link e mandar',
    voltar,
    escolha: varias ? { rotulo: 'O que vai', opcoes: tarefas.map((t) => [t.id, t.titulo]), valor: tarefas.map((t) => t.id), falta: 'Marque ao menos uma arte.' } : null,
  });
  if (resposta === null) return;
  const recado = varias ? resposta.texto : resposta;
  const demandaIds = varias ? resposta.escolhas : tarefas.map((t) => t.id);
  const r = await executar(null, async () => {
    const id = await chamar('aprovacaoNova', { projetoId: p.id, demandaIds, recado });
    if (!id || id.erro) return id;
    return chamar('aprovacaoPublicar', { id });
  }, (pub) => (pub && pub.url ? 'O link está no ar e a mensagem foi copiada' : 'Enviado'));
  if (!r || !r.url) return;
  if (r.retidas && r.retidas.length) aviso(`Na página do cliente: ${r.retidas.map((x) => `${x.titulo}, ${x.motivo}`).join('; ')}. Confira a descrição.`, 'erro');
  chamar('copiar', { texto: r.mensagem ? r.mensagem.texto : r.url });
  if (r.mensagem && r.mensagem.whatsapp) {
    avisoComAcao('Mensagem copiada, com o link dentro.', 'Mandar pelo WhatsApp', () => chamar('abrirLink', { url: r.mensagem.whatsapp }));
  }
  return depois();
}

function botaoTrazerRespostas(classe = 'botao secundario', depois = recarregar) {
  const b = h('button', { class: classe }, icone('refazer'), 'Trazer respostas');
  b.addEventListener('click', () =>
    executar(b, () => chamar('aprovacaoSincronizar', {}), (lista) => (lista && lista.length ? plural(lista.length, 'resposta nova', 'respostas novas') : 'Nenhuma resposta nova ainda')).then((r) => {
      if (r === undefined) return;
      avisarDoDrive(r);
      return depois();
    }));
  return b;
}

function colarConteudo(p) {
  perguntar({ titulo: 'Colar conteúdo', rotulo: 'Cole o texto de uma peça ou a pauta inteira', multilinha: 12, dica: 'O roteiro, o conceito, os cards', confirmar: 'Ler', chave: `colar:${p.id}` }).then(async (texto) => {
    if (!texto) return;
    const peca = await executar(null, () => chamar('pautaUmaPeca', { texto }), null);
    // Só agora o rascunho pode ir embora: se a leitura falhou, o texto colado continua lá.
    if (peca) {
      limparRascunho(`colar:${p.id}`);
      revisarPeca(p, peca, texto);
    }
  });
}

/**
 * O mês inteiro de uma vez (item 16) — o app distribui as datas e os formatos.
 */
function montarMes(p, hoje) {
  const proximo = (() => {
    const [ano, mes] = hoje.slice(0, 7).split('-').map(Number);
    return mes === 12 ? `${ano + 1}-01` : `${ano}-${String(mes + 1).padStart(2, '0')}`;
  })();
  const campoMes = h('input', { type: 'month', value: proximo });
  const quantas = h('input', { type: 'number', min: '1', max: '31', value: '12' });
  const cadencia = h('select', {}, [['tres-semana', '3 por semana (seg, qua, sex)'], ['duas-semana', '2 por semana (ter, qui)'], ['diario', 'Todo dia útil'], ['todos', 'Qualquer dia']].map(([v, r]) => h('option', { value: v }, r)));
  const porFormato = { estatico: h('input', { type: 'number', min: '0', value: '8' }), carrossel: h('input', { type: 'number', min: '0', value: '2' }), storys: h('input', { type: 'number', min: '0', value: '2' }), 'capa-reels': h('input', { type: 'number', min: '0', value: '0' }) };
  const previa = h('div', {});

  const lerMistura = () => Object.fromEntries(Object.entries(porFormato).map(([k, el]) => [k, Number(el.value) || 0]));
  const pedido = () => ({ id: p.id, mes: campoMes.value, quantas: Number(quantas.value), mistura: lerMistura(), cadencia: cadencia.value });
  const desenhar = async () => {
    const r = await executar(null, () => chamar('calendarioVer', pedido()));
    if (!r) return;
    const dias = [...r.jaExistem.map((x) => [x.prazo, x.titulo, 'já está no projeto']), ...r.pecas.map((x) => [x.data, x.formatos.map((f) => FORMATOS[f]).join(' + ') || 'Sem formato', ''])].sort((a, b) => a[0].localeCompare(b[0]));
    previa.replaceChildren(emLinhas(dias.map(([dia, texto, nota]) => [h('span', { class: 'data' }, diaEMes(dia)), h('span', { class: 'estica' }, texto), nota ? h('small', { class: 'fim' }, nota) : null])));
  };
  for (const el of [campoMes, quantas, cadencia, ...Object.values(porFormato)]) el.addEventListener('change', desenhar);

  const copiar = h('button', { class: 'botao chamar' }, icone('copiar'), 'Copiar o pedido');
  copiar.addEventListener('click', () =>
    executar(copiar, () => chamar('calendarioPrompt', pedido()), 'Pedido copiado. Cole no Claude.')
      .then((r) => r && promptDoMes(r, pedido())));

  abrirGaveta({
    rotulo: p.nome,
    titulo: 'Montar o mês',
    subtitulo: 'O app escolhe as datas e copia um pedido pronto para você colar no Claude.',
    miolo: [
      h('div', { class: 'formulario' },
        h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Mês', campoMes), h('label', { class: 'campo' }, 'Quantas peças', quantas)),
        h('label', { class: 'campo' }, 'Ritmo', cadencia),
        h('div', { class: 'linha-campos de-4' },
          h('label', { class: 'campo' }, 'Estáticos', porFormato.estatico),
          h('label', { class: 'campo' }, 'Carrosséis', porFormato.carrossel),
          h('label', { class: 'campo' }, 'Storys', porFormato.storys),
          h('label', { class: 'campo' }, 'Capas de Reels', porFormato['capa-reels']))),
      grupo('Como vai ficar', previa),
      h('p', { class: 'dica' }, 'Nada é criado agora. Traga a resposta do Claude e use "Colar conteúdo": o mês entra de uma vez.'),
    ],
    pe: [copiar],
  });
  void desenhar();
}

/** Desfaz uma importação que veio errada: só some o que não tem nada dentro. */
async function limparVazias(p) {
  const r = await executar(null, () => chamar('projetoLimpar', { id: p.id, mesmo: false }));
  if (!r) return;
  if (!r.vazias.length) return aviso('Nenhuma tarefa vazia neste projeto.');
  const quantas = plural(r.vazias.length, 'tarefa vazia', 'tarefas vazias');
  if (!await confirmarNaTela(`${quantas}, sem prazo, formato, texto, comentário, arquivo ou arte:\n\n${r.vazias.slice(0, 8).map((t) => `• ${t.titulo}`).join('\n')}${r.vazias.length > 8 ? `\n• e mais ${r.vazias.length - 8}` : ''}\n\nIsso não volta.`, { sim: `Apagar ${quantas}`, perigo: true })) return;
  executar(null, () => chamar('projetoLimpar', { id: p.id, mesmo: true }), (x) => plural(x.apagadas.length, 'tarefa vazia apagada', 'tarefas vazias apagadas')).then((x) => x && (fecharGaveta(), recarregar()));
}

/** Encerrar o projeto: o que ainda falta, e se os arquivos finais vão para o Drive agora. */
async function finalizarProjeto(p) {
  const avisos = await executar(null, () => chamar('projetoAvisos', { id: p.id }));
  if (!avisos) return;
  const faltam = Array.isArray(avisos) ? avisos : [];
  const fechar = (rotulo, comArquivos, classe) => {
    const b = h('button', { class: classe }, rotulo);
    b.addEventListener('click', () =>
      executar(b, () => chamar('projetoFinalizar', { id: p.id, comArquivos }), (r) => (r ? `${r.nome} entregue${r.subidos ? `, com ${plural(r.subidos, 'arquivo', 'arquivos')} no Drive` : ''}. Pós-venda marcado.` : 'Cancelado')).then((r) => {
        // Cancelar a escolha dos arquivos volta como `true`, sem projeto: a ficha fica.
        if (!r || !r.nome) return;
        if (r.mensagem) chamar('copiar', { texto: r.mensagem.texto });
        fecharGaveta();
        recarregar();
      }));
    return b;
  };
  abrirGaveta({
    rotulo: p.nome,
    titulo: 'Finalizar projeto',
    miolo: [
      faltam.length
        ? grupo('Antes de finalizar', h('ul', { class: 'impedimentos' }, faltam.map((x) => h('li', {}, `${maiuscula(emFala(x))}.`))))
        : h('p', {}, 'Tudo pronto por aqui.'),
      h('p', {}, 'Quer mandar os arquivos finais para a pasta de entrega do cliente, no Drive?'),
      h('p', { class: 'dica' }, 'A mensagem de entrega é copiada no fim, e o app marca os contatos de pós-venda.'),
    ],
    pe: [fechar('Finalizar sem subir', false, 'botao secundario'), fechar('Escolher arquivos e finalizar', true, 'botao')],
  });
}

/** O que entrou, o que sai para quem ajuda e o que sobra. */
async function dinheiroDoProjeto(p) {
  const r = await executar(null, async () => ({ x: await chamar('projetoDinheiro', { id: p.id }) }));
  if (!r) return;
  const pagas = p.demandas.filter((t) => t.custo);
  const custo = pagas.reduce((s, t) => s + t.custo, 0);
  const m = r.x && r.x.margem;
  abrirGaveta({
    rotulo: p.nome,
    titulo: 'Dinheiro do projeto',
    miolo: [
      m ? numerosEmFila([['Vendido', semCentavos(real(m.vendido))], ['Para a equipe', semCentavos(real(m.custo))], ['Sobra', `${semCentavos(real(m.margem))}${m.porcento === null ? '' : ` (${m.porcento}%)`}`]])
        : h('p', { class: 'dica' }, 'Este projeto não veio de uma proposta, então o app não sabe por quanto ele foi vendido.'),
      m ? grupo('Recebido', emLinhas([
        [h('span', { class: 'estica' }, r.x.recebido.quitado ? 'Tudo recebido' : 'Até agora'), h('strong', { class: 'fim' }, semCentavos(real(r.x.recebido.somado)))],
        r.x.recebido.restante ? [h('span', { class: 'estica' }, 'Falta receber'), h('strong', { class: 'fim' }, semCentavos(real(r.x.recebido.restante)))] : null,
      ].filter(Boolean))) : null,
      grupo('Para a equipe', pagas.length ? emLinhas(pagas.map((t) => [
        h('div', { class: 'estica' }, nomeLink(t.titulo, () => abrirDemanda(p.id, t.id)), h('small', {}, quemFazADe(t))),
        h('strong', { class: 'fim' }, semCentavos(real(t.custo)))])) : h('p', { class: 'dica' }, 'Nenhuma tarefa com valor pago a alguém.'), { fim: !m && custo ? semCentavos(real(custo)) : null }),
    ],
    pe: r.x ? [h('button', { class: 'botao secundario', onclick: () => abrirProposta(r.x.proposta) }, 'Ver a proposta')] : null,
  });
}

/** O que se faz de vez em quando com o projeto, fora do caminho da tarefa. */
function maisAcoes(p, d) {
  const item = (nomeIcone, rotulo, aoClicar) => {
    const b = h('button', { class: 'botao secundario' }, icone(nomeIcone), rotulo);
    b.addEventListener('click', () => aoClicar(b));
    return b;
  };
  abrirGaveta({
    rotulo: p.nome,
    titulo: 'Mais ações',
    miolo: h('div', { class: 'menu-da-ficha' },
      item('engrenagem', 'Configurar o projeto', () => configurarProjeto(p, d)),
      item('chat', 'Perguntar ao Claude', () => perguntarSobre({ clienteId: p.clienteId, projetoId: p.id })),
      item('documento', 'Gerar documento', () => gerarDocumentoDe(p)),
      item('abrir', p.drive && p.drive.url ? 'Abrir a pasta no Drive' : 'Criar a pasta no Drive', (b) => pastaDoProjeto(p, b)),
      item('dinheiro', 'Dinheiro do projeto', () => dinheiroDoProjeto(p)),
      item('lista', 'Ver a ficha do cliente', () => abrirCliente(p.clienteId)),
      item('refazer', 'Limpar tarefas vazias', () => limparVazias(p)),
      p.status === 'concluido' ? botaoReabrir(p) : item('check', 'Finalizar projeto', () => finalizarProjeto(p)),
      botaoApagar('este projeto', 'projetoApagar', { id: p.id }, () => { filtroProjetos.aberto = null; fecharGaveta(); return irPara('projetos'); },
        { pequeno: false, pergunta: `Apagar o projeto "${p.nome}"? As tarefas, os comentários e os arquivos ligados a ele somem. Isso não volta.` })),
  });
}

function pastaDoProjeto(p, botao) {
  if (p.drive && p.drive.url) return chamar('abrirLink', { url: p.drive.url });
  return executar(botao, () => chamar('projetoPasta', { id: p.id }), 'Pasta criada no Drive').then((r) => r && (fecharGaveta(), recarregar()));
}

const gerarDocumentoDe = async (p) => {
  const d = await executar(null, () => chamar('documentos'));
  if (d) return abrirGeradorDeDocumento(d, p.clienteId, p.id);
};

/** As tarefas por etapa, de arrastar; a etapa também muda pelo campo da ficha, para quem usa o teclado. */
function quadroDeTarefas(p, d, tarefas) {
  const cartao = (t) => {
    const el = h('button', { class: 'cartao-do-quadro', draggable: true, dados: { tarefa: t.id }, onclick: () => abrirDemanda(p.id, t.id) },
      h('strong', {}, t.titulo),
      h('small', {}, [quemFazADe(t), formatosDe(t), prioridadeFalada(t)].filter(Boolean).join(', ')),
      h('span', { class: 'rodape' },
        h('span', { class: t.atrasada ? 'perigo-texto' : '' }, t.etapa === 'pronto' && t.prazo ? diaEMes(t.prazo) : prazoFalado(t.prazo, d.hoje)),
        (t.comentarios || []).length ? h('span', { title: plural(t.comentarios.length, 'comentário', 'comentários') }, icone('chat'), String(t.comentarios.length)) : null,
        (t.arquivos || []).length ? h('span', { title: plural(t.arquivos.length, 'arquivo', 'arquivos') }, icone('documento'), String(t.arquivos.length)) : null));
    el.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/plain', t.id);
      e.dataTransfer.effectAllowed = 'move';
      el.classList.add('arrastando');
    });
    el.addEventListener('dragend', () => el.classList.remove('arrastando'));
    return el;
  };
  return h('div', { class: 'quadro-novo de-6' }, d.etapas.map((etapa) => {
    const delas = tarefas.filter((t) => t.etapa === etapa);
    const col = h('section', { dados: { etapa } }, h('h2', {}, d.rotulos[etapa], h('span', { class: 'conta' }, String(delas.length))), delas.map(cartao), delas.length ? null : h('p', { class: 'sub' }, 'Nenhuma'));
    col.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; col.classList.add('alvo'); });
    col.addEventListener('dragleave', (e) => { if (!col.contains(e.relatedTarget)) col.classList.remove('alvo'); });
    col.addEventListener('drop', (e) => {
      e.preventDefault();
      col.classList.remove('alvo');
      const t = tarefas.find((x) => x.id === e.dataTransfer.getData('text/plain'));
      if (!t || t.etapa === etapa) return;
      executar(null, () => chamar('projetoMover', { id: p.id, demandaId: t.id, etapa }), `${t.titulo}: ${d.rotulos[etapa]}`).then((r) => r && recarregar());
    });
    return col;
  }));
}

/** A página do projeto: o que fazer agora no alto, e o resto em abas. */
function paginaDoProjeto(p, d) {
  const f = filtroProjetos;
  const a = p.andamento;
  const tarefas = tarefasDe(p, d.hoje).sort((x, y) => Number(x.etapa === 'pronto') - Number(y.etapa === 'pronto') || porPrazo(x, y));
  const comCliente = tarefas.filter((t) => t.etapa === 'com-cliente');
  const paraMandar = prontasParaMandar(tarefas);
  const envios = (d.envios || []).filter((e) => e.projetoId === p.id);
  const concluido = p.status === 'concluido';
  const aEntregar = !concluido && a.total > 0 && a.prontas === a.total;
  const nova = () => novaTarefa(p, d);

  const passo = concluido ? botaoReabrir(p)
    : aEntregar ? h('button', { class: 'botao chamar', onclick: () => finalizarProjeto(p) }, icone('check'), 'Finalizar projeto')
      : paraMandar.length ? h('button', { class: 'botao secundario', onclick: () => mandarParaAprovacao(p, paraMandar) }, icone('link'), `Mandar ${paraMandar.length} para aprovação`)
        : envios.some((e) => e.noAr && e.aguardando) ? botaoTrazerRespostas() : null;

  const esperando = p.aguardandoBriefing;
  const copiarBriefing = esperando && esperando.url ? h('button', { class: 'botao pequeno secundario' }, icone('copiar'), 'Copiar o link do briefing') : null;
  if (copiarBriefing) copiarBriefing.addEventListener('click', () => executar(copiarBriefing, () => chamar('copiar', { texto: esperando.url }), 'Link do briefing copiado'));
  // Avisa, não tranca: às vezes o combinado veio por áudio e o briefing é formalidade.
  const faixaDoBriefing = esperando ? h('div', { class: 'faixa-aviso' },
    situacao('cliente', esperando.enviado ? `Briefing ainda não respondido${esperando.dias ? `, há ${plural(esperando.dias, 'dia', 'dias')}` : ''}` : 'O briefing ainda não foi enviado'),
    copiarBriefing || h('button', { class: 'botao pequeno secundario', onclick: () => mudar({ aba: 'briefing' }) }, 'Ver o briefing')) : null;

  const doProjeto = { hoje: d.hoje, rotulos: d.rotulos };
  const emLista = (quais) => h('ul', { class: 'linhas' }, quais.map((t) => linhaDaTarefa(t, {
    ...doProjeto,
    sub: [quemFazADe(t), formatosDe(t), prioridadeFalada(t), (t.versoes || []).length ? `versão ${t.versoes.length}` : '', custoFalado(t)],
  })));

  const abas = {
    tarefas: () => [
      h('div', { class: 'barra-da-tela' },
        tarefas.length ? seletor('Ver tarefas em', [['lista', 'Lista'], ['quadro', 'Quadro']], f.tarefasEm, (tarefasEm) => mudar({ tarefasEm })) : null,
        p.tipo === 'social' ? h('div', { class: 'botoes fim' },
          h('button', { class: 'botao secundario', onclick: () => montarMes(p, d.hoje) }, icone('relogio'), 'Montar o mês'),
          h('button', { class: 'botao secundario', onclick: () => colarConteudo(p) }, icone('documento'), 'Colar conteúdo')) : null),
      !tarefas.length ? nada('parado', 'Nenhuma tarefa ainda.', p.tipo === 'social' ? 'Crie a primeira, monte o mês ou cole uma pauta pronta.' : 'Crie a primeira: o que precisa ser feito e para quando.', h('button', { class: 'botao', onclick: nova }, icone('mais'), 'Nova tarefa'))
        : f.tarefasEm === 'quadro' ? quadroDeTarefas(p, d, tarefas) : emLista(tarefas),
    ],
    cliente: () => abaDoCliente(d, p, envios, comCliente, comCliente.length ? emLista(comCliente) : null),
    briefing: () => secaoBriefingsDoProjeto(p, d.roteirosDeBriefing || []),
    referencias: () => referenciasDoProjeto(p),
    arquivos: () => arquivosDoProjeto(p),
    historico: () => historicoDoProjeto(p),
  };
  const esperandoCliente = envios.reduce((s, e) => s + (e.noAr ? e.aguardando : 0), 0);
  const nomes = [['tarefas', 'Tarefas', a.total], ['cliente', 'Cliente', esperandoCliente], ['briefing', 'Briefing', (p.briefings || []).length], ['referencias', 'Referências', (p.referencias || []).length], ['arquivos', 'Arquivos', (p.documentos || []).length], ['historico', 'Histórico', 0]];

  const tela = h('div', { class: 'tela' });
  const desenhar = () => tela.replaceChildren(...[
    cabeca(p.nome, p.cliente, [
      h('button', { class: 'botao secundario', onclick: () => maisAcoes(p, d) }, 'Mais ações'),
      h('button', { class: `botao ${aEntregar || concluido ? 'secundario' : 'chamar'}`, onclick: nova }, icone('mais'), 'Nova tarefa'),
    ], h('button', { class: 'icone de-voltar', title: 'Voltar para Projetos', 'aria-label': 'Voltar para Projetos', onclick: () => { f.aberto = null; void irPara('projetos'); } }, icone('voltar'))),
    h('div', { class: 'resumo-do-projeto' },
      arteDoProjeto(p) ? miniDoProjeto(p) : null,
      h('div', {}, situacaoDoProjeto(p), atrasoDoProjeto(p)),
      h('dl', {}, [
        ['Entrega', p.prazo ? diaEMes(p.prazo) : 'sem prazo', a.atrasado],
        ['Prontas', `${a.prontas} de ${a.total}`],
        ['Tipo', (d.tipos.find((x) => x.id === p.tipo) || { rotulo: p.tipo }).rotulo],
      ].map(([rotulo, valor, atrasado]) => h('div', {}, h('dt', {}, rotulo), h('dd', { class: atrasado ? 'perigo-texto' : '' }, valor)))),
      passo ? h('div', { class: 'fim' }, passo) : null),
    faixaDoBriefing,
    h('div', { class: 'abas-tela' }, nomes.map(([id, rotulo, n]) => h('button', { 'aria-current': f.aba === id ? 'true' : null, dados: { foco: `aba-${id}` }, onclick: () => mudar({ aba: id }) }, rotulo, n ? h('b', {}, String(n)) : null))),
    ...[].concat(abas[f.aba]()),
  ].filter(Boolean));
  const mudar = (campos) => mantendoFoco(tela, () => { Object.assign(f, campos); desenhar(); });
  if (!abas[f.aba]) f.aba = 'tarefas';
  desenhar();
  return tela;
}

/** O que está com o cliente e cada link que ele recebeu. */
function abaDoCliente(d, p, envios, comCliente, lista) {
  const linha = (e) => {
    const abrir = e.noAr ? h('button', { class: 'botao pequeno secundario' }, 'Abrir') : null;
    if (abrir) abrir.addEventListener('click', () => chamar('abrirLink', { url: e.publicacao.url }));
    const copiar = e.noAr ? h('button', { class: 'botao pequeno secundario' }, 'Copiar link') : null;
    if (copiar) copiar.addEventListener('click', () => executar(copiar, () => chamar('copiar', { texto: e.publicacao.url }), 'Link copiado'));
    const espera = e.pecas.map((x) => x.espera).find((x) => x && !x.respondido);
    const total = e.pecas.length;
    const estado = !e.noAr ? situacao('fila', 'Fora do ar')
      : e.aguardando ? situacao('cliente', total === 1 ? 'Esperando resposta' : `${e.aguardando} de ${total} esperando`)
        : e.pedindoAlteracao ? situacao('atrasada', `${plural(e.pedindoAlteracao, 'pediu', 'pediram')} mudança`)
          : situacao('pronta', total === 1 ? 'Aprovada' : `${e.aprovadas} de ${total} aprovadas`);
    return h('li', { class: 'linha envio' },
      h('div', { class: 'estica' }, h('strong', {}, e.pecas.map((x) => x.titulo).join(', ')),
        h('small', {}, [e.noAr ? `no ar desde ${diaEMes(e.publicacao.publicadaEm)}` : 'não foi mandado', espera ? `esperando há ${espera.texto}` : ''].filter(Boolean).join(', '))),
      estado,
      h('div', { class: 'botoes' }, abrir, copiar,
        // Com o link no ar o núcleo recusa: o cliente tem esse endereço na mão.
        e.noAr ? null : botaoApagar('este envio', 'aprovacaoApagar', { id: e.id }, recarregar,
          { soIcone: true, pergunta: 'Apagar este envio? As artes continuam no projeto.' })));
  };
  return [
    grupo('Com o cliente', lista || h('p', { class: 'dica' }, 'Nada esperando resposta.'), { conta: comCliente.length || null, fim: comCliente.length || envios.some((e) => e.noAr && e.aguardando) ? botaoTrazerRespostas('botao pequeno secundario') : null }),
    grupo('Links mandados', envios.length ? h('ul', { class: 'linhas' }, envios.map(linha)) : h('p', { class: 'dica' }, 'Nada foi mandado para aprovação ainda. Guarde a arte numa tarefa e o botão de mandar aparece no alto.'), { conta: envios.length || null }),
    envios.length && d.esperaMedia ? h('p', { class: 'dica' }, `Os clientes costumam responder em ${d.esperaMedia.texto}.`) : null,
  ];
}

/** Os documentos gerados e o que está na pasta do cliente no Drive. */
function arquivosDoProjeto(p) {
  const feitos = (p.documentos || []).slice().reverse().map((x) => {
    const abrir = h('button', { class: 'botao pequeno secundario' }, x.drive ? 'Abrir no Drive' : 'Abrir');
    abrir.addEventListener('click', () => executar(abrir, () => (x.drive ? chamar('abrirLink', { url: x.drive }) : chamar('abrirArquivo', { caminho: x.arquivo })), null));
    return [h('div', { class: 'estica' }, h('strong', {}, x.titulo), h('small', {}, [diaEMes(x.em), x.drive ? 'no Drive' : 'só neste computador'].join(', '))), abrir];
  });

  const naPasta = h('div', {}, h('p', { class: 'dica' }, 'O app só mostra e abre. Os arquivos continuam no Drive.'));
  const buscar = h('button', { class: 'botao pequeno secundario' }, icone('refazer'), 'Ver o que está no Drive');
  buscar.addEventListener('click', () =>
    executar(buscar, () => chamar('driveArquivos', { clienteId: p.clienteId, marcaId: p.marcaId }), (r) => plural(r.reduce((n, x) => n + x.arquivos.length, 0), 'arquivo', 'arquivos'))
      .then((r) => {
        if (!r) return;
        naPasta.replaceChildren(...pastasDoDrive(r));
      }));
  const pasta = h('button', { class: 'botao pequeno secundario' }, icone('abrir'), p.drive && p.drive.url ? 'Abrir a pasta' : 'Criar a pasta');
  pasta.addEventListener('click', () => pastaDoProjeto(p, pasta));

  return [
    grupo('Documentos', feitos.length ? emLinhas(feitos) : h('p', { class: 'dica' }, 'Nenhum documento gerado. Entrega, relatório, recibo e resumo saem do que já está cadastrado.'),
      { conta: feitos.length || null, fim: h('button', { class: 'botao pequeno secundario', onclick: () => gerarDocumentoDe(p) }, 'Gerar documento') }),
    grupo('Pasta no Drive', naPasta, { fim: h('span', { class: 'botoes' }, pasta, buscar) }),
  ];
}

/** O que aconteceu no projeto e nas tarefas dele, do mais novo para o mais velho. */
function historicoDoProjeto(p) {
  const eventos = [
    ...(p.historico || []).map((x) => ({ em: String(x.em || ''), texto: maiuscula(emFala(x.texto)) })),
    // "criada" e "editada" não contam história aqui; ficam na ficha da tarefa.
    ...p.demandas.flatMap((t) => (t.historico || []).filter((x) => !/^(criada|editada)/.test(x.texto)).map((x) => ({ em: String(x.em || ''), texto: t.titulo, sub: emFala(x.texto) }))),
  ].sort((a, b) => b.em.localeCompare(a.em));
  const A_VISTA = 30;
  const caixa = h('div', {});
  const desenhar = (quantos) => caixa.replaceChildren(...[
    emLinhas(eventos.slice(0, quantos).map((x) => [h('span', { class: 'data' }, x.em ? diaEMes(x.em) : ''), h('div', { class: 'estica' }, x.texto, x.sub ? h('small', {}, x.sub) : null)])),
    eventos.length > quantos ? h('button', { class: 'link-suave', onclick: () => desenhar(eventos.length) }, `Mostrar mais ${eventos.length - quantos}`) : null,
  ].filter(Boolean));
  desenhar(A_VISTA);
  return [
    p.observacao ? grupo('Observação', h('p', { class: 'resposta-texto' }, p.observacao)) : null,
    grupo('Como andou', eventos.length ? caixa : h('p', { class: 'dica' }, 'Nada registrado ainda.')),
  ];
}

/**
 * Tudo é editável: o título que saiu da primeira linha, o prazo que o app achou no meio do
 * texto e o que é a peça. O texto inteiro já vai na descrição — é lá que o roteiro serve.
 */
function revisarPeca(projeto, peca, textoCru) {
  const titulo = h('input', { type: 'text', value: peca.titulo });
  const prazo = h('input', { type: 'date', value: peca.prazo || '' });
  const descricao = h('textarea', { rows: 8 }, peca.descricao);

  const formatos = campoFormatos(peca.formatos);

  const cadastrar = h('button', { class: 'botao chamar' }, icone('check'), 'Cadastrar a tarefa');
  cadastrar.addEventListener('click', () =>
    executar(cadastrar, () => chamar('projetoDemanda', {
      id: projeto.id,
      titulo: titulo.value,
      prazo: prazo.value || null,
      formatos: formatos.ler(),
      descricao: descricao.value,
    }), 'Tarefa cadastrada').then((r) => r && (fecharGaveta(), recarregar())));

  const comoPauta = h('button', { class: 'botao pequeno secundario' }, 'São várias peças? Ver como pauta');
  comoPauta.addEventListener('click', async () => {
    const lido = await chamar('pautaLer', { texto: textoCru });
    if (lido) conferirPauta(projeto, lido);
  });

  abrirGaveta({
    rotulo: projeto.nome,
    titulo: 'Confira antes de cadastrar',
    subtitulo: `${plural(peca.linhas, 'linha', 'linhas')} de conteúdo, ${peca.prazo ? 'com uma data no texto' : 'sem data no texto'}.`,
    miolo: h('div', { class: 'formulario' },
      h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Título', titulo), h('label', { class: 'campo' }, 'Para quando', prazo)),
      h('div', { class: 'campo' }, 'Formato (pode marcar mais de um)', formatos.el),
      h('label', { class: 'campo' }, 'Conteúdo, que fica na descrição', descricao),
      h('div', { class: 'botoes' }, comoPauta)),
    pe: cadastrar,
  });
}

/**
 * A conferência da pauta: o que o app entendeu, antes de virar tarefa.
 */
function conferirPauta(projeto, lido) {
  if (lido.pareceRoteiro) {
    return abrirGaveta({
      rotulo: 'Pauta',
      titulo: 'Isto parece o conteúdo de uma peça',
      subtitulo: 'Nenhuma linha tem data nem começa por um formato',
      miolo: [
        h('section', { class: 'secao-gaveta', style: { '--i': 0 } },
          h('p', { class: 'dica' }, 'Sem data e sem formato no começo da linha, não dá para saber onde uma peça termina e a outra começa. O roteiro inteiro viraria dezenas de tarefas.'),
          h('p', { class: 'dica' }, 'Volte e cadastre como uma tarefa só. Ou ponha a data no começo de cada linha que for uma peça.'),
          h('div', { class: 'caixa', style: { 'max-height': '260px', overflow: 'auto' } }, h('p', { class: 'resposta-texto' }, lido.soltas))),
      ],
    });
  }

  if (!lido.itens.length) return aviso('Não achei peça nenhuma nesse texto.', 'erro');

  const escolhidos = new Set(lido.itens.map((_, i) => i));
  const linhas = lido.itens.map((item, i) => {
    const caixa = h('input', { type: 'checkbox', checked: true });
    caixa.addEventListener('change', () => (caixa.checked ? escolhidos.add(i) : escolhidos.delete(i)));
    return h('label', { class: 'escolha', style: { 'align-items': 'flex-start' } }, caixa,
      h('div', { class: 'texto' },
        h('strong', {}, item.titulo || '(sem título)'),
        h('span', {}, [item.prazo ? dataCurta(item.prazo) : 'sem data', item.formatos.map((x) => FORMATOS[x]).join(' + ') || 'sem formato'].join(' · ')),
        item.descricao ? h('small', { class: 'dica', style: { display: 'block', margin: '4px 0 0' } }, `e mais ${plural(item.descricao.split('\n').length, 'linha', 'linhas')} de conteúdo`) : null));
  });

  const cadastrar = h('button', { class: 'botao chamar' }, icone('check'), 'Cadastrar as peças marcadas');
  cadastrar.addEventListener('click', () =>
    executar(cadastrar, () => chamar('pautaImportar', { id: projeto.id, itens: lido.itens.filter((_, i) => escolhidos.has(i)) }),
      (r) => `${r.criadas.length} ${r.criadas.length === 1 ? 'peça cadastrada' : 'peças cadastradas'}${r.repetidas.length ? ` · ${r.repetidas.length} já estavam lá` : ''}`)
      .then((r) => r && (fecharGaveta(), recarregar())));

  abrirGaveta({
    rotulo: 'Pauta',
    titulo: `${lido.itens.length} ${lido.itens.length === 1 ? 'peça' : 'peças'}`,
    subtitulo: [lido.semData ? `${lido.semData} sem data` : '', lido.semFormato ? `${lido.semFormato} sem formato` : ''].filter(Boolean).join(' · ') || 'Tudo com data e formato',
    miolo: [
      h('section', { class: 'secao-gaveta', style: { '--i': 0 } },
        h('p', { class: 'dica' }, 'Desmarque o que não for peça. O conteúdo que veio junto fica na descrição de cada uma.'),
        h('div', { class: 'opcoes-empilhadas' }, linhas)),
      lido.ignoradas.length
        ? grupo('Linhas ignoradas', emLinhas(lido.ignoradas.map((x) => [h('div', { class: 'estica' }, x.linha, h('small', {}, x.porque))])), { conta: lido.ignoradas.length })
        : null,
    ],
    pe: cadastrar,
  });
}

function botaoCriarInstagram(d, classe = 'botao secundario') {
  const ig = d && d.instagram;
  if (!ig || ig.existe || !ig.podeCriar) return null;
  const b = h('button', { class: classe, title: 'O projeto do seu Instagram, que o Calendário mostra' }, icone('mais'), 'Criar meu Instagram');
  b.addEventListener('click', async () => {
    const r = await executar(b, () => chamar('projetoInstagramCriar', {}), null);
    if (!r || r === true) return;
    for (const a of r.avisos || []) aviso(a);
    abrirProjeto(r.id);
  });
  return b;
}

const semProjetoInstagram = (d) => {
  if (d.instagram.podeCriar) {
    return nada('parado', 'Nenhum post ainda.', 'Crie o projeto do seu Instagram para planejar os posts aqui.', botaoCriarInstagram(d, 'botao'));
  }
  return nada('parado', 'Primeiro, diga ao app quem é você.', 'O projeto do seu Instagram fica no seu próprio cadastro. Se você já está em Clientes, abra a sua ficha, marque "Sou eu" e salve.',
    h('button', { class: 'botao', onclick: () => novoCliente({ eu: true }) }, icone('mais'), 'Fazer o meu cadastro'),
    h('button', { class: 'botao secundario', onclick: () => irPara('clientes') }, 'Ver Clientes'));
};

let diaDoCalendario = null;
const NOMES_DOS_DIAS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
const REDES_DO_POST = { instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube' };
/** Quantos posts atrasados aparecem na faixa antes do "Mostrar mais". */
const ATRASADOS_A_VISTA = 3;

async function telaCalendario() {
  let s;
  try {
    s = await chamar('calendario', { dia: diaDoCalendario });
  } catch (erro) {
    const d = await chamar('projetos');
    if (d.instagram.existe) throw erro;
    return h('div', { class: 'tela' }, cabeca('Calendário', 'O seu Instagram'), semProjetoInstagram(d));
  }
  const somar = (dias) => {
    const [a, m, d] = s.inicio.split('-').map(Number);
    return new Date(Date.UTC(a, m - 1, d + dias)).toISOString().slice(0, 10);
  };
  const ir = (dia) => { diaDoCalendario = dia; recarregar(); };
  const passo = (rotulo, desenho, dias) => h('button', { class: 'botao secundario', title: rotulo, 'aria-label': rotulo, onclick: () => ir(somar(dias)) }, icone(desenho));

  const cartao = (post) => {
    const falta = post.avisos.length ? (post.avisos.some((a) => /falta/.test(a.aviso)) ? 'falta legenda' : 'legenda longa demais') : '';
    const atrasado = !post.postadoEmTodas && Boolean(post.dia) && post.dia < s.hoje;
    const feitas = post.redes.filter((r) => post.postado[r]).map((r) => REDES_DO_POST[r] || r);
    const estado = post.postadoEmTodas ? 'postado' : [atrasado ? 'passou do dia' : '', feitas.length ? `já no ${feitas.join(' e ')}` : '', falta].filter(Boolean).join(', ');
    const cor = post.postadoEmTodas ? 'pronta' : atrasado ? 'atrasada' : falta ? 'fila' : '';
    const c = h('button', { class: 'post-calendario', draggable: true, onclick: () => abrirPost(s.projetoId, post.id) },
      h('span', { class: `situacao ${cor}`, 'aria-hidden': 'true' }, h('i', {})),
      h('span', {},
        h('strong', {}, post.titulo),
        h('small', {}, maiuscula([post.dia ? post.hora : '', post.formatos.map((f) => (FORMATOS[f] || f).replace(/^./, (c) => c.toLowerCase())).join(' e ')].filter(Boolean).join(', '))),
        post.redes.length > 1 ? h('small', {}, post.redes.map((r) => REDES_DO_POST[r] || r).join(', ')) : null,
        estado ? h('small', {}, maiuscula(estado)) : null));
    c.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/plain', post.id);
      e.dataTransfer.effectAllowed = 'move';
    });
    return c;
  };
  // Soltar aqui move o post para o dia da coluna; a faixa "Sem data" solta com dia nulo.
  const soltavel = (coluna, dia) => {
    coluna.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; coluna.classList.add('alvo'); });
    coluna.addEventListener('dragleave', (e) => { if (!coluna.contains(e.relatedTarget)) coluna.classList.remove('alvo'); });
    coluna.addEventListener('drop', (e) => {
      e.preventDefault();
      coluna.classList.remove('alvo');
      const id = e.dataTransfer.getData('text/plain');
      if (!id) return;
      executar(null, () => chamar('calendarioMover', { id, dia }), dia ? `Para ${diaEMes(dia)}` : 'Sem data').then((r) => r && recarregar());
    });
    return coluna;
  };

  const colunas = s.dias.map((d, i) => soltavel(h('div', { class: `dia-calendario${d.dia === s.hoje ? ' hoje' : ''}` },
    h('h2', { 'aria-current': d.dia === s.hoje ? 'date' : null }, `${NOMES_DOS_DIAS[i]} ${diaEMes(d.dia)}`),
    d.posts.map(cartao)), d.dia));
  const semData = soltavel(h('div', { class: 'sem-data' },
    s.semData.length ? null : h('p', { class: 'sub' }, 'Solte um post aqui para tirar a data dele.'),
    s.semData.map(cartao)), null);

  let vazio = null;
  if (!s.semData.length && !s.atrasados.length && s.dias.every((d) => !d.posts.length)) {
    const projeto = (await chamar('projetos', { status: null })).lista.find((p) => p.id === s.projetoId);
    if (projeto && !projeto.demandas.length) {
      vazio = nada('parado', 'Nenhum post ainda.', 'Crie o primeiro no projeto do seu Instagram. Com data, ele aparece nesta semana.', h('button', { class: 'botao', onclick: () => abrirProjeto(s.projetoId) }, 'Abrir o projeto'));
    }
  }

  return h('div', { class: 'tela' },
    cabeca('Calendário', `${diaEMes(s.inicio)} a ${diaEMes(s.fim)}`, [
      MARCA_DO_APP.recursos.geradorDeArtes ? artesProntas(s) : null,
      passo('Semana anterior', 'esquerda', -7),
      h('button', { class: 'botao secundario', onclick: () => ir(null) }, 'Hoje'),
      passo('Próxima semana', 'direita', 7),
    ]),
    s.atrasados.length ? faixaDosAtrasados(s) : null,
    vazio || [
      h('div', { class: 'semana-de-posts' }, colunas),
      grupo('Sem data', semData, { conta: String(s.semData.length) }),
      h('p', { class: 'sub' }, 'Arraste um post para outro dia, ou abra e troque a data.'),
    ]);
}

function faixaDosAtrasados(s) {
  const n = s.atrasados.length;
  const botoes = h('div', { class: 'botoes' });
  const desenhar = (quais) => botoes.replaceChildren(...quais.map((p) =>
    h('button', { class: 'botao pequeno secundario', title: `Era para ${diaEMes(p.dia)}`, onclick: () => abrirPost(s.projetoId, p.id) }, h('span', { class: 'corta' }, p.titulo))));
  desenhar(s.atrasados.slice(0, ATRASADOS_A_VISTA));
  if (n > ATRASADOS_A_VISTA) botoes.append(h('button', { class: 'link-suave', onclick: () => desenhar(s.atrasados) }, `Mostrar mais ${n - ATRASADOS_A_VISTA}`));
  return h('div', { class: 'faixa-aviso atrasados' }, situacao('atrasada', `${n} ${n === 1 ? 'post passou' : 'posts passaram'} do dia`), botoes);
}

/** O botão do alto do Calendário e a gaveta do que o Biel gravou na pasta "Posts". */
function artesProntas(s) {
  const conta = h('b', {});
  const miolo = h('div', {});
  const pe = h('div', { class: 'botoes' });
  const contar_ = (a) => { conta.textContent = a.sugestoes.length || ''; };

  const semPasta = () => {
    const criar = h('button', { class: 'botao' }, icone('mais'), 'Criar a pasta "Posts"');
    criar.addEventListener('click', () => executar(criar, () => chamar('calendarioCriarPosts', {}).catch((erro) => {
      throw new Error(/google conectar/.test(erro.message) ? 'Conecte o Google em Ajustes, com permissão para criar pastas.' : erro.message);
    }), 'Pasta criada').then((r) => r && desenhar()));
    pe.replaceChildren(criar);
    miolo.replaceChildren(h('p', {}, 'Falta a pasta "Posts" no seu Google Drive. É nela que o Biel guarda a arte pronta, e ela nasce dentro de "2. Criativos".'));
  };

  const arte = (x, posts) => {
    const escolha = h('select', { 'aria-label': `Post da arte ${x.titulo}` }, h('option', { value: '' }, 'escolha o post'),
      posts.map((p) => h('option', { value: p.id, selected: p.id === x.demandaId }, `${p.prazo ? `${diaEMes(p.prazo)}, ` : ''}${p.titulo}`)));
    const juntar = h('button', { class: 'botao' }, icone('check'), 'Juntar');
    juntar.addEventListener('click', () => {
      if (!escolha.value) return aviso('Escolha o post desta arte.', 'erro');
      executar(juntar, () => chamar('calendarioJuntar', { pastaId: x.pastaId, demandaId: escolha.value }), 'Arte guardada no post').then((r) => { if (r) { recarregar(); desenhar(); } });
    });
    const dispensar = h('button', { class: 'botao secundario' }, 'Dispensar');
    dispensar.addEventListener('click', () => executar(dispensar, () => chamar('calendarioDispensar', { pastaId: x.pastaId }), 'Arte dispensada').then((r) => { if (r) { recarregar(); desenhar(); } }));
    const ver = h('button', { class: 'botao secundario' }, icone('abrir'), 'Ver');
    ver.addEventListener('click', () => chamar('abrirLink', { url: x.link }));
    const como = { origem: 'É a arte deste post.', 'data-titulo': 'Achei pela data e pelo título. Confira.' }[x.via] || 'Não achei o post dela. Escolha na lista.';
    return h('div', { class: 'caixa' },
      h('strong', {}, x.titulo),
      h('small', { class: 'sub' }, `${diaEMes(x.data)}, ${x.arquivos.length} ${x.arquivos.length === 1 ? 'arquivo' : 'arquivos'}`),
      h('label', { class: 'campo', style: { margin: '10px 0 4px' } }, 'Para o post', escolha),
      h('small', { class: 'sub' }, como),
      h('div', { class: 'botoes', style: { 'margin-top': '10px' } }, juntar, ver, dispensar));
  };

  const desenhar = async () => {
    try {
      const [a, d] = await Promise.all([chamar('calendarioArtes', {}), chamar('projetos', { status: null })]);
      contar_(a);
      if (!a.posts) return semPasta();
      const posts = d.lista.find((p) => p.id === s.projetoId).demandas.slice().sort((x, y) => (x.prazo || '9').localeCompare(y.prazo || '9'));
      const buscar = h('button', { class: `botao ${a.sugestoes.length ? 'secundario' : ''}` }, icone('refazer'), 'Buscar artes');
      buscar.addEventListener('click', () => executar(buscar, () => chamar('calendarioBuscarArtes', {}), (r) => (r.novas.length ? `${r.novas.length} ${r.novas.length === 1 ? 'arte nova' : 'artes novas'}` : 'Nenhuma arte nova')).then((r) => { if (r) { recarregar(); desenhar(); } }));
      const copiar = a.espaco ? h('button', { class: 'botao secundario' }, icone('copiar'), 'Copiar o link da pasta') : null;
      if (copiar) copiar.addEventListener('click', () => executar(copiar, () => chamar('copiar', { texto: a.espaco.url }), 'Link copiado'));
      pe.replaceChildren(...[copiar, buscar].filter(Boolean));
      miolo.replaceChildren(...[
        ...(a.sugestoes.length ? a.sugestoes.map((x) => arte(x, posts)) : [h('p', {}, 'Nenhuma arte esperando. O app olha a pasta sozinho, de 10 em 10 minutos.')]),
        copiar ? h('p', { class: 'sub', style: { 'margin-top': '14px' } }, 'No Biel, abra "Editar espaços", escolha um espaço seu e cole o link em "Link da pasta do Drive". Do espaço Principal a arte não volta.') : null,
      ].filter(Boolean));
    } catch (erro) {
      miolo.replaceChildren(h('p', {}, erro.message));
    }
  };

  chamar('calendarioArtes', {}).then(contar_).catch(() => null);
  return h('button', {
    class: 'botao secundario botao-com-conta',
    onclick: () => {
      abrirGaveta({ rotulo: 'Calendário', titulo: 'Artes prontas', subtitulo: 'O que o Biel gravou na pasta "Posts".', miolo, pe });
      void desenhar();
    },
  }, 'Artes prontas', conta);
}

/** A gaveta rápida do post. O que é de tarefa (etapa, quem faz, versões) fica na ficha inteira. */
async function abrirPost(projetoId, demandaId) {
  const d = await chamar('projetos', { status: null });
  const p = d.lista.find((x) => x.id === projetoId);
  const dem = p && p.demandas.find((x) => x.id === demandaId);
  if (!dem) return;
  const postar = secaoPostar(projetoId, dem, { comDia: true });
  const roteiro = [dem.descricao, dem.textoArte].map((t) => String(t || '').trim()).filter(Boolean).join('\n\n');
  const copiar = h('button', { class: 'botao pequeno secundario' }, icone('copiar'), 'Copiar tudo');
  copiar.addEventListener('click', () => executar(copiar, () => chamar('copiar', { texto: roteiro }), 'Texto copiado'));
  abrirGaveta({
    rotulo: 'Post do Instagram',
    titulo: dem.titulo,
    subtitulo: formatosDe(dem),
    miolo: [
      postar,
      roteiro ? abreEFecha('Texto do post', [h('p', { class: 'resposta-texto' }, roteiro), h('div', { class: 'botoes', style: { margin: '10px 0 14px' } }, copiar)]) : null,
    ],
    pe: h('button', { class: 'botao secundario', onclick: () => abrirDemanda(projetoId, demandaId) }, 'Abrir a tarefa do post'),
    aoVoltar: postar.redesenhar,
  });
}

/** O campo de data avisa a cada tecla; só vale quando a pessoa para. `gravar` devolve `undefined` se não deu. */
function gravarQuandoParar(campo, gravar, depois) {
  let espera = null;
  let gravado = campo.value;
  campo.addEventListener('change', () => {
    clearTimeout(espera);
    espera = setTimeout(() => {
      if (campo.value === gravado) return;
      const antes = gravado;
      gravado = campo.value;
      gravar(campo.value).then((r) => { if (r === undefined) gravado = antes; else depois(); });
    }, 500);
  });
}

/** Dia, hora, artes e a legenda de cada rede. É a gaveta do post e uma seção da ficha da tarefa. */
function secaoPostar(projetoId, dem, { comDia = false } = {}) {
  const caixa = h('section', { class: 'secao-gaveta postar' });
  /** O que foi digitado e ainda não foi salvo: marcar uma rede não pode apagar a legenda da outra. */
  const digitado = {};
  const noCalendario = () => { if (telaAtual === 'calendario') recarregar(); };
  const desenhar = () => chamar('calendarioPost', { id: dem.id }).then((post) => {
    if (!post) return;
    const hora = h('input', { type: 'time', value: post.hora });
    gravarQuandoParar(hora, (v) => executar(null, () => chamar('calendarioHora', { id: dem.id, hora: v }), `Às ${v}`), noCalendario);
    const dia = comDia ? h('input', { type: 'date', value: post.dia || '', min: '2000-01-01' }) : null;
    if (dia) gravarQuandoParar(dia, async (v) => (v && v < '2000' ? undefined : executar(null, () => chamar('calendarioMover', { id: dem.id, dia: v || null }), v ? `Para ${diaEMes(v)}` : 'Sem data')), noCalendario);
    const porRede = post.redes.map((rede) => {
      const nome = REDES_DO_POST[rede] || rede;
      const texto = h('textarea', { rows: 5, placeholder: `A legenda do ${nome}` }, post.legendas[rede] || '');
      const rascunho = ligarRascunho(`legenda:${dem.id}:${rede}`, { texto });
      if (rede in digitado) texto.value = digitado[rede];
      texto.addEventListener('input', () => { digitado[rede] = texto.value; });
      const problema = post.avisos.find((a) => a.rede === rede);
      const salvar = h('button', { class: 'botao pequeno secundario' }, 'Salvar legenda');
      salvar.addEventListener('click', () => executar(salvar, () => chamar('calendarioLegenda', { id: dem.id, rede, texto: texto.value }), 'Legenda salva').then((r) => {
        if (!r) return;
        delete digitado[rede];
        rascunho.limpar();
        noCalendario();
        return desenhar();
      }));
      const copiar = h('button', { class: 'botao pequeno secundario' }, icone('copiar'), 'Copiar');
      copiar.addEventListener('click', () => executar(copiar, () => chamar('copiar', { texto: texto.value }), 'Legenda copiada. Cole na rede.'));
      const feito = post.postado[rede];
      const marcar = h('button', { class: 'botao pequeno secundario' }, feito ? null : icone('check'), feito ? 'Desfazer o postado' : 'Marcar como postado');
      marcar.addEventListener('click', () => executar(marcar, () => chamar('calendarioPostado', { id: dem.id, rede, desfazer: Boolean(feito) }), feito ? 'Desmarcado' : 'Marcado como postado').then((r) => {
        if (!r) return;
        noCalendario();
        return desenhar();
      }));
      return h('div', { class: 'rede-do-post' },
        h('h3', {}, nome, feito ? situacao('pronta', `Postado em ${quando(feito)}`) : null),
        h('label', { class: 'campo' }, 'Legenda', texto),
        problema ? h('p', { class: 'sub' }, `${maiuscula(problema.aviso)}.`) : null,
        avisoDeRascunho(rascunho),
        h('div', { class: 'botoes' }, salvar, copiar, marcar));
    });
    const n = dem.artes && dem.artes.link ? dem.artes.arquivos.length : 0;
    const artesDaPeca = n ? h('button', { class: 'botao pequeno secundario' }, icone('abrir'), 'Abrir no Drive') : null;
    if (artesDaPeca) artesDaPeca.addEventListener('click', () => chamar('abrirLink', { url: dem.artes.link }));
    caixa.replaceChildren(...[
      h('div', { class: 'linha-campos' }, dia ? h('label', { class: 'campo' }, 'Dia', dia) : null, h('label', { class: 'campo' }, 'Hora', hora)),
      artesDaPeca ? h('div', { class: 'artes-do-post' }, h('span', {}, h('strong', {}, `${n} ${n === 1 ? 'arte pronta' : 'artes prontas'}`), h('small', { class: 'sub' }, 'Do Biel')), artesDaPeca) : null,
      ...porRede,
    ].filter(Boolean));
  }).catch((erro) => caixa.append(h('p', { class: 'dica' }, erro.message)));
  caixa.redesenhar = desenhar;
  void desenhar();
  return caixa;
}

/**
 * A ficha da tarefa: etapa, prazo e quem faz mudam na hora; o próximo passo vem logo abaixo; o resto
 * fica recolhido, com a conta do que há dentro. Depois de cada ação ela se redesenha no lugar.
 */
async function abrirDemanda(projetoId, demandaId, { seAberta = false } = {}) {
  const chave = `tarefa|${projetoId}|${demandaId}`;
  const d = await chamar('projetos', { status: null });
  // Quem fechou a ficha enquanto a ação rodava não a quer de volta.
  if (seAberta && !fichaAberta(chave)) return;
  const p = d.lista.find((x) => x.id === projetoId);
  const dem = p && tarefasDe(p, d.hoje).find((x) => x.id === demandaId);
  if (!dem) return;
  const ehSocial = p.tipo === 'social';
  const versoes = dem.versoes || [];
  const comentarios = dem.comentarios || [];
  const arquivos = dem.arquivos || [];

  // ── os três campos do alto
  const etapa = seletorDeEtapa(d, dem, () => atualizar());
  etapa.dataset.foco = 'etapa';
  const prazo = h('input', { type: 'date', value: dem.prazo || '', min: '2000-01-01', dados: { foco: 'prazo' } });
  gravarQuandoParar(prazo, (v) => (v && v < '2000' ? Promise.resolve(undefined)
    : executar(null, () => chamar('projetoEditarDemanda', { id: projetoId, demandaId, campos: { prazo: v || null } }), v ? `Prazo: ${diaEMes(v)}` : 'Sem prazo')), () => atualizar());
  const quem = campoQuemFaz(d, dem, (novo) => {
    const pessoa = novo.designerId ? d.equipe.find((x) => x.id === novo.designerId).nome : novo.responsavel || 'você';
    return executar(null, () => gravarQuemFaz(projetoId, demandaId, novo, dem.designerId), `Agora é com ${pessoa}`).then(() => atualizar());
  });

  // ── texto e detalhes
  const titulo = h('input', { type: 'text', value: dem.titulo });
  const linhasDe = (t) => String(t || '').split('\n').length + 1;
  const descricao = h('textarea', { rows: Math.min(18, Math.max(3, linhasDe(dem.descricao))), placeholder: 'O que precisa ter nesta tarefa' }, dem.descricao);
  const textoArte = h('textarea', { rows: Math.min(14, Math.max(3, linhasDe(dem.textoArte))), placeholder: 'Card 1: o texto do primeiro card\nCard 2: …' }, dem.textoArte || '');
  const formatos = campoFormatos(dem.formatos || []);
  const prioridade = h('select', {}, d.prioridades.map((x) => h('option', { value: x, selected: x === (dem.prioridade || 'normal') }, maiuscula(x))));
  const custoSalvo = dem.custo === null || dem.custo === undefined ? '' : String(dem.custo).replace('.', ',');
  const custo = h('input', { type: 'text', inputmode: 'decimal', value: custoSalvo, placeholder: 'R$' });
  const rascunho = ligarRascunho(`demanda:${projetoId}:${demandaId}`, { titulo, descricao, textoArte, prioridade, custo, formatos }, { mudamPorFora: ['custo'] });

  /** Redesenha a ficha, se ela ainda estiver aberta, e a tela atrás dela. */
  const atualizar = () => {
    rascunho.agora();
    if (fichaAberta(chave)) void abrirDemanda(projetoId, demandaId, { seAberta: true });
    return recarregar();
  };
  const fazer = (botao, fn, sucesso) => executar(botao, fn, sucesso).then((r) => { if (r !== undefined) return atualizar(); });
  const botaoDe = (rotulo, nomeIcone, classe, aoClicar) => {
    const b = h('button', { class: `botao ${classe}` }, nomeIcone ? icone(nomeIcone) : null, rotulo);
    b.addEventListener('click', () => aoClicar(b));
    return b;
  };

  const salvar = botaoDe('Salvar', 'check', '', (b) =>
    executar(b, async () => {
      const campos = { titulo: titulo.value, descricao: descricao.value, ...(ehSocial ? { textoArte: textoArte.value } : {}), prioridade: prioridade.value, formatos: formatos.ler() };
      await chamar('projetoEditarDemanda', { id: projetoId, demandaId, campos });
      const novo = custo.value.trim();
      if (novo !== custoSalvo) await gravarQuemFaz(projetoId, demandaId, { designerId: dem.designerId || null, responsavel: dem.responsavel || '' }, dem.designerId, novo === '' ? null : novo);
      rascunho.limpar();
      return true;
    }, 'Tarefa salva').then((r) => r && atualizar()));

  // ── o próximo passo
  const mover = (para) => (b) => fazer(b, () => chamar('projetoMover', { id: projetoId, demandaId, etapa: para }), `${dem.titulo}: ${d.rotulos[para]}`);
  const subirArte = async (b) => {
    const mudou = await perguntar({ titulo: versoes.length ? 'Nova versão com a arte' : 'Subir a arte', rotulo: versoes.length ? 'O que mudou (opcional)' : 'Um recado sobre a arte (opcional)', permitirVazio: true, confirmar: 'Escolher as imagens', voltar: true });
    if (mudou === null) return;
    return executar(b, () => chamar('aprovacaoVersao', { projetoId, demandaId, descricao: mudou }),
      (r) => (r ? `Versão ${r.versao} guardada com ${plural(r.artes, 'arte', 'artes')}. Falta mandar para o cliente.` : 'Cancelado')).then((r) => { if (r) return atualizar(); });
  };

  const mandar = dem.designerId ? h('button', { class: 'botao secundario' }, icone('chat'), `Mandar para ${dem.quemFaz}`) : null;
  if (mandar) mandar.addEventListener('click', () =>
    executar(mandar, async () => {
      const m = await chamar('projetoMandarDesigner', { id: projetoId, demandaId });
      if (m.link) await chamar('abrirLink', { url: m.link });
      else await chamar('copiar', { texto: m.texto });
      return m;
    }, (m) => (m.link ? `WhatsApp de ${m.designer} aberto${m.referencias ? `, com ${plural(m.referencias, 'referência', 'referências')}` : ''}` : `${m.motivo} (texto copiado)`))
      .then((m) => m && abrirDemanda(projetoId, demandaId)));

  const aprovar = h('button', { class: 'botao' }, icone('check'), 'Aprovar e mandar ao cliente');
  aprovar.addEventListener('click', () => fazer(aprovar, () => chamar('projetoAprovarInterno', { id: projetoId, demandaId }), 'Aprovada. Agora está com o cliente.'));

  const devolver = botaoDe('Devolver para ajuste', 'refazer', 'secundario', async (b) => {
    const motivo = await perguntar({ titulo: 'Devolver para ajuste', rotulo: 'O que precisa mudar?', dica: 'O símbolo ficou pesado', multilinha: true, confirmar: 'Devolver', voltar: true });
    if (motivo) return fazer(b, () => chamar('projetoDevolver', { id: projetoId, demandaId, motivo }), 'Devolvida com o motivo');
  });

  const temArteParaMandar = prontasParaMandar([dem]).length > 0;
  const concluir = botaoDe('Concluir', 'check', 'secundario', mover('pronto'));
  const mandarAoCliente = () => botaoDe('Mandar para aprovação', 'link', '', () => mandarParaAprovacao(p, [dem], { voltar: true, depois: atualizar }));
  const passos = {
    'a-fazer': () => [botaoDe('Começar', null, '', mover('fazendo')), mandar, concluir],
    revisao: () => [aprovar, devolver],
    'com-cliente': () => [temArteParaMandar ? mandarAoCliente() : versoes.some((v) => v.estado === 'aguardando') ? botaoTrazerRespostas('botao', atualizar) : null, concluir],
    pronto: () => [],
  }[dem.etapa] || (() => [
    temArteParaMandar && !dem.designerId ? mandarAoCliente()
      : dem.designerId ? botaoDe('Mandar para a revisão', null, '', mover('revisao'))
        : botaoDe(versoes.length ? 'Subir a nova versão' : 'Subir a arte', 'subir', '', subirArte),
    mandar,
    concluir,
  ]);

  // ── versões e artes
  /** As artes de uma versão, na ordem em que o cliente vai ver. */
  const artesDa = (v) => {
    const lista = v.imagens && v.imagens.length ? v.imagens : v.imagem ? [v.imagem] : [];
    if (!lista.length) return null;
    const mexer = (posicao, para) => (b) => fazer(b, () => chamar('aprovacaoArteMover', { projetoId, demandaId, numero: v.numero, posicao, para }));
    const controle = (nomeIcone, rotulo, aoClicar) => {
      const b = h('button', { class: 'icone', title: rotulo, 'aria-label': rotulo }, icone(nomeIcone));
      b.addEventListener('click', () => aoClicar(b));
      return b;
    };
    return h('div', { class: 'artes-versao' }, lista.map((arquivo, i) => {
      const fig = h('figure', { class: 'arte-carta' },
        h('img', { src: `${enderecoLocal}/${arquivo}`, alt: `Arte ${i + 1} de ${lista.length}`, loading: 'lazy' }),
        lista.length > 1 ? h('figcaption', {}, String(i + 1)) : null);
      if (v.estado !== 'rascunho' || lista.length < 2) return fig;
      return h('div', { class: 'arte-com-ordem' }, fig, h('div', {},
        i > 0 ? controle('esquerda', `Pôr a arte ${i + 1} antes`, mexer(i + 1, i)) : null,
        i < lista.length - 1 ? controle('direita', `Pôr a arte ${i + 1} depois`, mexer(i + 1, i + 2)) : null,
        controle('lixo', `Tirar a arte ${i + 1}`, (b) => fazer(b, () => chamar('aprovacaoArteRemover', { projetoId, demandaId, numero: v.numero, posicao: i + 1 }), 'Arte tirada'))));
    }));
  };

  /** Aprovada: o caminho até o Drive e a mensagem com o link; o motivo, quando não foi. */
  const noDriveDa = (v) => {
    if (v.estado !== 'aprovado') return null;
    const mandarAoDrive = (rotulo, classe) => botaoDe(rotulo, 'subir', classe, (b) =>
      executar(b, () => chamar('aprovacaoDrive', { projetoId, demandaId }), 'A arte está no Drive').then((r) => {
        if (!r || !r.url) return;
        if (r.mensagem) {
          chamar('copiar', { texto: r.mensagem.texto });
          avisoComAcao('Mensagem copiada, com o link do Drive.', 'Mandar pelo WhatsApp', () => chamar('abrirLink', { url: r.mensagem.whatsapp }));
        }
        return atualizar();
      }));
    if (!(v.drive && v.drive.url)) {
      return [h('p', { class: 'dica' }, v.driveErro ? `Não foi para o Drive: ${v.driveErro.texto}` : 'Aprovada, mas ainda fora do Drive.'), h('div', { class: 'botoes' }, mandarAoDrive('Mandar para o Drive', 'pequeno'))];
    }
    return h('div', { class: 'botoes' },
      botaoDe('Abrir no Drive', null, 'pequeno secundario', () => chamar('abrirLink', { url: v.drive.url })),
      botaoDe('Mensagem com o link', null, 'pequeno secundario', (b) => executar(b, () => chamar('aprovacaoMensagemDrive', { projetoId, demandaId })).then((m) => {
        if (!m || !m.texto) return;
        chamar('copiar', { texto: m.texto });
        avisoComAcao('Mensagem copiada, com o link do Drive.', 'Mandar pelo WhatsApp', () => chamar('abrirLink', { url: m.whatsapp }));
      })));
  };

  const estadoDaVersao = (v) => situacao(...({ rascunho: ['fila', 'Falta mandar'], aguardando: ['cliente', 'Com o cliente'], aprovado: ['pronta', 'Aprovada'], alteracao: ['atrasada', 'Pediu mudança'] }[v.estado] || ['fila', v.estado]));
  const linhaDaVersao = (v) => {
    const quantas = (v.imagens || []).length || (v.imagem ? 1 : 0);
    return h('li', { class: 'versao' },
      h('div', { class: 'alto' },
        h('div', { class: 'estica' }, h('strong', {}, `Versão ${v.numero}`),
          h('small', {}, [quantas ? plural(quantas, 'arte', 'artes') : v.link ? 'por link' : 'sem arte', v.respondidoEm ? `respondeu em ${quando(v.respondidoEm)}` : v.enviadaEm ? `mandada em ${quando(v.enviadaEm)}` : ''].filter(Boolean).join(', '))),
        estadoDaVersao(v)),
      v.descricao ? h('p', { class: 'resposta-texto' }, v.descricao) : null,
      artesDa(v),
      (v.comentarios || []).map((c) => h('blockquote', {}, c.texto)),
      noDriveDa(v),
      v.estado === 'rascunho' ? h('div', { class: 'botoes' }, botaoDe(quantas ? 'Mais artes' : 'Escolher as artes', 'mais', 'pequeno secundario', (b) =>
        executar(b, () => chamar('aprovacaoArte', { projetoId, demandaId, numero: v.numero }), (r) => (r ? `${plural(r.artes, 'arte', 'artes')} nesta versão` : 'Cancelado')).then((r) => { if (r) return atualizar(); }))) : null);
  };
  const [ultima, ...anteriores] = versoes.slice().reverse();
  const secaoVersoes = grupo('Versões e artes', ultima
    ? [h('ul', { class: 'linhas versoes' }, linhaDaVersao(ultima)), anteriores.length ? abreEFecha('Versões anteriores', h('ul', { class: 'linhas versoes' }, anteriores.map(linhaDaVersao)), false, String(anteriores.length)) : null]
    : h('p', { class: 'dica' }, 'Nenhuma arte guardada. Num carrossel, dá para escolher todos os cards de uma vez.'),
  { fim: botaoDe(ultima ? 'Nova versão' : 'Subir a arte', null, 'pequeno secundario', subirArte) });

  // ── comentários e arquivos
  const comentario = h('textarea', { rows: 2, placeholder: 'O que o cliente falou, o que falta', dados: { solto: 'comentario', foco: 'comentario' } });
  const comentar = botaoDe('Comentar', 'chat', 'pequeno secundario', (b) => executar(b, () => chamar('projetoComentar', { id: projetoId, demandaId, texto: comentario.value }), 'Comentário salvo').then((r) => {
    if (!r) return;
    comentario.value = '';
    return atualizar();
  }));
  const nomeArquivo = h('input', { type: 'text', placeholder: 'Medidas da embalagem', dados: { solto: 'arquivo-nome' } });
  const linkArquivo = h('input', { type: 'text', placeholder: 'https://', dados: { solto: 'arquivo-link' } });
  const anexar = botaoDe('Guardar', 'link', 'pequeno secundario', (b) => executar(b, () => chamar('projetoArquivo', { id: projetoId, demandaId, nome: nomeArquivo.value, link: linkArquivo.value }), 'Arquivo guardado').then((r) => {
    if (!r) return;
    nomeArquivo.value = '';
    linkArquivo.value = '';
    return atualizar();
  }));

  const postar = p.papel === 'instagram' ? secaoPostar(projetoId, dem) : null;
  const jaAberta = fichaAberta(chave);
  const devolverComoEstava = guardarFicha(chave);
  const secoes = [
    abreEFecha('Texto e detalhes', h('div', { class: 'formulario' },
      jaAberta ? null : avisoDeRascunho(rascunho),
      h('label', { class: 'campo' }, 'Título', titulo),
      h('label', { class: 'campo' }, ehSocial ? 'Roteiro' : 'Descrição', descricao),
      ehSocial ? h('div', { class: 'campo' }, 'Formato', formatos.el) : null,
      ehSocial ? h('label', { class: 'campo' }, 'Texto da arte', textoArte) : null,
      ehSocial ? h('p', { class: 'dica' }, 'No carrossel, um bloco por card: "Card 1: …", "Card 2: …". "Card 3 (só texto): …" é card sem foto.') : null,
      h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Prioridade', prioridade), h('label', { class: 'campo' }, 'Valor pago a quem faz', custo)),
      h('div', { class: 'botoes' }, salvar)), rascunho.recuperado, [formatosDe(dem), prioridadeFalada(dem), custoFalado(dem)].filter(Boolean).join(', ')),
    postar ? abreEFecha('Postar', postar) : null,
    abreEFecha('Comentários', [
      comentarios.length ? h('ul', { class: 'conversa' }, comentarios.slice().reverse().map((c) => h('li', {}, h('p', { class: 'resposta-texto' }, c.texto), h('small', {}, [c.quem, quando(c.em)].filter(Boolean).join(', '))))) : null,
      h('div', { class: 'formulario' }, h('label', { class: 'campo' }, 'Novo comentário', comentario), h('div', { class: 'botoes' }, comentar))], false, comentarios.length ? String(comentarios.length) : ''),
    abreEFecha('Arquivos e links', [
      arquivos.length ? emLinhas(arquivos.map((x) => [h('div', { class: 'estica' }, h('strong', {}, x.nome), h('small', {}, quando(x.em))), x.link ? h('button', { class: 'botao pequeno secundario', onclick: () => chamar('abrirLink', { url: x.link }) }, 'Abrir') : null])) : null,
      h('div', { class: 'formulario' }, h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Nome', nomeArquivo), h('label', { class: 'campo' }, 'Link', linkArquivo)),
        h('p', { class: 'dica' }, 'O app guarda o nome e o link. O arquivo continua onde está.'), h('div', { class: 'botoes' }, anexar))], false, arquivos.length ? String(arquivos.length) : ''),
    abreEFecha('Como andou', emLinhas((dem.historico || []).slice().reverse().map((x) => [h('span', { class: 'estica' }, maiuscula(emFala(x.texto))), h('small', { class: 'fim' }, quando(x.em))]))),
  ];

  abrirGaveta({
    chave,
    rotulo: `${p.nome} · ${p.cliente}`,
    titulo: dem.titulo,
    miolo: [
      h('div', { class: 'formulario campos-da-tarefa' },
        h('div', { class: 'linha-campos de-3' }, h('label', { class: 'campo' }, 'Etapa', etapa), h('label', { class: 'campo' }, 'Prazo', prazo), h('label', { class: 'campo' }, 'Quem faz', quem.escolha)),
        quem.linhaDoNome),
      dem.atrasada ? h('p', { class: 'situacao-da-ficha' }, situacaoDaTarefa(dem, d.rotulos), h('span', { class: 'perigo-texto' }, `venceu ${prazoFalado(dem.prazo, d.hoje)}`)) : null,
      dem.etapa === 'revisao' ? h('p', { class: 'dica' }, 'Nada vai ao cliente antes de você conferir.') : null,
      h('div', { class: 'botoes passo' }, passos()),
      secaoVersoes,
      secoes,
    ],
    pe: [
      botaoApagar('esta tarefa', 'projetoApagarDemanda', { id: projetoId, demandaId }, () => { rascunho.limpar(); fecharGaveta(); return recarregar(); },
        { pequeno: false, pergunta: `Apagar "${dem.titulo}"? O histórico dela vai junto. Isso não volta.` }),
      telaAtual === 'projetos' && filtroProjetos.aberto === projetoId ? null : h('button', { class: 'botao secundario', onclick: () => abrirProjeto(projetoId) }, 'Abrir o projeto'),
    ],
  });
  devolverComoEstava();
}

function espacoNoBiel(clienteId, m, rotulo = 'Espaço no Biel', atualizar = () => {}) {
  const caixa = h('div', { class: 'espaco-biel', style: { 'margin-top': '8px' } });
  // Publicar leva segundos: se a ficha foi redesenhada no meio, esta caixa já saiu da tela, e quem se atualiza é a ficha.
  const pronto = () => (caixa.isConnected ? desenhar() : atualizar());
  const desenhar = () => chamar('bielEstado', {}).then((st) => {
    if (!st) return;
    const meu = st.espacos.find((e) => e.marcaId === m.id && e.clienteId === clienteId);
    const escolha = h('select', {},
      h('option', { value: '' }, Object.keys(st.nomes).length ? 'não vai para o Biel' : 'nenhum espaço cadastrado'),
      Object.entries(st.nomes).map(([slug, nome]) => h('option', { value: slug, selected: Boolean(meu) && meu.slug === slug }, nome)));
    // Escolheu o espaço: grava, publica na hora (é quando a pasta nasce) e redesenha só esta caixa.
    escolha.addEventListener('change', () =>
      executar(null, async () => {
        await chamar('bielEspaco', { clienteId, marcaId: m.id, slug: escolha.value });
        return chamar('bielPublicar', {});
      }, () => (escolha.value ? `${m.nome} vai para o Biel` : `${m.nome} saiu do Biel`)).then(pronto));
    const copiar = meu && meu.pasta ? h('button', { class: 'botao pequeno secundario' }, icone('copiar'), 'Copiar o link da pasta') : null;
    if (copiar) copiar.addEventListener('click', () => executar(copiar, () => chamar('copiar', { texto: meu.pasta.url }), 'Link copiado. No Biel, cole em "Editar espaços", no campo da pasta das demandas'));
    const publicar = meu ? h('button', { class: 'botao pequeno secundario' }, icone('refazer'), 'Publicar agora') : null;
    if (publicar) publicar.addEventListener('click', () =>
      executar(publicar, () => chamar('bielPublicar', {}), (r) => (r ? `${plural(r.gravados.length, 'gravada', 'gravadas')} · ${plural(r.iguais, 'igual', 'iguais')} · ${plural(r.tirados.length, 'tirada', 'tiradas')}` : 'Nada a publicar')).then(pronto));
    caixa.replaceChildren(...[
      h('label', { class: 'campo' }, rotulo, escolha),
      copiar || publicar ? h('div', { class: 'botoes', style: { 'margin-top': '6px' } }, copiar, publicar) : null,
      meu && meu.pasta ? h('p', { class: 'dica', style: { margin: '8px 0 12px' } }, 'A pasta é da conta do Google deste app. Entre no Biel com a mesma conta, ou compartilhe a pasta com a conta de lá.') : null,
    ].filter(Boolean));
  });
  void desenhar();
  return caixa;
}

function avisarDoDrive(aplicadas) {
  const lista = Array.isArray(aplicadas) ? aplicadas : [];
  const falhas = lista.filter((a) => a.drive && a.drive.erro);
  if (falhas.length) aviso(`Não foi para o Drive: ${falhas.map((a) => `${a.titulo}, ${a.drive.erro}`).join('; ')}. Abra a peça e use "Mandar para o Drive".`, 'erro');
  const comMensagem = lista.filter((a) => a.drive && a.drive.mensagem);
  if (!comMensagem.length) return;
  chamar('copiar', { texto: comMensagem.map((a) => a.drive.mensagem.texto).join('\n\n') });
  if (comMensagem.length === 1) avisoComAcao('Aprovada e no Drive. Mensagem copiada.', 'Mandar pelo WhatsApp', () => chamar('abrirLink', { url: comMensagem[0].drive.mensagem.whatsapp }));
  else aviso(`${comMensagem.length} aprovadas no Drive. Mensagens copiadas.`, 'ok');
}

/** A equipe: quem é, o que está na mão da pessoa, e quanto ela tem a receber. */
function tabelaDaEquipe(d) {
  if (!d.equipe.length) {
    return nada('parado', 'Ninguém na equipe ainda.', 'Cadastre quem trabalha com você para dividir as tarefas e saber quanto pagar.', h('button', { class: 'botao', onclick: () => novoDesigner() }, icone('mais'), 'Novo designer'));
  }
  const linha = (x) => {
    const c = x.carga;
    const estado = !x.ativo ? situacao('fila', 'Inativo') : x.lotado ? situacao('atrasada', 'Lotado') : situacao('', 'Ativo');
    const ver = h('button', { class: 'botao pequeno secundario', onclick: (e) => { e.stopPropagation(); verTarefasDe(x.id); } }, 'Ver tarefas');
    return h('tr', { onclick: () => abrirDesigner(x) },
      h('td', {}, nomeLink(x.nome, null), h('small', {}, (x.especialidades || []).join(', '))),
      h('td', {}, estado, c.atrasadas ? h('small', { class: 'perigo-texto' }, plural(c.atrasadas, 'atrasada', 'atrasadas')) : c.emRevisao ? h('small', {}, `${c.emRevisao} em revisão`) : null),
      h('td', { class: 'n' }, x.capacidade ? `${c.emAberto} de ${x.capacidade}` : String(c.emAberto)),
      h('td', { class: 'n' }, semCentavos(real(c.custoEmAberto))),
      h('td', { class: 'n' }, semCentavos(real(c.custoPago))),
      h('td', { class: 'n' }, ver));
  };
  return h('table', { class: 'tabela-nova clicavel equipe' },
    h('thead', {}, h('tr', {}, h('th', {}, 'Designer'), h('th', {}, 'Situação'), h('th', { class: 'n' }, 'Em aberto'), h('th', { class: 'n' }, 'A pagar'), h('th', { class: 'n' }, 'Já entregue'), h('th', {}, h('span', { class: 'so-leitor' }, 'Ações')))),
    h('tbody', {}, d.equipe.map(linha)));
}

function verTarefasDe(id) {
  fecharGaveta();
  Object.assign(filtroProjetos, { visao: 'tarefas', tarefa: `designer:${id}`, busca: '', aberto: null });
  return irPara('projetos');
}

function abrirDesigner(x) {
  const c = x.carga;
  const alternar = h('button', { class: 'botao secundario' }, x.ativo ? 'Inativar' : 'Ativar');
  alternar.addEventListener('click', () => executar(alternar, () => chamar('designerInativar', { id: x.id, ativo: !x.ativo }), x.ativo ? `${x.nome} não aparece mais para tarefas novas` : `${x.nome} está ativo de novo`).then((r) => r && (fecharGaveta(), recarregar())));
  const dado = (rotulo, valor) => (valor ? [h('span', { class: 'estica' }, rotulo), h('strong', { class: 'fim' }, valor)] : null);
  abrirGaveta({
    rotulo: 'Equipe',
    titulo: x.nome,
    subtitulo: (x.especialidades || []).join(', '),
    miolo: [
      numerosEmFila([['Em aberto', x.capacidade ? `${c.emAberto} de ${x.capacidade}` : String(c.emAberto)], ['Em revisão', String(c.emRevisao)], ['Atrasadas', String(c.atrasadas)], ['Concluídas', String(c.concluidas)]]),
      grupo('Dinheiro', emLinhas([dado('A pagar, das abertas', semCentavos(real(c.custoEmAberto))), dado('Das já entregues', semCentavos(real(c.custoPago))), dado('Valor por tarefa', x.valorPadrao ? semCentavos(real(x.valorPadrao)) : '')].filter(Boolean))),
      grupo('Contato', emLinhas([dado('WhatsApp', x.contato || 'sem número'), dado('E-mail', x.email)].filter(Boolean))),
      x.observacao ? grupo('Observação', h('p', { class: 'resposta-texto' }, x.observacao)) : null,
    ],
    pe: [alternar, h('button', { class: 'botao', onclick: () => verTarefasDe(x.id) }, 'Ver tarefas')],
  });
}

/** Cadastro de parceiro: o que o plano pede, sem virar RH. */
function novoDesigner() {
  const nome = h('input', { type: 'text', placeholder: 'João' });
  const contato = campoWhatsApp('');
  const email = h('input', { type: 'email', placeholder: 'Opcional' });
  const especialidades = h('input', { type: 'text', placeholder: 'Ilustração, site, vídeo' });
  const capacidade = h('input', { type: 'number', min: '1', value: '3' });
  const valor = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'R$' });
  const observacao = h('textarea', { rows: 3, placeholder: 'Como trabalha, o que evitar' });

  const criar = h('button', { class: 'botao chamar' }, icone('check'), 'Cadastrar');
  criar.addEventListener('click', () =>
    executar(criar, () => chamar('designerNovo', {
      nome: nome.value,
      contato: lerWhatsApp(contato),
      email: email.value,
      especialidades: especialidades.value.split(',').map((x) => x.trim()).filter(Boolean),
      capacidade: Number(capacidade.value) || 0,
      valorPadrao: valor.value.trim() || null,
      observacao: observacao.value,
    }), 'Designer cadastrado').then((r) => {
      if (!r) return;
      fecharGaveta();
      recarregar();
    }));

  abrirGaveta({
    rotulo: 'Equipe',
    titulo: 'Novo designer',
    miolo: h('div', { class: 'formulario' },
      h('label', { class: 'campo' }, 'Nome', nome),
      h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'WhatsApp', contato), h('label', { class: 'campo' }, 'E-mail', email)),
      h('label', { class: 'campo' }, 'Faz bem', especialidades),
      h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Tarefas ao mesmo tempo', capacidade), h('label', { class: 'campo' }, 'Valor por tarefa', valor)),
      h('p', { class: 'dica' }, 'Passou do limite, o app só avisa. Quem decide é você.'),
      h('label', { class: 'campo' }, 'Observação', observacao)),
    pe: criar,
  });
  nome.focus();
}

/** O cadastro do projeto, para o que não veio de proposta. */
function novoProjeto(d) {
  if (!d.clientes.length) {
    return abrirGaveta({
      rotulo: 'Projetos',
      titulo: 'Novo projeto',
      miolo: h('p', {}, 'Todo projeto é de um cliente, e você ainda não cadastrou nenhum.'),
      pe: h('button', { class: 'botao', onclick: () => novoCliente() }, 'Cadastrar um cliente'),
    });
  }
  const cliente = h('select', {}, d.clientes.map((c) => h('option', { value: c.id }, [c.nome, c.empresa].filter(Boolean).join(' · '))));
  const marca = h('select', {});
  const desenharMarcas = () => {
    const c = d.clientes.find((x) => x.id === cliente.value);
    const ativas = (c ? c.marcas : []).filter((m) => m.ativo !== false);
    marca.replaceChildren(h('option', { value: '' }, 'Sem marca'), ...ativas.map((m) => h('option', { value: m.id }, m.nome)));
  };
  cliente.addEventListener('change', desenharMarcas);
  desenharMarcas();

  const nome = h('input', { type: 'text', placeholder: 'Cardápio de verão' });
  const tipo = h('select', {}, d.tipos.map((x) => h('option', { value: x.id }, x.rotulo)));
  const prazo = h('input', { type: 'date' });
  const comRoteiro = h('input', { type: 'checkbox', checked: true });
  const quantas = h('strong', {});
  const caixaDoRoteiro = h('label', { class: 'escolha' }, comRoteiro, h('div', { class: 'texto' }, quantas, h('span', {}, 'Você acrescenta ou tira depois.')));
  const contarRoteiro = () => {
    const n = d.tipos.find((x) => x.id === tipo.value).demandas;
    caixaDoRoteiro.hidden = !n;
    quantas.textContent = `Já criar as ${n} tarefas desse tipo de projeto`;
  };
  tipo.addEventListener('change', contarRoteiro);
  contarRoteiro();

  const criar = h('button', { class: 'botao chamar' }, icone('check'), 'Criar projeto');
  criar.addEventListener('click', () =>
    executar(criar, () => chamar('projetoNovo', { clienteId: cliente.value, marcaId: marca.value || null, nome: nome.value, tipo: tipo.value, prazo: prazo.value || null, comRoteiro: comRoteiro.checked }), 'Projeto criado').then((r) => r && abrirProjeto(r)));

  abrirGaveta({
    rotulo: 'Projetos',
    titulo: 'Novo projeto',
    miolo: h('div', { class: 'formulario' },
      h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Cliente', cliente), h('label', { class: 'campo' }, 'Marca', marca)),
      h('label', { class: 'campo' }, 'Nome', nome),
      h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Tipo', tipo), h('label', { class: 'campo' }, 'Prazo', prazo)),
      caixaDoRoteiro),
    pe: criar,
  });
  nome.focus();
}

// ── PERGUNTAR AO CLAUDE ──────────────────────────────────────────────────────

function promptDoMes(feito, pedido) {
  const caixa = h('textarea', { rows: 16, readonly: true, 'aria-label': 'O pedido' });
  caixa.value = feito.texto;

  const copiar = h('button', { class: 'botao chamar' }, icone('copiar'), 'Copiar de novo');
  copiar.addEventListener('click', () => executar(copiar, () => chamar('calendarioPrompt', pedido), 'Pedido copiado'));

  const fechar = h('button', { class: 'botao secundario' }, 'Fechar');
  fechar.addEventListener('click', () => (fecharGaveta(), recarregar()));

  abrirGaveta({
    rotulo: 'Montar o mês',
    titulo: 'O pedido está pronto',
    subtitulo: `${plural(feito.pecas, 'peça', 'peças')}. O texto já foi copiado: cole no Claude.`,
    miolo: [
      h('p', { class: 'dica' }, 'Ele leva a marca, o briefing, o que já foi ao ar e as datas do mês. Quando a resposta vier, volte aqui e use "Colar conteúdo".'),
      caixa,
    ],
    pe: [fechar, copiar],
  });
}

async function perguntarSobre({ clienteId = null, projetoId = null, titulo = 'Perguntar ao Claude' }) {
  const opcoes = await chamar('perguntasPara', { clienteId, projetoId });
  if (!opcoes || !opcoes.length) return aviso('Nada para perguntar por aqui ainda.', 'erro');

  const botoes = opcoes.map((o) => {
    const b = h('button', { class: 'botao secundario' }, icone('chat'), o.rotulo);
    b.addEventListener('click', () =>
      executar(b, () => chamar('perguntaMontar', { assunto: o.id, clienteId, projetoId }), 'Pergunta copiada. Cole no Claude.')
        .then((r) => r && fecharGaveta()));
    return b;
  });

  abrirGaveta({
    rotulo: titulo === 'Perguntar ao Claude' ? null : 'Perguntar ao Claude',
    titulo,
    subtitulo: 'O app copia a pergunta com os dados. Você cola no Claude.',
    miolo: h('div', { class: 'menu-da-ficha' }, botoes),
  });
}

// ── AJUSTES ──────────────────────────────────────────────────────────────────

const ABAS_DE_AJUSTES = [['marca', 'Sua marca'], ['dados', 'Dados e backup'], ['contas', 'Contas ligadas'], ['app', 'O app']];
let abaDeAjustes = 'marca';

/** Uma linha de Ajustes: o quê, uma explicação curta e, no canto, o estado ou o botão. */
const ajuste = (nome, sub, ...fim) => [h('div', { class: 'estica' }, h('strong', {}, nome), sub ? h('small', {}, sub) : null), ...fim];

async function entreComputadores() {
  const e = await chamar('entreEstado');
  const secao = h('div', { id: 'entre-computadores' });
  const redesenhar = async () => secao.replaceWith(await entreComputadores());
  const linhas = [];
  if (e.ligada) {
    const agora = h('button', { class: 'botao pequeno secundario' }, 'Sincronizar agora');
    agora.addEventListener('click', () => executar(agora, async () => { const r = await chamar('entreAgora'); await redesenhar(); return r; }, 'Sincronizado'));
    const copiar = h('button', { class: 'botao pequeno secundario' }, icone('copiar'), 'Copiar a chave');
    copiar.addEventListener('click', () => executar(copiar, () => chamar('entreCopiarChave'), 'Chave copiada. Cole no outro computador e não mande para mais ninguém.'));
    linhas.push(
      ajuste('Sincronia', e.erro ? `Deu erro: ${emFala(e.erro)}` : `última vez ${e.ultima ? quando(e.ultima) : 'ainda não'}`, e.erro ? situacao('atrasada', 'Com erro') : situacao('pronta', 'Ligada'), agora),
      ajuste('Chave deste computador', 'Cole no outro para ligar os dois.', copiar));
  }
  const campo = h('input', { type: 'password', autocomplete: 'off', dados: { foco: 'chave' } });
  const ligar = h('button', { class: `botao ${e.ligada ? 'secundario' : ''}` }, e.ligada ? 'Trocar a chave' : 'Ligar');
  ligar.addEventListener('click', () => executar(ligar, async () => { await chamar('entreLigar', { chave: campo.value.trim() }); await redesenhar(); }, 'Sincronia ligada. Trazendo tudo do outro computador.'));
  secao.append(grupo('Outro computador', [
    linhas.length ? emLinhas(linhas) : h('p', { class: 'dica' }, 'Ligue dois computadores para ver as mesmas propostas, clientes e projetos nos dois.'),
    h('div', { class: 'linha-acao estreita' }, h('label', { class: 'campo' }, e.ligada ? 'Trocar pela chave do outro computador' : 'Chave do outro computador', campo), ligar),
    h('p', { class: 'dica', style: { margin: '8px 0 0' } }, 'Tudo vai e volta cifrado: a Cloudflare guarda o que não consegue ler.'),
  ]));
  return secao;
}

/** O Google de cada computador: o acesso chega pela sincronia; a autorização é feita aqui, uma vez. */
async function contaGoogle() {
  const g = await chamar('googleEstado');
  const botao = h('button', { class: `botao pequeno ${g.conectado || !g.temCliente ? 'secundario' : ''}`, disabled: !g.temCliente }, g.conectado ? 'Conectar de novo' : 'Conectar');
  botao.addEventListener('click', () => executar(botao, () => chamar('googleConectar'), 'Google conectado neste computador').then((r) => r && recarregar()));
  return ajuste('Google Drive e Meet',
    g.temCliente ? 'Pastas dos clientes e transcrições. O navegador abre para você autorizar, uma vez em cada computador.' : 'Falta criar o acesso do Google. O passo a passo está no GUIA-DA-IA.md, parte 7.',
    g.conectado ? situacao('pronta', 'Conectado') : situacao('fila', 'Não conectado'), botao);
}

async function telaConfiguracoes() {
  const c = await chamar('configuracoes');
  const abrir = (caminho, rotulo) => {
    const b = h('button', { class: 'botao pequeno secundario', 'aria-label': `Abrir ${rotulo}` }, 'Abrir');
    b.addEventListener('click', () => executar(b, () => chamar('abrirArquivo', { caminho }), null));
    return b;
  };
  const copiar = (texto, rotulo, pequeno = true) => {
    const b = h('button', { class: `botao secundario ${pequeno ? 'pequeno' : ''}` }, icone('copiar'), rotulo);
    b.addEventListener('click', () => executar(b, () => chamar('copiar', { texto }), 'Caminho copiado'));
    return b;
  };
  const m = c.marca;
  const dado = (nome, valor, seFaltar = '', ...fim) => ajuste(nome, valor ? null : seFaltar, valor ? h('strong', { class: 'fim' }, valor) : situacao('fila', 'Em branco'), ...fim);
  const noSite = 'Sem ele, nada vai para o cliente pela internet.';

  const abas = {
    marca: async () => [
      h('div', { class: 'passo-da-ficha' },
        h('p', {}, h('strong', {}, 'Aqui você só confere.'), ' Para mudar, edite o arquivo ', h('strong', {}, 'marca.local.json'), m.gerarDeNovo ? ' na pasta do código e gere o aplicativo de novo.' : ', na pasta do app. Depois feche e abra o Cadu.'),
        h('p', { class: 'sub' }, 'Usa uma IA no computador? Abra a pasta do app nela e peça: "leia o GUIA-DA-IA.md e mude a minha marca".'),
        c.publicacao.urlBase ? h('p', { class: 'sub' }, 'As páginas do cliente só mudam depois de publicar o site de novo.') : null,
        copiar(m.arquivo, 'Copiar o caminho do arquivo', false)),
      grupo('O que o cliente vê', emLinhas([
        dado('Nome', m.nome, noSite),
        dado('Profissão', m.profissao),
        dado('Cidade', m.cidade),
        dado('WhatsApp', m.whatsapp, 'É o do botão de aceite. Sem ele, a proposta não é publicada.'),
        dado('Instagram', m.instagram, '', m.instagram && m.instagramUrl ? h('button', { class: 'botao pequeno secundario', 'aria-label': 'Abrir o Instagram', onclick: () => executar(null, () => chamar('abrirLink', { url: m.instagramUrl })) }, 'Abrir') : null),
        dado('Foto', m.foto ? 'Escolhida' : '', 'A proposta sai sem foto.'),
        dado('Texto "Quem sou eu?"', m.quemSou ? plural(m.quemSou, 'parágrafo', 'parágrafos') : '', 'A proposta sai sem essa tela.'),
      ])),
      grupo('Pagamento e contrato', emLinhas([
        dado('Pix', m.pix, 'Sem ele, o app não monta a cobrança.'),
        dado('Dados do contrato', m.contrato ? 'Preenchidos' : '', 'Nome e documento saem em branco no contrato.'),
      ])),
    ],
    dados: async () => [
      grupo('Neste computador', emLinhas([
        ajuste('Pasta de dados', c.dados.pasta, abrir(c.dados.pasta, 'a pasta de dados')),
        ajuste('Base', 'Clientes, propostas e projetos, num arquivo só: base.json.', copiar(c.dados.base, 'Copiar o caminho')),
      ])),
      grupo('Backup', [
        emLinhas([ajuste('Cópias automáticas', 'O app guarda as 10 últimas versões da base, sozinho.', abrir(c.dados.copias, 'as cópias'))]),
        h('p', { class: 'dica', style: { margin: '10px 0 0' } }, 'Para ter uma cópia fora daqui, feche o app e copie a pasta de dados. Não deixe a pasta dentro do Drive, Dropbox, iCloud ou OneDrive: eles podem estragar a base.'),
      ]),
      h('p', { class: 'dica' }, 'Nada sai deste computador sem você mandar.'),
    ],
    contas: async () => [
      grupo('Contas', emLinhas([
        await contaGoogle(),
        ajuste('Cloudflare', 'Onde ficam as páginas do cliente: proposta, briefing e aprovação.', c.publicacao.urlBase ? situacao('pronta', 'Configurada') : situacao('fila', 'Não configurada')),
        ajuste('Biel, o gerador de artes', 'Recebe os posts e devolve a arte pronta. Liga e desliga no arquivo da sua marca.', m.recursos.geradorDeArtes ? situacao('pronta', 'Ligado') : situacao('fila', 'Desligado')),
      ])),
      await entreComputadores(),
      abreEFecha('Detalhes técnicos', emLinhas([
        ajuste('Endereço das páginas', c.publicacao.urlBase || 'não configurado'),
        ajuste('Conta da Cloudflare', c.publicacao.conta),
        ajuste('Onde os links ficam', `KV ${c.publicacao.kv}`),
      ])),
    ],
    app: async () => [
      grupo('Aparência', emLinhas([ajuste('Tema', 'A escolha vale só neste computador.', h('button', { class: 'botao pequeno secundario', onclick: () => document.getElementById('troca-tema').click() }, 'Trocar entre claro e escuro'))])),
      await cartaoAtualizacao(),
      grupo('Sobre', emLinhas([
        ajuste('Versão', null, h('strong', { class: 'fim' }, c.versao)),
        ajuste('Buscar em tudo', null, h('span', { class: 'fim' }, '⌘K ou Ctrl+K')),
        ajuste('Voltar ou fechar uma ficha', null, h('span', { class: 'fim' }, 'Esc')),
        [h('button', { class: 'link-suave', onclick: () => chamar('abrirLink', { url: 'https://www.instagram.com/angelogabrieldesigner/' }) }, 'Desenvolvido por Ângelo Gabriel Designer')],
      ])),
      abreEFecha('Detalhes técnicos', emLinhas([
        ajuste('Código do app', c.dados.raiz),
        ajuste('Prévia neste computador', c.servidorLocal || 'desligada'),
      ])),
    ],
  };

  return h('div', { class: 'tela' },
    cabeca('Ajustes', { marca: 'Como você aparece para o cliente.', dados: 'Onde tudo fica guardado.', contas: 'O que o app usa fora deste computador.', app: 'Aparência, atualização e versão.' }[abaDeAjustes]),
    h('div', { class: 'abas-tela' }, ABAS_DE_AJUSTES.map(([id, rotulo]) =>
      h('button', { 'aria-current': id === abaDeAjustes ? 'true' : null, dados: { foco: `ajustes-${id}` }, onclick: () => { abaDeAjustes = id; return irPara('configuracoes'); } }, rotulo))),
    h('div', { class: 'ajustes' }, await abas[abaDeAjustes]()));
}

/** Só no Windows: no Mac, a versão nova é a que a pessoa monta do código. */
async function cartaoAtualizacao() {
  const at = await chamar('atualizacaoSozinha', {});
  if (!at.mostrar) return null;
  const chave = h('input', { type: 'checkbox', checked: at.ligada });
  chave.addEventListener('change', async () => {
    const r = await executar(null, () => chamar('atualizacaoSozinha', { ligar: chave.checked }), chave.checked ? 'Atualização sozinha ligada.' : 'Atualização sozinha desligada neste computador.');
    if (r) secao.replaceWith((await cartaoAtualizacao()) || h('span'));
  });
  const secao = h('div', { id: 'atualizacao' }, grupo('Atualização', h('label', { class: 'escolha' }, chave, h('div', { class: 'texto' }, h('strong', {}, 'Atualizar sozinho pela internet'), h('span', {}, at.ligada
    ? 'Ligada. O app baixa a versão nova ao abrir e a cada 3 horas. Ela vale na próxima abertura.'
    : 'Desligada. A versão nova vem pelo GitHub, em Releases: feche o app, baixe o zip e troque a pasta do app pela de dentro dele. Os dados ficam no AppData.')))));
  return secao;
}

// ── DOCUMENTOS ───────────────────────────────────────────────────────────────

const PARA_QUE_SERVE = {
  entrega: 'O que foi aprovado, onde estão os arquivos e o que o cliente pode fazer com eles. Fecha o projeto.',
  relatorio: 'O mês em números: peças planejadas, prontas e aprovadas, e o tempo de resposta do cliente.',
  recibo: 'O comprovante de um pagamento já registrado. Sem pagamento, o app avisa.',
  resumo: 'Só para você: venda, custo, margem e o que está atrasado. Não vai para a pasta do cliente.',
};

async function telaDocumentos() {
  const d = await chamar('documentos');
  const comProjeto = d.clientes.filter((c) => c.projetos.length);
  const comDocumento = comProjeto.filter((c) => c.documentos.length);
  const semDocumento = comProjeto.filter((c) => !c.documentos.length);
  const nome = (c) => [c.nome, c.empresa].filter(Boolean).join(' · ');
  const acoes = (c) => h('span', { class: 'botoes' },
    h('button', { class: 'botao pequeno secundario', 'aria-label': `Gerar documento de ${c.nome}`, onclick: () => abrirGeradorDeDocumento(d, c.id) }, 'Gerar'),
    h('button', { class: 'botao pequeno secundario', 'aria-label': `Ver a pasta de ${c.nome} no Drive`, onclick: () => abrirPastaDoCliente(c) }, 'Ver no Drive'));

  const linha = (x) => {
    const abrir = h('button', { class: 'botao pequeno secundario', 'aria-label': `Abrir ${x.titulo}` }, 'Abrir');
    abrir.addEventListener('click', () => executar(abrir, () => (x.drive ? chamar('abrirLink', { url: x.drive }) : chamar('abrirArquivo', { caminho: x.arquivo })), null));
    return [
      h('div', { class: 'estica' }, h('strong', {}, x.titulo), h('small', {}, [x.projeto, diaEMes(x.em), x.drive ? 'no Drive' : 'só neste computador'].join(', '))),
      abrir,
      botaoApagar('este documento', 'documentoApagar', { projetoId: x.projetoId, arquivo: x.arquivo }, recarregar,
        { soIcone: true, pergunta: `Apagar "${x.titulo}" da lista? O arquivo continua na pasta.` })];
  };
  const A_VISTA = 4;
  const documentosDe = (c) => {
    const caixa = h('div', {});
    const desenhar = (quantos) => caixa.replaceChildren(...[
      emLinhas(c.documentos.slice(0, quantos).map(linha)),
      c.documentos.length > quantos ? h('button', { class: 'link-suave', onclick: () => desenhar(c.documentos.length) }, `Mostrar mais ${c.documentos.length - quantos}`) : null,
    ].filter(Boolean));
    desenhar(A_VISTA);
    return grupo(nome(c), caixa, { conta: c.documentos.length, fim: acoes(c) });
  };

  return h('div', { class: 'tela' },
    cabeca('Documentos', 'Feitos com o que já está cadastrado.', [h('button', { class: 'botao chamar', onclick: () => abrirGeradorDeDocumento(d, null) }, icone('mais'), 'Gerar documento')]),
    comProjeto.length ? [
      comDocumento.map(documentosDe),
      semDocumento.length ? grupo(comDocumento.length ? 'Ainda sem documento' : 'Nenhum documento gerado ainda', emLinhas(semDocumento.map((c) => [
        h('div', { class: 'estica' }, h('strong', {}, c.nome), h('small', {}, [c.empresa, plural(c.projetos.length, 'projeto', 'projetos')].filter(Boolean).join(', '))), acoes(c)])), { conta: semDocumento.length }) : null,
      abreEFecha('Para que serve cada documento', emLinhas(Object.entries(d.tipos).map(([id, def]) => ajuste(def.rotulo, PARA_QUE_SERVE[id])))),
    ] : nada('parado', 'Nenhum documento ainda.', 'Recibo, relatório do mês, resumo e documento de entrega saem de um projeto. Abra o primeiro.', h('button', { class: 'botao', onclick: () => irPara('projetos') }, 'Ir para Projetos')));
}

/** Gerar: escolhe cliente, projeto e tipo. Nada é digitado — tudo sai da base. */
async function abrirGeradorDeDocumento(d, clienteId, projetoId = null) {
  const comProjeto = d.clientes.filter((c) => c.projetos.length);
  if (!comProjeto.length) return aviso('Abra um projeto primeiro: o documento sai dele.', 'erro');

  const cliente = h('select', {}, comProjeto.map((c) => h('option', { value: c.id, selected: c.id === clienteId }, [c.nome, c.empresa].filter(Boolean).join(' · '))));
  const projeto = h('select', {});
  const tipo = h('select', {}, Object.entries(d.tipos).map(([id, def]) => h('option', { value: id }, `${def.rotulo}${def.interno ? ' (só para você)' : ''}`)));
  const mes = h('input', { type: 'month', value: hojeISO().slice(0, 7) });
  const campoMes = h('label', { class: 'campo', hidden: true }, 'Mês do relatório', mes);
  const valor = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'R$' });
  const campoValor = h('label', { class: 'campo', hidden: true }, 'Valor recebido, se foi registrado sem valor', valor);
  const explica = h('p', { class: 'dica' }, '');

  const encher = () => {
    const c = comProjeto.find((x) => x.id === cliente.value) || comProjeto[0];
    projeto.replaceChildren(...c.projetos.map((p) => h('option', { value: p.id, selected: p.id === projetoId }, `${p.nome}${p.status === 'concluido' ? ' (concluído)' : ''}`)));
  };
  const ajustar = () => {
    campoMes.hidden = tipo.value !== 'relatorio';
    campoValor.hidden = tipo.value !== 'recibo';
    explica.textContent = PARA_QUE_SERVE[tipo.value] || '';
  };
  cliente.addEventListener('change', encher);
  tipo.addEventListener('change', ajustar);
  encher();
  ajustar();

  const criar = h('button', { class: 'botao chamar' }, icone('documento'), 'Gerar');
  criar.addEventListener('click', () =>
    executar(criar, () => chamar('documentoGerar', { projetoId: projeto.value, tipo: tipo.value, mes: tipo.value === 'relatorio' ? mes.value : undefined, valor: tipo.value === 'recibo' ? valor.value : undefined }),
      (r) => `${r.titulo} pronto${r.drive ? ', e já está na pasta do cliente no Drive' : ''}.`).then((r) => r && (fecharGaveta(), recarregar())));

  abrirGaveta({
    rotulo: 'Documentos',
    titulo: 'Gerar documento',
    subtitulo: 'Tudo sai do que já está cadastrado.',
    miolo: h('div', { class: 'formulario' },
      h('label', { class: 'campo' }, 'Cliente', cliente),
      h('label', { class: 'campo' }, 'Projeto', projeto),
      h('label', { class: 'campo' }, 'Documento', tipo),
      explica,
      campoMes,
      campoValor),
    pe: [criar],
  });
  (projetoId ? tipo : cliente).focus();
}

/** O que está nas pastas do cliente no Drive, pasta por pasta: o app mostra e abre, sem copiar nada. */
const pastasDoDrive = (r) => r.map((g) => grupo(g.nome,
  g.arquivos.length
    ? emLinhas(g.arquivos.map((x) => [
        h('div', { class: 'estica' }, h('strong', {}, x.nome), h('small', {}, x.pasta ? 'pasta' : dataCurta(x.em))),
        x.link ? h('button', { class: 'botao pequeno secundario', 'aria-label': `Abrir ${x.nome}`, onclick: () => chamar('abrirLink', { url: x.link }) }, 'Abrir') : null]))
    : h('p', { class: 'dica' }, g.erro ? 'Pasta ainda não criada.' : 'Vazia.'),
  { fim: g.url ? h('button', { class: 'link-suave', onclick: () => chamar('abrirLink', { url: g.url }) }, 'Abrir a pasta') : null }));

function abrirPastaDoCliente(c) {
  const miolo = h('div', {});
  const buscar = h('button', { class: 'botao secundario' }, icone('refazer'), 'Buscar de novo');
  buscar.addEventListener('click', () => {
    miolo.replaceChildren(h('p', { class: 'dica' }, 'Procurando no Drive…'));
    return executar(buscar, () => chamar('driveArquivos', { clienteId: c.id, marcaId: c.marcaId }), (r) => plural(r.reduce((n, x) => n + x.arquivos.length, 0), 'arquivo', 'arquivos'))
      .then((r) => miolo.replaceChildren(...(r ? pastasDoDrive(r) : [h('p', { class: 'dica' }, 'Não consegui ler o Drive agora. O motivo está no aviso.')])));
  });
  abrirGaveta({
    rotulo: [c.nome, c.empresa].filter(Boolean).join(' · '),
    titulo: 'Na pasta do Drive',
    subtitulo: 'O app só mostra e abre. Os arquivos continuam no Drive.',
    miolo,
    pe: [buscar],
  });
  buscar.click();
}

// ── APRESENTAÇÃO DE IDENTIDADE VISUAL ────────────────────────────────────────

const capaDaApresentacao = (a) => {
  const arte = ((a.artes || {}).logo || [])[0];
  return arte ? h('img', { class: 'mini capa', src: `${enderecoLocal}/${arte.arquivo}`, alt: '', loading: 'lazy' }) : h('span', { class: 'mini capa vazia', 'aria-hidden': 'true' });
};
const situacaoDaApresentacao = (a) => (a.falta.length ? situacao('cliente', plural(a.falta.length, 'slide por fazer', 'slides por fazer')) : situacao('pronta', a.pdf ? 'PDF gerado' : 'Pronta'));

function verApresentacao(a, classe) {
  const b = h('button', { class: classe, 'aria-label': `Ver a apresentação ${a.titulo}` }, icone('olho'), 'Ver');
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    executar(b, () => chamar('apresentacaoVer', { id: a.id }), 'Abrindo a apresentação');
  });
  return b;
}

function salvarPdf(a, classe, depois) {
  const b = h('button', { class: classe, 'aria-label': `Salvar o PDF de ${a.titulo}` }, icone('documento'), 'Salvar PDF');
  b.addEventListener('click', async (e) => {
    e.stopPropagation();
    if (a.falta.length && !await confirmarNaTela(`Ainda falta:\n\n${a.falta.map((x) => `${x.titulo}: ${x.o}`).join('\n')}\n\nGerar assim mesmo?`, { sim: 'Gerar assim mesmo' })) return;
    executar(b, () => chamar('apresentacaoPdf', { id: a.id }), (r) => (r.drive ? 'PDF na pasta do cliente no Drive' : `PDF salvo em ${r.destino}`)).then((r) => r && depois());
  });
  return b;
}

function novaApresentacao(d) {
  if (!d.projetos.length) {
    return abrirGaveta({
      rotulo: 'Apresentações',
      titulo: 'Nova apresentação',
      miolo: h('p', {}, 'Ela nasce de um projeto de identidade visual, e não há nenhum aberto agora.'),
      pe: h('button', { class: 'botao', onclick: () => { fecharGaveta(); return irPara('projetos'); } }, 'Ir para Projetos'),
    });
  }
  const escolha = h('select', {}, d.projetos.map((p) => h('option', { value: p.id }, `${p.nome} · ${p.cliente}`)));
  const criar = h('button', { class: 'botao chamar' }, icone('check'), 'Criar');
  criar.addEventListener('click', () => executar(criar, () => chamar('apresentacaoNova', { projetoId: escolha.value }), 'Apresentação criada').then((id) => {
    if (!id) return;
    fecharGaveta();
    recarregar();
    abrirApresentacao(id);
  }));
  abrirGaveta({
    rotulo: 'Apresentações',
    titulo: 'Nova apresentação',
    subtitulo: 'O briefing respondido já preenche o que o cliente contou.',
    miolo: h('div', { class: 'formulario' }, h('label', { class: 'campo' }, 'De qual projeto', escolha)),
    pe: [criar],
  });
  escolha.focus();
}

async function telaApresentacao() {
  const d = await chamar('apresentacoes');
  const nova = () => novaApresentacao(d);
  const linha = (a) => h('tr', { onclick: () => abrirApresentacao(a.id) },
    h('td', {}, h('div', { class: 'com-mini' }, capaDaApresentacao(a), h('div', {}, nomeLink(a.titulo, null), a.temPosts ? h('small', {}, 'com posts') : null))),
    h('td', {}, situacaoDaApresentacao(a)),
    h('td', { class: 'n' }, `${a.prontos} de ${a.total}`),
    h('td', { class: 'n' }, h('span', { class: 'botoes fim' }, verApresentacao(a, 'botao pequeno secundario'), salvarPdf(a, 'botao pequeno secundario', recarregar))));
  return h('div', { class: 'tela' },
    cabeca('Apresentações', 'A marca nova em até 14 slides, para mostrar ao cliente.', [h('button', { class: 'botao chamar', onclick: nova }, icone('mais'), 'Nova apresentação')]),
    d.lista.length
      ? h('table', { class: 'tabela-nova clicavel' },
          h('thead', {}, h('tr', {}, h('th', {}, 'Apresentação'), h('th', {}, 'Situação'), h('th', { class: 'n' }, 'Slides'), h('th', {}, h('span', { class: 'so-leitor' }, 'Ações')))),
          h('tbody', {}, d.lista.map(linha)))
      : nada('parado', 'Nenhuma apresentação ainda.', 'Ela nasce do briefing respondido de um projeto de identidade visual. Você junta as cores, as letras e as artes.', h('button', { class: 'botao', onclick: nova }, icone('mais'), 'Nova apresentação')));
}

/** Slide → a parte da ficha onde ele se preenche. */
const PARTES_DO_SLIDE = { conceito: 'O conceito', cores: 'Paleta de cores', tipografia: 'Tipografia' };
const SLIDES_COM_ARTE = ['logo', 'construcao', 'versoes', 'usos', 'grafismos', 'aplicacoes', 'posts'];

/** A ficha da apresentação: o que falta em cada slide, e onde completar. */
async function abrirApresentacao(id, { seAberta = false } = {}) {
  const chave = `apresentacao|${id}`;
  const d = await chamar('apresentacoes').catch((e) => aviso(e.message, 'erro'));
  if (seAberta && !fichaAberta(chave)) return;
  const a = d && d.lista.find((x) => x.id === id);
  if (!a) return;
  const devolver = guardarFicha(chave);
  const atualizar = () => {
    if (fichaAberta(chave)) void abrirApresentacao(id, { seAberta: true });
    return recarregar();
  };
  /** O que foi salvo deixa de ser rascunho: a ficha redesenhada mostra o que ficou gravado. */
  const salvar = (rotulo, campos, fn, aviso_) => {
    const b = h('button', { class: 'botao secundario' }, rotulo);
    b.addEventListener('click', () => executar(b, fn, aviso_).then((r) => {
      if (r === undefined) return;
      for (const el of campos()) delete el.dataset.solto;
      atualizar();
    }));
    return b;
  };
  const solto = (nome, el) => { el.dataset.solto = nome; return el; };

  const conceito = solto('conceito', h('textarea', { rows: 6, placeholder: 'A ideia por trás da marca, em um ou dois parágrafos.', value: a.conceito || '' }));

  // De 3 a 6 cores, cada uma com nome e onde se usa. A linha acrescentada continua lá se a ficha se redesenhar.
  const jaAbertas = fichaAberta(chave) ? document.querySelectorAll('#gaveta [data-solto^="cor-nome-"]').length : 0;
  const cores = [];
  const paleta = h('div', { class: 'itens-do-editor' });
  const maisCor = h('button', { class: 'botao secundario pequeno', onclick: () => { novaCor(); cores[cores.length - 1].nome.focus(); } }, icone('mais'), 'Mais uma cor');
  function novaCor(c = {}) {
    const n = cores.length;
    const l = {
      hex: solto(`cor-hex-${n}`, h('input', { type: 'color', value: c.hex || '#888888' })),
      nome: solto(`cor-nome-${n}`, h('input', { type: 'text', value: c.nome || '' })),
      uso: solto(`cor-uso-${n}`, h('input', { type: 'text', value: c.uso || '', placeholder: 'fundo, destaque' })),
    };
    cores.push(l);
    paleta.append(h('div', { class: 'linha-de-cor' }, h('label', { class: 'campo' }, 'Cor', l.hex), h('label', { class: 'campo' }, 'Nome', l.nome), h('label', { class: 'campo' }, 'Onde se usa', l.uso)));
    maisCor.hidden = cores.length >= 6;
  }
  const quantas = Math.max(3, a.paleta.length, jaAbertas);
  for (let i = 0; i < quantas; i += 1) novaCor(a.paleta[i]);

  const letras = {
    display: solto('letra-titulos', h('input', { type: 'text', value: a.tipografia.display || '' })),
    notasDisplay: solto('porque-titulos', h('textarea', { rows: 2, value: a.tipografia.notasDisplay || '' })),
    texto: solto('letra-texto', h('input', { type: 'text', value: a.tipografia.texto || '' })),
    notasTexto: solto('porque-texto', h('textarea', { rows: 2, value: a.tipografia.notasTexto || '' })),
  };

  const mudar = (botao, fn, texto) => {
    botao.addEventListener('click', () => executar(botao, fn, (r) => (r ? texto : null)).then((r) => r && r !== true && atualizar()));
    return botao;
  };
  // "A marca nas redes" só conta quando tem post; sem esta linha não haveria onde subir o primeiro.
  const noAr = new Map(a.slides.map((s) => [s.id, s]));
  const naFicha = d.slides.filter((s) => !a.slidesFora.includes(s.id)).map((s) => noAr.get(s.id) || { ...s, artes: [], falta: [], pronto: false, semPosts: true });
  const linhaDoSlide = (s, i) => {
    const artes = s.id === 'posts' ? a.posts : s.artes;
    const subir = SLIDES_COM_ARTE.includes(s.id)
      ? mudar(h('button', { class: 'botao pequeno secundario', 'aria-label': `Subir arte em ${s.titulo}`, dados: { foco: `subir-${s.id}` } }, artes.length ? 'Mais uma' : 'Subir arte'), () => chamar('apresentacaoArte', { id, slideId: s.id }), 'Arte guardada') : null;
    const tirar = s.opcional
      ? mudar(h('button', { class: 'botao pequeno secundario', 'aria-label': `Tirar ${s.titulo} da apresentação`, dados: { foco: `tirar-${s.id}` } }, 'Tirar'), () => chamar('apresentacaoSlide', { id, slideId: s.id, dentro: false }), `${s.titulo} saiu da apresentação`) : null;
    // O que não é arte se preenche mais embaixo: o botão leva até lá, aberto.
    const escrever = PARTES_DO_SLIDE[s.id] ? h('button', { class: 'botao pequeno secundario', 'aria-label': `Preencher ${s.titulo}`, onclick: () => {
      const parte = [...document.querySelectorAll('#gaveta details')].find((x) => x.dataset.secao === PARTES_DO_SLIDE[s.id]);
      parte.open = true;
      parte.scrollIntoView({ block: 'nearest' });
      parte.querySelector('textarea, input[type="text"]').focus();
    } }, s.pronto ? 'Mudar' : 'Preencher') : null;
    return h('li', { class: 'linha slide' },
      h('span', { class: 'data' }, String(i + 1)),
      h('div', { class: 'estica' }, h('strong', {}, s.titulo), artes.length ? h('small', {}, plural(artes.length, 'arte', 'artes')) : null),
      s.semPosts ? situacao('fila', 'Só entra com arte') : s.pronto ? situacao('pronta', 'Pronto') : situacao(s.opcional ? 'fila' : 'cliente', `${/^[ao]s /.test(s.falta[0]) ? 'Faltam' : 'Falta'} ${s.falta.join(' e ')}`),
      h('span', { class: 'botoes' }, subir, escrever, tirar));
  };
  const fora = d.slides.filter((s) => a.slidesFora.includes(s.id)).map((s) =>
    mudar(h('button', { class: 'botao pequeno secundario', dados: { foco: `voltar-${s.id}` } }, `Voltar ${s.titulo}`), () => chamar('apresentacaoSlide', { id, slideId: s.id, dentro: true }), `${s.titulo} voltou`));

  abrirGaveta({
    chave,
    rotulo: 'Apresentação',
    titulo: a.titulo,
    subtitulo: `${a.prontos} de ${a.total} slides prontos`,
    larga: true,
    miolo: [
      grupo('Slides', [
        h('ul', { class: 'linhas' }, naFicha.map(linhaDoSlide)),
        fora.length ? h('div', { class: 'botoes fora-da-apresentacao' }, h('span', { class: 'sub' }, 'Fora da apresentação:'), fora) : null,
      ], { conta: naFicha.length }),
      h('div', { class: 'partes-da-ficha' },
        abreEFecha('O conceito', h('div', { class: 'formulario' },
          h('label', { class: 'campo' }, 'O texto que o cliente lê antes de ver a marca', conceito),
          h('div', { class: 'botoes' }, salvar('Salvar o conceito', () => [conceito], () => chamar('apresentacaoConceito', { id, texto: conceito.value }), 'Conceito salvo'))),
        false, a.conceito ? null : 'falta'),
        abreEFecha('Paleta de cores', h('div', { class: 'formulario' },
          h('p', { class: 'dica', style: { margin: 0 } }, 'De 3 a 6. A mais viva colore a capa e os títulos. Cor sem nome não entra.'),
          paleta,
          h('div', { class: 'botoes' }, maisCor,
            salvar('Salvar as cores', () => cores.flatMap((l) => [l.hex, l.nome, l.uso]), () => chamar('apresentacaoPaleta', { id, cores: cores.filter((l) => l.nome.value.trim()).map((l) => ({ hex: l.hex.value, nome: l.nome.value, uso: l.uso.value })) }), 'Cores salvas'))),
        false, a.paleta.length ? a.paleta.map((c) => c.nome).join(', ') : 'faltam'),
        abreEFecha('Tipografia', h('div', { class: 'formulario' },
          h('p', { class: 'dica', style: { margin: 0 } }, 'As duas letras são precisas. O porquê é opcional.'),
          h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Letra dos títulos', letras.display), h('label', { class: 'campo' }, 'Letra do texto', letras.texto)),
          h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Por que esta nos títulos', letras.notasDisplay), h('label', { class: 'campo' }, 'Por que esta no texto', letras.notasTexto)),
          h('div', { class: 'botoes' }, salvar('Salvar as letras', () => Object.values(letras), () => chamar('apresentacaoFontes', { id, ...Object.fromEntries(Object.entries(letras).map(([k, el]) => [k, el.value])) }), 'Letras salvas'))),
        false, [a.tipografia.display, a.tipografia.texto].filter(Boolean).join(', ') || 'faltam')),
    ],
    pe: [
      botaoApagar('esta apresentação', 'apresentacaoApagar', { id }, () => (fecharGaveta(), recarregar()), { pequeno: false }),
      salvarPdf(a, 'botao secundario', atualizar),
      verApresentacao(a, 'botao'),
    ],
  });
  devolver();
}

// ── MENSAIS (contratos recorrentes) ──────────────────────────────────────────

const mesPorExtenso = (m) => MESES[Number(m.slice(5, 7)) - 1];
const nomeDoMes = (m) => `${maiuscula(mesPorExtenso(m))} de ${m.slice(0, 4)}`;
const pecasDoMes = (feitas, combinadas) => (combinadas ? `${feitas} de ${combinadas}` : `${feitas}, sem limite`);

/** `[cor, texto, atraso]`. O atraso de outro mês não some porque o deste foi pago. */
function situacaoDoContrato(c, nomes) {
  const mes = c.cicloDoMes;
  const venceuEste = Boolean(mes && mes.estado === 'atrasado');
  const outros = c.atrasados - (venceuEste ? 1 : 0);
  const atraso = outros > 0 ? `${venceuEste ? 'mais ' : ''}${plural(outros, 'mês', 'meses')} em atraso` : '';
  if (c.status !== 'ativo') return ['fila', nomes[c.status], atraso];
  if (!mes) return ['fila', c.ciclosCorridos ? 'Prazo encerrado' : `Começa em ${diaEMes(c.inicio)}`, atraso];
  if (mes.pago) return ['pronta', 'Pago', atraso];
  const dia = Number(mes.vence.slice(8, 10));
  return venceuEste ? ['atrasada', `Venceu dia ${dia}`, atraso] : ['cliente', `Vence dia ${dia}`, atraso];
}

function botaoRecebi(c, mes, depois) {
  const b = h('button', { class: 'botao pequeno secundario', 'aria-label': `Recebi ${mesPorExtenso(mes)} de ${c.cliente}`, dados: { foco: `recebi-${c.id}-${mes}` } }, 'Recebi');
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    executar(b, () => chamar('contratoPago', { id: c.id, mes }), `Mensalidade de ${mesPorExtenso(mes)} recebida`).then((r) => r !== undefined && depois());
  });
  return b;
}

/** As mensais vendidas que ainda não viraram contrato, cada uma com o seu botão. */
function faixaSemContrato(d) {
  const lista = d.propostasMensais;
  if (!lista.length) return null;
  const botao = (p, rotulo) => {
    const b = h('button', { class: 'botao pequeno secundario' }, rotulo);
    b.addEventListener('click', () => executar(b, () => chamar('contratoDaProposta', { numero: p.numero }), 'Contrato criado. Confira o dia do vencimento.').then((id) => id && (recarregar(), abrirContrato(id))));
    return b;
  };
  if (lista.length === 1) {
    return h('div', { class: 'faixa-aviso' }, h('span', {}, h('strong', {}, lista[0].cliente), ` fechou ${semCentavos(real(lista[0].valor))} por mês e ainda não tem contrato.`), botao(lista[0], 'Criar o contrato'));
  }
  return h('div', { class: `faixa-aviso ${lista.length > 2 ? 'varias' : ''}` }, h('span', {}, h('strong', {}, `${lista.length} mensais fechadas`), ' ainda sem contrato. Criar o de:'),
    h('div', { class: 'botoes' }, lista.map((p) => botao(p, `${p.cliente}, ${semCentavos(real(p.valor))}`))));
}

async function telaMensais() {
  const [d, { hoje }] = await Promise.all([chamar('contratos'), chamar('inicio')]);
  const r = d.receita;
  const mes = mesPorExtenso(hoje);
  const linha = (c) => {
    const [cor, texto, atraso] = situacaoDoContrato(c, d.status);
    const devendo = c.cicloDoMes && !c.cicloDoMes.pago && c.cicloDoMes.estado !== 'pausado';
    return h('tr', { onclick: () => abrirContrato(c.id) },
      h('td', {}, nomeLink(c.cliente, null), h('small', {}, c.servico)),
      h('td', {}, situacao(cor, texto), atraso ? h('small', { class: 'perigo-texto' }, atraso) : null),
      h('td', {}, pecasDoMes(c.entreguesNoMes, c.entregasPorCiclo)),
      h('td', { class: 'n' }, h('strong', {}, semCentavos(real(c.valor))), h('small', {}, `todo dia ${c.diaCobranca}`)),
      h('td', { class: 'n' }, h('span', { class: 'botoes fim' }, devendo ? botaoRecebi(c, c.cicloDoMes.mes, recarregar) : null,
        c.status === 'encerrado' ? null : h('button', { class: 'botao pequeno secundario', 'aria-label': `Guardar entrega de ${c.cliente}`, dados: { foco: `entrega-${c.id}` }, onclick: (e) => { e.stopPropagation(); guardarEntrega(c, recarregar); } }, 'Entrega'))));
  };
  const novo = () => novoContrato(d);
  return h('div', { class: 'tela' },
    cabeca('Mensais', r.contratos ? `${plural(r.contratos, 'contrato ativo', 'contratos ativos')} de ${plural(r.clientes, 'cliente', 'clientes')}` : 'Quem paga todo mês, e o que você entregou.', [h('button', { class: 'botao chamar', onclick: novo }, icone('mais'), 'Novo contrato')]),
    faixaSemContrato(d),
    d.lista.length ? [
      numerosEmFila([
        ['Por mês', semCentavos(real(r.ativo))],
        [`Recebido em ${mes}`, semCentavos(real(r.recebidoNoMes))],
        [`Falta em ${mes}`, semCentavos(real(r.faltaNoMes))],
        ['Em atraso', r.atrasados ? `${semCentavos(real(r.emAtraso))}, ${plural(r.atrasados, 'mês', 'meses')}` : 'nada'],
      ]),
      h('table', { class: 'tabela-nova clicavel mensais' },
        h('thead', {}, h('tr', {}, h('th', {}, 'Cliente'), h('th', {}, maiuscula(mes)), h('th', {}, 'Peças'), h('th', { class: 'n' }, 'Valor'), h('th', {}, h('span', { class: 'so-leitor' }, 'Ações')))),
        h('tbody', {}, d.lista.map(linha))),
    ] : nada('parado', 'Nenhum cliente mensal ainda.', 'Quando alguém fecha um pacote por mês, o contrato e as mensalidades ficam aqui.', h('button', { class: 'botao', onclick: novo }, icone('mais'), 'Novo contrato')));
}

/** O cadastro do contrato, na gaveta: cliente, marca, valor, dia e o que foi combinado. */
function novoContrato(d) {
  if (!d.clientes.length) {
    return abrirGaveta({
      rotulo: 'Mensais',
      titulo: 'Novo contrato mensal',
      miolo: h('p', {}, 'Todo contrato é de um cliente, e você ainda não cadastrou nenhum.'),
      pe: h('button', { class: 'botao', onclick: () => novoCliente() }, 'Cadastrar um cliente'),
    });
  }
  const cliente = h('select', {}, d.clientes.map((c) => h('option', { value: c.id }, [c.nome, c.empresa].filter(Boolean).join(' · '))));
  const marca = h('select', {});
  const desenharMarcas = () => {
    const c = d.clientes.find((x) => x.id === cliente.value);
    const ativas = (c ? c.marcas : []).filter((m) => m.ativo !== false);
    marca.replaceChildren(h('option', { value: '' }, 'Sem marca'), ...ativas.map((m) => h('option', { value: m.id }, m.nome)));
  };
  cliente.addEventListener('change', desenharMarcas);
  desenharMarcas();

  const servico = h('input', { type: 'text', placeholder: 'Posts do mês' });
  const valor = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'R$' });
  const entregas = h('input', { type: 'number', min: '1', placeholder: 'sem limite' });
  const dia = h('input', { type: 'number', min: '1', max: '31', value: '5' });
  const inicio = h('input', { type: 'date', value: hojeISO() });
  const meses = h('input', { type: 'number', min: '1', placeholder: 'sem prazo' });

  const criar = h('button', { class: 'botao chamar' }, icone('check'), 'Criar contrato');
  criar.addEventListener('click', () =>
    executar(criar, () => chamar('contratoNovo', {
      clienteId: cliente.value,
      marcaId: marca.value || null,
      servico: servico.value,
      valor: valor.value,
      entregasPorCiclo: entregas.value ? Number(entregas.value) : null,
      diaCobranca: Number(dia.value),
      inicio: inicio.value,
      meses: meses.value ? Number(meses.value) : null,
    }), 'Contrato criado').then((r) => {
      if (!r) return;
      fecharGaveta();
      recarregar();
    }));

  const campo = (rotulo, el) => h('label', { class: 'campo' }, rotulo, el);
  abrirGaveta({
    rotulo: 'Mensais',
    titulo: 'Novo contrato mensal',
    miolo: h('div', { class: 'formulario' },
      h('div', { class: 'linha-campos' }, campo('Cliente', cliente), campo('Marca', marca)),
      campo('Serviço', servico),
      h('div', { class: 'linha-campos' }, campo('Valor por mês', valor), campo('Peças por mês', entregas)),
      h('div', { class: 'linha-campos de-3' }, campo('Vence dia', dia), campo('Começa em', inicio), campo('Meses', meses)),
      h('p', { class: 'dica' }, 'Sem meses combinados, o contrato corre até você encerrar.')),
    pe: criar,
  });
  cliente.focus();
}

function guardarEntrega(c, depois) {
  const deThumb = /thumb/i.test(c.servico);
  const titulo = h('input', { type: 'text', placeholder: deThumb ? 'Nome do vídeo' : 'Carrossel de lançamento' });
  const tipo = h('select', {}, ['post', 'carrossel', 'reels', 'story', 'thumbnail', 'arte', 'outro'].map((x) => h('option', { value: x, selected: deThumb && x === 'thumbnail' }, x)));
  const em = h('input', { type: 'date', value: hojeISO() });
  const guardar = h('button', { class: 'botao chamar' }, icone('check'), 'Guardar entrega');
  guardar.addEventListener('click', () => {
    if (!titulo.value.trim()) {
      titulo.focus();
      return aviso('Escreva o que saiu.', 'erro');
    }
    return executar(guardar, () => chamar('contratoEntrega', { id: c.id, titulo: titulo.value, tipo: tipo.value, em: em.value }), 'Entrega guardada').then((r) => r && (voltarGaveta(), depois()));
  });
  abrirGaveta({
    rotulo: c.cliente,
    titulo: 'O que você entregou?',
    subtitulo: `${maiuscula(c.servico)}. Conta no mês da data.`,
    miolo: h('div', { class: 'formulario' },
      h('label', { class: 'campo' }, 'O que saiu', titulo),
      h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Tipo', tipo), h('label', { class: 'campo' }, 'Quando', em))),
    pe: [guardar],
  });
  titulo.focus();
}

async function abrirContrato(id, { seAberta = false } = {}) {
  const chave = `contrato|${id}`;
  const d = await chamar('contratos').catch((e) => aviso(e.message, 'erro'));
  if (seAberta && !fichaAberta(chave)) return;
  const c = d && d.lista.find((x) => x.id === id);
  if (!c) return;
  const devolver = guardarFicha(chave);
  const atualizar = () => {
    if (fichaAberta(chave)) void abrirContrato(id, { seAberta: true });
    return recarregar();
  };

  const linhaDoMes = (x) => [
    h('div', { class: 'estica' }, h('strong', {}, nomeDoMes(x.mes)), h('small', {}, `vence ${diaEMes(x.vence)}, ${x.entregasPorCiclo ? `${x.entregues} de ${x.entregasPorCiclo} peças` : plural(x.entregues, 'peça', 'peças')}`)),
    x.pago ? situacao('pronta', `Pago em ${diaEMes(x.pagoEm)}`) : x.estado === 'atrasado' ? situacao('atrasada', 'Em atraso') : x.estado === 'aberto' ? situacao('cliente', 'A receber') : situacao('fila', x.estado === 'pausado' ? 'Pausado' : 'Ainda não chegou'),
    // Mês que ainda não chegou não se recebe por aqui, como antes.
    x.pago || x.estado === 'futuro' ? null : botaoRecebi(c, x.mes, atualizar)];
  // No contrato pausado, o mês que não chegou também vem como "pausado".
  const aindaVem = (x) => x.estado === 'futuro' || (x.estado === 'pausado' && Boolean(c.cicloDoMes) && x.mes > c.cicloDoMes.mes);
  const corridos = c.ciclos.filter((x) => !aindaVem(x)).reverse();
  const proximos = c.ciclos.filter(aindaVem);

  const estado = (acao, rotulo, feito, pergunta = null) => {
    const b = h('button', { class: 'botao secundario' }, rotulo);
    b.addEventListener('click', async () => {
      if (pergunta && !await confirmarNaTela(pergunta, { sim: rotulo })) return;
      executar(b, () => chamar('contratoEstado', { id, acao }), feito).then((r) => r && atualizar());
    });
    return b;
  };
  const renovar = h('button', { class: 'botao secundario' }, icone('relogio'), 'Renovar por 6 meses');
  renovar.addEventListener('click', () => executar(renovar, () => chamar('contratoRenovar', { id, meses: 6 }), 'Contrato renovado por 6 meses').then((r) => r && atualizar()));

  const entregas = c.entregas.slice().sort((a, b) => String(b.em).localeCompare(String(a.em)));
  const [cor, texto, atraso] = situacaoDoContrato(c, d.status);
  abrirGaveta({
    chave,
    rotulo: 'Contrato mensal',
    titulo: c.cliente,
    subtitulo: c.servico,
    miolo: [
      h('div', { class: 'situacao-da-ficha' }, situacao(cor, texto), atraso ? h('span', { class: 'perigo-texto' }, atraso) : null,
        h('button', { class: 'link-suave', onclick: () => abrirCliente(c.clienteId) }, 'Ver o cliente')),
      numerosEmFila([['Por mês', semCentavos(real(c.valor))], ['Vence', `dia ${c.diaCobranca}`], ['Vai até', c.terminaEm ? mesCurto(c.terminaEm) : 'sem prazo'], ['Peças no mês', pecasDoMes(c.entreguesNoMes, c.entregasPorCiclo)]]),
      grupo('Os meses', [
        corridos.length ? emLinhas(corridos.map(linhaDoMes)) : h('p', { class: 'dica' }, 'Nenhum mês correu ainda.'),
        proximos.length ? abreEFecha('Próximos meses', emLinhas(proximos.map(linhaDoMes)), false, String(proximos.length)) : null,
      ]),
      grupo('Peças entregues', entregas.length
        ? emLinhas(entregas.map((x) => [h('span', { class: 'data' }, diaEMes(x.em)), h('div', { class: 'estica' }, x.titulo, h('small', {}, x.tipo))]))
        : h('p', { class: 'dica' }, 'Nenhuma peça guardada ainda.'),
      { conta: entregas.length || null, fim: h('button', { class: 'botao pequeno secundario', onclick: () => guardarEntrega(c, recarregar) }, 'Guardar entrega') }),
      grupo('O contrato', h('div', { class: 'botoes' }, renovar,
        c.status === 'ativo' ? estado('pausar', 'Pausar', 'Contrato pausado') : estado('retomar', 'Retomar', 'Contrato de volta'),
        c.status === 'encerrado' ? null : estado('encerrar', 'Encerrar', 'Contrato encerrado', 'Encerrar este contrato? Os meses que já correram continuam no histórico.'))),
      c.historico.length ? abreEFecha('Histórico', emLinhas(c.historico.slice().reverse().map((x) => [h('span', { class: 'data' }, diaEMes(x.em)), h('span', { class: 'estica' }, maiuscula(x.texto))]))) : null,
    ],
    pe: [botaoApagar('este contrato', 'contratoApagar', { id }, () => (fecharGaveta(), recarregar()), { pequeno: false })],
    aoVoltar: () => void abrirContrato(id, { seAberta: true }),
  });
  devolver();
}

// ── PORTFÓLIO ────────────────────────────────────────────────────────────────

function etiquetaRede(l) {
  const nome = l.rede === 'instagram' ? 'Instagram' : 'Behance';
  return h('button', { class: `rede ${l.rede}`, title: l.url, 'aria-label': `Abrir no ${nome}`, onclick: (e) => { e.stopPropagation(); chamar('abrirLink', { url: l.url }); } }, h('i', { 'aria-hidden': 'true' }, l.rede === 'instagram' ? 'IG' : 'Bē'), nome);
}
const enderecoCurto = (url) => url.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, '');
const etiquetaSite = (x) => h('button', { class: 'rede', title: x.url, 'aria-label': `Abrir o site de ${x.nome}`, onclick: (e) => { e.stopPropagation(); chamar('abrirLink', { url: x.url }); } }, h('i', { 'aria-hidden': 'true' }, 'www'), h('span', {}, enderecoCurto(x.url)));
const capaDoTrabalho = (x) => (x.capa ? h('img', { class: 'mini capa', src: x.capa, alt: '', loading: 'lazy' }) : h('span', { class: 'mini capa vazia', 'aria-hidden': 'true' }));

/** Dentro ou fora das propostas novas. As que já foram feitas guardam a sua cópia. */
function chaveNasPropostas(x, depois) {
  const dentro = x.ativo !== false;
  const b = h('button', { class: 'interruptor', role: 'switch', 'aria-checked': String(dentro), 'aria-label': `${x.nome} nas propostas`, dados: { foco: `dentro-${x.id}` } }, h('i', {}));
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    executar(b, () => chamar('portfolioAtivo', { id: x.id, ativo: !dentro }), dentro ? `${x.nome} saiu das próximas propostas` : `${x.nome} volta a entrar nas propostas`).then((r) => r !== undefined && depois());
  });
  return b;
}

async function telaPortfolio() {
  const d = await chamar('portfolio');
  const ativos = d.lista.filter((x) => x.ativo !== false);
  const linha = (x) => {
    const posicao = ativos.indexOf(x) + 1;
    // Na ponta o botão fica, sem ação: se ele sumisse ou desligasse, o teclado perderia o lugar.
    const mover = (delta, nomeIcone, rotulo) => {
      const parado = posicao + delta < 1 || posicao + delta > ativos.length;
      const b = h('button', { class: 'icone', title: rotulo, 'aria-label': `${rotulo}: ${x.nome}`, 'aria-disabled': parado ? 'true' : null, dados: { foco: `mover${delta}-${x.id}` } }, icone(nomeIcone));
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!parado) executar(null, () => chamar('portfolioMover', { id: x.id, posicao: posicao + delta })).then((r) => r && recarregar());
      });
      return b;
    };
    return h('tr', { onclick: () => abrirTrabalho(x.id) },
      h('td', {}, h('div', { class: 'com-mini' }, capaDoTrabalho(x), h('div', {}, nomeLink(x.nome, null), x.tipo === 'site' && !x.capa ? h('small', {}, 'sem print ainda') : null))),
      h('td', {}, x.tipo === 'site' || x.links.length ? h('div', { class: 'redes' }, x.tipo === 'site' ? etiquetaSite(x) : null, x.links.map(etiquetaRede)) : h('span', { class: 'sub' }, 'nenhum')),
      h('td', {}, chaveNasPropostas(x, recarregar)),
      h('td', { class: 'n' }, posicao ? h('span', { class: 'ordem' }, h('b', {}, String(posicao)), mover(-1, 'subir', 'Mais para o começo'), mover(1, 'descer', 'Mais para o fim')) : null));
  };
  const adicionar = () => adicionarAoPortfolio();
  return h('div', { class: 'tela' },
    cabeca('Portfólio', d.lista.length ? (ativos.length ? `${plural(ativos.length, 'trabalho entra', 'trabalhos entram')} nas propostas, nesta ordem.` : 'Nenhum trabalho entra nas propostas agora.') : 'Os trabalhos que aparecem nas suas propostas.', [h('button', { class: 'botao chamar', onclick: adicionar }, icone('mais'), 'Adicionar')]),
    d.sitePendente ? faixaSitePendente() : null,
    d.lista.length
      ? h('table', { class: 'tabela-nova clicavel portfolio' },
          h('thead', {}, h('tr', {}, h('th', {}, 'Trabalho'), h('th', {}, 'Links'), h('th', {}, 'Nas propostas'), h('th', { class: 'n' }, 'Ordem'))),
          h('tbody', {}, d.lista.map(linha)))
      : nada('parado', 'Nenhum trabalho ainda.', 'Traga do Behance, cole um link, ponha um site ou suba uma imagem.', h('button', { class: 'botao', onclick: adicionar }, icone('mais'), 'Adicionar')));
}

function adicionarAoPortfolio() {
  const opcao = (nome, nomeIcone, fazer) => h('button', { class: 'botao secundario', onclick: fazer }, icone(nomeIcone), nome);
  abrirGaveta({
    rotulo: 'Portfólio',
    titulo: 'Adicionar um trabalho',
    miolo: h('div', { class: 'menu-da-ficha' },
      opcao('Trazer do Behance', 'refazer', doBehance),
      opcao('Colar um link do Behance ou Instagram', 'link', () => colarLink()),
      opcao('Pôr um site', 'olho', siteNoPortfolio),
      opcao('Subir uma imagem', 'subir', projetoDeFora)),
  });
}

async function doBehance() {
  const lista = h('div', {}, h('p', { class: 'dica' }, 'Lendo o seu perfil…'));
  abrirGaveta({ rotulo: 'Portfólio', titulo: 'Projetos do Behance', subtitulo: 'Lidos agora, do seu perfil público.', miolo: lista });
  try {
    const itens = await chamar('portfolioBehance');
    lista.replaceChildren(itens.length ? emLinhas(itens.map((x) => [
      h('div', { class: 'estica' }, h('strong', {}, x.nomeProvavel), h('small', {}, x.dono ? `no portfólio como "${x.dono.nome}"` : enderecoCurto(x.url))),
      x.dono ? situacao('pronta', 'No portfólio') : h('button', { class: 'botao pequeno secundario', 'aria-label': `Trazer ${x.nomeProvavel}`, onclick: () => colarLink(x.url) }, 'Trazer')]))
      : h('p', { class: 'dica' }, 'Nenhum projeto público no seu perfil.'));
  } catch (erro) {
    lista.replaceChildren(nada('pensativo', 'Não consegui ler o Behance.', maiuscula(erro.message), h('button', { class: 'botao secundario', onclick: () => colarLink() }, 'Colar um link')));
  }
}

const entrouNoPortfolio = (r) => {
  if (!r) return;
  fecharGaveta();
  return irPara('portfolio');
};

function colarLink(url = '') {
  const endereco = h('input', { type: 'url', value: url, placeholder: 'https://' });
  const ler = h('button', { class: 'botao secundario' }, 'Ler o link');
  const previa = h('div', {});
  const pe = h('div', { class: 'botoes' });

  const mostrar = (lido) => {
    const doInstagram = lido.tipo.startsWith('instagram');
    const nome = h('input', { type: 'text', value: lido.titulo || '' });
    const importar = h('button', { class: 'botao chamar', disabled: !lido.imagem }, icone('check'), 'Pôr no portfólio');
    const escolher = h('button', { class: `botao ${lido.imagem ? 'secundario' : ''}` }, lido.imagem ? 'Usar outra imagem' : 'Escolher a imagem');
    const concluir = (botao, escolherArquivo) => executar(botao, () => chamar('portfolioImportar', { lido, nome: nome.value, escolherArquivo }), (x) => (x ? `${x.nome} entrou no portfólio` : null)).then(entrouNoPortfolio);
    importar.addEventListener('click', () => concluir(importar, false));
    escolher.addEventListener('click', () => concluir(escolher, true));
    previa.replaceChildren(h('div', { class: 'formulario' },
      lido.imagem ? h('img', { class: 'capa-grande', src: lido.imagem, alt: '' }) : h('p', { class: 'dica', style: { margin: 0 } }, 'O link não trouxe a capa. Escolha a imagem no computador.'),
      h('p', { class: 'sub', style: { margin: 0 } }, `${doInstagram ? 'Instagram' : 'Behance'}: ${enderecoCurto(lido.url)}`),
      h('label', { class: 'campo' }, 'Nome no portfólio', nome)));
    pe.replaceChildren(escolher, importar);
  };

  ler.addEventListener('click', () => executar(ler, () => chamar('portfolioLerLink', { url: endereco.value })).then((lido) => lido && mostrar(lido)));
  endereco.addEventListener('keydown', (e) => e.key === 'Enter' && ler.click());

  abrirGaveta({
    rotulo: 'Portfólio',
    titulo: 'Colar um link',
    subtitulo: 'De um projeto do Behance ou de um post do Instagram. O link fica guardado no trabalho.',
    miolo: [h('div', { class: 'linha-acao', style: { margin: '0 0 18px' } }, h('label', { class: 'campo' }, 'Link', endereco), ler), previa],
    pe: [pe],
  });
  if (url) ler.click();
  else endereco.focus();
}

function projetoDeFora() {
  const nome = h('input', { type: 'text', placeholder: 'Identidade visual Lume' });
  const escolher = h('button', { class: 'botao chamar' }, 'Escolher a imagem');
  escolher.addEventListener('click', () => executar(escolher, () => chamar('portfolioNovo', { nome: nome.value }), (x) => (x ? `${x.nome} entrou no portfólio` : null)).then(entrouNoPortfolio));
  abrirGaveta({ rotulo: 'Portfólio', titulo: 'Subir uma imagem', subtitulo: 'Para o trabalho que não está no Behance nem no Instagram.', miolo: h('div', { class: 'formulario' }, h('label', { class: 'campo' }, 'Nome', nome)), pe: [escolher] });
  nome.focus();
}

const tirarPrint = (x) => chamar('portfolioSitePrint', { id: x.id, refazer: true });

function siteNoPortfolio() {
  const nome = h('input', { type: 'text', placeholder: 'Feira Exemplo' });
  const endereco = h('input', { type: 'url', placeholder: 'https://' });
  const salvar = h('button', { class: 'botao chamar' }, icone('check'), 'Pôr no portfólio');
  salvar.addEventListener('click', async () => {
    const r = await executar(salvar, () => chamar('portfolioSite', { nome: nome.value, url: endereco.value }), (x) => (x ? `${x.nome} entrou no portfólio. O print sai em alguns segundos.` : null));
    if (!r) return;
    await entrouNoPortfolio(r);
    chamar('portfolioSitePrint', { id: r.id })
      .then(() => telaAtual === 'portfolio' && recarregar())
      .catch((erro) => aviso(`${r.nome}: ${erro.message}`, 'erro'));
  });
  endereco.addEventListener('keydown', (e) => e.key === 'Enter' && salvar.click());
  abrirGaveta({ rotulo: 'Portfólio', titulo: 'Pôr um site', subtitulo: 'O app tira o print da primeira tela. Na proposta, ele abre o site.', miolo: h('div', { class: 'formulario' }, h('label', { class: 'campo' }, 'Nome', nome), h('label', { class: 'campo' }, 'Endereço', endereco)), pe: [salvar] });
  nome.focus();
}

/** A ficha do trabalho: onde ele está publicado, se entra nas propostas e, no site, o print. */
async function abrirTrabalho(id, { seAberta = false } = {}) {
  const chave = `portfolio|${id}`;
  const d = await chamar('portfolio').catch((e) => aviso(e.message, 'erro'));
  if (seAberta && !fichaAberta(chave)) return;
  const x = d && d.lista.find((y) => y.id === id);
  if (!x) return;
  const devolver = guardarFicha(chave);
  const atualizar = () => {
    if (fichaAberta(chave)) void abrirTrabalho(id, { seAberta: true });
    return recarregar();
  };
  const ehSite = x.tipo === 'site';
  const endereco = h('input', { type: 'url', placeholder: 'https://', dados: { solto: 'link' } });
  const ligar = h('button', { class: 'botao secundario' }, icone('link'), 'Ligar');
  ligar.addEventListener('click', () => executar(ligar, () => chamar('portfolioVincular', { id, url: endereco.value }), 'Link ligado').then((r) => {
    if (!r) return;
    endereco.value = '';
    atualizar();
  }));
  endereco.addEventListener('keydown', (e) => e.key === 'Enter' && ligar.click());
  const abrir = (url, nome) => h('button', { class: 'botao pequeno secundario', 'aria-label': `Abrir ${nome}`, onclick: () => chamar('abrirLink', { url }) }, 'Abrir');
  const links = x.links.map((l) => {
    const nome = l.rede === 'instagram' ? 'Instagram' : 'Behance';
    const desligar = h('button', { class: 'botao pequeno secundario', 'aria-label': `Desligar o link do ${nome}` }, 'Desligar');
    desligar.addEventListener('click', () => executar(desligar, () => chamar('portfolioDesvincular', { id, chave: l.chave }), 'Link desligado').then((r) => r && atualizar()));
    return [h('div', { class: 'estica' }, h('strong', {}, nome), h('small', {}, enderecoCurto(l.url))), abrir(l.url, `no ${nome}`), desligar];
  });
  const print = ehSite ? h('button', { class: 'botao pequeno secundario' }, x.capa ? 'Tirar o print de novo' : 'Tirar o print') : null;
  if (print) print.addEventListener('click', () => executar(print, () => tirarPrint(x), 'Print novo').then((r) => r && atualizar()));

  abrirGaveta({
    chave,
    rotulo: ehSite ? 'Portfólio, site' : 'Portfólio',
    titulo: x.nome,
    miolo: [
      x.capa ? h('img', { class: 'capa-grande', src: x.capa, alt: '' }) : null,
      emLinhas([
        ajuste('Nas propostas', x.ativo === false ? 'Fora das propostas novas.' : 'Entra em toda proposta nova.', chaveNasPropostas(x, atualizar)),
        ehSite ? ajuste('Site', enderecoCurto(x.url), print, abrir(x.url, 'o site')) : null,
      ].filter(Boolean)),
      h('div', { class: 'grupo', style: { 'margin-top': '22px' } }, h('h2', {}, 'Links'),
        links.length ? emLinhas(links) : h('p', { class: 'dica' }, 'Nenhum link. Ligue o projeto do Behance ou o post do Instagram.'),
        h('div', { class: 'linha-acao' }, h('label', { class: 'campo' }, 'Novo link', endereco), ligar)),
    ],
    pe: [botaoApagar('este trabalho', 'portfolioApagar', { id }, () => (fecharGaveta(), recarregar()), { pequeno: false, pergunta: `Apagar "${x.nome}" do portfólio? As propostas já feitas não mudam. Isso não volta.` })],
  });
  devolver();
}

// ── BRIEFING ─────────────────────────────────────────────────────────────────

const TOKEN_DE_LINK = /\bhttps?:\/\/[^\s<>"')\]]+|(?<![\w@./-])www\.[^\s<>"')\]]+|(?<![\w@/.])@[A-Za-z0-9_](?:[A-Za-z0-9._]{0,28}[A-Za-z0-9_])?/gi;
function urlDoToken(token) {
  if (token.startsWith('@')) return `https://www.instagram.com/${token.slice(1)}/`;
  if (/^https:\/\//i.test(token)) return `https://${token.slice('https://'.length)}`;
  if (/^www\./i.test(token)) return `https://${token}`;
  return null; // http:// fica texto
}
function comLinks(texto) {
  const t = texto === null || texto === undefined ? '' : String(texto);
  const saida = [];
  let ultimo = 0;
  for (const m of t.matchAll(TOKEN_DE_LINK)) {
    const token = m[0].replace(/[.,;:!?]+$/, '');
    const url = urlDoToken(token);
    if (!url) continue;
    if (m.index > ultimo) saida.push(t.slice(ultimo, m.index));
    const b = h('button', { class: 'link-texto', title: `Abrir ${url}` }, token);
    b.addEventListener('click', (e) => {
      if (e && e.stopPropagation) e.stopPropagation();
      return executar(b, () => chamar('abrirLink', { url }), null);
    });
    saida.push(b);
    ultimo = m.index + token.length;
  }
  if (ultimo < t.length) saida.push(t.slice(ultimo));
  return saida;
}

/**
 * Texto do cliente entra só por `h()` (textContent). `test/briefing-projeto.test.js` recorta de
 * "SEÇÃO BRIEFINGS DO PROJETO" até "FIM DA SEÇÃO BRIEFINGS DO PROJETO".
 */
// SEÇÃO BRIEFINGS DO PROJETO
function secaoBriefingsDoProjeto(p, roteiros) {
  const lista = Array.isArray(p.briefings) ? p.briefings : [];
  const paraLigar = Array.isArray(p.briefingsParaLigar) ? p.briefingsParaLigar : [];
  const data = (iso) => (iso ? diaEMes(iso) : '');
  const botao = (rotulo, nomeIcone, aoClicar, classe = 'botao pequeno secundario') => {
    const b = h('button', { class: classe }, nomeIcone ? icone(nomeIcone) : null, rotulo);
    b.addEventListener('click', () => aoClicar(b));
    return b;
  };
  const ligar = (id) => (b) => executar(b, () => chamar('briefingLigar', { id, projetoId: p.id }), 'Briefing ligado a este projeto').then((r) => r && recarregar());

  const novo = botao('Novo briefing', 'mais', () => {
    const escolha = h('select', {}, roteiros.map((r) => h('option', { value: r.id, selected: r.id === p.briefingSugerido }, r.nome)));
    const criar = botao('Criar o briefing', 'check', (b) =>
      executar(b, () => chamar('projetoBriefingNovo', { id: p.id, roteiro: escolha.value }), (r) => `Briefing de ${r.servicoNome} criado. Falta pôr no ar e mandar.`).then((r) => r && (fecharGaveta(), recarregar())), 'botao chamar');
    abrirGaveta({
      rotulo: p.nome,
      titulo: 'Novo briefing',
      subtitulo: 'Já nasce ligado a este projeto, com o cliente e a marca dele.',
      miolo: h('div', { class: 'formulario' }, h('label', { class: 'campo' }, 'Perguntas de', escolha), h('p', { class: 'dica' }, 'O sugerido é o do tipo do projeto. As perguntas ficam copiadas neste briefing.')),
      pe: [criar],
    });
  });

  const linha = (b) => {
    const acoes = [];
    if (b.respostas) acoes.push(botao('Ver respostas', null, () => verRespostas(b)));
    if (!b.link && !b.respondidoEm) acoes.push(botao('Pôr no ar', null, (x) => executar(x, () => chamar('briefingPublicar', { id: b.id }), 'Briefing no ar. Agora mande o link.').then((r) => r && recarregar())));
    if (!b.respondidoEm) acoes.push(botao('Mandar no WhatsApp', null, (x) => mandarBriefing(x, b.id).then((r) => r && recarregar())));
    if (b.link) acoes.push(botao('Copiar link', null, (x) => executar(x, () => chamar('copiar', { texto: b.link }), 'Link do briefing copiado')));
    if (b.ambiguo) acoes.push(botao('Ligar a este projeto', null, ligar(b.id)));
    else {
      acoes.push(botao('Desligar do projeto', null, async (x) => {
        if (!await confirmarNaTela(`Tirar o briefing de ${b.servicoNome} deste projeto? Ele continua em Operação, na aba Briefings.`, { sim: 'Desligar do projeto' })) return;
        executar(x, () => chamar('briefingDesligar', { id: b.id }), 'Briefing desligado do projeto').then((r) => r && recarregar());
      }));
    }
    const datas = [`criado ${data(b.criadoEm)}`, b.publicadaEm ? `no ar ${data(b.publicadaEm)}` : '', b.respondidoEm ? `respondido ${data(b.respondidoEm)}` : '', b.ambiguo ? 'veio pela proposta, que tem mais de um projeto' : ''].filter(Boolean).join(', ');
    return h('li', { class: 'linha briefing-do-projeto', id: `briefing-${b.id}` },
      h('div', { class: 'estica' }, h('strong', {}, b.servicoNome), h('small', {}, datas)),
      situacao(...situacaoDoBriefing(b)),
      h('div', { class: 'botoes' }, acoes));
  };

  return h('div', { class: 'briefings-do-projeto' },
    grupo('Briefings', lista.length ? h('ul', { class: 'linhas' }, lista.map(linha)) : h('p', { class: 'dica' }, 'Nenhum briefing neste projeto ainda.'), { conta: lista.length || null, fim: novo }),
    paraLigar.length
      ? grupo('Outros briefings deste cliente', emLinhas(paraLigar.map((x) => [
          h('div', { class: 'estica' }, h('strong', {}, x.servicoNome), h('small', {}, x.projetoId ? 'está em outro projeto' : 'sem projeto')),
          x.estado ? situacao(...situacaoDoBriefing(x)) : null,
          botao('Ligar a este projeto', null, ligar(x.id))])))
      : null);
}
// FIM DA SEÇÃO BRIEFINGS DO PROJETO

/** Abre a conversa com a mensagem e o link; sem WhatsApp no cadastro, copia. */
const mandarBriefing = (botao, id) => executar(botao, async () => {
  const m = await chamar('briefingMandar', { id });
  if (m.whatsapp) await chamar('abrirLink', { url: m.whatsapp });
  else await chamar('copiar', { texto: m.texto });
  return m;
}, (m) => (m.whatsapp ? `WhatsApp de ${m.cliente} aberto, com o link do briefing` : `${m.cliente} não tem WhatsApp cadastrado. A mensagem foi copiada.`));

/** `[cor, texto]`. Respondido em parte não é pronto: diz quantas respostas faltam. */
function situacaoDoBriefing(b) {
  const faltam = (b.faltando || []).length;
  if (b.estado === 'respondido') return ['pronta', 'Respondido'];
  if (b.estado === 'incompleto') return ['cliente', faltam ? `${faltam === 1 ? 'Falta' : 'Faltam'} ${plural(faltam, 'resposta', 'respostas')}` : 'Respondido em parte'];
  return b.estado === 'enviado' ? ['cliente', 'Esperando resposta'] : ['fila', 'Fora do ar'];
}

const publicarBriefing = (botao, dados) => executar(botao, async () => {
  const pub = await chamar('briefingPublicar', dados);
  await chamar('copiar', { texto: pub.url });
  return pub;
}, 'Briefing no ar. O link já foi copiado.');

// LINHA DO BRIEFING
function linhaDoBriefing(b) {
  const pequeno = (rotulo, aoClicar) => {
    const x = h('button', { class: 'botao pequeno secundario', 'aria-label': `${rotulo}: briefing de ${b.cliente.nome}` }, rotulo);
    x.addEventListener('click', (e) => { e.stopPropagation(); return aoClicar(x); });
    return x;
  };
  const passo = b.respostas ? pequeno('Ver respostas', () => verRespostas(b))
    : b.link ? pequeno('Mandar', (x) => mandarBriefing(x, b.id).then((r) => r && recarregar()))
      : pequeno('Pôr no ar', (x) => publicarBriefing(x, { id: b.id }).then((r) => r && recarregar()));
  const projetosDele = (b.projetos || []).map((pj) => h('button', { class: 'nome-link', title: `Abrir o projeto ${pj.nome}`, onclick: (e) => { e.stopPropagation(); return abrirProjeto(pj.id); } }, pj.nome));
  return h('tr', { onclick: () => abrirBriefing(b.id) },
    h('td', {}, nomeLink(b.cliente.nome, null), h('small', {}, [b.cliente.empresa, b.servicoNome].filter(Boolean).join(' · '))),
    h('td', {}, situacao(...situacaoDoBriefing(b))),
    h('td', {}, projetosDele.length ? projetosDele : h('span', { class: 'sub' }, 'sem projeto')),
    h('td', { class: 'n' }, passo));
}
// FIM DA LINHA DO BRIEFING

// FICHA DO BRIEFING
async function abrirBriefing(id, { seAberta = false } = {}) {
  const chave = `briefing|${id}`;
  const d = await chamar('briefings').catch((e) => aviso(e.message, 'erro'));
  if (seAberta && !fichaAberta(chave)) return;
  const b = d && d.lista.find((x) => x.id === id);
  if (!b) return;
  const devolver = guardarFicha(chave);
  const atualizar = () => {
    if (fichaAberta(chave)) void abrirBriefing(id, { seAberta: true });
    return recarregar();
  };
  const botao = (rotulo, nomeIcone, classe, aoClicar) => {
    const x = h('button', { class: `botao ${classe}` }, icone(nomeIcone), rotulo);
    x.addEventListener('click', () => aoClicar(x));
    return x;
  };
  const acoes = [
    b.respostas ? botao('Ver respostas', 'olho', '', () => verRespostas(b)) : null,
    !b.link && !b.respondidoEm ? botao('Pôr no ar', 'subir', '', (x) => publicarBriefing(x, { id }).then((r) => r && atualizar())) : null,
    b.respondidoEm ? null : botao('Mandar no WhatsApp', 'chat', b.link ? '' : 'secundario', (x) => mandarBriefing(x, id).then((r) => r && atualizar())),
    b.link ? botao('Copiar link', 'copiar', 'secundario', (x) => executar(x, () => chamar('copiar', { texto: b.link }), 'Link copiado')) : null,
  ];
  const dado = (nome, ...valor) => [h('span', { class: 'estica' }, nome), h('span', { class: 'fim' }, ...valor)];
  const dia = (iso) => diaEMes(iso);
  abrirGaveta({
    chave,
    rotulo: 'Briefing',
    titulo: b.cliente.nome,
    subtitulo: [b.cliente.empresa, b.servicoNome].filter(Boolean).join(' · '),
    miolo: [
      h('div', { class: 'situacao-da-ficha' }, situacao(...situacaoDoBriefing(b))),
      h('div', { class: 'botoes passo' }, acoes),
      emLinhas([
        dado('Projeto', (b.projetos || []).length ? b.projetos.map((pj) => nomeLink(pj.nome, () => { fecharGaveta(); return abrirProjeto(pj.id); })) : 'nenhum'),
        dado('Proposta', b.propostaNumero ? nomeLink(b.propostaNumero, () => abrirProposta(b.propostaNumero)) : 'nenhuma'),
        b.publicacao && b.publicacao.publicadaEm ? dado('No ar desde', dia(b.publicacao.publicadaEm)) : null,
        b.respondidoEm ? dado('Respondido em', dia(b.respondidoEm)) : null,
      ].filter(Boolean)),
      // O núcleo recusa apagar com o link no ar: o cliente tem esse endereço na mão.
      b.link ? h('p', { class: 'dica', style: { margin: '10px 0 0' } }, 'O link está com o cliente. Por isso este briefing não se apaga.') : null,
    ],
    pe: b.link ? null : botaoApagar('este briefing', 'briefingApagar', { id }, () => (fecharGaveta(), recarregar()),
      { pequeno: false, pergunta: `Apagar o briefing de ${b.cliente.nome}? As respostas que ele já mandou somem junto.` }),
    aoVoltar: () => void abrirBriefing(id, { seAberta: true }),
  });
  devolver();
}
// FIM DA FICHA DO BRIEFING

// RESPOSTAS DO BRIEFING
function blocoRespostas(v) {
  const regua = (e) =>
    h('div', { class: 'regua-tom' },
      h('span', { class: 'polo' }, e.esquerda),
      h('span', { class: 'trilho', title: `${e.valor} de 5` }, [1, 2, 3, 4, 5].map((n) => h('i', { class: n === e.valor ? 'marcado' : '' }))),
      h('span', { class: 'polo' }, e.direita));
  const resposta = (it) => {
    if (it.tipo === 'escolha') return h('div', { class: 'chips' }, it.valor.map((x) => h('span', { class: 'etiqueta' }, x)));
    if (it.tipo === 'escala') return h('div', { class: 'reguas' }, it.valor.map(regua));
    if (it.tipo === 'links') return h('ul', { class: 'linhas-links' }, String(it.valor).split('\n').filter((l) => l.trim()).map((l) => h('li', {}, comLinks(l))));
    return h('p', { class: 'resposta-texto' }, comLinks(it.valor));
  };
  const copiarTudo = h('button', { class: 'botao pequeno secundario' }, icone('copiar'), 'Copiar tudo');
  copiarTudo.addEventListener('click', () => executar(copiarTudo, () => chamar('copiar', { texto: v.texto }), 'Respostas copiadas, em texto limpo'));
  return h('div', { class: 'respostas-briefing' },
    h('div', { class: 'botoes' }, copiarTudo),
    v.secoes.map((s) => h('section', { class: 'secao-respostas' },
      h('h3', {}, s.titulo),
      s.itens.map((it) => h('div', { class: 'resposta' }, h('small', { class: 'pergunta' }, it.titulo), resposta(it))))),
    v.naoRespondeu.length ? h('p', { class: 'dica nao-respondeu' }, `Não respondeu: ${v.naoRespondeu.join(' · ')}`) : null);
}

/** As respostas na gaveta larga — tela Briefings e seção da ficha do projeto. */
function verRespostas(b) {
  const v = b.respostasTela || { secoes: [], naoRespondeu: [], texto: '' };
  abrirGaveta({
    rotulo: 'Respostas do briefing',
    titulo: b.cliente.nome,
    subtitulo: [b.cliente.empresa, b.servicoNome, b.propostaNumero ? `proposta ${b.propostaNumero}` : ''].filter(Boolean).join(' · '),
    larga: true,
    miolo: [blocoRespostas(v)],
  });
}
// FIM DAS RESPOSTAS DO BRIEFING

async function telaBriefing() {
  const d = await chamar('briefings');
  const respondeu = (b) => b.estado === 'respondido' || b.estado === 'incompleto';
  const esperando = d.lista.filter((b) => !respondeu(b));
  const respondidos = d.lista.filter(respondeu);

  const buscar = h('button', { class: 'botao secundario' }, icone('refazer'), 'Buscar respostas');
  buscar.addEventListener('click', () => executar(buscar, () => chamar('briefingSincronizar'), (n) => (n ? `${plural(n, 'briefing respondido', 'briefings respondidos')}` : 'Nenhuma resposta nova')).then((r) => r !== undefined && recarregar()));

  const faixas = d.semBriefing.map((p) => {
    const b = h('button', { class: 'botao pequeno secundario', 'aria-label': `Criar e pôr no ar o briefing de ${p.cliente}` }, 'Criar e pôr no ar');
    b.addEventListener('click', () => publicarBriefing(b, { numero: p.numero }).then((r) => r && recarregar()));
    return [h('div', { class: 'estica' }, h('strong', {}, p.cliente), h('small', {}, `fechou a proposta ${p.numero} e ainda não tem briefing`)), b];
  });
  const tabela = (lista) => h('table', { class: 'tabela-nova clicavel briefings' },
    h('thead', {}, h('tr', {}, h('th', {}, 'Cliente'), h('th', {}, 'Situação'), h('th', {}, 'Projeto'), h('th', {}, h('span', { class: 'so-leitor' }, 'Próximo passo')))),
    h('tbody', {}, lista.map(linhaDoBriefing)));

  return h('div', { class: 'tela' },
    cabeca('Briefings', 'As perguntas que o cliente responde depois de fechar.', d.lista.length ? [buscar] : null),
    faixas.length ? grupo('Fechou e falta o briefing', emLinhas(faixas), { conta: faixas.length }) : null,
    d.lista.length ? [
      grupo('Esperando resposta', esperando.length ? tabela(esperando) : h('p', { class: 'dica' }, 'Nenhum briefing esperando.'), { conta: esperando.length || null }),
      grupo('Respondidos', respondidos.length ? tabela(respondidos) : h('p', { class: 'dica' }, 'Nenhum respondido ainda.'), { conta: respondidos.length || null }),
    ] : faixas.length ? null : nada('parado', 'Nenhum briefing ainda.', 'Ele vai para o cliente quando o pagamento entra. Dentro de um projeto, na aba Briefing, você também cria um.'),
    d.roteiros.length ? grupo('Perguntas por tipo de serviço', emLinhas(d.roteiros.map((r) => [
      h('div', { class: 'estica' }, h('strong', {}, r.nome), h('small', {}, `${plural(r.perguntas, 'pergunta', 'perguntas')}, ${plural(r.obrigatorias, 'obrigatória', 'obrigatórias')}`)),
      h('button', { class: 'botao pequeno secundario', 'aria-label': `Ver as perguntas de ${r.nome}`, onclick: () => verRoteiro(r) }, 'Ver perguntas')]))) : null);
}

async function verRoteiro(r) {
  const roteiro = await chamar('briefingRoteiro', { id: r.id }).catch((e) => aviso(e.message, 'erro'));
  if (!roteiro) return;
  const secoes = [];
  for (const p of roteiro.perguntas) {
    if (!secoes.length || (p.secao && p.secao !== secoes[secoes.length - 1].nome)) secoes.push({ nome: p.secao || 'Perguntas', perguntas: [] });
    secoes[secoes.length - 1].perguntas.push(p);
  }
  abrirGaveta({
    rotulo: 'Perguntas do briefing',
    titulo: r.nome,
    subtitulo: `${plural(r.perguntas, 'pergunta', 'perguntas')}, ${plural(r.obrigatorias, 'obrigatória', 'obrigatórias')}. São as que o cliente vê.`,
    larga: true,
    miolo: secoes.map((s) => grupo(s.nome, emLinhas(s.perguntas.map((p) => [
      h('div', { class: 'estica' }, h('strong', {}, p.titulo), p.dica ? h('small', {}, p.dica) : null, p.opcoes ? h('small', {}, p.opcoes.join(' · ')) : null),
      p.obrigatoria ? h('span', { class: 'fim sub' }, 'obrigatória') : null])))),
  });
}

// ── SERVIÇOS ─────────────────────────────────────────────────────────────────

async function telaServicos() {
  const d = await chamar('servicos');
  const grupos = new Map();
  for (const s of d.lista) {
    const g = s.categoria || 'Sem categoria';
    if (!grupos.has(g)) grupos.set(g, []);
    grupos.get(g).push(s);
  }
  const sobre = (s) => [s.recorrencia === 'mensal' ? 'por mês' : '', s.provisorio ? 'preço provisório' : ''].filter(Boolean).join(', ');
  const emReais = (v) => Number(v).toLocaleString('pt-BR');
  const linha = (s) => {
    const preco = h('input', { type: 'text', inputmode: 'decimal', class: 'preco', value: emReais(s.preco), 'aria-label': `Valor de ${s.nome}, em reais` });
    const dias = h('input', { type: 'number', class: 'dias', min: '1', value: String(s.prazoDias || ''), 'aria-label': `Prazo de ${s.nome}, em dias úteis` });
    const aPartir = h('input', { type: 'checkbox', checked: Boolean(s.aPartirDe), 'aria-label': `${s.nome}, a partir de` });
    const detalhe = h('small', {}, sobre(s));
    // Sem redesenhar a tela: quem já passou para o próximo campo continua escrevendo nele.
    const salvar = (campos, texto) => executar(null, () => chamar('servicoEditar', { id: s.id, campos }), texto).then((novo) => {
      if (novo) Object.assign(s, novo);
      preco.value = emReais(s.preco);
      dias.value = String(s.prazoDias || '');
      aPartir.checked = Boolean(s.aPartirDe);
      detalhe.textContent = sobre(s);
    });
    preco.addEventListener('change', () => salvar({ preco: preco.value }, (n) => `${s.nome}: ${real(n.preco)}`));
    dias.addEventListener('change', () => salvar({ prazoDias: dias.value }, (n) => `${s.nome}: ${plural(n.prazoDias, 'dia útil', 'dias úteis')}`));
    aPartir.addEventListener('change', () => salvar({ aPartirDe: aPartir.checked }, (n) => `${s.nome}: ${n.aPartirDe ? 'a partir de' : 'valor fechado'}`));
    const tirar = h('button', { class: 'icone apagar', title: `Tirar ${s.nome} da tabela`, 'aria-label': `Tirar ${s.nome} da tabela` }, icone('lixo'));
    tirar.addEventListener('click', async () => {
      if (!await confirmarNaTela(`Tirar "${s.nome}" da tabela? As propostas já feitas não mudam.`, { sim: 'Tirar', perigo: true })) return;
      executar(tirar, () => chamar('servicoRemover', { id: s.id }), `${s.nome} saiu da tabela`).then((r) => r && recarregar());
    });
    return h('tr', {},
      h('td', {}, h('strong', {}, s.nome), detalhe),
      h('td', {}, h('label', { class: 'em-reais' }, 'R$', preco)),
      h('td', {}, h('label', { class: 'marcar' }, aPartir)),
      h('td', {}, dias),
      h('td', { class: 'n' }, tirar));
  };
  const novo = () => novoServico(d.categorias);

  return h('div', { class: 'tela' },
    cabeca('Serviços', 'O que você vende. A proposta puxa daqui.', [h('button', { class: 'botao chamar', onclick: novo }, icone('mais'), 'Novo serviço')]),
    d.lista.length ? [
      h('p', { class: 'dica' }, 'Salva ao sair do campo. Mudar aqui não altera proposta já criada.'),
      h('table', { class: 'tabela-nova servicos' },
        h('thead', {}, h('tr', {}, h('th', {}, 'Serviço'), h('th', {}, 'Valor sugerido'), h('th', {}, 'A partir de'), h('th', {}, 'Dias úteis'), h('th', {}, h('span', { class: 'so-leitor' }, 'Tirar')))),
        [...grupos].map(([g, itens]) => h('tbody', {}, h('tr', { class: 'categoria' }, h('th', { colspan: '5', scope: 'colgroup' }, g)), itens.map(linha)))),
    ] : nada('parado', 'Nenhum serviço ainda.', 'Cadastre o que você faz e quanto cobra.', h('button', { class: 'botao', onclick: novo }, icone('mais'), 'Novo serviço')));
}

function novoServico(categorias) {
  const c = {
    nome: h('input', { type: 'text' }),
    categoria: h('input', { type: 'text', list: 'lista-categorias' }),
    preco: h('input', { type: 'text', inputmode: 'decimal', placeholder: 'R$' }),
    prazoDias: h('input', { type: 'number', min: '1' }),
    resumo: h('input', { type: 'text' }),
    inclui: h('textarea', { rows: 4 }),
  };
  const mensal = h('input', { type: 'checkbox' });
  const aPartirDe = h('input', { type: 'checkbox' });
  const salvar = h('button', { class: 'botao chamar' }, icone('check'), 'Cadastrar');
  salvar.addEventListener('click', async () => {
    const campos = { nome: c.nome.value, categoria: c.categoria.value, preco: c.preco.value, prazoDias: c.prazoDias.value, resumo: c.resumo.value, inclui: c.inclui.value.split('\n'), mensal: mensal.checked, aPartirDe: aPartirDe.checked };
    const s = await executar(salvar, () => chamar('servicoNovo', campos), (x) => `${x.nome} entrou na tabela`);
    if (!s) return;
    fecharGaveta();
    irPara('servicos');
  });
  const campo = (rotulo, el) => h('label', { class: 'campo' }, rotulo, el);
  const marcar = (el, nome, sub) => h('label', { class: 'escolha' }, el, h('div', { class: 'texto' }, h('strong', {}, nome), h('span', {}, sub)));
  abrirGaveta({
    rotulo: 'Serviços',
    titulo: 'Novo serviço',
    miolo: h('div', { class: 'formulario' },
      h('datalist', { id: 'lista-categorias' }, categorias.map((x) => h('option', { value: x }))),
      h('div', { class: 'linha-campos' }, campo('Nome', c.nome), campo('Categoria', c.categoria)),
      h('div', { class: 'linha-campos' }, campo('Valor sugerido', c.preco), campo('Prazo (dias úteis)', c.prazoDias)),
      h('div', { class: 'opcoes-marcar' }, marcar(mensal, 'Por mês', 'O cliente paga todo mês.'), marcar(aPartirDe, 'A partir de', 'O valor final depende do pedido.')),
      campo('Uma frase sobre o serviço', c.resumo),
      campo('O que inclui, um item por linha', c.inclui)),
    pe: [salvar],
  });
  c.nome.focus();
}

// ── início ───────────────────────────────────────────────────────────────────

const TELAS = { inicio: telaInicio, configuracoes: telaConfiguracoes, operacao: telaOperacao, documentos: telaDocumentos, apresentacoes: telaApresentacao, propostas: telaPropostas, clientes: telaClientes, projetos: telaProjetos, calendario: telaCalendario, mensais: telaMensais, portfolio: telaPortfolio, briefing: telaBriefing, servicos: telaServicos };

for (const b of document.querySelectorAll('.lateral button[data-tela]')) b.addEventListener('click', () => irPara(b.dataset.tela, null, { doMenu: true }));
for (const b of document.querySelectorAll('[data-link]')) b.addEventListener('click', () => chamar('abrirLink', { url: b.dataset.link }));

/**
 * Arquivo solto na janela não pode abrir no lugar do app. Só
 * arrasto de ARQUIVO: o arrasto interno de cartão (text/plain) continua como era.
 */
for (const tipo of ['dragover', 'drop']) {
  document.addEventListener(tipo, (e) => {
    if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) e.preventDefault();
  });
}

document.getElementById('abrir-busca').addEventListener('click', () => void abrirBusca());

const botaoSincronizar = document.getElementById('sincronizar');
botaoSincronizar.addEventListener('click', async () => {
  if (botaoSincronizar.classList.contains('girando')) return;
  botaoSincronizar.classList.add('girando');
  botaoSincronizar.querySelector('span').textContent = 'Sincronizando…';
  try {
    const n = await chamar('sincronizar');
    aviso(`${n} ${n === 1 ? 'proposta sincronizada' : 'propostas sincronizadas'}`);
    recarregar();
  } catch (erro) {
    aviso(erro.message, 'erro');
  } finally {
    botaoSincronizar.classList.remove('girando');
    botaoSincronizar.querySelector('span').textContent = 'Sincronizar';
  }
});

if (window.design.aoAvisar) window.design.aoAvisar(({ texto, tipo, projetoId, briefingId }) => (projetoId ? avisoComAcao(texto, 'Abrir o projeto', () => abrirProjeto(projetoId, briefingId), 'abrir') : aviso(texto, tipo)));
if (window.design.aoAbrirProjeto) window.design.aoAbrirProjeto(({ projetoId, briefingId }) => abrirProjeto(projetoId, briefingId));
if (window.design.aoPedirRecarga) window.design.aoPedirRecarga(() => recarregar());

(async () => {
  document.body.classList.toggle('no-mac', /Mac/.test(navigator.platform));
  enderecoLocal = await chamar('endereco');
  MARCA_DO_APP = (await chamar('configuracoes')).marca;
  irPara('inicio');
  /**
   * A escolha fica no navegador do app — é preferência de máquina, não dado de negócio, e por
   * isso não vai para a base junto dos clientes.
   */
  const botaoTema = document.getElementById('troca-tema');
  const aplicarTema = (escuro) => {
    document.body.classList.toggle('escuro', escuro);
    if (botaoTema) botaoTema.querySelector('span').textContent = escuro ? 'Tema claro' : 'Tema escuro';
  };
  let temaEscuro = true;
  try {
    temaEscuro = localStorage.getItem('tema') !== 'claro';
  } catch {
    /* navegador sem armazenamento: segue no escuro */
  }
  aplicarTema(temaEscuro);
  if (botaoTema) {
    botaoTema.addEventListener('click', () => {
      temaEscuro = !temaEscuro;
      aplicarTema(temaEscuro);
      try {
        localStorage.setItem('tema', temaEscuro ? 'escuro' : 'claro');
      } catch {
        /* sem armazenamento: vale só nesta sessão */
      }
    });
  }
})();
