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
  grade: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  fechar: 'M6 6l12 12M18 6 6 18',
  voltar: 'M15 18l-6-6 6-6',
  check: 'M4 12.5l5 5L20 6.5',
  subir: 'M12 19V5M5 12l7-7 7 7',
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

const nomeLink = (texto, aoClicar) => h('button', { class: 'nome-link', onclick: aoClicar }, texto);

const numerosEmFila = (pares) => h('div', { class: 'numeros' }, pares.map(([rotulo, valor]) => h('div', {}, h('span', {}, rotulo), h('strong', {}, valor))));

const abreEFecha = (titulo, conteudo, aberto = false) =>
  h('details', { class: 'mais', open: aberto }, h('summary', {}, icone('direita'), titulo), h('div', {}, conteudo));

/** `opcoes`: `[valor, rótulo, quantos]`. O escolhido fica marcado também para o leitor de tela. */
const filtrosComConta = (opcoes, atual, aoEscolher) =>
  h('div', { class: 'filtros-conta' }, opcoes.map(([valor, rotulo, quantos]) =>
    h('button', { 'aria-pressed': String(valor === atual), onclick: () => aoEscolher(valor) }, rotulo, h('b', {}, String(quantos)))));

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
  if (!r.ok) throw new Error(r.erro);
  return r.dados;
}

function aviso(texto, tipo = 'ok') {
  const el = h('div', { class: `aviso ${tipo === 'erro' ? 'erro' : ''}` }, texto);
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
    : h('button', { class: `botao ${pequeno ? 'pequeno ' : ''}perigo` }, icone('lixo'), rotulo);
  botao.addEventListener('click', async (e) => {
    e.stopPropagation();
    if (!await confirmarNaTela(pergunta || `Apagar ${rotulo.toLowerCase()}? Isso não volta.`)) return;
    botao.classList.add('carregando');
    try {
      await chamar(canal, dados);
    } catch (erro) {
      if (!/mesmo assim/i.test(erro.message) || !await confirmarNaTela(`${erro.message}\n\nApagar mesmo assim?`)) {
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
  if (!((d.length === 12 || d.length === 13) && d.startsWith('55'))) throw new Error(`WhatsApp incompleto: "${texto}" — escreva +55, o DDD e o número`);
  return `+55 ${d.slice(2, 4)} ${d.slice(4, -4)}-${d.slice(-4)}`;
}

function botoesFollowup(f, ler = () => f.texto, tamanho = 'pequeno') {
  const copiar = h('button', { class: `botao ${tamanho} ${f.numero ? 'secundario' : ''}`, title: 'Copia a mensagem para colar no WhatsApp' }, icone('copiar'), 'Copiar mensagem');
  copiar.addEventListener('click', (e) => {
    e.stopPropagation();
    executar(copiar, () => chamar('copiar', { texto: ler() }), 'Mensagem copiada — é só colar na conversa');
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

function botaoPix(ids) {
  const b = h('button', { class: 'botao pequeno secundario', title: 'Mandar o Pix com o valor pelo WhatsApp' }, icone('dinheiro'), 'Pix');
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    void cobrarPix(ids);
  });
  return b;
}

async function cobrarPix(ids) {
  const s = await executar(null, () => chamar('pixSugestao', ids));
  if (!s) return;
  const valor = h('input', { type: 'text', inputmode: 'decimal', placeholder: '0,00', value: s.valor ? String(s.valor).replace('.', ',') : '' });
  const referente = h('input', { type: 'text', placeholder: 'ex.: sinal de 50%' });
  const texto = h('pre', { style: { 'white-space': 'pre-wrap', font: 'inherit', margin: '0' } });
  const codigo = h('code', { style: { 'word-break': 'break-all' } });
  const dados = () => ({ ...ids, valor: valor.value, referente: referente.value });
  let atual = null;
  const previa = async () => {
    try {
      atual = await chamar('pixPrevia', dados());
      texto.textContent = atual.texto;
      codigo.textContent = atual.codigo;
    } catch {
      atual = null;
      texto.textContent = 'digite o valor';
      codigo.textContent = '';
    }
  };
  valor.addEventListener('input', previa);
  referente.addEventListener('input', previa);

  // Com WhatsApp: as duas mensagens em sequência — o código só destrava depois da conversa.
  // Sem WhatsApp: copiar e mandar por onde der, nunca um link quebrado.
  let botoes;
  if (s.temContato) {
    const msg = h('button', { class: 'botao chamar' }, icone('chat'), '1. Enviar mensagem');
    const cod = h('button', { class: 'botao secundario', disabled: true }, icone('chat'), '2. Enviar o código copia e cola');
    msg.addEventListener('click', () =>
      executar(msg, () => chamar('pixEnviar', { ...dados(), parte: 'mensagem' })).then((r) => {
        if (!r) return;
        msg.textContent = '✓ mensagem aberta';
        cod.disabled = false;
      }));
    cod.addEventListener('click', () =>
      executar(cod, () => chamar('pixEnviar', { ...dados(), parte: 'codigo' })).then((r) => {
        if (r) cod.textContent = '✓ código aberto';
      }));
    botoes = [msg, cod];
  } else {
    const copiarMsg = h('button', { class: 'botao' }, icone('copiar'), 'Copiar mensagem');
    const copiarCod = h('button', { class: 'botao secundario' }, icone('copiar'), 'Copiar código');
    copiarMsg.addEventListener('click', () => atual && executar(copiarMsg, () => chamar('copiar', { texto: atual.texto }), 'Mensagem copiada'));
    copiarCod.addEventListener('click', () => atual && executar(copiarCod, () => chamar('copiar', { texto: atual.codigo }), 'Código copiado'));
    botoes = [copiarMsg, copiarCod];
  }

  abrirGaveta({
    rotulo: 'Pix',
    titulo: 'Cobrar no Pix',
    subtitulo: [s.nome || 'cliente sem nome', s.pedido, s.temContato ? '' : 'sem WhatsApp cadastrado — copie e mande por onde der'].filter(Boolean).join(' · '),
    miolo: [
      h('section', { class: 'secao-gaveta', style: { '--i': 0 } }, h('h3', {}, 'Valor'),
        h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Valor (R$)', valor), h('label', { class: 'campo' }, 'Referente a (opcional)', referente))),
      h('section', { class: 'secao-gaveta', style: { '--i': 1 } }, h('h3', {}, 'Mensagem'), h('div', { class: 'caixa' }, texto)),
      h('section', { class: 'secao-gaveta', style: { '--i': 2 } }, h('h3', {}, 'Pix copia e cola'), h('div', { class: 'caixa' }, codigo)),
    ],
    pe: [...botoes, h('button', { class: 'botao secundario', onclick: fecharGaveta }, 'Fechar')],
  });
  void previa();
  valor.focus();
}

const real = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const hojeISO = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Bahia' });
const dataCurta = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : '');
const mesCurto = (m) => `${MESES[Number(m.slice(5, 7)) - 1].slice(0, 3)}/${m.slice(2, 4)}`;
/** Prazo como se fala: "há 3 dias", "hoje", "amanhã", "21 ago". */
function prazoFalado(d, hoje) {
  if (!d) return 'sem prazo';
  const n = Math.round((Date.parse(`${d}T12:00Z`) - Date.parse(`${hoje}T12:00Z`)) / 86400000);
  if (n < 0) return `há ${-n} ${n === -1 ? 'dia' : 'dias'}`;
  return n === 0 ? 'hoje' : n === 1 ? 'amanhã' : diaEMes(d);
}
const diaEMes = (d) => `${Number(d.slice(8, 10))} ${MESES[Number(d.slice(5, 7)) - 1].slice(0, 3)}`;
const dataLonga = (d) => `${Number(d.slice(8, 10))} de ${MESES[Number(d.slice(5, 7)) - 1]} de ${d.slice(0, 4)}`;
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
function contar(el, alvo, formato) {
  el.textContent = formato(alvo);
  return el;
}

let enderecoLocal = null;

// ── gaveta ───────────────────────────────────────────────────────────────────

let aoFecharGaveta = null;
/** A ficha de cima pode ter mudado o que a de baixo mostra: `aoVoltar` deixa a de baixo se atualizar. */
let aoVoltarGaveta = null;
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
  aoVoltarGaveta = antes.aoVoltar;
  if (aoVoltarGaveta) aoVoltarGaveta();
}

/**
 * Uma pergunta curta, na gaveta.
 */
function perguntar({ titulo, rotulo, valor = '', dica = '', multilinha = false, confirmar = 'Confirmar', permitirVazio = false, escolha = null, chave = null }) {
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
      fecharGaveta();
      resolve(texto);
    };
    const desistir = () => {
      respondido = true;
      resolve(null);
    };

    const ok = h('button', { class: 'botao chamar' }, icone('check'), confirmar);
    ok.addEventListener('click', () => {
      const texto = campo.value.trim();
      if (!texto && !permitirVazio) return campo.focus();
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
      rotulo: 'Só isso',
      titulo,
      miolo: [
        h('section', { class: 'secao-gaveta', style: { '--i': 0 } },
          h('div', { class: 'caixa' },
            h('label', { class: 'campo' }, rotulo, campo),
            caixas ? h('div', { class: 'campo', style: { 'margin-top': '12px' } }, escolha.rotulo, h('div', { class: 'opcoes-marcar' }, caixas)) : null,
            rascunho ? avisoDeRascunho(rascunho) : null)),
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
function confirmarNaTela(texto, { sim = 'Confirmar', nao = 'Cancelar' } = {}) {
  return new Promise((resolve) => {
    const antes = document.activeElement;
    const ok = h('button', { class: 'botao chamar' }, icone('check'), sim);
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
function ligarRascunho(chave, campos, { volateis = [] } = {}) {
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
  const original = ler();

  const salvo = guardaLocal.ler(chave);
  const DIAS = 7 * 24 * 60 * 60 * 1000;
  let recuperado = false;
  if (salvo && salvo.em && Date.now() - salvo.em > DIAS) {
    // Rascunho de semana passada não é rascunho: é lembrança de outra conversa.
    guardaLocal.apagar(chave);
  } else if (salvo && igual(salvo.original, original) && !igual(salvo.dados, original)) {
    aplicar(salvo.dados);
    recuperado = true;
  } else if (salvo) {
    guardaLocal.apagar(chave);
  }

  let espera = null;
  let encerrado = false;
  const guardar = () => {
    if (encerrado) return;
    clearTimeout(espera);
    espera = setTimeout(() => {
      if (encerrado) return;
      const dados = ler();
      if (igual(dados, original)) guardaLocal.apagar(chave);
      else guardaLocal.gravar(chave, { em: Date.now(), original, dados });
    }, 300);
  };
  for (const n of nomes) {
    const el = partes(n).el;
    el.addEventListener('input', guardar);
    el.addEventListener('change', guardar);
  }

  return {
    recuperado,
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
 * pilha volta até ela, com o conteúdo novo.
 */
function abrirGaveta({ rotulo, titulo, subtitulo, miolo, pe, larga = false, aoFechar = null, aoVoltar = null }) {
  const g = document.getElementById('gaveta');
  const ficha = `${rotulo || ''}|${titulo}`;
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
  return g;
}

document.getElementById('fundo-gaveta').addEventListener('click', fecharGaveta);
new ResizeObserver(([x]) => document.body.style.setProperty('--avisos', `${Math.ceil(x.contentRect.height)}px`)).observe(document.getElementById('avisos'));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !document.getElementById('gaveta').hidden) voltarGaveta();
});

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

const nomeDoBotao = (b) => (b.textContent || '').replace(/\s+/g, ' ').trim() || b.getAttribute('title') || b.getAttribute('aria-label') || '';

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
    topo.querySelector('h1').textContent = 'Operação';
    topo.after(h('div', { class: 'abas-tela' }, OPERACAO.map(([t, rotulo]) => h('button', { 'aria-current': t === nome ? 'page' : null, onclick: () => irPara(t) }, rotulo))));
  }
  return tela;
}

async function irPara(nome, extra, { ficarOnde = false } = {}) {
  telaAtual = nome;
  marcarNoMenu(nome);
  const rolagem = ficarOnde ? conteudo.scrollTop : 0;
  if (!ficarOnde) conteudo.replaceChildren(h('div', { class: 'carregando-tela' }));
  try {
    const tela = await montarTela(nome, extra);
    if (telaAtual !== nome) return;
    conteudo.replaceChildren(tela);
    conteudo.scrollTop = rolagem;
  } catch (erro) {
    conteudo.replaceChildren(h('div', { class: 'tela' }, cabeca('Não consegui abrir esta tela'), nada('pensativo', 'Alguma coisa deu errado', erro.message)));
  }
  void contarNoMenu();
}

/** A mesma tela com os dados novos, sem piscar nem voltar para o alto. */
const recarregar = () => irPara(telaAtual, undefined, { ficarOnde: true });

function cabeca(titulo, subtitulo, acoes) {
  return h('header', { class: 'cabeca' }, h('div', { class: 'titulo' }, h('h1', {}, titulo), subtitulo && h('p', {}, subtitulo)), acoes && h('div', { class: 'acoes-cabeca' }, acoes));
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
    executar(feito, () => chamar('toqueFeito', { id: toqueId }), 'Toque baixado').then((r) => r !== undefined && depois());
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

/** Uma tarefa em linha: concluir, abrir, situação e prazo. */
function linhaDaTarefa(t, { hoje, rotulos }) {
  const abrir_ = () => abrirDemanda(t.projetoId, t.id);
  const concluir = h('button', { class: 'concluir', title: 'Concluir', 'aria-label': `Concluir ${t.titulo}` }, h('i', {}, icone('check')));
  concluir.addEventListener('click', () => executar(concluir, () => chamar('projetoMover', { id: t.projetoId, demandaId: t.id, etapa: 'pronto' })).then((r) => {
    if (!r) return;
    avisoComAcao(`Concluída: ${t.titulo}`, 'Abrir a tarefa', abrir_, 'abrir');
    recarregar();
  }));
  return h('li', { class: 'linha tarefa' },
    concluir,
    h('div', {}, nomeLink(t.titulo, abrir_),
      h('small', {}, [t.cliente, t.projeto, t.designerId ? t.quemFaz : '', t.prioridade !== 'normal' ? `prioridade ${t.prioridade}` : ''].filter(Boolean).join(' · '))),
    situacaoDaTarefa(t, rotulos),
    h('span', { class: `prazo ${t.atrasada ? 'perigo-texto' : ''}` }, prazoFalado(t.prazo, hoje)),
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
    h('p', { class: 'sub', style: { margin: 0 } }, `${maiuscula(x.texto)}${/[.?!]$/.test(x.texto) ? '' : '.'}`),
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
          h('div', { class: 'estica' }, h('strong', {}, tituloDaConversa(x)), h('small', {}, maiuscula(x.texto))),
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
let grupoPropostas = 'aberta';

function etiquetaPrazo(p) {
  if (p.estado === 'aprovada') return h('span', { class: 'etiqueta verde' }, icone('check'), 'aprovada');
  if (p.estado === 'recusada') return h('span', { class: 'etiqueta perigo' }, 'recusada');
  const classe = p.diasRestantes < 0 ? 'perigo' : p.diasRestantes <= 1 ? 'alerta' : '';
  return h('span', { class: `etiqueta ${classe}` }, p.prazoTexto);
}

async function telaPropostas() {
  const todas = await chamar('propostas');
  const doGrupo = todas.filter((p) => p.estado === grupoPropostas);
  const abas = filtrosComConta(GRUPOS.map(([estado, nome]) => [estado, nome, todas.filter((p) => p.estado === estado).length]), grupoPropostas, (estado) => { grupoPropostas = estado; recarregar(); });

  const linhas = doGrupo.length
    ? doGrupo.map((p, i) =>
        h('article', { class: 'linha-proposta', style: { '--i': i }, onclick: () => abrirProposta(p.numero) },
          h('div', { class: 'numero' }, p.numero),
          h('div', { class: 'quem' }, h('strong', {}, p.cliente.nome), h('span', {}, [p.cliente.empresa, p.tipo === 'personalizada' ? 'personalizada' : ''].filter(Boolean).join(' · ') || `enviada em ${dataCurta(p.enviadaEm)}`)),
          h('div', { class: 'opcoes-mini' }, p.opcoes.map((o) => h('span', { class: 'etiqueta azul' }, `${o.nome} · ${valorDaOpcao(o)}`))),
          h('div', { class: 'estado-mini' },
            h('div', { class: 'linha-de-etiquetas' }, p.noAr ? h('span', { class: 'etiqueta verde no-ar' }, 'no ar') : null, etiquetaPrazo(p)),
            h('div', { class: 'linha-de-etiquetas' },
              p.visitas ? h('span', { class: 'etiqueta' }, icone('olho'), `${p.visitas.total}`) : null,
              p.aceites.length && (p.estado === 'aberta' || p.estado === 'vencida') ? h('span', { class: 'etiqueta verde' }, icone('dinheiro'), 'aceite recebido') : null))))
    : h('div', { class: 'vazio' }, h('strong', {}, 'Nenhuma proposta aqui'), grupoPropostas === 'aberta' ? 'Gere uma nova e publique para receber o link.' : '');

  return h('div', { class: 'tela' },
    cabeca('Propostas', `${todas.length} ${todas.length === 1 ? 'proposta gerada' : 'propostas geradas'}`, [
      h('button', { class: 'botao secundario', onclick: () => registrarVenda() }, icone('dinheiro'), 'Fechou por fora'),
      h('button', { class: 'botao chamar', onclick: () => novaProposta() }, icone('mais'), 'Nova proposta'),
    ]),
    abas,
    linhas);
}

async function abrirProposta(numero) {
  const todas = await chamar('propostas').catch((e) => aviso(e.message, 'erro'));
  const p = todas && todas.find((x) => x.numero === numero);
  if (!p) return;
  const atualizar = async () => {
    await abrirProposta(numero);
    if (telaAtual === 'propostas' || telaAtual === 'inicio') {
      const tela = await montarTela(telaAtual).catch(() => null);
      if (tela) conteudo.replaceChildren(tela);
    }
  };

  const secoes = [];
  let i = 0;
  const secao = (titulo, ...filhos) => secoes.push(h('section', { class: 'secao-gaveta', style: { '--i': i++ } }, h('h3', {}, titulo), filhos));

  // Link / publicar
  if (p.noAr) {
    secao('Link do cliente',
      h('div', { class: 'link-caixa' },
        h('code', {}, p.link),
        h('button', { class: 'icone', title: 'Copiar', onclick: () => executar(null, () => chamar('copiar', { texto: p.link }), 'Link copiado') }, icone('copiar')),
        h('button', { class: 'icone', title: 'Abrir', onclick: () => chamar('abrirLink', { url: p.link }) }, icone('abrir'))),
      h('p', { class: 'dica', style: { margin: '8px 0 0' } }, `No ar até o fim de ${dataCurta(p.validaAte)} · ${p.prazoTexto}`));
  } else if (p.estado === 'aberta') {
    const provisorio = p.opcoes.some((o) => o.provisorio);
    const marcar = h('input', { type: 'checkbox' });
    const botao = h('button', { class: 'botao chamar' }, icone('subir'), 'Publicar e pegar o link');
    botao.addEventListener('click', () =>
      executar(botao, () => chamar('publicar', { numero, mesmoProvisorio: marcar.checked }), (pub) => `No ar: ${pub.url}\nO link já foi copiado.`).then(async (pub) => {
        if (!pub) return;
        await chamar('copiar', { texto: pub.url });
        atualizar();
      }));
    const bloqueios = p.impedimentos.length ? h('ul', { class: 'impedimentos' }, p.impedimentos.map((m) => h('li', {}, m))) : null;
    secao('Ainda não está no ar',
      bloqueios,
      provisorio ? h('label', { class: 'escolha', style: { margin: '10px 0' } }, marcar, h('div', { class: 'texto' }, h('strong', {}, 'Publicar com preço provisório'), h('span', {}, 'valor ainda não confirmado'))) : null,
      h('div', { class: 'botoes', style: { 'margin-top': '10px' } }, botao),
      h('p', { class: 'dica', style: { margin: '10px 0 0' } }, 'Confere a conta da Cloudflare e envia. Pode levar até um minuto.'));
  }

  // Aceite e escolha
  if (p.escolha) {
    secao('O que o cliente escolheu', h('div', { class: 'caixa' },
      h('strong', {}, p.escolha.opcao),
      p.escolha.adicionais && p.escolha.adicionais.length ? h('div', {}, `+ ${p.escolha.adicionais.join(', ')}`) : null,
      p.escolha.pedidos && p.escolha.pedidos.length ? h('div', { class: 'dica', style: { margin: '6px 0 0' } }, `Orçar à parte: ${p.escolha.pedidos.join(', ')}`) : null,
      h('div', { style: { 'margin-top': '6px', 'font-weight': '800' } }, dinheiroDuplo(p.escolha))));
  }
  if (p.visitas || p.aceites.length) {
    secao('Acompanhamento', h('ul', { class: 'historico' },
      p.visitas ? h('li', {}, `Aberta ${p.visitas.total} ${p.visitas.total === 1 ? 'vez' : 'vezes'} (${p.visitas.celular} no celular)`, h('small', {}, `primeira ${quando(p.visitas.primeira)} · última ${quando(p.visitas.ultima)}`)) : null,
      p.aceites.map((a) => h('li', {}, h('strong', {}, `Aceite: ${a.opcao}`), a.pedidos && a.pedidos.length ? ` · orçar ${a.pedidos.join(', ')}` : '', h('small', {}, `${quando(a.em)} · ${dinheiroDuplo(a)}`)))),
      p.sincronizadoEm ? h('p', { class: 'dica', style: { margin: '6px 0 0' } }, `Sincronizado ${quando(p.sincronizadoEm)}`) : null);
  }

  // Follow-up: a mensagem pronta, editável antes de mandar.
  if (p.followup) {
    const texto = h('textarea', { rows: 6, value: p.followup.texto });
    secao('Mensagem de follow-up', texto, botoesFollowup(p.followup, () => texto.value),
      p.followup.numero ? null : h('p', { class: 'dica', style: { margin: '8px 0 0' } }, 'Cadastre o WhatsApp do cliente (aba Clientes) para abrir a conversa direto daqui.'));
  }

  secao('Cobrar no Pix', h('div', { class: 'botoes' }, botaoPix({ numero })));

  // Opções
  secao(p.opcoes.length > 1 ? 'Opções (o cliente escolhe uma)' : 'Opção', h('div', { class: 'caixa' },
    p.opcoes.map((o) => h('div', { class: 'opcao-linha' },
      h('div', {}, h('strong', {}, o.nome), h('div', { class: 'dica', style: { margin: '0' } }, `${o.prazoDias ? `${o.recorrencia === 'mensal' ? 'início em até' : 'entrega em'} ${o.prazoDias} dias úteis` : 'cronograma combinado no início'}${o.provisorio ? ' · preço provisório' : ''}`)),
      h('div', { style: { 'text-align': 'right' } }, h('strong', {}, valorDaOpcao(o)), o.valor !== o.precoTabela ? h('div', { class: 'dica', style: { margin: '0' } }, `${o.valor === null ? 'a partir de ' : 'sugerido '}${real(o.precoTabela)}`) : null))),
    p.adicionais.map((a) => h('div', { class: 'opcao-linha' }, h('span', {}, `${a.nome}${a.por ? ` (pelo ${a.por})` : ''}`), h('span', {}, a.valor === null ? 'a consultar' : `+ ${real(a.valor)}`))),
    p.contratoMinimoMeses ? h('div', { class: 'dica', style: { margin: '8px 0 0' } }, `Contrato mínimo de ${p.contratoMinimoMeses} meses`) : null),
    h('p', { class: 'dica', style: { margin: '8px 0 0' } }, p.portfolio.length && !p.ocultar.includes('portfolio') ? `Portfólio: ${p.portfolio.join(', ')}` : 'Sem portfólio'));

  // Ações
  const acoes = [];
  if (p.estado === 'aberta' || p.estado === 'vencida') {
    const temAceite = p.aceites.length > 0;
    const confirmar = h('button', { class: `botao ${temAceite ? 'chamar' : 'secundario'}` }, icone('check'), temAceite ? 'Confirmar aceite' : 'Fechou por fora');
    confirmar.addEventListener('click', async () => {
      if (!temAceite && !await confirmarNaTela('Confirmar que o cliente fechou por conversa, sem apertar o botão da proposta?')) return;
      executar(confirmar, () => chamar('confirmar', { numero, fechouPorFora: !temAceite }), 'Proposta aprovada').then((r) => r !== undefined && atualizar());
    });
    acoes.push(confirmar);

    const dias = h('input', { type: 'number', min: '1', value: '7' });
    const renovar = h('button', { class: 'botao secundario' }, icone('relogio'), 'Renovar');
    renovar.addEventListener('click', () => executar(renovar, () => chamar('renovar', { numero, dias: dias.value }), (noAr) => `Validade renovada${noAr ? ' — o mesmo link segue no ar' : ''}`).then((r) => r !== undefined && atualizar()));

    const motivo = h('input', { type: 'text', placeholder: 'ex.: achou caro' });
    const recusar = h('button', { class: 'botao perigo' }, 'Recusada');
    recusar.addEventListener('click', async () => {
      if (!await confirmarNaTela(`Marcar ${numero} como recusada?${p.noAr ? ' Ela também sai do ar.' : ''}`)) return;
      executar(recusar, () => chamar('recusar', { numero, motivo: motivo.value }), (saiu) => `Recusada${saiu ? ' e retirada do ar' : ''}`).then((r) => r !== undefined && atualizar());
    });

    secao('Fechamento',
      h('div', { class: 'botoes' }, acoes),
      h('div', { class: 'linha-acao' }, h('label', { class: 'campo' }, 'Mais dias de validade', dias), renovar),
      h('div', { class: 'linha-acao' }, h('label', { class: 'campo' }, 'Motivo da recusa (opcional)', motivo), recusar),
      p.noAr ? h('div', { class: 'linha-acao' }, (() => {
        const b = h('button', { class: 'botao perigo pequeno' }, 'Tirar do ar agora');
        b.addEventListener('click', async () => await confirmarNaTela('O link passa a mostrar "proposta expirada". Tirar do ar?') && executar(b, () => chamar('retirar', { numero }), 'Proposta fora do ar').then((r) => r !== undefined && atualizar()));
        return b;
      })()) : null);
  }

  if (p.estado === 'aberta' || p.estado === 'vencida') {
    secao('Contrato', h('p', { class: 'dica', style: { margin: '0' } }, 'Aparece aqui assim que você confirmar o fechamento, já preenchido com a opção escolhida, o prazo, o valor, o sinal de 50% e a chave Pix.'));
  }

  if (p.estado === 'aprovada') {
    const parte = h('select', {}, h('option', { value: 'sinal' }, 'Sinal (50%)'), h('option', { value: 'avista' }, 'Tudo, à vista'), h('option', { value: 'final' }, 'Restante'), h('option', { value: 'mensalidade' }, 'Mensalidade'));
    const sugerido = p.escolha && p.escolha.unico ? String(Math.round(p.escolha.unico * 50) / 100) : '';
    const valor = h('input', { type: 'text', inputmode: 'decimal', placeholder: sugerido });
    const receber = h('button', { class: 'botao chamar' }, icone('dinheiro'), 'Recebi o pagamento');
    receber.addEventListener('click', () =>
      executar(receber, () => chamar('pagamento', { numero, parte: parte.value, valor: valor.value || null })).then((r) => {
        if (!r) return;
        const texto = h('textarea', { rows: 8, value: r.mensagem.texto });
        abrirGaveta({
          rotulo: 'Proposta ' + numero,
          titulo: 'Pagamento registrado',
          subtitulo: 'Briefing no ar. Mande o link para ' + p.cliente.nome + ' agora, enquanto o projeto está quente.',
          miolo: [
            h('section', { class: 'secao-gaveta' }, h('h3', {}, 'Link do briefing'),
              h('div', { class: 'link-caixa' }, h('code', {}, r.url),
                h('button', { class: 'icone', title: 'Copiar', onclick: () => executar(null, () => chamar('copiar', { texto: r.url }), 'Link copiado') }, icone('copiar')),
                h('button', { class: 'icone', title: 'Abrir', onclick: () => chamar('abrirLink', { url: r.url }) }, icone('abrir')))),
            h('section', { class: 'secao-gaveta' }, h('h3', {}, 'Mensagem para o WhatsApp'), texto, botoesFollowup(r.mensagem, () => texto.value)),
          ],
        });
      }));

    const pagos = (p.recebido && p.recebido.pagamentos) || [];
    const nomeParte = (x) => (x === 'sinal' ? 'Sinal' : x === 'final' ? 'Restante' : 'Mensalidade');
    secao('Recebimento',
      pagos.length
        ? h('ul', { class: 'historico' }, pagos.map((x) => h('li', {}, h('strong', {}, nomeParte(x.parte)), x.valor ? ' — ' + real(x.valor) : '', h('small', {}, dataCurta(x.em)))))
        : h('p', { class: 'dica', style: { margin: '0 0 10px' } }, 'Quando o pagamento cair, registre aqui: o briefing vai ao ar e a mensagem sai pronta.'),
      h('div', { class: 'linha-acao' }, h('label', { class: 'campo' }, 'Parte', parte), h('label', { class: 'campo' }, 'Valor', valor), receber));

    // Material aprovado: a cobrança do que falta, com o Pix — o passo entre aprovar e entregar.
    const saldo = p.recebido && p.recebido.restante;
    if (p.recebido && p.recebido.comecou && !p.recebido.quitado && saldo > 0) {
      const cobrar = h('button', { class: 'botao' }, icone('dinheiro'), 'Material aprovado — cobrar ' + real(saldo));
      cobrar.addEventListener('click', () =>
        executar(cobrar, () => chamar('cobrarSaldo', { numero })).then((r) => {
          if (!r) return;
          const texto = h('textarea', { rows: 8, value: r.mensagem.texto });
          abrirGaveta({
            rotulo: 'Proposta ' + numero,
            titulo: 'Cobrar o restante',
            subtitulo: 'Falta ' + real(r.recebido.restante) + ' de ' + real(r.recebido.total) + '. Depois que cair, suba os arquivos e mande a pasta.',
            miolo: [h('section', { class: 'secao-gaveta' }, h('h3', {}, 'Mensagem para o WhatsApp'), texto, botoesFollowup(r.mensagem, () => texto.value))],
          });
        }));
      secao('Depois da aprovação', cobrar);
    }

    const opcao = h('select', {}, p.opcoes.map((o, k) => h('option', { value: String(k + 1) }, o.nome)));
    const contrato = h('button', { class: 'botao' }, icone('documento'), 'Gerar contrato');
    contrato.addEventListener('click', () => executar(contrato, () => chamar('contrato', { numero, opcao: p.escolha ? null : opcao.value }), 'Contrato aberto — preencha os campos em branco e revise as cláusulas marcadas'));
    secao('Contrato',
      !p.escolha && p.opcoes.length > 1 ? h('label', { class: 'campo', style: { 'margin-bottom': '10px' } }, 'Qual opção ele fechou?', opcao) : null,
      contrato);
  }

  const nomeModelo = h('input', { type: 'text', placeholder: 'ex.: Identidade visual' });
  const salvarModelo = h('button', { class: 'botao secundario pequeno' }, 'Salvar como modelo');
  salvarModelo.addEventListener('click', () => executar(salvarModelo, () => chamar('modeloSalvar', { numero, nome: nomeModelo.value }), (m) => `Modelo "${m.nome}" salvo`));
  secao('Reusar', h('div', { class: 'linha-acao', style: { 'margin-top': '0' } }, h('label', { class: 'campo' }, 'Nome do modelo', nomeModelo), salvarModelo));

  abrirGaveta({
    rotulo: `Proposta ${p.numero}`,
    titulo: p.cliente.nome,
    subtitulo: [p.cliente.empresa, `enviada em ${dataCurta(p.enviadaEm)}`, faixaTexto(p)].filter(Boolean).join(' · '),
    miolo: secoes,
    pe: [
      h('button', { class: 'botao escuro', onclick: () => executar(null, () => chamar('previa', { numero })) }, icone('olho'), 'Ver como o cliente vê'),
      botaoApagar('esta proposta', 'propostaApagar', { numero }, () => (fecharGaveta(), irPara('propostas')), { pequeno: false, pergunta: `Apagar a proposta ${numero}? Isso não volta.` }),
    ],
  });
}

// ── NOVA PROPOSTA ────────────────────────────────────────────────────────────

async function registrarVenda() {
  let op;
  try {
    op = await chamar('opcoesDeProposta');
  } catch (erro) {
    return aviso(erro.message, 'erro');
  }

  const cliente = h('select', {}, [h('option', { value: '' }, 'Cliente novo (digitar)'), ...op.clientes.map((c) => h('option', { value: c.id }, c.nome))]);
  const nomeNovo = h('input', { type: 'text', placeholder: 'Nome do cliente novo' });
  const campoNomeNovo = h('label', { class: 'campo' }, 'Nome', nomeNovo);
  const marca = h('select', {});
  const campoMarca = h('label', { class: 'campo' }, 'Empresa', marca);
  const empresaNova = h('input', { type: 'text', placeholder: 'Marca ou empresa (opcional)' });
  const campoEmpresaNova = h('label', { class: 'campo' }, 'Empresa', empresaNova);

  /**
   * O projeto: ligar a um que já existe, ou deixar o app abrir um novo.
   */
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
      marca.replaceChildren(...c.marcas.map((m) => h('option', { value: m.id }, m.nome)), h('option', { value: OUTRA }, 'Outra empresa…'));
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

  const servico = h('select', {}, op.servicos.map((x) => h('option', { value: x.id }, `${x.nome}${x.preco ? ` · ${real(x.preco)}` : ''}`)));
  const valor = h('input', { type: 'text', placeholder: 'quanto foi combinado' });
  // Trocar de serviço reescreve o valor sugerido, inclusive quando o novo é "a combinar"
  // (preço nulo): manter o preço do serviço anterior seria pior que deixar em branco.
  const sugerirValor = () => {
    const x = op.servicos.find((y) => y.id === servico.value);
    valor.value = x && x.preco ? String(x.preco) : '';
  };
  servico.addEventListener('change', sugerirValor);
  sugerirValor();

  const pago = h('select', {}, [['', 'Ainda não recebi'], ['sinal', 'Recebi o sinal (metade)'], ['tudo', 'Recebi tudo']].map(([v, r]) => h('option', { value: v }, r)));
  const mensal = h('input', { type: 'text', placeholder: 'valor por mês (se for pacote mensal)' });
  const pecas = h('input', { type: 'number', min: '1', placeholder: 'vazio = sem limite' });
  const dia = h('input', { type: 'number', min: '1', max: '28', value: '5' });
  const observacao = h('input', { type: 'text', placeholder: 'o que ficou combinado (opcional)' });

  const registrar = h('button', { class: 'botao chamar' }, icone('check'), 'Registrar venda');
  registrar.addEventListener('click', () =>
    executar(registrar, () => chamar('vendaRegistrar', {
      clienteId: cliente.value || null,
      projetoId: campoProjeto.hidden ? null : projeto.value || null,
      // Marca escolhida da lista; "Outra empresa…" manda o nome digitado, e o núcleo cria a marca.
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
    }), (r) => `${r.cliente}: ${real(r.valor)} — projeto aberto com ${r.demandas} demandas`)
      .then((r) => r && (fecharGaveta(), recarregar())));

  abrirGaveta({
    rotulo: 'Fechou por fora',
    titulo: 'Registrar venda',
    subtitulo: 'Sem proposta: o projeto abre e o dinheiro entra na conta do mesmo jeito',
    miolo: [
      h('section', { class: 'secao-gaveta', style: { '--i': 0 } }, h('h3', {}, 'Para quem'),
        h('div', { class: 'caixa' },
          h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Cliente', cliente), campoNomeNovo, campoMarca, campoEmpresaNova),
          h('p', { class: 'dica' }, 'A empresa vem das marcas do cliente e fica vinculada — é ela que o projeto e a pasta do Drive vão usar. Cliente novo entra junto.'))),
      h('section', { class: 'secao-gaveta', style: { '--i': 1 } }, h('h3', {}, 'O que foi vendido'),
        h('div', { class: 'caixa' },
          h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Serviço', servico), h('label', { class: 'campo' }, 'Valor combinado', valor), h('label', { class: 'campo' }, 'Já recebeu?', pago)),
          h('div', { class: 'linha-campos', style: { 'margin-top': '10px' } }, campoProjeto),
          h('label', { class: 'campo', style: { 'margin-top': '10px' } }, 'Observação', observacao))),
      h('section', { class: 'secao-gaveta', style: { '--i': 2 } }, h('h3', {}, 'É pacote mensal?'),
        h('div', { class: 'caixa' },
          h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Por mês', mensal), h('label', { class: 'campo' }, 'Peças no mês', pecas), h('label', { class: 'campo' }, 'Vence dia', dia)),
          h('p', { class: 'dica' }, 'Preenchendo o valor mensal, o contrato nasce junto e a cobrança se repete sozinha. Peças no mês em branco = combinado sem limite.'))),
    ],
    pe: [registrar],
  });
  cliente.focus();
}

async function novaProposta() {
  let op;
  try {
    op = await chamar('opcoesDeProposta');
  } catch (erro) {
    aviso(erro.message, 'erro');
    return;
  }
  const campo = (rotulo, el) => h('label', { class: 'campo' }, rotulo, el);
  const bloco = (n, titulo, ...filhos) => h('section', { class: 'bloco-form' }, h('h3', {}, h('i', {}, n), titulo), filhos);

  const cliente = h('input', { type: 'text', list: 'lista-clientes', required: true, placeholder: 'Nome do cliente' });
  const empresa = h('input', { type: 'text', placeholder: 'Marca ou empresa (opcional)' });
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
  const listaServicos = [...porCategoria].map(([g, itens]) => [
    h('div', { class: 'categoria-nome' }, g),
    h('div', { class: 'escolhas' }, itens.map((s) => {
      const marcado = h('input', { type: 'checkbox', value: s.id });
      const valor = h('input', { type: 'text', inputmode: 'decimal', class: 'valor', value: String(s.preco), hidden: true, title: 'Valor nesta proposta' });
      const qtd = s.quantidade ? h('input', { type: 'number', min: '1', class: 'valor', value: String(s.quantidade), hidden: true, title: 'Quantidade nesta proposta' }) : null;
      servicosEls.set(s.id, { marcado, valor, qtd, s });
      return h('label', { class: 'escolha' }, marcado,
        h('div', { class: 'texto' }, h('strong', {}, s.nome), h('span', {}, `${s.aPartirDe ? 'a partir de ' : ''}${real(s.preco)}${s.recorrencia === 'mensal' ? '/mês' : ''}${s.quantidade ? ` · ${s.quantidade} por mês` : ''} · ${s.prazoDias} dias`)),
        valor, qtd);
    })),
  ]);
  const mostrarValores = () => {
    for (const { marcado, valor, qtd } of servicosEls.values()) {
      valor.hidden = !(personalizada.checked && marcado.checked);
      if (qtd) qtd.hidden = valor.hidden;
    }
  };
  personalizada.addEventListener('change', mostrarValores);
  for (const { marcado } of servicosEls.values()) marcado.addEventListener('change', mostrarValores);

  // Pacote: vários serviços numa opção só.
  const pacotes = h('div', {});
  const novoPacote = (inicial = {}) => {
    const nome = h('input', { type: 'text', placeholder: 'Nome do pacote', value: inicial.nome || '' });
    const valor = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'Valor (vazio = soma)', value: inicial.valor !== undefined && inicial.valor !== null ? String(inicial.valor) : '' });
    const ids = h('input', { type: 'text', placeholder: 'ids separados por vírgula, ex.: logo,cartao-de-visita', list: 'lista-ids', value: (inicial.ids || []).join(',') });
    const linha = h('div', { class: 'linha-campos pacote' }, campo('Pacote', nome), campo('Serviços', ids), campo('Valor', valor), h('button', { class: 'icone', title: 'Tirar', style: { 'align-self': 'end' }, onclick: () => linha.remove() }, icone('lixo')));
    linha.lerPacote = () => ({ nome: nome.value, ids: ids.value.split(',').map((x) => x.trim()).filter(Boolean), valor: valor.value || undefined });
    pacotes.append(linha);
  };
  const listaIds = h('datalist', { id: 'lista-ids' }, op.servicos.map((s) => h('option', { value: s.id }, s.nome)));

  const outros = op.categorias.map((c) => {
    const el = h('input', { type: 'checkbox', value: c });
    return { el, rotulo: h('label', { class: 'escolha' }, el, h('div', { class: 'texto' }, h('strong', {}, c), h('span', {}, 'a consultar — o cliente marca as peças'))) };
  });

  const extras = h('div', {});
  const novoExtra = (inicial = {}) => {
    const nome = h('input', { type: 'text', placeholder: 'ex.: Produtos em 3D', value: inicial.nome || '' });
    const valor = h('input', { type: 'text', placeholder: 'valor ou "consultar"', value: inicial.valor === undefined || inicial.valor === null || inicial.valor === 'consultar' ? 'consultar' : String(inicial.valor) });
    const por = h('input', { type: 'text', placeholder: 'quem atende (opcional)', value: inicial.por || '' });
    const linha = h('div', { class: 'linha-campos extra' }, campo('Adicional', nome), campo('Valor', valor), campo('Atendido por', por), h('button', { class: 'icone', title: 'Tirar', style: { 'align-self': 'end' }, onclick: () => linha.remove() }, icone('lixo')));
    linha.lerExtra = () => ({ nome: nome.value, valor: valor.value, por: por.value || undefined });
    extras.append(linha);
  };

  const validade = h('input', { type: 'number', min: '1', value: String(op.validadePadrao) });
  const validadeUteis = h('input', { type: 'checkbox' });
  const prazo = h('input', { type: 'number', min: '1', placeholder: 'o do serviço' });
  const minimo = h('input', { type: 'number', min: '1', placeholder: 'só para mensal' });
  const obs = h('textarea', { placeholder: 'Observação que aparece na proposta (opcional)' });

  const projetos = op.portfolio.map((x) => {
    const el = h('input', { type: 'checkbox', value: x.id, checked: true });
    return { el, rotulo: h('label', { class: 'miniatura', title: x.nome }, el, x.capa ? h('img', { src: x.capa, alt: '' }) : null, h('b', {}, '✓'), h('span', {}, x.nome)) };
  });

  const secoesEls = Object.entries(op.secoes).map(([id, nome]) => {
    const el = h('input', { type: 'checkbox', value: id, checked: true });
    return { el, id, rotulo: h('label', { class: 'escolha' }, el, h('div', { class: 'texto' }, h('strong', {}, nome))) };
  });
  const secaoTitulo = h('input', { type: 'text', placeholder: 'Título (opcional)' });
  const secaoTexto = h('textarea', { placeholder: 'Um parágrafo por linha. Linha começando com "- " vira item de lista.' });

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
    aviso(`Modelo "${m.nome}" aplicado — confira e ajuste antes de gerar`);
  });

  const formatoCompleta = h('input', { type: 'radio', name: 'formato-proposta', value: 'completa', checked: true });
  const formatoDireta = h('input', { type: 'radio', name: 'formato-proposta', value: 'direta' });
  const dTitulo = h('input', { type: 'text', placeholder: 'Título da capa (vazio = a empresa ou o nome)' });
  const dSubtitulo = h('input', { type: 'text', placeholder: 'ex.: Identidade e comunicação do evento' });
  const dIntro = h('textarea', { placeholder: 'Frase do "O que está incluído" (vazio = texto padrão)' });
  const dItens = h('div', {});
  const dPacote = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'vazio = a soma, sem desconto' });
  const dConta = h('p', { class: 'dica' });
  const dParticipacao = h('textarea', { placeholder: 'Frase do "Como vocês participam" (vazio = texto padrão)' });
  const dEtapas = h('textarea', { placeholder: 'Uma etapa por linha: Título|texto (vazio = Caminhos, Ajustes, Entrega)' });
  const dObs = h('textarea', { placeholder: 'Uma observação por linha' });
  const dPix = h('input', { type: 'number', min: '1', max: '99', placeholder: 'sem desconto' });
  const numeroDe = (t) => {
    const s = String(t || '').trim().replace(/^R\$\s*/i, '');
    return Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s) || 0;
  };
  const atualizarConta = () => {
    const soma = [...dItens.querySelectorAll('.item-direta')].reduce((s, l) => s + numeroDe(l.lerItem().valor), 0);
    const pacote = dPacote.value.trim() ? numeroDe(dPacote.value) : soma;
    dConta.textContent = `Soma avulsa ${real(soma)} · com todos marcados ${real(pacote)}${pacote < soma ? ` · economia de ${real(soma - pacote)}` : ''} · 50% + 50%`;
  };
  const novoItemDireta = (inicial = {}) => {
    const nome = h('input', { type: 'text', placeholder: 'ex.: Manual de marca', value: inicial.nome || '' });
    const valor = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'valor avulso', value: inicial.valor !== undefined ? String(inicial.valor) : '' });
    const descricao = h('input', { type: 'text', placeholder: 'descrição curta', value: inicial.descricao || '' });
    const linha = h('div', { class: 'linha-campos item-direta' }, campo('Item', nome), campo('Valor', valor), campo('Descrição', descricao), h('button', { class: 'icone', title: 'Tirar', style: { 'align-self': 'end' }, onclick: () => { linha.remove(); atualizarConta(); } }, icone('lixo')));
    linha.lerItem = () => ({ nome: nome.value, valor: valor.value, descricao: descricao.value });
    valor.addEventListener('input', atualizarConta);
    dItens.append(linha);
    atualizarConta();
  };
  dPacote.addEventListener('input', atualizarConta);
  novoItemDireta();
  const linhasDe = (el) => el.value.split('\n').map((l) => l.trim()).filter(Boolean);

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
    const texto = secaoTexto.value.split('\n').map((l) => l.trim()).filter(Boolean);
    return {
      cliente: cliente.value,
      empresa: empresa.value,
      contato: lerWhatsApp(contato),
      tipo: personalizada.checked ? 'personalizada' : 'generica',
      marcados,
      pacotes: [...pacotes.querySelectorAll('.pacote')].map((l) => l.lerPacote()).filter((x) => x.nome || x.ids.length),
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
    const p = await executar(gerar, () => chamar('propostaNova', montar()), (x) => `Proposta ${x.numero} gerada para ${x.cliente.nome}`);
    if (!p) return;
    fecharGaveta();
    grupoPropostas = 'aberta';
    await irPara('propostas');
    abrirProposta(p.numero);
  });

  const blocoFormato = bloco('', 'Formato',
    h('div', { class: 'escolhas' },
      h('label', { class: 'escolha' }, formatoCompleta, h('div', { class: 'texto' }, h('strong', {}, 'Completa'), h('span', {}, 'a apresentação inteira: quem sou, serviço, etapas, portfólio; o cliente escolhe uma opção'))),
      h('label', { class: 'escolha' }, formatoDireta, h('div', { class: 'texto' }, h('strong', {}, 'Direta'), h('span', {}, 'uma página: o que está incluído, como participam e o investimento com itens marcáveis e preço de pacote')))));
  const blocoDireta = bloco(2, 'Proposta direta',
    h('div', { class: 'linha-campos' }, campo('Título da capa', dTitulo), campo('Subtítulo', dSubtitulo)),
    campo('O que está incluído', dIntro),
    h('div', { class: 'categoria-nome' }, 'Itens — cada um com o valor avulso'), dItens,
    h('button', { class: 'botao secundario pequeno', onclick: () => novoItemDireta() }, icone('mais'), 'Mais um item'),
    h('div', { class: 'linha-campos' }, campo('Preço do pacote (todos marcados)', dPacote), campo('Desconto no Pix (%)', dPix)),
    dConta,
    campo('Como vocês participam', dParticipacao),
    campo('Etapas', dEtapas),
    campo('Observações', dObs));
  const blocosCompleta = [];
  const soCompleta = (el) => { blocosCompleta.push(el); return el; };
  const trocarFormato = () => {
    const eDireta = formatoDireta.checked;
    blocoDireta.hidden = !eDireta;
    for (const el of blocosCompleta) el.hidden = eDireta;
  };
  formatoCompleta.addEventListener('change', trocarFormato);
  formatoDireta.addEventListener('change', trocarFormato);

  abrirGaveta({
    larga: true,
    rotulo: 'Nova proposta',
    titulo: 'O que vai nesta proposta',
    subtitulo: 'Data de envio = hoje. Completa: o cliente escolhe uma opção. Direta: ele marca os itens. Nas duas, confirma pelo botão verde.',
    miolo: [
      listaClientes, listaIds,
      blocoFormato,
      bloco(1, 'Cliente', h('div', { class: 'linha-campos' }, campo('Nome', cliente), campo('Empresa / marca', empresa), campo('WhatsApp', contato)), op.modelos.length ? soCompleta(h('div', { class: 'linha-campos' }, campo('Partir de um modelo', modelo))) : null),
      blocoDireta,
      soCompleta(bloco(2, 'Serviços — o cliente escolhe um',
        h('label', { class: 'escolha', style: { 'margin-bottom': '8px', display: 'inline-flex' } }, personalizada, h('div', { class: 'texto' }, h('strong', {}, 'Proposta personalizada'), h('span', {}, 'o valor de cada serviço é decidido aqui'))),
        listaServicos,
        h('div', { class: 'categoria-nome' }, 'Pacotes'), pacotes,
        h('button', { class: 'botao secundario pequeno', onclick: () => novoPacote() }, icone('mais'), 'Montar pacote'))),
      soCompleta(bloco(3, 'Adicionais',
        h('p', { class: 'dica' }, 'Categorias a consultar mostram as peças para o cliente marcar — sem preço.'),
        h('div', { class: 'escolhas' }, outros.map((o) => o.rotulo)),
        extras,
        h('button', { class: 'botao secundario pequeno', onclick: () => novoExtra() }, icone('mais'), 'Adicional avulso'))),
      bloco(4, 'Prazos', h('div', { class: 'linha-campos' }, campo('Válida por (dias)', validade), h('label', { class: 'campo' }, 'Validade em dias úteis', validadeUteis), campo('Prazo de entrega (dias úteis)', prazo), soCompleta(campo('Contrato mínimo (meses)', minimo))), soCompleta(campo('Observação', obs))),
      soCompleta(bloco(5, 'Portfólio', h('p', { class: 'dica' }, 'Desmarque o que não combina com este cliente. Nenhum marcado = sem portfólio.'), h('div', { class: 'miniaturas' }, projetos.map((x) => x.rotulo)))),
      soCompleta(bloco(6, 'Telas da proposta',
        h('div', { class: 'escolhas' }, secoesEls.map((x) => x.rotulo)),
        h('div', { class: 'categoria-nome' }, 'Uma seção sua'),
        h('div', { class: 'linha-campos' }, campo('Título', secaoTitulo)),
        campo('Texto', secaoTexto))),
    ],
    pe: [h('button', { class: 'botao secundario', onclick: fecharGaveta }, 'Cancelar'), gerar],
  });
  trocarFormato();
  cliente.focus();
}

// ── CLIENTES ─────────────────────────────────────────────────────────────────

/**
 * Duas visões dos MESMOS clientes, porque são duas perguntas diferentes: o quadro responde
 * "como está meu funil agora", e a lista responde "onde está o fulano". Filtrar muda as duas.
 *
 * Arrastar entre colunas grava a mudança e guarda de onde o cliente veio — é o histórico que
 * depois responde por que alguém ficou parado em negociação desde agosto.
 */
const CLASSE_FASE = { briefing: 'alerta', producao: 'azul', entrega: 'verde', 'aguardando-pagamento': 'alerta', vencida: 'perigo', recusada: 'perigo' };
const filtroClientes = { visao: 'quadro', busca: '', ativo: null, recorrente: null, arquivados: false };

function cartaoCliente(c, k, rotulos) {
  const ultimo = c.contatos[c.contatos.length - 1];
  const fase = c.faseDoTrabalho;
  const cartao = h('div', { class: 'ficha-cliente', style: { '--i': k }, draggable: true, onclick: () => abrirCliente(c.id) },
    h('strong', {}, c.nome),
    c.empresa ? h('span', {}, c.empresa) : null,
    fase ? h('span', { class: `etiqueta ${CLASSE_FASE[fase.fase] || ''}`, style: { 'margin-top': '6px' } }, fase.rotulo) : null,
    h('span', {}, [c.propostas.length ? `${c.propostas.length} ${c.propostas.length === 1 ? 'proposta' : 'propostas'}` : '', ultimo ? `último contato ${dataCurta(ultimo.em).slice(0, 5)}` : ''].filter(Boolean).join(' · ')));

  cartao.addEventListener('dragstart', (e) => {
    e.dataTransfer.setData('text/plain', c.id);
    e.dataTransfer.effectAllowed = 'move';
    cartao.classList.add('arrastando');
  });
  cartao.addEventListener('dragend', () => cartao.classList.remove('arrastando'));
  return cartao;
}

function colunaDoQuadro(etapa, i, d) {
  const deles = d.lista.filter((c) => c.etapa === etapa);
  const coluna = h('div', { class: 'coluna', dados: { etapa }, style: { '--i': i } },
    h('h3', {}, d.rotulos[etapa], h('span', {}, `${deles.length}${!filtroClientes.arquivados && d.totais[etapa] && d.totais[etapa] !== deles.length ? `/${d.totais[etapa]}` : ''}`)),
    deles.map((c, k) => cartaoCliente(c, k, d.rotulos)));

  // Soltar aqui move o cliente. O realce só aparece quando há algo sendo arrastado.
  coluna.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    coluna.classList.add('alvo');
  });
  coluna.addEventListener('dragleave', () => coluna.classList.remove('alvo'));
  coluna.addEventListener('drop', (e) => {
    e.preventDefault();
    coluna.classList.remove('alvo');
    const id = e.dataTransfer.getData('text/plain');
    if (!id) return;
    executar(null, () => chamar('clienteMover', { id, etapa }), `Movido para ${d.rotulos[etapa]}`).then((r) => r && recarregar());
  });
  return coluna;
}

function linhaDaLista(c, i, d) {
  const ultimo = c.contatos[c.contatos.length - 1];
  return h('tr', { style: { '--i': i }, onclick: () => abrirCliente(c.id) },
    h('td', {}, h('strong', {}, c.nome), c.empresa ? h('div', { class: 'dica', style: { margin: 0 } }, c.empresa) : null),
    h('td', {}, c.contato || '—'),
    h('td', {}, h('span', { class: 'etiqueta' }, d.rotulos[c.etapa])),
    h('td', {}, c.faseDoTrabalho ? h('span', { class: `etiqueta ${CLASSE_FASE[c.faseDoTrabalho.fase] || ''}` }, c.faseDoTrabalho.rotulo) : '—'),
    h('td', {}, c.propostas.join(', ') || '—'),
    h('td', {}, ultimo ? dataCurta(ultimo.em) : '—'),
    h('td', {}, c.recorrente ? h('span', { class: 'etiqueta verde' }, 'recorrente') : c.ativo ? h('span', { class: 'etiqueta azul' }, 'ativo') : ''));
}

async function telaClientes() {
  const d = await chamar('clientes', { busca: filtroClientes.busca, ativo: filtroClientes.ativo, recorrente: filtroClientes.recorrente, arquivados: filtroClientes.arquivados });
  const pr = d.prospeccao;

  const busca = h('input', { type: 'search', placeholder: 'Buscar por nome, empresa, WhatsApp, @, cidade ou número da proposta', value: filtroClientes.busca });
  let espera = null;
  busca.addEventListener('input', () => {
    // Espera a digitação parar: buscar a cada tecla redesenha a tela oito vezes por palavra.
    clearTimeout(espera);
    espera = setTimeout(() => {
      filtroClientes.busca = busca.value;
      recarregar().then(() => {
        const campo = document.querySelector('.filtros input[type="search"]');
        if (campo) {
          campo.focus();
          campo.setSelectionRange(campo.value.length, campo.value.length);
        }
      });
    }, 300);
  });

  const escolha = (rotulo, valor, chave) => {
    const b = h('button', { class: `botao pequeno ${filtroClientes[chave] === valor ? '' : 'secundario'}` }, rotulo);
    b.addEventListener('click', () => {
      filtroClientes[chave] = filtroClientes[chave] === valor ? (chave === 'arquivados' ? false : null) : valor;
      recarregar();
    });
    return b;
  };

  const visao = h('div', { class: 'abas', style: { margin: 0 } },
    h('button', { class: filtroClientes.visao === 'quadro' ? 'ativo' : '', onclick: () => { filtroClientes.visao = 'quadro'; recarregar(); } }, 'Quadro'),
    h('button', { class: filtroClientes.visao === 'lista' ? 'ativo' : '', onclick: () => { filtroClientes.visao = 'lista'; recarregar(); } }, 'Lista'));

  const filtros = h('div', { class: 'filtros' },
    visao,
    busca,
    escolha('Ativos', true, 'ativo'),
    escolha('Recorrentes', true, 'recorrente'),
    d.arquivados || filtroClientes.arquivados ? escolha(`Arquivados${d.arquivados ? ` (${d.arquivados})` : ''}`, true, 'arquivados') : null);

  const corpo = !d.lista.length
    ? h('div', { class: 'vazio' },
        h('strong', {}, filtroClientes.arquivados ? 'Nenhum cliente arquivado' : filtroClientes.busca ? 'Ninguém com esse texto' : 'Nenhum cliente ainda'),
        filtroClientes.arquivados
          ? 'Toque em "Arquivados" de novo para ver a lista normal.'
          : filtroClientes.busca
            ? 'Tente outro pedaço do nome, do @ ou do número da proposta.'
            : 'Eles entram sozinhos quando você gera uma proposta — ou cadastre os antigos aqui.')
    : filtroClientes.visao === 'quadro'
      ? h('div', { class: 'quadro' }, d.etapas.map((etapa, i) => colunaDoQuadro(etapa, i, d)))
      : h('table', { class: 'tabela-clientes' },
          h('thead', {}, h('tr', {}, ['Cliente', 'WhatsApp', 'Etapa', 'Trabalho', 'Propostas', 'Último contato', ''].map((x) => h('th', {}, x)))),
          h('tbody', {}, d.lista.map((c, i) => linhaDaLista(c, i, d))));

  return h('div', { class: 'tela', style: { 'max-width': filtroClientes.visao === 'quadro' ? 'none' : '1180px' } },
    cabeca('Clientes', `${d.lista.length} ${d.lista.length === 1 ? 'cliente' : 'clientes'} · contatos: ${pr.hoje}/${pr.metaHoje} hoje, ${pr.semana}/${pr.metaSemana} na semana`, [
      h('button', { class: 'botao chamar', onclick: () => novoCliente() }, icone('mais'), 'Novo cliente'),
    ]),
    filtros,
    corpo,
    filtroClientes.visao === 'quadro' && d.lista.length ? h('p', { class: 'dica', style: { 'margin-top': '10px' } }, 'Arraste um cliente para mudar de etapa.') : null);
}

const NOMES_TIPO_REUNIAO = { meet: 'Google Meet', presencial: 'Presencial', ligacao: 'Ligação', whatsapp: 'WhatsApp' };
const NOMES_CANAL = { whatsapp: 'WhatsApp', instagram: 'Instagram', ligacao: 'Ligação', email: 'E-mail', presencial: 'Presencial', outro: 'Outro' };

/** `eu`: o cadastro de quem usa o app, pedido pelo Calendário; termina de volta nele. */
function novoCliente({ eu = false } = {}) {
  const campos = { nome: h('input', { type: 'text', value: eu ? MARCA_DO_APP.primeiroNome || MARCA_DO_APP.nome || '' : '' }), empresa: h('input', { type: 'text' }), contato: campoWhatsApp(), instagram: h('input', { type: 'text', placeholder: '@' }), cidade: h('input', { type: 'text' }) };
  const salvar = h('button', { class: 'botao' }, icone('check'), 'Cadastrar');
  salvar.addEventListener('click', async () => {
    const c = await executar(salvar, () => chamar('clienteNovo', { ...Object.fromEntries(Object.entries(campos).map(([k, el]) => [k, k === 'contato' ? lerWhatsApp(el) : el.value])), pessoal: eu }), (x) => (eu ? 'Cadastro feito' : `${x.nome} entrou na lista`));
    if (!c) return;
    fecharGaveta();
    irPara(eu ? 'calendario' : 'clientes');
  });
  abrirGaveta({
    rotulo: 'Clientes',
    titulo: eu ? 'O seu cadastro' : 'Novo cliente',
    subtitulo: eu ? 'Os projetos que são seus, como o do Instagram, ficam nele. Só o nome é preciso.' : 'Entra em "Primeiro contato". Registre cada conversa para a meta do dia.',
    miolo: [h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Nome', campos.nome), h('label', { class: 'campo' }, 'Empresa', campos.empresa)), h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'WhatsApp', campos.contato), h('label', { class: 'campo' }, 'Instagram', campos.instagram), h('label', { class: 'campo' }, 'Cidade', campos.cidade))],
    pe: [salvar],
  });
  campos.nome.focus();
}

async function abrirCliente(id) {
  const d = await chamar('clientes', { arquivados: filtroClientes.arquivados }).catch((e) => aviso(e.message, 'erro'));
  const c = d && d.lista.find((x) => x.id === id);
  if (!c) return aviso('Não achei esse cliente na lista de agora.', 'erro');
  const atualizar = async () => {
    await abrirCliente(id);
    if (telaAtual === 'clientes') conteudo.replaceChildren(await telaClientes());
  };

  const campos = {};
  for (const k of ['nome', 'empresa', 'instagram', 'cidade']) campos[k] = h('input', { type: 'text', value: c[k] || '' });
  campos.contato = campoWhatsApp(c.contato);
  const etapa = h('select', {}, d.etapas.map((e) => h('option', { value: e, selected: e === c.etapa }, d.rotulos[e])));
  const arquivar = h('button', { class: 'botao pequeno perigo' }, c.arquivado ? 'Tirar do arquivo' : 'Arquivar');
  arquivar.addEventListener('click', () =>
    executar(arquivar, () => chamar('clienteArquivar', { id, arquivado: !c.arquivado }), c.arquivado ? 'De volta à lista' : 'Arquivado — o histórico fica').then((r) => {
      if (r === undefined) return;
      fecharGaveta();
      recarregar();
    }));

  const souEu = h('input', { type: 'checkbox', checked: Boolean(c.pessoal) });
  const marcaPessoal = h('label', { class: 'escolha' }, souEu, h('div', { class: 'texto' }, h('strong', {}, 'Sou eu'), h('small', {}, 'marca este cliente como você: o que é seu é cobrado mais, não menos')));

  const apagar = h('button', { class: 'botao pequeno perigo' }, icone('lixo'), 'Apagar');
  apagar.addEventListener('click', async () => {
    if (!await confirmarNaTela(`Apagar ${c.nome} de vez? Só dá para apagar quem não tem proposta, projeto nem contrato.`)) return;
    executar(apagar, () => chamar('clienteApagar', { id }), 'Cliente apagado').then((r) => {
      if (r === undefined) return;
      fecharGaveta();
      recarregar();
    });
  });

  const salvar = h('button', { class: 'botao secundario pequeno' }, 'Salvar dados');
  salvar.addEventListener('click', () => executar(salvar, () => chamar('clienteEditar', { id, campos: { ...Object.fromEntries(Object.entries(campos).map(([k, el]) => [k, k === 'contato' ? lerWhatsApp(el) : el.value])), etapa: etapa.value, pessoal: souEu.checked } }), 'Dados salvos').then((r) => r && atualizar()));

  const canal = h('select', {}, d.canais.map((x) => h('option', { value: x }, NOMES_CANAL[x] || x)));
  const notaContato = h('input', { type: 'text', placeholder: 'o que conversaram (opcional)' });
  const registrar = h('button', { class: 'botao' }, icone('mais'), 'Registrar contato de hoje');
  registrar.addEventListener('click', () => executar(registrar, () => chamar('clienteContato', { id, canal: canal.value, nota: notaContato.value }), 'Contato registrado — conta para a meta de hoje').then((r) => r && atualizar()));

  const nota = h('input', { type: 'text', placeholder: 'lembrete, preferência, próximo passo…' });
  const anotar = h('button', { class: 'botao secundario' }, 'Anotar');
  anotar.addEventListener('click', () => executar(anotar, () => chamar('clienteNota', { id, nota: nota.value }), 'Nota salva').then((r) => r && atualizar()));

  const historico = [
    ...c.contatos.map((k) => ({ quando: k.em, titulo: `Contato por ${NOMES_CANAL[k.canal] || k.canal}`, texto: k.nota, data: dataCurta(k.em) })),
    ...c.notas.map((n) => ({ quando: n.em, titulo: 'Nota', texto: n.texto, data: quando(n.em) })),
  ].sort((a, b) => String(b.quando).localeCompare(String(a.quando)));

  abrirGaveta({
    rotulo: d.rotulos[c.etapa],
    titulo: c.nome,
    subtitulo: [c.empresa, c.cidade, c.propostas.length ? `propostas ${c.propostas.join(', ')}` : ''].filter(Boolean).join(' · '),
    miolo: [
      h('section', { class: 'secao-gaveta', style: { '--i': 0 } }, h('h3', {}, 'Contato comercial'), h('div', { class: 'caixa' }, h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Canal', canal), h('label', { class: 'campo' }, 'Nota', notaContato)), registrar)),
      (() => {
        const lista = h('div', {}, h('p', { class: 'dica' }, 'Carregando…'));
        const tipo = h('select', {}, Object.entries(NOMES_TIPO_REUNIAO).map(([v, rot]) => h('option', { value: v }, rot)));
        const quando = h('input', { type: 'date', value: hojeISO() });
        const nota = h('input', { type: 'text', placeholder: 'o que ficou combinado' });
        const transcricao = h('textarea', { rows: 4, placeholder: 'Cole aqui a transcrição do Meet (opcional)' });
        const guardar = h('button', { class: 'botao' }, icone('mais'), 'Guardar reunião');
        guardar.addEventListener('click', () =>
          executar(guardar, () => chamar('reuniaoNova', { clienteId: id, tipo: tipo.value, quando: quando.value, anotacao: nota.value, transcricao: transcricao.value }), 'Reunião guardada').then((r) => {
            if (!r) return;
            nota.value = '';
            transcricao.value = '';
            desenharReunioes();
          }));

        const copiarContexto = h('button', { class: 'botao secundario pequeno' }, icone('copiar'), 'Copiar contexto do projeto');
        copiarContexto.addEventListener('click', () =>
          executar(copiarContexto, async () => chamar('copiar', { texto: await chamar('reuniaoContexto', { clienteId: id }) }), 'Contexto copiado — briefing e reuniões num texto só'));

        async function desenharReunioes() {
          const rs = await chamar('reunioes', { clienteId: id }).catch(() => []);
          lista.replaceChildren(
            rs.length
              ? h('ul', { class: 'historico' }, rs.map((r) => h('li', {},
                  h('strong', {}, r.titulo),
                  r.anotacao ? ' — ' + r.anotacao : '',
                  h('small', {}, [dataCurta(r.quando), NOMES_TIPO_REUNIAO[r.tipo], r.falas ? r.falas + ' falas · ' + r.participantes.map((p) => p.nome).join(', ') : 'sem transcrição'].filter(Boolean).join(' · ')),
                  h('div', { class: 'botoes', style: { 'margin-top': '6px' } },
                    botaoApagar('esta reunião', 'reuniaoApagar', { id: r.id }, desenharReunioes)))))
              : h('p', { class: 'dica' }, 'Nenhuma reunião guardada.'),
          );
        }
        void desenharReunioes();

        return h('section', { class: 'secao-gaveta', style: { '--i': 1 } }, h('h3', {}, 'Reuniões'),
          lista,
          h('div', { class: 'caixa', style: { 'margin-top': '10px' } },
            h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Tipo', tipo), h('label', { class: 'campo' }, 'Quando', quando)),
            h('label', { class: 'campo', style: { 'margin-bottom': '10px' } }, 'Anotação', nota),
            h('label', { class: 'campo', style: { 'margin-bottom': '10px' } }, 'Transcrição', transcricao),
            h('div', { class: 'botoes' }, guardar, copiarContexto)));
      })(),
      h('section', { class: 'secao-gaveta', style: { '--i': 0 } }, h('h3', {}, 'Cobrar no Pix'), h('div', { class: 'botoes' }, botaoPix({ clienteId: id }))),
      (() => {
        // Perguntar ao Claude sobre este cliente (item 14): o app monta o contexto e copia.
        const perguntar_ = h('button', { class: 'botao pequeno secundario' }, icone('chat'), 'Perguntar ao Claude');
        perguntar_.addEventListener('click', () => perguntarSobre({ clienteId: id, titulo: c.nome }));
        return h('section', { class: 'secao-gaveta', style: { '--i': 0 } }, h('h3', {}, 'Contexto'), h('div', { class: 'botoes' }, perguntar_));
      })(),
      (() => {
        const nomeMarca = h('input', { type: 'text', placeholder: 'Nome da empresa ou marca' });
        const instaMarca = h('input', { type: 'text', placeholder: '@ (opcional)' });
        const addMarca = h('button', { class: 'botao pequeno' }, icone('mais'), 'Adicionar marca');
        addMarca.addEventListener('click', () =>
          executar(addMarca, () => chamar('clienteMarcaNova', { id, nome: nomeMarca.value, instagram: instaMarca.value }), 'Marca adicionada').then((r) => r && atualizar()));

        const linhas = (c.marcas || []).map((m) => {
          const arquivar = h('button', { class: 'botao pequeno secundario' }, m.ativo === false ? 'Voltar' : 'Arquivar');
          arquivar.addEventListener('click', () =>
            executar(arquivar, () => chamar('clienteMarcaArquivar', { id, marcaId: m.id, ativo: m.ativo === false }), m.ativo === false ? 'De volta' : 'Arquivada').then((r) => r && atualizar()));
          const propostasDela = (c.propostasPorMarca || {})[m.id] || [];
          return h('li', {},
            h('strong', {}, m.nome),
            m.ativo === false ? h('span', { class: 'etiqueta' }, 'arquivada') : null,
            h('small', {}, [m.instagram, propostasDela.length ? `propostas ${propostasDela.join(', ')}` : ''].filter(Boolean).join(' · ')),
            h('div', { style: { 'margin-top': '6px' } }, arquivar),
            MARCA_DO_APP.recursos.geradorDeArtes ? espacoNoBiel(id, m) : null);
        });

        return h('section', { class: 'secao-gaveta', style: { '--i': 1 } }, h('h3', {}, 'Marcas'),
          linhas.length ? h('ul', { class: 'historico' }, linhas) : h('p', { class: 'dica' }, 'Nenhuma marca — é pessoa física, ou você ainda não cadastrou a empresa dele.'),
          // Projeto sem marca usa o espaço do cliente: é o caso do Instagram de quem usa o app.
          MARCA_DO_APP.recursos.geradorDeArtes ? espacoNoBiel(id, { id: null, nome: c.nome }, linhas.length ? 'Espaço no Biel dos projetos sem marca' : 'Espaço no Biel') : null,
          h('div', { class: 'caixa', style: { 'margin-top': '10px' } },
            h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Nova marca', nomeMarca), h('label', { class: 'campo' }, 'Instagram', instaMarca)),
            addMarca));
      })(),
      (() => {
        const marcasComPasta = (c.marcas || []).filter((m) => m.ativo !== false);
        const alvo = h('select', {}, marcasComPasta.length ? marcasComPasta.map((m) => h('option', { value: m.id }, m.nome)) : [h('option', { value: '' }, c.nome)]);
        const criar = h('button', { class: 'botao pequeno' }, icone('mais'), 'Criar as pastas no Drive');
        criar.addEventListener('click', () =>
          executar(criar, () => chamar('drivePastas', { clienteId: id, marcaId: alvo.value || null }), 'Pastas prontas no Drive').then((r) => r && atualizar()));

        const ONDE = [['feed', 'Conteúdo Feed'], ['patrocinado', 'Patrocinados'], ['fotos', 'Fotos'], ['identidade', 'Identidade Visual'], ['contrato', 'Contrato'], ['site', 'Site']];
        const onde = h('select', {}, ONDE.map(([v, rot]) => h('option', { value: v }, rot)));
        const subir = h('button', { class: 'botao pequeno secundario' }, icone('subir'), 'Mandar arquivo');
        subir.addEventListener('click', () =>
          executar(subir, () => chamar('driveSubir', { clienteId: id, marcaId: alvo.value || null, onde: onde.value }), (r) => (r ? `${r.nome} no Drive` : 'Cancelado')).then((r) => r && atualizar()));

        const comPasta = marcasComPasta.filter((m) => m.drive && m.drive.url).concat(c.drive && c.drive.url ? [{ nome: c.nome, drive: c.drive }] : []);
        const links = comPasta.map((m) => {
          const b = h('button', { class: 'botao pequeno secundario' }, icone('abrir'), m.nome);
          b.addEventListener('click', () => chamar('abrirLink', { url: m.drive.url }));
          return b;
        });

        return h('section', { class: 'secao-gaveta', style: { '--i': 2 } }, h('h3', {}, 'Drive'),
          links.length ? h('div', { class: 'botoes', style: { 'margin-bottom': '10px' } }, links) : h('p', { class: 'dica' }, 'Sem pastas ainda. O app cria Material Apoio, Criativos e Documentos do jeito que você organiza.'),
          h('div', { class: 'caixa' },
            h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Marca', alvo), h('label', { class: 'campo' }, 'Mandar para', onde)),
            h('div', { class: 'botoes' }, criar, subir)));
      })(),
      (c.contratos || []).length
        ? h('section', { class: 'secao-gaveta', style: { '--i': 1 } }, h('h3', {}, 'Contratos mensais'),
            h('ul', { class: 'historico' }, c.contratos.map((ct) =>
              h('li', {},
                h('strong', {}, ct.servico),
                ` — ${real(ct.valor)}/mês`,
                h('small', {}, [ct.marca, `dia ${ct.diaCobranca}`, ct.atrasados ? `${ct.atrasados} em atraso` : '', ct.status !== 'ativo' ? ct.status : ''].filter(Boolean).join(' · '))))))
        : null,
      (() => {
        const tipo = h('select', {}, [['reativar', 'Reativar'], ['oportunidade', 'Como está indo'], ['depoimento', 'Pedir depoimento']].map(([v, rot]) => h('option', { value: v }, rot)));
        const data = h('input', { type: 'date' });
        const marcar = h('button', { class: 'botao pequeno' }, icone('mais'), 'Marcar toque');
        marcar.addEventListener('click', () =>
          executar(marcar, () => chamar('toqueNovo', { clienteId: id, tipo: tipo.value, data: data.value || null }), 'Toque marcado').then((r) => r && atualizar()));

        const pendentes = (c.toques || []).map((x) =>
          h('li', {},
            h('strong', {}, ROTULO_TOQUE[x.tipo] || x.rotulo),
            h('small', {}, dataCurta(x.quando)),
            h('div', { class: 'botoes', style: { 'margin-top': '6px' } }, botoesToque(x.id, atualizar))));

        return h('section', { class: 'secao-gaveta', style: { '--i': 2 } }, h('h3', {}, 'Régua de toques'),
          pendentes.length ? h('ul', { class: 'historico' }, pendentes) : h('p', { class: 'dica' }, 'Nada marcado. Eles nascem sozinhos ao publicar uma proposta e ao quitar um projeto.'),
          h('div', { class: 'caixa', style: { 'margin-top': '10px' } },
            h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Tipo', tipo), h('label', { class: 'campo' }, 'Quando (opcional)', data)),
            marcar));
      })(),
      c.propostas.length ? h('section', { class: 'secao-gaveta', style: { '--i': 2 } }, h('h3', {}, 'Propostas'), h('div', { class: 'botoes' }, c.propostas.map((n) => h('button', { class: 'botao secundario pequeno', onclick: () => abrirProposta(n) }, n)))) : null,
      h('section', { class: 'secao-gaveta', style: { '--i': 2 } }, h('h3', {}, 'Histórico'), historico.length ? h('ul', { class: 'historico' }, historico.map((x) => h('li', {}, h('strong', {}, x.titulo), x.texto ? ` — ${x.texto}` : '', h('small', {}, x.data)))) : h('p', { class: 'dica' }, 'Nenhum contato registrado ainda.'), h('div', { class: 'linha-acao' }, h('label', { class: 'campo' }, 'Nova nota', nota), anotar)),
      h('section', { class: 'secao-gaveta', style: { '--i': 3 } }, h('h3', {}, 'Dados'), h('div', { class: 'caixa' },
        h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Nome', campos.nome), h('label', { class: 'campo' }, 'Empresa', campos.empresa)),
        h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'WhatsApp', campos.contato), h('label', { class: 'campo' }, 'Instagram', campos.instagram), h('label', { class: 'campo' }, 'Cidade', campos.cidade)),
        h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Etapa', etapa)),
        h('div', { class: 'opcoes-marcar', style: { margin: '10px 0' } }, marcaPessoal),
        h('div', { class: 'botoes' }, salvar, arquivar, apagar))),
      (c.movimentos || []).length
        ? h('section', { class: 'secao-gaveta', style: { '--i': 4 } }, h('h3', {}, 'Como ele andou'),
            h('ul', { class: 'historico' }, c.movimentos.map((m) => h('li', {}, `${d.rotulos[m.de] || m.de} → ${d.rotulos[m.para] || m.para}`, h('small', {}, quando(m.em))))))
        : null,
    ],
  });
}

// ── OPERAÇÃO (o painel do item 12) ───────────────────────────────────────────

/**
 * Para onde cada número leva — o plano exige que clicar em "3 demandas atrasadas" abra
 * exatamente essas três.
 */
function irParaOperacao(l) {
  if (l.destino === 'equipe') {
    filtroProjetos.visao = 'equipe';
    filtroProjetos.demanda = null;
    return irPara('projetos');
  }
  if (l.destino === 'projetos') {
    filtroProjetos.visao = l.filtro ? 'demandas' : 'projetos';
    filtroProjetos.aberto = null;
    const f = l.filtro || {};
    filtroProjetos.demanda = f.atrasadas ? { atrasadas: true } : f.hoje ? { hoje: true } : f.etapa ? { etapa: f.etapa } : null;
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
    h('button', { class: 'botao secundario', onclick: () => chamar('assistente', { id: s.id }).then(mostrar) }, s.rotulo)));
  const mostrar = (r) => {
    if (!r) return;
    if (!r.entendeu) return resposta.replaceChildren(h('p', { class: 'dica', style: { margin: '0 0 8px' } }, campo.value.trim() ? 'Ainda não sei responder isso. Sei estas:' : 'Sei responder estas:'), botoesDe(r.sugestoes));
    resposta.replaceChildren(grupo(r.titulo, r.linhas.length
      ? emLinhas(r.linhas.map((l) => [h('div', { class: 'estica' }, l.destino ? nomeLink(l.texto, () => { fecharGaveta(); irParaOperacao({ destino: l.destino, filtro: l.filtro }); }) : l.texto)]))
      : h('p', { class: 'dica', style: { margin: 0 } }, r.vazio)),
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
      ['Na mesa', p.vendas.naMesa.unico || p.vendas.naMesa.mensal ? dinheiroDuplo(p.vendas.naMesa) : '—'],
      ['Aceites para confirmar', String(p.vendas.aguardandoAceite), p.vendas.aguardandoAceite > 0],
      ['Valor médio', d.numeros.ticketMedioUnico ? real(d.numeros.ticketMedioUnico) : '—'],
      ['Abertas pelo cliente', `${p.vendas.abertasPeloCliente} de ${p.vendas.enviadas}`],
      ['Conversão', p.vendas.conversao === null ? '—' : `${p.vendas.conversao}%`],
      ['Clientes novos na fila', String(p.vendas.clientesNovos)],
    ]),
    bloco('Produção', 'projetos', [
      ['Projetos ativos', String(p.projetos.ativos)],
      ['Demandas abertas', String(p.projetos.demandasAbertas)],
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
            h('small', { class: x.atrasadas || x.parado >= 7 ? 'perigo-texto' : '' }, [x.atrasadas ? `${x.atrasadas} atrasadas` : '', x.semPrazo ? `${x.semPrazo} sem data` : '', `parado há ${x.parado} ${x.parado === 1 ? 'dia' : 'dias'}`].filter(Boolean).join(' · ')))])),
        h('p', { class: d.meu.placar.entregas ? 'sub' : 'sub perigo-texto', style: { margin: '8px 0 0' } }, d.meu.placar.frase),
      ], { fim: h('button', { class: 'link-suave', onclick: () => abrirPerguntas('meu') }, 'Ver os meus') })
    : null;
  const combinados = d.proximosToques.length
    ? grupo('Próximos contatos combinados', emLinhas(d.proximosToques.slice(0, 8).map((x) => [
        h('span', { class: 'data' }, diaEMes(x.quando)),
        h('div', { class: 'estica' }, nomeLink(x.cliente, () => abrirCliente(x.clienteId)), h('small', {}, [ROTULO_TOQUE[x.tipo] || x.rotulo, x.propostaNumero].filter(Boolean).join(' · ')))])))
    : null;

  return h('div', { class: 'tela' },
    cabeca('Operação', '', [
      h('button', { class: 'botao secundario', onclick: () => perguntarSobre({ titulo: 'Minha operação' }) }, icone('chat'), 'Perguntar ao Claude'),
      h('button', { class: 'botao secundario', onclick: () => abrirPerguntas() }, 'Perguntar'),
    ]),
    d.linhasDoPainel.length
      ? grupo('Pede ação agora', h('div', { class: 'pedindo' }, d.linhasDoPainel.map((l) =>
          h('button', { class: `aviso-painel u${l.urgencia}`, onclick: () => irParaOperacao(l) }, h('b', {}, String(l.valor)), l.rotulo))))
      : null,
    numerosEmFila([
      ['Na mesa', semCentavos(dinheiroDuplo(p.vendas.naMesa))],
      ['A receber de projetos', semCentavos(real(p.dinheiro.aReceberDeProjetos))],
      ['Por mês', semCentavos(real(p.dinheiro.recorrenteAtivo))],
      ['Demandas abertas', String(p.projetos.demandasAbertas)],
    ]),
    meu || combinados ? h('div', { class: 'grade duas' }, combinados, meu) : null,
    abreEFecha('Todos os números', blocos));
}

// ── PROJETOS E DEMANDAS ──────────────────────────────────────────────────────

const filtroProjetos = { status: 'aberto', aberto: null, visao: 'projetos', demanda: null, designerId: undefined, busca: '' };

async function abrirProjeto(id, briefingId = null) {
  filtroProjetos.aberto = id;
  filtroProjetos.visao = 'projetos';
  await irPara('projetos');
  const cartao = briefingId ? document.getElementById(`briefing-${briefingId}`) : null;
  if (!cartao) return;
  cartao.scrollIntoView({ block: 'start', behavior: 'smooth' });
}
const CLASSE_PRIORIDADE = { normal: '', alta: 'alerta', urgente: 'perigo' };
const ESTADOS_VERSAO = { rascunho: 'rascunho', aguardando: 'com o cliente', aprovado: 'aprovada', alteracao: 'pediu mudança' };
// Os formatos de peça (social media) e o dono padrão de toda demanda — os mesmos nomes do
// núcleo, escritos aqui porque a janela não alcança o núcleo, só a ponte.
const FORMATOS = { estatico: 'Estático', carrossel: 'Carrossel', 'capa-reels': 'Capa de Reels', storys: 'Storys' };
const formatosDe = (d) => (d.formatos || []).map((f) => FORMATOS[f]).filter(Boolean).join(' + ');
const responsavelPadrao = () => MARCA_DO_APP.eu;
const dataISO = (texto) => {
  const m = String(texto || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
};

async function telaProjetos() {
  const d = await chamar('projetos', { status: filtroProjetos.status });
  if (filtroProjetos.aberto) {
    let projeto = d.lista.find((p) => p.id === filtroProjetos.aberto);
    if (!projeto) {
      const todos = await chamar('projetos', { status: null });
      projeto = todos.lista.find((p) => p.id === filtroProjetos.aberto);
      if (projeto) return quadroDoProjeto(projeto, todos);
    }
    if (projeto) return quadroDoProjeto(projeto, d);
    filtroProjetos.aberto = null;
  }

  const filtro = (rotulo, valor) => {
    const b = h('button', { class: `botao pequeno ${filtroProjetos.status === valor ? '' : 'secundario'}` }, rotulo);
    b.addEventListener('click', () => { filtroProjetos.status = valor; recarregar(); });
    return b;
  };

  /**
   * "Minha operação" — o quadro de números do item 7, todos clicáveis.
   *
   * O plano é explícito: "ao clicar em 3 demandas atrasadas, abrir exatamente essas 3". Então
   * cada número troca a visão para a lista já filtrada, em vez de só informar.
   */
  const op = d.operacao;
  const numero = (rotulo, valor, filtroDemandas, classe = 'grafite') => {
    const el = h('div', { class: `selo ${classe}`, style: { cursor: 'pointer' } }, h('small', {}, rotulo), h('strong', {}, String(valor)), h('span', {}, 'clique para ver'));
    el.addEventListener('click', () => {
      if (!valor) return;
      filtroProjetos.visao = 'demandas';
      filtroProjetos.demanda = filtroDemandas;
      recarregar();
    });
    return el;
  };

  const operacao = h('div', { class: 'grade quatro', style: { 'margin-bottom': '16px' } },
    numero('Demandas abertas', op.demandasAbertas, {}, 'grafite'),
    numero('Comigo', op.comigo, { designerId: null }, ''),
    numero('Com designers', op.comDesigners, { comDesigner: true }, ''),
    numero('Atrasadas', op.atrasadas, { atrasadas: true }, op.atrasadas ? 'perigo' : 'grafite'));

  const abas = h('div', { class: 'abas', style: { margin: '0 0 16px' } },
    ...[['projetos', 'Projetos'], ['demandas', 'Demandas'], ['equipe', 'Equipe']].map(([id, rotulo]) =>
      h('button', { class: filtroProjetos.visao === id ? 'ativo' : '', onclick: () => { filtroProjetos.visao = id; filtroProjetos.demanda = id === 'demandas' ? filtroProjetos.demanda : null; recarregar(); } }, rotulo)));

  if (filtroProjetos.visao === 'demandas') return listaDeDemandas(d, abas, operacao);
  if (filtroProjetos.visao === 'equipe') return telaEquipe(d, abas, operacao);

  const cartao = (p, i) => {
    const a = p.andamento;
    return h('div', { class: 'cartao-contrato', style: { '--i': i }, onclick: () => { filtroProjetos.aberto = p.id; recarregar(); } },
      h('div', { class: 'topo' },
        h('div', {}, h('strong', {}, p.nome), h('span', {}, p.cliente)),
        h('div', { style: { 'text-align': 'right' } }, h('strong', {}, `${a.prontas}/${a.total}`), h('span', {}, 'prontas'))),
      h('div', { style: { 'margin-top': '10px' } }, h('div', { class: 'barra' }, h('i', { style: { width: `${a.porcento}%` } }))),
      h('div', { class: 'linha-ciclo' },
        p.prazo ? h('span', { class: `etiqueta ${a.atrasado ? 'perigo' : ''}` }, `prazo ${dataCurta(p.prazo).slice(0, 5)}`) : null,
        a.comCliente ? h('span', { class: 'etiqueta azul' }, `${a.comCliente} com o cliente`) : null,
        a.fazendo ? h('span', { class: 'etiqueta' }, `${a.fazendo} em produção`) : null,
        a.atrasadas ? h('span', { class: 'etiqueta perigo' }, `${a.atrasadas} atrasada${a.atrasadas === 1 ? '' : 's'}`) : null,
        p.status !== 'aberto' ? h('span', { class: 'etiqueta' }, d.status[p.status]) : null));
  };

  const novo = h('button', { class: 'botao chamar' }, icone('mais'), 'Novo projeto');
  novo.addEventListener('click', () => novoProjeto(d));

  const buscaDeProjetos = (() => {
    const campo = h('input', { type: 'search', value: filtroProjetos.busca || '', placeholder: 'Buscar por projeto ou cliente…' });
    campo.addEventListener('input', () => { filtroProjetos.busca = campo.value; recarregar(); });
    return h('div', { class: 'barra-filtros' }, h('label', { class: 'campo busca-filtro' }, '', campo));
  })();
  const termo = String(filtroProjetos.busca || '').trim().toLowerCase();
  const visiveis = termo ? d.lista.filter((p) => `${p.nome} ${p.cliente || ''}`.toLowerCase().includes(termo)) : d.lista;

  return h('div', { class: 'tela' },
    cabeca('Projetos', `${d.quantos.aberto} ${d.quantos.aberto === 1 ? 'aberto' : 'abertos'} · ${d.quantos.concluido} ${d.quantos.concluido === 1 ? 'concluído' : 'concluídos'}`, [botaoCriarInstagram(d), novo].filter(Boolean)),
    operacao,
    abas,
    h('div', { class: 'filtros' }, filtro('Abertos', 'aberto'), filtro('Pausados', 'pausado'), filtro('Concluídos', 'concluido'), filtro('Todos', null)),
    d.lista.length > 3 ? buscaDeProjetos : null,
    d.propostasSemProjeto.length
      ? h('section', { class: 'cartao', style: { '--i': 0, 'margin-bottom': '16px' } },
          h('h2', {}, 'Propostas fechadas sem projeto'),
          h('p', { class: 'dica' }, 'Abra o projeto para listar o que precisa ser feito.'),
          h('div', { class: 'botoes' }, d.propostasSemProjeto.map((p) => {
            const b = h('button', { class: 'botao secundario pequeno' }, `${p.numero} · ${p.cliente}`);
            b.addEventListener('click', () => executar(b, () => chamar('projetoDaProposta', { numero: p.numero }), 'Projeto aberto').then((r) => r && recarregar()));
            return b;
          })))
      : null,
    visiveis.length
      ? h('div', { class: 'grade tres' }, visiveis.map(cartao))
      : d.lista.length
        ? h('div', { class: 'vazio' }, h('strong', {}, 'Nenhum resultado por aqui'), 'Tente outro nome ou limpe a busca.')
        : h('div', { class: 'vazio' }, h('strong', {}, 'Nenhum projeto aqui'), 'Os projetos nascem sozinhos quando você confirma o fechamento de uma proposta.'));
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
    rotulo: 'Projeto',
    titulo: `Configurar: ${p.nome}`,
    subtitulo: 'O que foi decidido na criação e a vida mudou depois',
    miolo: [
      h('section', { class: 'secao-gaveta', style: { '--i': 0 } }, h('h3', {}, 'O projeto'),
        h('div', { class: 'caixa' },
          h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Nome', nome), h('label', { class: 'campo' }, 'Tipo', tipo)),
          h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Prazo', prazo), h('label', { class: 'campo' }, 'Situação', status)),
          h('label', { class: 'campo' }, 'Observação', observacao),
          h('p', { class: 'dica' }, 'Trocar o tipo não refaz as demandas — o roteiro só vale no nascimento do projeto.'))),
      h('section', { class: 'secao-gaveta', style: { '--i': 1 } }, h('h3', {}, 'De quem é'),
        h('div', { class: 'caixa' },
          h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Cliente', cliente), h('label', { class: 'campo' }, 'Marca', marca)),
          h('label', { class: 'escolha', style: { 'margin-top': '10px' } }, pessoal,
            h('div', { class: 'texto' }, h('strong', {}, 'É um projeto meu'), h('small', {}, 'Entra na cobrança mais dura, a que ninguém faz por você.'))),
          h('p', { class: 'dica' }, 'Mudou de cliente? A marca antiga sai junto — ela era do dono anterior.'))),
    ],
    pe: [salvar],
  });
}

/** O quadro de um projeto: as demandas por etapa, arrastáveis. */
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
      : h('div', { class: 'sem-print' }, r.tipo === 'link' && rede(r.url) ? 'sem print — a rede pede login' : 'sem print');
  };

  const cartao = (r, i) => {
    const aproveitar = h('input', { type: 'text', value: r.aproveitar || '', placeholder: 'o que aproveitar (a paleta, o topo com vídeo…)' });
    // Salva ao sair do campo, como o resto da ficha — só se mudou.
    aproveitar.addEventListener('change', () =>
      executar(null, () => chamar('projetoReferenciaEditar', { id: p.id, refId: r.id, aproveitar: aproveitar.value }), 'Referência salva'));

    const abrirRef = h('button', { class: 'botao pequeno secundario', title: r.tipo === 'imagem' ? 'Abre a imagem' : 'Abre no navegador' }, icone('abrir'), r.tipo === 'imagem' ? 'Abrir' : 'Abrir link');
    abrirRef.addEventListener('click', () => executar(abrirRef, () => chamar('projetoReferenciaAbrir', { id: p.id, refId: r.id }), null));

    const print = r.tipo === 'link' && !rede(r.url) ? h('button', { class: 'botao pequeno secundario', title: 'Tira o print da primeira tela de novo' }, icone('refazer'), r.print ? 'Refazer print' : 'Tirar print') : null;
    if (print) print.addEventListener('click', () => executar(print, () => chamar('projetoReferenciaPrint', { id: p.id, refId: r.id }), 'Print novo').then((x) => x && recarregar()));

    const tirar = h('button', { class: 'botao pequeno perigo', title: 'Tirar das referências' }, icone('lixo'));
    tirar.addEventListener('click', async () => {
      if (!await confirmarNaTela(`Tirar esta referência?${r.origem === 'briefing' ? ' Ela veio do briefing e não volta mais de lá.' : ''}`)) return;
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

  const link = h('button', { class: 'botao pequeno' }, icone('link'), 'Adicionar link');
  link.addEventListener('click', () =>
    perguntar({ titulo: 'Referência por link', rotulo: 'O link (site, post ou perfil)', dica: 'https://…', confirmar: 'Adicionar' }).then((url) => {
      if (!url) return;
      perguntar({ titulo: 'O que aproveitar', rotulo: 'O que olhar nessa referência?', dica: 'a paleta, o topo com vídeo…', permitirVazio: true, confirmar: 'Salvar' }).then((aproveitar) => {
        if (aproveitar === null) return;
        executar(link, () => chamar('projetoReferenciaLink', { id: p.id, url, aproveitar }), (r) => (r.print ? 'Referência guardada, com print' : `Referência guardada — ${r.motivo}`)).then((r) => r && recarregar());
      });
    }));

  const imagem = h('button', { class: 'botao pequeno secundario' }, icone('mais'), 'Adicionar imagem');
  imagem.addEventListener('click', () =>
    perguntar({ titulo: 'Referência por imagem', rotulo: 'O que aproveitar nessa imagem?', dica: 'a paleta, a tipografia…', permitirVazio: true, confirmar: 'Escolher a imagem' }).then((aproveitar) => {
      if (aproveitar === null) return;
      executar(imagem, () => chamar('projetoReferenciaImagem', { id: p.id, aproveitar }), (r) => (r ? 'Imagem guardada' : 'Cancelado')).then((r) => r && recarregar());
    }));

  return h('section', { class: 'cartao', style: { '--i': 0, 'margin-bottom': '16px' } },
    h('h2', {}, `Referências${refs.length ? ` (${refs.length})` : ''}`),
    refs.length
      ? h('div', { class: 'referencias' }, refs.map(cartao))
      : h('p', { class: 'dica' }, 'Nenhuma referência. Link de site ganha print sozinho; os links de gosto do briefing do cliente entram aqui quando ele responde.'),
    h('div', { class: 'botoes', style: { 'margin-top': '10px' } }, link, imagem));
}

function quadroDoProjeto(p, d) {
  const a = p.andamento;

  const voltar = h('button', { class: 'botao secundario' }, icone('esquerda'), 'Projetos');
  voltar.addEventListener('click', () => { filtroProjetos.aberto = null; recarregar(); });

  const configurar = h('button', { class: 'botao secundario' }, icone('engrenagem'), 'Configurar');
  configurar.addEventListener('click', () => configurarProjeto(p, d));

  const nova = h('button', { class: 'botao chamar' }, icone('mais'), 'Nova demanda');
  nova.addEventListener('click', () => {
    /**
     * Antes ela perguntava só a data e o formato, e o conteúdo tinha que ser escrito depois,
     * abrindo a peça de novo. Quem está cadastrando conteúdo já tem o assunto e o roteiro na
     * mão: o lugar de escrever é aqui, agora.
     */
    const ehSocial = p.tipo === 'social';
    const titulo = h('input', { type: 'text', placeholder: ehSocial ? 'o assunto da peça' : 'Aplicações, Reels de lançamento…' });
    const descricao = h('textarea', { rows: 8, placeholder: ehSocial ? 'o roteiro, os cards, a legenda…' : 'o que precisa ter' });
    const textoArte = h('textarea', { rows: 4, placeholder: 'Card 1: o texto do primeiro card\nCard 2: …' });
    const prazo = h('input', { type: 'date', value: ehSocial ? hojeISO() : '' });
    const responsavel = h('input', { type: 'text', placeholder: `quem faz (em branco: ${responsavelPadrao()})` });
    const prioridade = h('select', {}, ['normal', 'alta', 'urgente'].map((x) => h('option', { value: x }, x)));
    const marcados = new Set(ehSocial ? ['estatico'] : []);
    const caixas = Object.entries(FORMATOS).map(([v, rot]) => {
      const caixa = h('input', { type: 'checkbox', checked: marcados.has(v) });
      caixa.addEventListener('change', () => (caixa.checked ? marcados.add(v) : marcados.delete(v)));
      return h('label', { class: 'escolha' }, caixa, h('div', { class: 'texto' }, h('strong', {}, rot)));
    });
    const caixaFormatos = h('div', { class: 'opcoes-marcar' }, caixas);

    const rascunho = ligarRascunho(`nova-demanda:${p.id}`, {
      titulo,
      descricao,
      textoArte,
      prazo,
      responsavel,
      prioridade,
      formatos: {
        el: caixaFormatos,
        ler: () => [...marcados],
        aplicar: (lista) => {
          marcados.clear();
          for (const f of lista) marcados.add(f);
          for (const caixa of caixaFormatos.querySelectorAll('input')) {
            const rotulo = caixa.parentElement.textContent.trim();
            const valor = Object.entries(FORMATOS).find(([, r]) => r === rotulo);
            caixa.checked = Boolean(valor && marcados.has(valor[0]));
          }
        },
      },
    }, { volateis: ['prazo'] });

    const cadastrar = h('button', { class: 'botao chamar' }, icone('check'), 'Cadastrar');
    cadastrar.addEventListener('click', () =>
      executar(cadastrar, () => chamar('projetoDemanda', {
        id: p.id,
        titulo: titulo.value,
        descricao: descricao.value,
        textoArte: ehSocial ? textoArte.value : '',
        prazo: prazo.value || null,
        responsavel: responsavel.value,
        prioridade: prioridade.value,
        formatos: [...marcados],
      }), (r) => `${r} criada`).then((r) => r && (rascunho.limpar(), fecharGaveta(), recarregar())));

    abrirGaveta({
      rotulo: p.nome,
      titulo: 'Nova demanda',
      subtitulo: ehSocial ? 'O assunto, o roteiro e a data — tudo de uma vez' : 'O que precisa ser feito, e para quando',
      miolo: [
        h('section', { class: 'secao-gaveta', style: { '--i': 0 } }, h('h3', {}, 'A peça'),
          h('div', { class: 'caixa' },
            h('label', { class: 'campo', style: { 'margin-bottom': '10px' } }, ehSocial ? 'Assunto' : 'Título', titulo),
            h('label', { class: 'campo', style: { 'margin-bottom': '10px' } }, ehSocial ? 'Roteiro e legenda' : 'Descrição', descricao),
            ehSocial ? h('label', { class: 'campo', style: { 'margin-bottom': '10px' } }, 'Texto da arte (opcional)', textoArte) : null,
            ehSocial ? h('div', { class: 'campo', style: { 'margin-bottom': '10px' } }, 'O que é (pode marcar mais de um)', caixaFormatos) : null,
            h('div', { class: 'linha-campos' },
              h('label', { class: 'campo' }, ehSocial ? 'Publica em' : 'Prazo', prazo),
              h('label', { class: 'campo' }, 'Responsável', responsavel),
              h('label', { class: 'campo' }, 'Prioridade', prioridade)),
            avisoDeRascunho(rascunho))),
        h('section', { class: 'secao-gaveta', style: { '--i': 1 } }, h('h3', {}, 'De onde vem o conteúdo'),
          h('p', { class: 'dica' }, 'Já tem o texto pronto num documento? Feche isto e use "Colar conteúdo" — ele lê o roteiro inteiro e preenche a peça.')),
      ],
      pe: [cadastrar],
    });
    titulo.focus();
  });

  /**
   * Mandar as peças para o cliente aprovar.
   */
  const prontasParaEnviar = p.demandas.filter((x) => (x.versoes || []).some((v) => v.estado === 'rascunho'));
  const enviar = h('button', { class: 'botao chamar' }, icone('link'), `Mandar ${prontasParaEnviar.length} para aprovação`);
  enviar.addEventListener('click', () => {
    perguntar({ titulo: 'Mandar para aprovação', rotulo: 'Recado para o cliente (opcional)', dica: 'Olha com calma e me diz o que achou.', multilinha: true, permitirVazio: true, confirmar: 'Mandar' }).then((recado) => {
      if (recado === null) return;
      executar(enviar, async () => {
        const id = await chamar('aprovacaoNova', { projetoId: p.id, demandaIds: prontasParaEnviar.map((x) => x.id), recado });
        if (!id || id.erro) return id;
        return chamar('aprovacaoPublicar', { id });
      }, (pub) => (pub && pub.url ? 'No ar — mensagem copiada' : 'Enviado')).then((r) => {
        if (!r || !r.url) return;
        if (r.retidas && r.retidas.length) aviso(`Na página do cliente: ${r.retidas.map((x) => `${x.titulo} — ${x.motivo}`).join('; ')}. Confira a descrição.`, 'erro');
        chamar('copiar', { texto: r.mensagem ? r.mensagem.texto : r.url });
        if (r.mensagem && r.mensagem.whatsapp) {
          avisoComAcao('Mensagem copiada, com o link dentro.', 'Mandar pelo WhatsApp', () => chamar('abrirLink', { url: r.mensagem.whatsapp }));
        }
        recarregar();
      });
    });
  });

  const trazer = h('button', { class: 'botao secundario' }, icone('refazer'), 'Trazer respostas');
  trazer.addEventListener('click', () =>
    executar(trazer, () => chamar('aprovacaoSincronizar', {}), (lista) => (lista && lista.length ? `${lista.length} ${lista.length === 1 ? 'resposta nova' : 'respostas novas'}` : 'Nenhuma resposta nova ainda')).then((r) => {
      if (r === undefined) return;
      avisarDoDrive(r);
      recarregar();
    }));

  const colar = h('button', { class: 'botao secundario' }, icone('documento'), 'Colar conteúdo');
  colar.addEventListener('click', () => {
    perguntar({ titulo: 'Colar conteúdo', rotulo: 'Cole o texto da peça', multilinha: 12, dica: 'O roteiro, o conceito, os cards…', confirmar: 'Ler', chave: `colar:${p.id}` }).then(async (texto) => {
      if (!texto) return;
      const peca = await executar(null, () => chamar('pautaUmaPeca', { texto }), null);
      // Só agora o rascunho pode ir embora: se a leitura falhou, o texto colado continua lá.
      if (peca) {
        limparRascunho(`colar:${p.id}`);
        revisarPeca(p, peca, texto);
      }
    });
  });

  /** Desfaz uma importação que veio errada: só some o que não tem nada dentro. */
  const limpar = h('button', { class: 'botao pequeno secundario' }, icone('lixo'), 'Limpar vazias');
  limpar.addEventListener('click', async () => {
    const r = await chamar('projetoLimpar', { id: p.id, mesmo: false });
    if (!r || !r.vazias.length) return aviso('Nenhuma demanda vazia neste projeto.');
    if (!await confirmarNaTela(`${r.vazias.length} demandas não têm nada dentro (sem prazo, formato, comentário, arquivo ou versão).\n\nApagar?`)) return;
    executar(limpar, () => chamar('projetoLimpar', { id: p.id, mesmo: true }), (x) => `${x.apagadas.length} apagadas`).then((x) => x && recarregar());
  });

  /**
   * O mês inteiro de uma vez (item 16) — o app distribui as datas e os formatos.
   */
  const calendario = h('button', { class: 'botao secundario' }, icone('relogio'), 'Montar o mês');
  calendario.addEventListener('click', async () => {
    const proximo = (() => {
      const [ano, mes] = hojeISO().slice(0, 7).split('-').map(Number);
      return mes === 12 ? `${ano + 1}-01` : `${ano}-${String(mes + 1).padStart(2, '0')}`;
    })();
    const campoMes = h('input', { type: 'month', value: proximo });
    const quantas = h('input', { type: 'number', min: '1', max: '31', value: '12' });
    const cadencia = h('select', {}, [['tres-semana', '3x por semana (seg, qua, sex)'], ['duas-semana', '2x por semana (ter, qui)'], ['diario', 'Todo dia útil'], ['todos', 'Qualquer dia']].map(([v, r]) => h('option', { value: v }, r)));
    const porFormato = { estatico: h('input', { type: 'number', min: '0', value: '8' }), carrossel: h('input', { type: 'number', min: '0', value: '2' }), storys: h('input', { type: 'number', min: '0', value: '2' }), 'capa-reels': h('input', { type: 'number', min: '0', value: '0' }) };
    const previa = h('div', { class: 'caixa', style: { 'max-height': '260px', overflow: 'auto' } });

    const lerMistura = () => Object.fromEntries(Object.entries(porFormato).map(([k, el]) => [k, Number(el.value) || 0]));
    const pedido = () => ({ id: p.id, mes: campoMes.value, quantas: Number(quantas.value), mistura: lerMistura(), cadencia: cadencia.value });
    const desenhar = async () => {
      const r = await chamar('calendarioVer', pedido());
      if (!r) return;
      previa.replaceChildren(
        h('ul', { class: 'historico' }, [
          ...r.jaExistem.map((d) => h('li', {}, h('strong', {}, dataCurta(d.prazo)), ' — ', h('span', { class: 'etiqueta' }, 'já está no quadro'), ` ${d.titulo}`)),
          ...r.pecas.map((x) => h('li', {}, h('strong', {}, dataCurta(x.data)), ' — ', x.formatos.map((f) => FORMATOS[f]).join(' + ') || 'sem formato')),
        ]),
      );
    };
    for (const el of [campoMes, quantas, cadencia, ...Object.values(porFormato)]) el.addEventListener('change', desenhar);

    const copiar = h('button', { class: 'botao chamar' }, icone('chat'), 'Copiar o prompt');
    copiar.addEventListener('click', () =>
      executar(copiar, () => chamar('calendarioPrompt', pedido()), (r) => `${r.caracteres} caracteres copiados — cole no Claude`)
        .then((r) => r && promptDoMes(r, pedido())));

    abrirGaveta({
      rotulo: 'Conteúdo',
      titulo: 'Montar o mês',
      subtitulo: 'O app monta as datas e os formatos, e escreve o pedido para a IA',
      miolo: [
        h('section', { class: 'secao-gaveta', style: { '--i': 0 } }, h('h3', {}, 'Como publicar'),
          h('div', { class: 'caixa' },
            h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Mês', campoMes), h('label', { class: 'campo' }, 'Quantas peças', quantas), h('label', { class: 'campo' }, 'Cadência', cadencia)),
            h('div', { class: 'linha-campos', style: { 'margin-top': '10px' } },
              h('label', { class: 'campo' }, 'Estáticos', porFormato.estatico),
              h('label', { class: 'campo' }, 'Carrosséis', porFormato.carrossel),
              h('label', { class: 'campo' }, 'Storys', porFormato.storys),
              h('label', { class: 'campo' }, 'Capas de Reels', porFormato['capa-reels'])))),
        h('section', { class: 'secao-gaveta', style: { '--i': 1 } }, h('h3', {}, 'Como vai ficar'), previa,
          h('p', { class: 'dica' }, 'Nada é criado agora. Copie o prompt, leve na IA e volte com a resposta no "Colar conteúdo" — o mês entra de uma vez, já com assunto e roteiro.')),
      ],
      pe: [copiar],
    });
    desenhar();
  });

  const pasta = h('button', { class: 'botao secundario' }, icone('abrir'), p.drive && p.drive.url ? 'Abrir a pasta' : 'Pasta no Drive');
  pasta.addEventListener('click', () => {
    if (p.drive && p.drive.url) return chamar('abrirLink', { url: p.drive.url });
    executar(pasta, () => chamar('projetoPasta', { id: p.id }), 'Pasta ligada no Drive').then((r) => r && recarregar());
  });

  /**
   * FINALIZAR PROJETO — item 11 do plano.
   */
  const perguntarProjeto = h('button', { class: 'botao secundario' }, icone('chat'), 'Perguntar');
  perguntarProjeto.addEventListener('click', () => perguntarSobre({ clienteId: p.clienteId, projetoId: p.id, titulo: p.nome }));

  const concluir = h('button', { class: p.status === 'concluido' ? 'botao secundario' : 'botao chamar' }, icone('check'), p.status === 'concluido' ? 'Reabrir' : 'Finalizar projeto');
  concluir.addEventListener('click', async () => {
    if (p.status === 'concluido') {
      return executar(concluir, () => chamar('projetoEditar', { id: p.id, campos: { status: 'aberto' } }), 'Projeto reaberto').then((r) => r && recarregar());
    }
    const avisos = await chamar('projetoAvisos', { id: p.id });
    if (Array.isArray(avisos) && avisos.length && !await confirmarNaTela(`Antes de finalizar:\n\n• ${avisos.join('\n• ')}\n\nFinalizar mesmo assim?`)) return;
    const comArquivos = await confirmarNaTela('Quer escolher agora os arquivos finais para subir na pasta de entrega?', { sim: 'Escolher os arquivos', nao: 'Finalizar sem subir' });
    executar(concluir, () => chamar('projetoFinalizar', { id: p.id, comArquivos }), (r) => (r ? `${r.nome} entregue${r.subidos ? ` · ${r.subidos} arquivo(s) no Drive` : ''} · pós-venda marcado` : 'Cancelado')).then((r) => {
      if (!r) return;
      if (r.mensagem) chamar('copiar', { texto: r.mensagem.texto });
      recarregar();
    });
  });

  const cartaoDemanda = (dem, k) => {
    const cartao = h('div', { class: 'ficha-cliente', style: { '--i': k }, draggable: true, onclick: () => abrirDemanda(p.id, dem.id) },
      h('strong', {}, dem.titulo),
      h('span', {}, [dem.quemFaz || responsavelPadrao(), formatosDe(dem)].filter(Boolean).join(' · ')),
      h('div', { class: 'linha-ciclo' },
        dem.prioridade !== 'normal' ? h('span', { class: `etiqueta ${CLASSE_PRIORIDADE[dem.prioridade]}` }, dem.prioridade) : null,
        dem.prazo ? h('span', { class: `etiqueta ${dem.prazo < hojeISO() && dem.etapa !== 'pronto' ? 'perigo' : ''}` }, dataCurta(dem.prazo).slice(0, 5)) : null,
        dem.comentarios.length ? h('span', { class: 'etiqueta' }, `${dem.comentarios.length} 💬`) : null,
        dem.arquivos.length ? h('span', { class: 'etiqueta' }, `${dem.arquivos.length} 📎`) : null));

    cartao.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/plain', dem.id);
      e.dataTransfer.effectAllowed = 'move';
      cartao.classList.add('arrastando');
    });
    cartao.addEventListener('dragend', () => cartao.classList.remove('arrastando'));
    return cartao;
  };

  const coluna = (etapa, i) => {
    const deles = p.demandas.filter((x) => x.etapa === etapa);
    const col = h('div', { class: 'coluna', dados: { etapa }, style: { '--i': i } },
      h('h3', {}, d.rotulos[etapa], h('span', {}, String(deles.length))),
      deles.map(cartaoDemanda));

    col.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; col.classList.add('alvo'); });
    col.addEventListener('dragleave', () => col.classList.remove('alvo'));
    col.addEventListener('drop', (e) => {
      e.preventDefault();
      col.classList.remove('alvo');
      const demandaId = e.dataTransfer.getData('text/plain');
      if (!demandaId) return;
      executar(null, () => chamar('projetoMover', { id: p.id, demandaId, etapa }), `${d.rotulos[etapa]}`).then((r) => r && recarregar());
    });
    return col;
  };

  /**
   * Avisa, não tranca — às vezes o combinado veio por áudio e o briefing é formalidade.
   */
  const esperando = p.aguardandoBriefing;
  const tarja = esperando
    ? h('div', { class: 'tarja-briefing' },
        h('strong', {}, esperando.enviado ? `Briefing ainda não respondido${esperando.dias ? ` — ${esperando.dias} ${esperando.dias === 1 ? 'dia' : 'dias'} esperando` : ''}` : 'Briefing ainda não foi enviado'),
        h('span', {}, 'Identidade visual começa depois do briefing: é ele que faz o projeto sair com a cara do cliente, e não com a sua.'),
        esperando.url
          ? (() => {
              const b = h('button', { class: 'botao pequeno secundario' }, icone('copiar'), 'Copiar o link do briefing');
              b.addEventListener('click', () => executar(b, () => chamar('copiar', { texto: esperando.url }), 'Link do briefing copiado'));
              return b;
            })()
          : null)
    : null;

  const docs = h('button', { class: 'botao secundario' }, icone('documento'), 'Documentos');
  docs.addEventListener('click', async () => {
    const d2 = await chamar('documentos');
    const mes = h('input', { type: 'month', value: hojeISO().slice(0, 7) });

    const linhaTipo = (tipo, def) => {
      const b = h('button', { class: 'botao pequeno' }, icone('documento'), def.rotulo);
      b.addEventListener('click', () =>
        executar(b, () => chamar('documentoGerar', { projetoId: p.id, tipo, mes: tipo === 'relatorio' ? `${mes.value}` : undefined }),
          (r) => `${r.titulo} pronto${r.drive ? ' — e no Drive do cliente' : ''}`).then((r) => r && recarregar()));
      return h('li', {}, h('strong', {}, def.rotulo), def.interno ? h('span', { class: 'etiqueta', style: { 'margin-left': '6px' } }, 'interno') : null,
        tipo === 'relatorio' ? h('div', { style: { margin: '6px 0' } }, h('label', { class: 'campo' }, 'Mês', mes)) : null,
        h('div', { class: 'botoes', style: { 'margin-top': '6px' } }, b));
    };

    const jaFeitos = (p.documentos || []).slice().reverse().map((x) => {
      const abrir_ = h('button', { class: 'botao pequeno secundario' }, icone('abrir'), x.drive ? 'Abrir no Drive' : 'Abrir o arquivo');
      abrir_.addEventListener('click', () =>
        executar(abrir_, () => (x.drive ? chamar('abrirLink', { url: x.drive }) : chamar('abrirArquivo', { caminho: x.arquivo })), null));
      return h('li', {}, h('strong', {}, x.titulo), h('small', {}, `${quando(x.em)}${x.drive ? ' · no Drive' : ' · só neste computador'}`),
        h('div', { class: 'botoes', style: { 'margin-top': '6px' } }, abrir_));
    });

    const naPasta = h('div', {});
    const buscar = h('button', { class: 'botao pequeno secundario' }, icone('refazer'), 'Ver o que está no Drive');
    buscar.addEventListener('click', () =>
      executar(buscar, () => chamar('driveArquivos', { clienteId: p.clienteId, marcaId: p.marcaId }), (r) => `${r.reduce((n, x) => n + x.arquivos.length, 0)} arquivos`)
        .then((r) => {
          if (!r) return;
          naPasta.replaceChildren(...r.map((grupo) => {
            const abrirPasta = h('button', { class: 'botao pequeno secundario' }, icone('abrir'), grupo.nome);
            abrirPasta.addEventListener('click', () => grupo.url && chamar('abrirLink', { url: grupo.url }));
            return h('div', { style: { 'margin-bottom': '10px' } },
              h('div', { class: 'botoes' }, abrirPasta),
              grupo.arquivos.length
                ? h('ul', { class: 'historico' }, grupo.arquivos.map((a) => {
                    const ab = h('button', { class: 'botao pequeno secundario' }, icone('abrir'), 'Abrir');
                    ab.addEventListener('click', () => a.link && chamar('abrirLink', { url: a.link }));
                    return h('li', {}, h('strong', {}, a.nome), h('small', {}, a.pasta ? 'pasta' : dataCurta(String(a.em || '').slice(0, 10))), h('div', { class: 'botoes', style: { 'margin-top': '6px' } }, ab));
                  }))
                : h('p', { class: 'dica' }, grupo.erro ? 'Pasta ainda não criada.' : 'Vazia.'));
          }));
        }));

    abrirGaveta({
      rotulo: p.nome,
      titulo: 'Documentos',
      subtitulo: 'O que o app monta a partir do que já está na base',
      miolo: [
        h('section', { class: 'secao-gaveta', style: { '--i': 0 } }, h('h3', {}, 'Gerar'),
          h('ul', { class: 'historico' }, Object.entries(d2.tipos).map(([tipo, def]) => linhaTipo(tipo, def)))),
        jaFeitos.length ? h('section', { class: 'secao-gaveta', style: { '--i': 1 } }, h('h3', {}, 'Já gerados'), h('ul', { class: 'historico' }, jaFeitos)) : null,
        h('section', { class: 'secao-gaveta', style: { '--i': 2 } }, h('h3', {}, 'Na pasta do cliente'),
          h('p', { class: 'dica' }, 'O que já está no Drive, sem sair daqui. O app não copia nada: só mostra e abre.'),
          h('div', { class: 'botoes' }, buscar), naPasta),
      ].filter(Boolean),
    });
  });

  return h('div', { class: 'tela', style: { 'max-width': 'none' } },
    cabeca(p.nome, `${p.cliente} · ${a.prontas} de ${a.total} prontas${p.prazo ? ` · prazo ${dataCurta(p.prazo)}` : ''}${a.atrasadas ? ` · ${a.atrasadas} atrasada(s)` : ''}`,
      [voltar, p.tipo === 'social' ? calendario : null, p.tipo === 'social' ? colar : null, prontasParaEnviar.length ? enviar : null, a.comCliente ? trazer : null, perguntarProjeto, docs, pasta, configurar, concluir, nova].filter(Boolean)),
    tarja,
    secaoBriefingsDoProjeto(p, d.roteirosDeBriefing || []),
    h('div', { class: 'botoes', style: { 'margin-bottom': '12px' } },
      p.demandas.length > 12 ? limpar : null,
      botaoApagar('este projeto', 'projetoApagar', { id: p.id }, () => { filtroProjetos.aberto = null; return irPara('projetos'); },
        { pergunta: `Apagar o projeto "${p.nome}"? As demandas, os comentários e os arquivos ligados a ele somem da base.` })),
    enviosDoProjeto(d, p),
    referenciasDoProjeto(p),
    h('div', { class: 'quadro' }, d.etapas.map(coluna)),
    h('p', { class: 'dica', style: { 'margin-top': '10px' } }, 'Arraste a demanda para mudar de etapa. Clique para ver comentários, arquivos e prazo.'));
}

/**
 * Tudo é editável: o título que saiu da primeira linha, o prazo que o app achou no meio do
 * texto e o que é a peça. O texto inteiro já vai na descrição — é lá que o roteiro serve.
 */
function revisarPeca(projeto, peca, textoCru) {
  const titulo = h('input', { type: 'text', value: peca.titulo });
  const prazo = h('input', { type: 'date', value: peca.prazo || '' });
  const descricao = h('textarea', { rows: 8 }, peca.descricao);

  const marcados = new Set(peca.formatos);
  const caixas = Object.entries(FORMATOS).map(([v, rot]) => {
    const caixa = h('input', { type: 'checkbox', checked: marcados.has(v) });
    caixa.addEventListener('change', () => (caixa.checked ? marcados.add(v) : marcados.delete(v)));
    return h('label', { class: 'escolha' }, caixa, h('div', { class: 'texto' }, h('strong', {}, rot)));
  });

  const cadastrar = h('button', { class: 'botao chamar' }, icone('check'), 'Cadastrar a demanda');
  cadastrar.addEventListener('click', () =>
    executar(cadastrar, () => chamar('projetoDemanda', {
      id: projeto.id,
      titulo: titulo.value,
      prazo: prazo.value || null,
      formatos: [...marcados],
      descricao: descricao.value,
    }), 'Demanda cadastrada').then((r) => r && (fecharGaveta(), recarregar())));

  const comoPauta = h('button', { class: 'botao pequeno secundario' }, 'São várias peças? Ver como pauta');
  comoPauta.addEventListener('click', async () => {
    const lido = await chamar('pautaLer', { texto: textoCru });
    if (lido) conferirPauta(projeto, lido);
  });

  abrirGaveta({
    rotulo: 'Nova peça',
    titulo: 'Confira antes de cadastrar',
    subtitulo: `${peca.linhas} linhas de conteúdo${peca.prazo ? ' · achei uma data no texto' : ' · nenhuma data no texto'}`,
    miolo: [
      h('section', { class: 'secao-gaveta', style: { '--i': 0 } }, h('h3', {}, 'A peça'),
        h('div', { class: 'caixa' },
          h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Título', titulo), h('label', { class: 'campo' }, 'Para quando', prazo)),
          h('div', { class: 'campo', style: { 'margin-top': '10px' } }, 'O que é (pode marcar mais de um)', h('div', { class: 'opcoes-marcar' }, caixas)))),
      h('section', { class: 'secao-gaveta', style: { '--i': 1 } }, h('h3', {}, 'Conteúdo'),
        h('div', { class: 'caixa' }, h('label', { class: 'campo' }, 'Fica na descrição da peça', descricao))),
      h('section', { class: 'secao-gaveta', style: { '--i': 2 } }, h('div', { class: 'botoes' }, comoPauta)),
    ],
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
          h('p', { class: 'dica' }, 'Sem data e sem formato no começo da linha, não dá para saber onde uma peça termina e a outra começa — e o roteiro inteiro viraria dezenas de tarefas.'),
          h('p', { class: 'dica' }, 'Crie a peça pelo botão "Nova demanda" e cole este texto na descrição dela. Ou acrescente a data no começo de cada linha que for uma peça.'),
          h('div', { class: 'caixa', style: { 'max-height': '260px', overflow: 'auto' } }, h('pre', { style: { margin: 0, 'white-space': 'pre-wrap', 'font-size': '12.5px' } }, lido.soltas))),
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
        item.descricao ? h('small', { class: 'dica', style: { display: 'block', margin: '4px 0 0' } }, `+ ${item.descricao.split('\n').length} linhas de conteúdo`) : null));
  });

  const cadastrar = h('button', { class: 'botao chamar' }, icone('check'), 'Cadastrar as peças marcadas');
  cadastrar.addEventListener('click', () =>
    executar(cadastrar, () => chamar('pautaImportar', { id: projeto.id, itens: lido.itens.filter((_, i) => escolhidos.has(i)) }),
      (r) => `${r.criadas.length} ${r.criadas.length === 1 ? 'peça cadastrada' : 'peças cadastradas'}${r.repetidas.length ? ` · ${r.repetidas.length} já estavam lá` : ''}`)
      .then((r) => r && (fecharGaveta(), recarregar())));

  abrirGaveta({
    rotulo: 'Pauta',
    titulo: `${lido.itens.length} ${lido.itens.length === 1 ? 'peça' : 'peças'}`,
    subtitulo: [lido.semData ? `${lido.semData} sem data` : '', lido.semFormato ? `${lido.semFormato} sem formato` : ''].filter(Boolean).join(' · ') || 'tudo com data e formato',
    miolo: [
      h('section', { class: 'secao-gaveta', style: { '--i': 0 } },
        h('p', { class: 'dica' }, 'Desmarque o que não for peça. O conteúdo que veio junto fica na descrição de cada uma.'),
        h('div', { class: 'opcoes-empilhadas' }, linhas)),
      lido.ignoradas.length
        ? h('section', { class: 'secao-gaveta', style: { '--i': 1 } }, h('h3', {}, 'Linhas ignoradas'),
            h('ul', { class: 'historico' }, lido.ignoradas.map((x) => h('li', {}, x.linha, h('small', {}, x.porque)))))
        : null,
    ],
    pe: cadastrar,
  });
}

/**
 * O que está com o cliente agora — e só isso.
 */
function enviosDoProjeto(d, projeto) {
  const meus = (d.envios || []).filter((e) => e.projetoId === projeto.id);
  const esperando = meus.filter((e) => e.noAr && e.aguardando > 0);
  const respondidos = meus.filter((e) => e.aguardando === 0);
  if (!esperando.length && !respondidos.length) return null;

  const linhaDoEnvio = (e) => {
    const abrir = e.noAr ? h('button', { class: 'botao pequeno secundario' }, icone('abrir'), 'Abrir o link') : null;
    if (abrir) abrir.addEventListener('click', () => chamar('abrirLink', { url: e.publicacao.url }));
    const copiar = e.noAr ? h('button', { class: 'botao pequeno secundario' }, icone('copiar'), 'Copiar link') : null;
    if (copiar) copiar.addEventListener('click', () => executar(copiar, () => chamar('copiar', { texto: e.publicacao.url }), 'Link copiado'));
    const espera = e.pecas.map((p) => p.espera).find((x) => x && !x.respondido);
    return h('li', {},
      h('strong', {}, `${e.aguardando} de ${e.pecas.length} esperando`),
      h('small', {}, [e.noAr ? `no ar desde ${quando(e.publicacao.publicadaEm)}` : 'ainda não enviado', espera ? `há ${espera.texto}` : ''].filter(Boolean).join(' · ')),
      h('div', { class: 'botoes', style: { 'margin-top': '6px' } }, abrir, copiar,
        botaoApagar('este envio', 'aprovacaoApagar', { id: e.id }, recarregar,
          { pergunta: 'Apagar este envio de aprovação? As artes continuam no projeto; some o link e o que o cliente respondeu nele.' })));
  };

  if (!esperando.length) {
    // Tudo respondido: uma linha, sem cartão. O que interessa agora está no quadro.
    const total = respondidos.reduce((s, e) => s + e.aprovadas, 0);
    return h('p', { class: 'dica', style: { 'margin-bottom': '14px' } },
      `${total} ${total === 1 ? 'peça já voltou aprovada' : 'peças já voltaram aprovadas'} do cliente${d.esperaMedia ? ` · ele costuma responder em ${d.esperaMedia.texto}` : ''}.`);
  }

  return h('section', { class: 'cartao', style: { '--i': 0, 'margin-bottom': '16px' } },
    h('h2', {}, 'Esperando o cliente'),
    h('ul', { class: 'historico' }, esperando.map(linhaDoEnvio)),
    d.esperaMedia ? h('p', { class: 'dica' }, `Ele costuma responder em ${d.esperaMedia.texto} (${d.esperaMedia.rodadas} ${d.esperaMedia.rodadas === 1 ? 'rodada' : 'rodadas'}).`) : null);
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

/** Dia, hora, artes e a legenda de cada rede. É a gaveta do post e uma seção da ficha da tarefa. */
function secaoPostar(projetoId, dem, { comDia = false } = {}) {
  const caixa = h('section', { class: 'secao-gaveta postar' });
  /** O que foi digitado e ainda não foi salvo: marcar uma rede não pode apagar a legenda da outra. */
  const digitado = {};
  const noCalendario = () => { if (telaAtual === 'calendario') recarregar(); };
  // O campo de data avisa a cada tecla; só vale quando a pessoa para.
  const quandoParar = (campo, gravar) => {
    let espera = null;
    let gravado = campo.value;
    campo.addEventListener('change', () => {
      clearTimeout(espera);
      espera = setTimeout(() => {
        if (campo.value === gravado) return;
        const antes = gravado;
        gravado = campo.value;
        gravar(campo.value).then((r) => { if (r === undefined) gravado = antes; else noCalendario(); });
      }, 500);
    });
  };
  const desenhar = () => chamar('calendarioPost', { id: dem.id }).then((post) => {
    if (!post) return;
    const hora = h('input', { type: 'time', value: post.hora });
    quandoParar(hora, (v) => executar(null, () => chamar('calendarioHora', { id: dem.id, hora: v }), `Às ${v}`));
    const dia = comDia ? h('input', { type: 'date', value: post.dia || '', min: '2000-01-01' }) : null;
    if (dia) quandoParar(dia, async (v) => (v && v < '2000' ? undefined : executar(null, () => chamar('calendarioMover', { id: dem.id, dia: v || null }), v ? `Para ${diaEMes(v)}` : 'Sem data')));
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
      comDia ? null : h('h3', {}, 'Postar'),
      h('div', { class: 'linha-campos' }, dia ? h('label', { class: 'campo' }, 'Dia', dia) : null, h('label', { class: 'campo' }, 'Hora', hora)),
      artesDaPeca ? h('div', { class: 'artes-do-post' }, h('span', {}, h('strong', {}, `${n} ${n === 1 ? 'arte pronta' : 'artes prontas'}`), h('small', { class: 'sub' }, 'Do Biel')), artesDaPeca) : null,
      ...porRede,
    ].filter(Boolean));
  }).catch((erro) => caixa.append(h('p', { class: 'dica' }, erro.message)));
  caixa.redesenhar = desenhar;
  void desenhar();
  return caixa;
}

/** A ficha da demanda: o que é, para quando, o que o cliente falou e o que já foi entregue. */
async function abrirDemanda(projetoId, demandaId) {
  const d = await chamar('projetos', { status: null });
  const p = d.lista.find((x) => x.id === projetoId);
  const dem = p && p.demandas.find((x) => x.id === demandaId);
  if (!dem) return;

  const titulo = h('input', { type: 'text', value: dem.titulo });
  const linhasDaDescricao = String(dem.descricao || '').split('\n').length;
  const descricao = h('textarea', { rows: Math.min(18, Math.max(3, linhasDaDescricao + 1)), placeholder: 'o que precisa ter nessa peça' }, dem.descricao);
  const responsavel = h('input', { type: 'text', value: dem.responsavel, placeholder: `quem faz (em branco: ${responsavelPadrao()})` });
  const textoArte = h('textarea', { rows: Math.min(14, Math.max(3, String(dem.textoArte || '').split('\n').length + 1)), placeholder: 'Card 1: o texto do primeiro card\nCard 2: …' }, dem.textoArte || '');
  const marcadosFormato = new Set(dem.formatos || []);
  const caixasFormato = Object.entries(FORMATOS).map(([v, rot]) => {
    const caixa = h('input', { type: 'checkbox', checked: marcadosFormato.has(v) });
    caixa.addEventListener('change', () => (caixa.checked ? marcadosFormato.add(v) : marcadosFormato.delete(v)));
    return h('label', { class: 'escolha' }, caixa, h('div', { class: 'texto' }, h('strong', {}, rot)));
  });
  const prioridade = h('select', {}, d.prioridades.map((x) => h('option', { value: x, selected: x === dem.prioridade }, x)));
  const prazo = h('input', { type: 'date', value: dem.prazo || '' });
  const caixaDosFormatos = h('div', { class: 'opcoes-marcar' }, caixasFormato);

  const rascunho = ligarRascunho(`demanda:${projetoId}:${demandaId}`, {
    titulo,
    descricao,
    textoArte,
    responsavel,
    prioridade,
    prazo,
    formatos: {
      el: caixaDosFormatos,
      ler: () => [...marcadosFormato],
      aplicar: (lista) => {
        marcadosFormato.clear();
        for (const f of lista) marcadosFormato.add(f);
        for (const caixa of caixaDosFormatos.querySelectorAll('input')) {
          const rotulo = caixa.parentElement.textContent.trim();
          const valor = Object.entries(FORMATOS).find(([, r]) => r === rotulo);
          caixa.checked = Boolean(valor && marcadosFormato.has(valor[0]));
        }
      },
    },
  });

  const salvar = h('button', { class: 'botao' }, 'Salvar');
  salvar.addEventListener('click', () =>
    executar(salvar, () => chamar('projetoEditarDemanda', { id: projetoId, demandaId, campos: { titulo: titulo.value, descricao: descricao.value, ...(p.tipo === 'social' ? { textoArte: textoArte.value } : {}), responsavel: responsavel.value, prioridade: prioridade.value, prazo: prazo.value || null, formatos: [...marcadosFormato] } }), 'Demanda salva').then((r) => r && (rascunho.limpar(), fecharGaveta(), recarregar())));

  const apagar = botaoApagar('Apagar', 'projetoApagarDemanda', { id: projetoId, demandaId }, () => { rascunho.limpar(); fecharGaveta(); return recarregar(); },
    { pergunta: `Apagar "${dem.titulo}"? O histórico dela vai junto.` });

  const comentario = h('input', { type: 'text', placeholder: 'o que o cliente falou, o que falta…' });
  const comentar = h('button', { class: 'botao' }, icone('chat'), 'Comentar');
  comentar.addEventListener('click', () =>
    executar(comentar, () => chamar('projetoComentar', { id: projetoId, demandaId, texto: comentario.value }), 'Comentário salvo').then((r) => r && (fecharGaveta(), recarregar())));

  const nomeArquivo = h('input', { type: 'text', placeholder: 'logo-v2.png' });
  const linkArquivo = h('input', { type: 'text', placeholder: 'link do Drive (opcional)' });
  const anexar = h('button', { class: 'botao secundario' }, 'Guardar arquivo');
  anexar.addEventListener('click', () =>
    executar(anexar, () => chamar('projetoArquivo', { id: projetoId, demandaId, nome: nomeArquivo.value, link: linkArquivo.value }), 'Arquivo guardado').then((r) => r && (fecharGaveta(), recarregar())));

  const mover = d.etapas.filter((e) => e !== dem.etapa).map((etapa) => {
    const b = h('button', { class: 'botao pequeno secundario' }, d.rotulos[etapa]);
    b.addEventListener('click', () => executar(b, () => chamar('projetoMover', { id: projetoId, demandaId, etapa }), d.rotulos[etapa]).then((r) => r && (fecharGaveta(), recarregar())));
    return b;
  });

  // Delegação (item 7): quem faz, quanto custa — e a revisão interna, que é o caminho
  // obrigatório de volta ao cliente quando a demanda é de outra pessoa.
  const quem = h('select', {},
    h('option', { value: '' }, 'Você'),
    ...d.equipe.filter((x) => x.ativo || x.id === dem.designerId).map((x) => h('option', { value: x.id, selected: x.id === dem.designerId }, `${x.nome}${x.lotado ? ' (lotado)' : ''}`)));
  const custo = h('input', { type: 'text', inputmode: 'decimal', value: dem.custo === null || dem.custo === undefined ? '' : String(dem.custo), placeholder: 'quanto você paga' });
  const atribuir = h('button', { class: 'botao' }, 'Salvar responsável');
  atribuir.addEventListener('click', () =>
    executar(atribuir, () => chamar('projetoAtribuir', { id: projetoId, demandaId, designerId: quem.value || null, custo: custo.value.trim() === '' ? null : custo.value.trim() }), 'Responsável salvo').then((r) => r !== undefined && (fecharGaveta(), recarregar())));

  const mandar = dem.designerId ? h('button', { class: 'botao secundario' }, icone('chat'), 'Mandar para o designer') : null;
  if (mandar) mandar.addEventListener('click', () =>
    executar(mandar, async () => {
      const m = await chamar('projetoMandarDesigner', { id: projetoId, demandaId });
      if (m.link) await chamar('abrirLink', { url: m.link });
      else await chamar('copiar', { texto: m.texto });
      return m;
    }, (m) => (m.link ? `WhatsApp de ${m.designer} aberto${m.referencias ? `, com ${m.referencias} ${m.referencias === 1 ? 'referência' : 'referências'}` : ''}` : `${m.motivo} (texto copiado)`))
      .then((m) => m && abrirDemanda(projetoId, demandaId)));

  const aprovar = h('button', { class: 'botao chamar pequeno' }, icone('check'), 'Aprovar e mandar ao cliente');
  aprovar.addEventListener('click', () =>
    executar(aprovar, () => chamar('projetoAprovarInterno', { id: projetoId, demandaId }), 'Aprovada — agora está com o cliente').then((r) => r && (fecharGaveta(), recarregar())));

  const devolver = h('button', { class: 'botao pequeno secundario' }, icone('refazer'), 'Devolver para ajuste');
  devolver.addEventListener('click', () => {
    perguntar({ titulo: 'Devolver para ajuste', rotulo: 'O que precisa mudar?', dica: 'o símbolo ficou pesado…', multilinha: true }).then((motivo) => {
      if (!motivo) return;
      executar(devolver, () => chamar('projetoDevolver', { id: projetoId, demandaId, motivo }), 'Devolvida com o motivo').then((r) => r && recarregar());
    });
  });

  abrirGaveta({
    rotulo: d.rotulos[dem.etapa],
    titulo: dem.titulo,
    subtitulo: `${p.nome} · ${p.cliente} · ${dem.quemFaz || responsavelPadrao()}`,
    miolo: [
      dem.etapa === 'revisao'
        ? h('section', { class: 'secao-gaveta', style: { '--i': 0 } }, h('h3', {}, 'Revisão interna'),
            h('p', { class: 'dica' }, 'Nada vai ao cliente sem passar por aqui.'),
            h('div', { class: 'botoes' }, aprovar, devolver))
        : null,
      h('section', { class: 'secao-gaveta', style: { '--i': 0 } }, h('h3', {}, 'Mover para'), h('div', { class: 'botoes' }, mover)),
      h('section', { class: 'secao-gaveta', style: { '--i': 1 } }, h('h3', {}, 'Quem faz'),
        h('div', { class: 'caixa' },
          h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Responsável', quem), h('label', { class: 'campo' }, 'Custo', custo)),
          h('div', { class: 'botoes' }, atribuir, mandar))),
      h('section', { class: 'secao-gaveta', style: { '--i': 1 } }, h('h3', {}, 'A demanda'),
        h('div', { class: 'caixa' },
          h('label', { class: 'campo', style: { 'margin-bottom': '10px' } }, 'Título', titulo),
          h('label', { class: 'campo', style: { 'margin-bottom': '10px' } }, 'Descrição', descricao),
          h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Responsável', responsavel), h('label', { class: 'campo' }, 'Prioridade', prioridade), h('label', { class: 'campo' }, 'Prazo', prazo)),
          p.tipo === 'social' ? h('div', { class: 'campo', style: { 'margin-bottom': '10px' } }, 'O que é', caixaDosFormatos) : null,
          p.tipo === 'social' ? h('label', { class: 'campo', style: { 'margin-bottom': '10px' } }, 'Texto da arte', textoArte,
            h('small', { class: 'dica', style: { margin: '4px 0 0' } }, 'No carrossel, um bloco por card: "Card 1: …", "Card 2: …". "Card 3 (só texto): …" é card sem foto.')) : null,
          avisoDeRascunho(rascunho),
          h('div', { class: 'botoes' }, salvar, apagar))),
      p.papel === 'instagram' ? secaoPostar(projetoId, dem) : null,
      (() => {
        const versoes = dem.versoes || [];
        const nova = h('button', { class: 'botao' }, icone('mais'), versoes.length ? 'Nova versão com a arte' : 'Subir a arte');
        const descricao = h('input', { type: 'text', placeholder: 'o que mudou nesta versão (opcional)' });
        nova.addEventListener('click', () =>
          executar(
            nova,
            () => chamar('aprovacaoVersao', { projetoId, demandaId, descricao: descricao.value }),
            (r) => (r ? `V${r.versao} guardada com ${r.artes} ${r.artes === 1 ? 'arte' : 'artes'} — falta mandar para o cliente` : 'Cancelado'),
          ).then((r) => r && (fecharGaveta(), recarregar())));

        /**
         * As artes de uma versão, na ordem em que o cliente vai ver.
         */
        const artesDa = (v) => {
          const lista = v.imagens && v.imagens.length ? v.imagens : v.imagem ? [v.imagem] : [];
          if (!lista.length) return null;
          const rascunho = v.estado === 'rascunho';
          const mexer = (posicao, para) =>
            chamar('aprovacaoArteMover', { projetoId, demandaId, numero: v.numero, posicao, para }).then((r) => r !== undefined && abrirDemanda(projetoId, demandaId));

          return h('div', { class: 'artes-versao' }, lista.map((arquivo, i) => {
            const fig = h('figure', { class: 'arte-carta' },
              h('img', { src: `${enderecoLocal}/${arquivo}`, alt: `${i + 1} de ${lista.length}`, loading: 'lazy' }),
              h('figcaption', {}, `${i + 1}/${lista.length}`));
            if (!rascunho || lista.length < 2) return fig;
            const sobe = h('button', { class: 'botao pequeno secundario', title: 'Antes' }, icone('esquerda'));
            sobe.addEventListener('click', () => mexer(i + 1, i));
            const desce = h('button', { class: 'botao pequeno secundario', title: 'Depois' }, icone('direita'));
            desce.addEventListener('click', () => mexer(i + 1, i + 2));
            const tira = h('button', { class: 'botao pequeno secundario', title: 'Tirar esta arte' }, icone('lixo'));
            tira.addEventListener('click', () =>
              executar(tira, () => chamar('aprovacaoArteRemover', { projetoId, demandaId, numero: v.numero, posicao: i + 1 }), 'Arte tirada')
                .then((r) => r !== undefined && abrirDemanda(projetoId, demandaId)));
            return h('div', { class: 'arte-com-ordem' }, fig,
              h('div', { class: 'botoes' }, i > 0 ? sobe : null, i < lista.length - 1 ? desce : null, tira));
          }));
        };

        const linhas = versoes.slice().reverse().map((v) => {
          const espera = v.enviadaEm && !v.respondidoEm ? 'esperando resposta' : v.respondidoEm ? `respondeu ${quando(v.respondidoEm)}` : 'ainda não enviada';
          const quantas = (v.imagens || []).length;
          const mais = h('button', { class: 'botao pequeno secundario' }, icone('mais'), quantas ? 'Mais artes' : 'Subir artes');
          mais.addEventListener('click', () =>
            executar(mais, () => chamar('aprovacaoArte', { projetoId, demandaId, numero: v.numero }), (r) => (r ? `${r.artes} artes nesta versão` : 'Cancelado'))
              .then((r) => r && abrirDemanda(projetoId, demandaId)));

          const noDrive = (() => {
            if (v.estado !== 'aprovado') return null;
            if (v.drive && v.drive.url) {
              const abrirDrive = h('button', { class: 'botao pequeno secundario' }, icone('abrir'), 'Abrir no Drive');
              abrirDrive.addEventListener('click', () => chamar('abrirLink', { url: v.drive.url }));
              const msg = h('button', { class: 'botao pequeno secundario' }, icone('copiar'), 'Mensagem com o link');
              msg.addEventListener('click', () =>
                chamar('aprovacaoMensagemDrive', { projetoId, demandaId }).then((m) => {
                  if (!m) return;
                  chamar('copiar', { texto: m.texto });
                  avisoComAcao('Mensagem copiada, com o link do Drive.', 'Mandar pelo WhatsApp', () => chamar('abrirLink', { url: m.whatsapp }));
                }));
              return h('div', { class: 'botoes', style: { 'margin-top': '8px' } }, abrirDrive, msg);
            }
            const mandar = h('button', { class: 'botao pequeno' }, icone('subir'), 'Mandar para o Drive');
            mandar.addEventListener('click', () =>
              executar(mandar, () => chamar('aprovacaoDrive', { projetoId, demandaId }), 'No Drive — mensagem copiada').then((r) => {
                if (!r || !r.url) return;
                if (r.mensagem) {
                  chamar('copiar', { texto: r.mensagem.texto });
                  avisoComAcao('No Drive. Mensagem copiada, com o link.', 'Mandar pelo WhatsApp', () => chamar('abrirLink', { url: r.mensagem.whatsapp }));
                }
                abrirDemanda(projetoId, demandaId);
              }));
            return h('div', { style: { 'margin-top': '8px' } },
              h('div', { class: 'dica', style: { margin: '0 0 6px' } }, v.driveErro ? `Não foi para o Drive: ${v.driveErro.texto}` : 'Aprovada, mas ainda fora do Drive.'),
              mandar);
          })();

          return h('li', {},
            h('strong', {}, `V${v.numero}`),
            h('span', { class: `etiqueta ${v.estado === 'aprovado' ? 'verde' : v.estado === 'alteracao' ? 'perigo' : v.estado === 'aguardando' ? 'alerta' : ''}`, style: { 'margin-left': '8px' } }, ESTADOS_VERSAO[v.estado] || v.estado),
            quantas > 1 ? h('span', { class: 'etiqueta', style: { 'margin-left': '6px' } }, `${quantas} artes`) : null,
            v.descricao ? ` — ${v.descricao}` : '',
            h('small', {}, espera),
            artesDa(v),
            noDrive,
            v.estado === 'rascunho' ? h('div', { class: 'botoes', style: { 'margin-top': '8px' } }, mais) : null,
            v.comentarios.length ? h('div', { class: 'dica', style: { margin: '6px 0 0' } }, v.comentarios.map((c) => `"${c.texto}"`).join(' · ')) : null);
        });

        return h('section', { class: 'secao-gaveta', style: { '--i': 2 } }, h('h3', {}, 'Versões e aprovação'),
          linhas.length ? h('ul', { class: 'historico' }, linhas) : h('p', { class: 'dica' }, 'Nenhuma arte guardada. Suba a arte para poder mandar ao cliente — num carrossel, pode escolher todos os cards de uma vez.'),
          h('div', { class: 'caixa', style: { 'margin-top': '10px' } },
            h('label', { class: 'campo', style: { 'margin-bottom': '10px' } }, 'O que mudou', descricao),
            nova));
      })(),
      h('section', { class: 'secao-gaveta', style: { '--i': 3 } }, h('h3', {}, 'Comentários'),
        dem.comentarios.length
          ? h('ul', { class: 'historico' }, dem.comentarios.slice().reverse().map((c) => h('li', {}, h('strong', {}, c.quem), ` — ${c.texto}`, h('small', {}, quando(c.em)))))
          : h('p', { class: 'dica' }, 'Nada anotado ainda.'),
        h('div', { class: 'linha-acao', style: { 'margin-top': '10px' } }, h('label', { class: 'campo' }, 'Novo comentário', comentario), comentar)),
      h('section', { class: 'secao-gaveta', style: { '--i': 3 } }, h('h3', {}, 'Arquivos'),
        dem.arquivos.length
          ? h('ul', { class: 'historico' }, dem.arquivos.map((x) => {
              const item = h('li', {}, h('strong', {}, x.nome), h('small', {}, quando(x.em)));
              if (x.link) {
                const ir = h('button', { class: 'botao pequeno secundario' }, icone('abrir'), 'Abrir');
                ir.addEventListener('click', () => chamar('abrirLink', { url: x.link }));
                item.append(h('div', { style: { 'margin-top': '6px' } }, ir));
              }
              return item;
            }))
          : h('p', { class: 'dica' }, 'Nenhum arquivo guardado. Guarde o nome ou o link do Drive — o arquivo em si continua lá.'),
        h('div', { class: 'caixa', style: { 'margin-top': '10px' } },
          h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Nome', nomeArquivo), h('label', { class: 'campo' }, 'Link', linkArquivo)),
          anexar)),
      h('section', { class: 'secao-gaveta', style: { '--i': 4 } }, h('h3', {}, 'Como ela andou'),
        h('ul', { class: 'historico' }, dem.historico.slice().reverse().map((x) => h('li', {}, x.texto, h('small', {}, quando(x.em)))))),
    ],
  });
}

function espacoNoBiel(clienteId, m, rotulo = 'Espaço no Biel') {
  const caixa = h('div', { class: 'espaco-biel', style: { 'margin-top': '8px' } });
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
      }, () => (escolha.value ? `${m.nome} vai para o Biel` : `${m.nome} saiu do Biel`)).then(() => desenhar()));
    const copiar = meu && meu.pasta ? h('button', { class: 'botao pequeno secundario' }, icone('copiar'), 'Copiar o link da pasta') : null;
    if (copiar) copiar.addEventListener('click', () => executar(copiar, () => chamar('copiar', { texto: meu.pasta.url }), 'Link copiado. No Biel, cole em "Pasta de demandas do Cadu"'));
    const publicar = meu ? h('button', { class: 'botao pequeno secundario' }, icone('refazer'), 'Publicar agora') : null;
    if (publicar) publicar.addEventListener('click', () =>
      executar(publicar, () => chamar('bielPublicar', {}), (r) => (r ? `${r.gravados.length} gravadas · ${r.iguais} iguais · ${r.tirados.length} tiradas` : 'Nada a publicar')).then(() => desenhar()));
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
  if (falhas.length) aviso(`Não foi para o Drive: ${falhas.map((a) => `${a.titulo} — ${a.drive.erro}`).join('; ')}. Abra a peça e use "Mandar para o Drive".`, 'erro');
  const comMensagem = lista.filter((a) => a.drive && a.drive.mensagem);
  if (!comMensagem.length) return;
  chamar('copiar', { texto: comMensagem.map((a) => a.drive.mensagem.texto).join('\n\n') });
  if (comMensagem.length === 1) avisoComAcao('Aprovada e no Drive — mensagem copiada.', 'Mandar pelo WhatsApp', () => chamar('abrirLink', { url: comMensagem[0].drive.mensagem.whatsapp }));
  else aviso(`${comMensagem.length} aprovadas no Drive — mensagens copiadas.`, 'ok');
}

/** A lista de demandas de TODOS os projetos — é o que os números da operação abrem. */
function listaDeDemandas(d, abas, operacao) {
  const f = filtroProjetos.demanda || {};
  let lista = d.todasDemandas;
  if (f.atrasadas) lista = lista.filter((x) => x.atrasada);
  if (f.hoje) lista = lista.filter((x) => x.prazo === hojeISO());
  if (f.designerId === null) lista = lista.filter((x) => !x.designerId);
  if (f.comDesigner) lista = lista.filter((x) => x.designerId);
  if (f.designerId) lista = lista.filter((x) => x.designerId === f.designerId);
  if (f.etapa) lista = lista.filter((x) => x.etapa === f.etapa);

  const rotulo = f.atrasadas ? 'atrasadas' : f.hoje ? 'para entregar hoje' : f.designerId === null ? 'comigo' : f.comDesigner ? 'com designers' : f.designerId ? `com ${(d.equipe.find((x) => x.id === f.designerId) || {}).nome || ''}` : 'todas';
  const linha = (x, i) => h('tr', { style: { '--i': i }, onclick: () => abrirDemanda(x.projetoId, x.id) },
    h('td', {}, h('strong', {}, x.titulo), h('div', { class: 'dica', style: { margin: 0 } }, x.projeto)),
    h('td', {}, x.cliente),
    h('td', {}, h('span', { class: 'etiqueta' }, d.rotulos[x.etapa])),
    h('td', {}, x.quemFaz || responsavelPadrao()),
    h('td', {}, x.prazo ? h('span', { class: `etiqueta ${x.atrasada ? 'perigo' : ''}` }, dataCurta(x.prazo)) : '—'),
    h('td', {}, x.prioridade !== 'normal' ? h('span', { class: `etiqueta ${CLASSE_PRIORIDADE[x.prioridade]}` }, x.prioridade) : ''),
    h('td', {}, x.custo ? real(x.custo) : ''));

  return h('div', { class: 'tela', style: { 'max-width': '1180px' } },
    cabeca('Demandas', `${lista.length} ${lista.length === 1 ? 'demanda' : 'demandas'} · ${rotulo}`, []),
    operacao,
    abas,
    lista.length
      ? h('table', { class: 'tabela-clientes' },
          h('thead', {}, h('tr', {}, ['Demanda', 'Cliente', 'Etapa', 'Quem faz', 'Prazo', '', 'Custo'].map((x) => h('th', {}, x)))),
          h('tbody', {}, lista.map(linha)))
      : h('div', { class: 'vazio' }, h('strong', {}, 'Nada aqui'), 'Nenhuma demanda com esse filtro.'));
}

/** A equipe: quem é, o que está na mão da pessoa, e quanto ela tem a receber. */
function telaEquipe(d, abas, operacao) {
  const novo = h('button', { class: 'botao chamar' }, icone('mais'), 'Novo designer');
  novo.addEventListener('click', () => novoDesigner());

  const cartao = (ds, i) => {
    const c = ds.carga;
    const verDemandas = h('button', { class: 'botao pequeno secundario' }, 'Ver demandas');
    verDemandas.addEventListener('click', (e) => {
      e.stopPropagation();
      filtroProjetos.visao = 'demandas';
      filtroProjetos.demanda = { designerId: ds.id };
      recarregar();
    });

    const alternar = h('button', { class: 'botao pequeno secundario' }, ds.ativo ? 'Inativar' : 'Ativar');
    alternar.addEventListener('click', (e) => {
      e.stopPropagation();
      executar(alternar, () => chamar('designerInativar', { id: ds.id, ativo: !ds.ativo }), ds.ativo ? 'Inativado' : 'Ativo de novo').then((r) => r && recarregar());
    });

    return h('div', { class: 'cartao-contrato', style: { '--i': i } },
      h('div', { class: 'topo' },
        h('div', {}, h('strong', {}, ds.nome), h('span', {}, [ds.especialidades.join(', '), ds.contato].filter(Boolean).join(' · '))),
        h('div', { style: { 'text-align': 'right' } }, h('strong', {}, `${c.emAberto}${ds.capacidade ? `/${ds.capacidade}` : ''}`), h('span', {}, 'em aberto'))),
      h('div', { class: 'linha-ciclo' },
        c.fazendo ? h('span', { class: 'etiqueta azul' }, `${c.fazendo} fazendo`) : null,
        c.emRevisao ? h('span', { class: 'etiqueta alerta' }, `${c.emRevisao} em revisão`) : null,
        c.atrasadas ? h('span', { class: 'etiqueta perigo' }, `${c.atrasadas} atrasada${c.atrasadas === 1 ? '' : 's'}`) : null,
        c.concluidas ? h('span', { class: 'etiqueta verde' }, `${c.concluidas} ${c.concluidas === 1 ? 'concluída' : 'concluídas'}`) : null,
        ds.lotado ? h('span', { class: 'etiqueta perigo' }, 'lotado') : null,
        ds.ativo ? null : h('span', { class: 'etiqueta' }, 'inativo')),
      c.custoEmAberto || c.custoPago
        ? h('p', { class: 'dica', style: { margin: '8px 0 0' } }, `${real(c.custoEmAberto)} a pagar · ${real(c.custoPago)} já entregue`)
        : null,
      h('div', { class: 'botoes', style: { 'margin-top': '10px' } }, verDemandas, alternar));
  };

  return h('div', { class: 'tela' },
    cabeca('Equipe', `${d.operacao.comDesigners} demandas com designers · ${d.operacao.comigo} com você`, [novo]),
    operacao,
    abas,
    d.equipe.length
      ? h('div', { class: 'grade tres' }, d.equipe.map(cartao))
      : h('div', { class: 'vazio' },
          h('strong', {}, 'Ninguém na equipe ainda'),
          'Cadastre os parceiros que recebem demandas suas. Demanda sem designer continua sendo sua — não precisa se cadastrar.'));
}

/** Cadastro de parceiro: o que o plano pede, sem virar RH. */
function novoDesigner() {
  const nome = h('input', { type: 'text', placeholder: 'João' });
  const contato = campoWhatsApp('');
  const email = h('input', { type: 'email', placeholder: 'opcional' });
  const especialidades = h('input', { type: 'text', placeholder: 'identidade, social, motion' });
  const capacidade = h('input', { type: 'number', min: '1', value: '3' });
  const valor = h('input', { type: 'text', inputmode: 'decimal', placeholder: '150' });
  const observacao = h('input', { type: 'text', placeholder: 'como ele trabalha, o que evitar…' });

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
    }), 'Designer na equipe').then((r) => {
      if (!r) return;
      fecharGaveta();
      recarregar();
    }));

  abrirGaveta({
    rotulo: 'Equipe',
    titulo: 'Novo designer',
    subtitulo: 'Parceiro que recebe demandas suas',
    miolo: [
      h('section', { class: 'secao-gaveta', style: { '--i': 0 } }, h('h3', {}, 'Quem é'),
        h('div', { class: 'caixa' },
          h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Nome', nome), h('label', { class: 'campo' }, 'WhatsApp', contato)),
          h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'E-mail', email), h('label', { class: 'campo' }, 'Faz bem', especialidades)))),
      h('section', { class: 'secao-gaveta', style: { '--i': 1 } }, h('h3', {}, 'Como você trabalha com ele'),
        h('div', { class: 'caixa' },
          h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Demandas ao mesmo tempo', capacidade), h('label', { class: 'campo' }, 'Valor por demanda', valor)),
          h('label', { class: 'campo' }, 'Observação', observacao),
          h('p', { class: 'dica' }, 'A capacidade só avisa quando encher — quem decide se cabe mais uma é você.'))),
    ],
    pe: criar,
  });
}

/** O cadastro do projeto, para o que não veio de proposta. */
function novoProjeto(d) {
  const cliente = h('select', {}, d.clientes.map((c) => h('option', { value: c.id }, [c.nome, c.empresa].filter(Boolean).join(' · '))));
  const marca = h('select', {});
  const desenharMarcas = () => {
    const c = d.clientes.find((x) => x.id === cliente.value);
    const ativas = (c ? c.marcas : []).filter((m) => m.ativo !== false);
    marca.replaceChildren(h('option', { value: '' }, 'Sem marca'), ...ativas.map((m) => h('option', { value: m.id }, m.nome)));
  };
  cliente.addEventListener('change', desenharMarcas);
  desenharMarcas();

  const nome = h('input', { type: 'text', placeholder: 'Identidade Visual — Lume' });
  const tipo = h('select', {}, d.tipos.map((x) => h('option', { value: x.id }, x.demandas ? `${x.rotulo} (${x.demandas} demandas)` : x.rotulo)));
  const prazo = h('input', { type: 'date' });
  const comRoteiro = h('input', { type: 'checkbox', checked: true });

  const criar = h('button', { class: 'botao chamar' }, icone('check'), 'Abrir projeto');
  criar.addEventListener('click', () =>
    executar(criar, () => chamar('projetoNovo', { clienteId: cliente.value, marcaId: marca.value || null, nome: nome.value, tipo: tipo.value, prazo: prazo.value || null, comRoteiro: comRoteiro.checked }), 'Projeto aberto').then((r) => {
      if (!r) return;
      fecharGaveta();
      recarregar();
    }));

  abrirGaveta({
    rotulo: 'Produção',
    titulo: 'Novo projeto',
    subtitulo: 'O trabalho, e o que ele precisa ter',
    miolo: [
      h('section', { class: 'secao-gaveta', style: { '--i': 0 } }, h('h3', {}, 'De quem'),
        h('div', { class: 'caixa' }, h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Cliente', cliente), h('label', { class: 'campo' }, 'Marca', marca)))),
      h('section', { class: 'secao-gaveta', style: { '--i': 1 } }, h('h3', {}, 'O projeto'),
        h('div', { class: 'caixa' },
          h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Nome', nome), h('label', { class: 'campo' }, 'Tipo', tipo)),
          h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Prazo', prazo)),
          h('label', { class: 'escolha' }, comRoteiro, h('div', { class: 'texto' }, h('strong', {}, 'Já criar as demandas do tipo escolhido'), h('span', {}, 'você acrescenta ou tira depois'))))),
    ],
    pe: criar,
  });
}

// ── PERGUNTAR AO CLAUDE ──────────────────────────────────────────────────────

function promptDoMes(feito, pedido) {
  const caixa = h('textarea', { rows: 14, readonly: true, style: { width: '100%', 'font-size': '12px', 'line-height': '1.5' } });
  caixa.value = feito.texto;

  const copiar = h('button', { class: 'botao chamar' }, icone('chat'), 'Copiar de novo');
  copiar.addEventListener('click', () =>
    executar(copiar, () => chamar('calendarioPrompt', pedido), (r) => `${r.caracteres} caracteres copiados`));

  const fechar = h('button', { class: 'botao secundario' }, 'Ver o quadro');
  fechar.addEventListener('click', () => (fecharGaveta(), recarregar()));

  abrirGaveta({
    rotulo: 'Conteúdo',
    titulo: 'O prompt está pronto',
    subtitulo: `${feito.pecas} peças no calendário · o texto já está copiado`,
    miolo: [
      h('section', { class: 'secao-gaveta', style: { '--i': 0 } }, h('h3', {}, 'Cole no Claude'),
        h('p', { class: 'dica' }, 'O texto leva a marca, o briefing, o que já foi ao ar, o calendário do mês e o molde de cada formato. A resposta vem no formato que o "Colar conteúdo" lê — é só voltar e colar.'),
        h('div', { class: 'caixa' }, caixa)),
    ],
    pe: [copiar, fechar],
  });
}

async function perguntarSobre({ clienteId = null, projetoId = null, titulo = 'Perguntar ao Claude' }) {
  const opcoes = await chamar('perguntasPara', { clienteId, projetoId });
  if (!opcoes || !opcoes.length) return aviso('Nada para perguntar por aqui ainda.', 'erro');

  const botoes = opcoes.map((o) => {
    const b = h('button', { class: 'botao secundario', style: { 'text-align': 'left' } }, icone('chat'), o.rotulo);
    b.addEventListener('click', () =>
      executar(b, () => chamar('perguntaMontar', { assunto: o.id, clienteId, projetoId }), (r) => `${r.caracteres} caracteres copiados — cole no Claude`)
        .then((r) => r && fecharGaveta()));
    return b;
  });

  abrirGaveta({
    rotulo: 'Contexto',
    titulo,
    subtitulo: 'O app monta o texto com os dados; você cola no Claude',
    miolo: [
      h('section', { class: 'secao-gaveta', style: { '--i': 0 } },
        h('p', { class: 'dica' }, 'Cada pergunta leva só o que ela precisa — o briefing, o projeto ou a operação.'),
        h('div', { class: 'botoes', style: { display: 'grid', gap: '8px' } }, botoes)),
    ],
  });
}

async function cartaoEntreComputadores() {
  const e = await chamar('entreEstado');
  const quando = e.ultima ? new Date(e.ultima).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'ainda não';
  const linha = (rotulo, valor, acao = null) => h('div', { class: 'linha-config' }, h('span', {}, rotulo), h('strong', {}, valor), acao);
  const cartao = h('section', { class: 'cartao', id: 'cartao-entre', style: { '--i': 2, 'margin-top': '14px' } }, h('h2', {}, 'Entre computadores (Mac ↔ PC)'));
  const redesenhar = async () => cartao.replaceWith(await cartaoEntreComputadores());
  if (e.ligada) {
    const agora = h('button', { class: 'botao pequeno' }, 'Sincronizar agora');
    agora.addEventListener('click', () => executar(agora, async () => { const r = await chamar('entreAgora'); await redesenhar(); return r; }, 'Sincronizado'));
    const copiar = h('button', { class: 'botao pequeno secundario' }, icone('copiar'), 'Copiar a chave');
    copiar.addEventListener('click', () => executar(copiar, () => chamar('entreCopiarChave'), 'Chave copiada — cole no outro computador'));
    cartao.append(
      linha('Estado', e.erro ? `com erro: ${e.erro}` : 'ligada', agora),
      linha('Última sincronia', quando),
      linha('Chave', 'a mesma nos dois computadores', copiar),
    );
  }
  const campo = h('input', { type: 'text', placeholder: 'cole aqui a chave do outro computador', class: 'campo', style: { flex: '1' } });
  const ligar = h('button', { class: 'botao pequeno' }, e.ligada ? 'Trocar' : 'Ligar');
  ligar.addEventListener('click', () => executar(ligar, async () => { await chamar('entreLigar', { chave: campo.value.trim() }); await redesenhar(); }, 'Sincronia ligada — trazendo tudo do outro computador'));
  cartao.append(
    h('div', { class: 'linha-config' }, h('span', {}, e.ligada ? 'Trocar a chave' : 'Chave do outro computador'), campo, ligar),
    h('p', { class: 'dica' }, 'Propostas, clientes, projetos, contratos, documentos e imagens do site vão e voltam cifrados: a Cloudflare guarda só o que não consegue ler. Com a sincronia ligada, pôr proposta no ar e trazer aceites deixa de depender do wrangler.'),
  );
  return cartao;
}

/** O Google de cada computador: o cliente OAuth chega pela sincronia; o login é feito aqui, uma vez. */
async function cartaoGoogle() {
  const g = await chamar('googleEstado');
  const cartao = h('section', { class: 'cartao', style: { '--i': 2, 'margin-top': '14px' } }, h('h2', {}, 'Google Drive e Meet'));
  const botao = h('button', { class: 'botao pequeno' }, g.conectado ? 'Conectar de novo' : 'Conectar');
  if (!g.temCliente) botao.disabled = true;
  botao.addEventListener('click', () => executar(botao, async () => { await chamar('googleConectar'); cartao.replaceWith(await cartaoGoogle()); }, 'Google conectado neste computador'));
  cartao.append(
    h('div', { class: 'linha-config' }, h('span', {}, 'Neste computador'), h('strong', {}, g.conectado ? 'conectado' : 'não conectado'), botao),
    h('p', { class: 'dica' }, g.temCliente ? 'Abre o navegador para você autorizar a sua conta pessoal. É uma vez em cada computador.' : 'O cliente OAuth ainda não está aqui: ligue a sincronia com o Mac, que ele chega junto.'),
  );
  return cartao;
}

async function telaConfiguracoes() {
  const c = await chamar('configuracoes');

  const linha = (rotulo, valor, acao = null) =>
    h('div', { class: 'linha-config' }, h('span', {}, rotulo), h('strong', {}, valor), acao);

  const abrirPasta = h('button', { class: 'botao pequeno secundario' }, icone('abrir'), 'Abrir');
  abrirPasta.addEventListener('click', () => executar(abrirPasta, () => chamar('abrirArquivo', { caminho: c.dados.pasta }), null));

  const copiarBase = h('button', { class: 'botao pequeno secundario' }, icone('copiar'), 'Copiar caminho');
  copiarBase.addEventListener('click', () => executar(copiarBase, () => chamar('copiar', { texto: c.dados.base }), 'Caminho copiado'));

  return h('div', { class: 'tela' },
    cabeca('Ajustes', 'Este computador e as contas ligadas'),
    h('section', { class: 'cartao' },
      h('h2', {}, 'Sua marca'),
      linha('Nome', c.marca.nome || 'em branco'),
      c.marca.instagram ? linha('Instagram', c.marca.instagram, c.marca.instagramUrl ? h('button', { class: 'botao pequeno secundario', onclick: () => chamar('abrirLink', { url: c.marca.instagramUrl }) }, icone('abrir'), 'Abrir') : null) : null,
      h('p', { class: 'dica' }, 'É o que o cliente vê na proposta, no briefing e na aprovação. Os dados ficam em marca.local.json, na pasta do app; mudou, feche e abra de novo.')),
    h('section', { class: 'cartao', style: { 'margin-top': '14px' } },
      h('h2', {}, 'Aparência'),
      h('p', { class: 'dica' }, 'O botão de tema no pé do menu troca entre claro e escuro. A escolha fica neste computador, não na base.')),
    h('section', { class: 'cartao', style: { '--i': 1, 'margin-top': '14px' } },
      h('h2', {}, 'Onde os dados moram'),
      linha('Pasta de dados', c.dados.pasta, abrirPasta),
      linha('Base', 'base.json', copiarBase),
      linha('Código do app', c.dados.raiz),
      linha('Servidor de prévia', c.servidorLocal || 'desligado'),
      h('p', { class: 'dica' }, 'Nada sai daqui sem você mandar. O app é local-first: a base é um arquivo seu, neste computador.')),
    h('section', { class: 'cartao', style: { '--i': 2, 'margin-top': '14px' } },
      h('h2', {}, 'Publicação'),
      linha('Endereço público', c.publicacao.urlBase || 'não configurado'),
      linha('Conta Cloudflare', c.publicacao.conta),
      linha('Onde os links ficam', `KV ${c.publicacao.kv}`),
      linha('Versão do app', c.versao),
      h('p', { class: 'dica' }, 'Proposta, briefing e aprovação sobem para este endereço; as imagens do portfólio vão com o site.')),
    await cartaoEntreComputadores(),
    await cartaoAtualizacao(),
    await cartaoGoogle(),
    h('section', { class: 'cartao', style: { 'margin-top': '14px' } },
      h('h2', {}, 'Sobre'),
      h('button', { class: 'link-suave', onclick: () => chamar('abrirLink', { url: 'https://www.instagram.com/angelogabrieldesigner/' }) }, 'Desenvolvido por Ângelo Gabriel Designer')));
}

async function cartaoAtualizacao() {
  const at = await chamar('atualizacaoSozinha', {});
  if (!at.mostrar) return null;
  const chave = h('input', { type: 'checkbox', checked: at.ligada });
  const cartao = h('section', { class: 'cartao', style: { '--i': 2, 'margin-top': '14px' } },
    h('h2', {}, 'Atualização do app'),
    h('label', { class: 'linha-config', style: { gap: '8px' } }, chave, h('span', {}, 'Atualizar sozinho pela internet')),
    h('p', { class: 'dica' }, at.ligada
      ? 'Ligada: o app baixa a versão nova ao abrir e a cada 3 horas, e ela vale na próxima abertura.'
      : 'Desligada: a versão nova vem pelo GitHub (Releases) — feche o app, baixe o zip e troque a pasta do app pela de dentro dele. Os dados ficam no AppData.'));
  chave.addEventListener('change', async () => {
    await chamar('atualizacaoSozinha', { ligar: chave.checked });
    aviso(chave.checked ? 'Atualização sozinha ligada.' : 'Atualização sozinha desligada neste computador.');
    cartao.replaceWith((await cartaoAtualizacao()) || h('span'));
  });
  return cartao;
}

// ── DOCUMENTOS ───────────────────────────────────────────────────────────────

async function telaDocumentos() {
  const d = await chamar('documentos');
  const comProjeto = d.clientes.filter((c) => c.projetos.length);

  const gerar = h('button', { class: 'botao chamar' }, icone('mais'), 'Gerar documento');
  gerar.addEventListener('click', () => abrirGeradorDeDocumento(d, null));

  const cartao = (c, i) => {
    const novo = h('button', { class: 'botao pequeno' }, icone('mais'), 'Gerar');
    novo.addEventListener('click', (e) => {
      e.stopPropagation();
      abrirGeradorDeDocumento(d, c.id);
    });
    const noDrive = h('button', { class: 'botao pequeno secundario' }, icone('abrir'), 'Ver no Drive');
    noDrive.addEventListener('click', (e) => {
      e.stopPropagation();
      abrirPastaDoCliente(c);
    });

    return h('div', { class: 'cartao-contrato', style: { '--i': i } },
      h('div', { class: 'topo' },
        h('div', {}, h('strong', {}, c.nome), h('span', {}, c.empresa || `${c.projetos.length} ${c.projetos.length === 1 ? 'projeto' : 'projetos'}`)),
        h('div', { style: { 'text-align': 'right' } }, h('strong', {}, String(c.documentos.length)))),
      c.documentos.length
        ? h('ul', { class: 'historico', style: { 'margin-top': '10px' } }, c.documentos.slice(0, 4).map((x) => {
            const abrir_ = h('button', { class: 'botao pequeno secundario' }, icone('abrir'), x.drive ? 'No Drive' : 'Abrir');
            abrir_.addEventListener('click', () =>
        executar(abrir_, () => (x.drive ? chamar('abrirLink', { url: x.drive }) : chamar('abrirArquivo', { caminho: x.arquivo })), null));
            return h('li', {}, h('strong', {}, x.titulo), h('small', {}, `${x.projeto} · ${quando(x.em)}`),
              h('div', { class: 'botoes', style: { 'margin-top': '6px' } }, abrir_,
                botaoApagar('este documento', 'documentoApagar', { projetoId: x.projetoId, arquivo: x.arquivo }, () => irPara('documentos'),
                  { pergunta: `Tirar "${x.titulo}" da lista? O arquivo continua na pasta — some só o registro aqui.` })));
          }))
        : h('p', { class: 'dica', style: { 'margin-top': '10px' } }, 'Nenhum documento gerado para este cliente.'),
      c.documentos.length > 4 ? h('p', { class: 'dica' }, `e mais ${c.documentos.length - 4}`) : null,
      h('div', { class: 'botoes', style: { 'margin-top': '10px' } }, novo, noDrive));
  };

  const PARA_QUE = {
    entrega: 'Fecha o projeto: o que foi aprovado, onde estão os arquivos e o que o cliente pode fazer com eles.',
    relatorio: 'O mês em números — planejadas, prontas, aprovadas, quantas de primeira e o tempo de resposta. É o que sustenta a renovação.',
    recibo: 'Comprovante de um pagamento já registrado. Sem pagamento na proposta, ele avisa em vez de inventar.',
    resumo: 'Só para você: venda, custo, margem e o que está atrasado. Sai com tarja e não vai para a pasta do cliente.',
  };
  const explicacao = h('section', { class: 'cartao', style: { '--i': 0, 'margin-bottom': '18px' } },
    h('h2', {}, 'Para que serve cada um'),
    h('ul', { class: 'historico' }, Object.entries(d.tipos).map(([id, def]) =>
      h('li', {},
        h('strong', {}, def.rotulo),
        def.interno ? h('span', { class: 'etiqueta', style: { 'margin-left': '6px' } }, 'interno') : null,
        h('small', {}, PARA_QUE[id] || '')))));

  return h('div', { class: 'tela' },
    cabeca('Documentos', 'Entrega, relatório, recibo e resumo — lidos do que já está na base', [gerar]),
    explicacao,
    comProjeto.length
      ? h('div', { class: 'grade tres' }, comProjeto.map(cartao))
      : h('div', { class: 'vazio' },
          h('strong', {}, 'Nenhum projeto ainda'),
          'Os documentos nascem de um projeto: é de lá que saem o que foi vendido, o que foi entregue e o que o cliente aprovou.'));
}

/** Gerar: escolhe cliente, projeto e tipo. Nada é digitado — tudo sai da base. */
async function abrirGeradorDeDocumento(d, clienteId) {
  const comProjeto = d.clientes.filter((c) => c.projetos.length);
  if (!comProjeto.length) return aviso('Nenhum projeto para gerar documento.', 'erro');

  const cliente = h('select', {}, comProjeto.map((c) => h('option', { value: c.id, selected: c.id === clienteId }, c.nome)));
  const projeto = h('select', {});
  const tipo = h('select', {}, Object.entries(d.tipos).map(([id, def]) => h('option', { value: id }, `${def.rotulo}${def.interno ? ' (interno)' : ''}`)));
  const mes = h('input', { type: 'month', value: hojeISO().slice(0, 7) });
  const campoMes = h('label', { class: 'campo', hidden: true }, 'Mês do relatório', mes);
  const explica = h('p', { class: 'dica' }, '');

  const EXPLICACAO = {
    entrega: 'O que foi aprovado, onde estão os arquivos e o que o cliente pode fazer com eles. Vai para a pasta do cliente no Drive.',
    relatorio: 'O mês em números: peças planejadas, prontas, aprovadas, quantas de primeira e o tempo de resposta do cliente.',
    recibo: 'Comprovante de um pagamento já registrado na proposta. Sem pagamento registrado, ele avisa em vez de inventar.',
    resumo: 'Uso interno: venda, custo, margem e o que está atrasado. Sai com tarja e NÃO vai para a pasta do cliente.',
  };

  const encher = () => {
    const c = comProjeto.find((x) => x.id === cliente.value) || comProjeto[0];
    projeto.replaceChildren(...c.projetos.map((p) => h('option', { value: p.id }, `${p.nome}${p.status === 'concluido' ? ' · encerrado' : ''}`)));
  };
  const ajustar = () => {
    campoMes.hidden = tipo.value !== 'relatorio';
    explica.textContent = EXPLICACAO[tipo.value] || '';
  };
  cliente.addEventListener('change', encher);
  tipo.addEventListener('change', ajustar);
  encher();
  ajustar();

  const criar = h('button', { class: 'botao chamar' }, icone('documento'), 'Gerar');
  criar.addEventListener('click', () =>
    executar(criar, () => chamar('documentoGerar', { projetoId: projeto.value, tipo: tipo.value, mes: tipo.value === 'relatorio' ? mes.value : undefined }),
      (r) => `${r.titulo} pronto${r.drive ? ' — e no Drive do cliente' : ''}`).then((r) => r && (fecharGaveta(), recarregar())));

  abrirGaveta({
    rotulo: 'Documentos',
    titulo: 'Gerar documento',
    subtitulo: 'Tudo sai do que já está cadastrado — nada é digitado de novo',
    miolo: [
      h('section', { class: 'secao-gaveta', style: { '--i': 0 } }, h('h3', {}, 'De onde'),
        h('div', { class: 'caixa' },
          h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Cliente', cliente), h('label', { class: 'campo' }, 'Projeto', projeto)),
          h('div', { class: 'linha-campos', style: { 'margin-top': '10px' } }, h('label', { class: 'campo' }, 'Documento', tipo), campoMes),
          explica)),
    ],
    pe: [criar],
  });
}

/** O que está nas pastas daquele cliente no Drive — só leitura, sob demanda. */
function abrirPastaDoCliente(c) {
  const miolo = h('div', {});
  const buscar = h('button', { class: 'botao' }, icone('refazer'), 'Buscar no Drive');
  buscar.addEventListener('click', () =>
    executar(buscar, () => chamar('driveArquivos', { clienteId: c.id, marcaId: c.marcaId }), (r) => `${r.reduce((n, x) => n + x.arquivos.length, 0)} arquivos`)
      .then((r) => {
        if (!r) return;
        miolo.replaceChildren(...r.map((grupo) => {
          const abrirPasta = h('button', { class: 'botao pequeno secundario' }, icone('abrir'), grupo.nome);
          abrirPasta.addEventListener('click', () => grupo.url && chamar('abrirLink', { url: grupo.url }));
          return h('div', { style: { 'margin-bottom': '12px' } },
            h('div', { class: 'botoes' }, abrirPasta),
            grupo.arquivos.length
              ? h('ul', { class: 'historico' }, grupo.arquivos.map((a) => {
                  const ab = h('button', { class: 'botao pequeno secundario' }, icone('abrir'), 'Abrir');
                  ab.addEventListener('click', () => a.link && chamar('abrirLink', { url: a.link }));
                  return h('li', {}, h('strong', {}, a.nome), h('small', {}, a.pasta ? 'pasta' : dataCurta(String(a.em || '').slice(0, 10))), h('div', { class: 'botoes', style: { 'margin-top': '6px' } }, ab));
                }))
              : h('p', { class: 'dica' }, grupo.erro ? 'Pasta ainda não criada.' : 'Vazia.'));
        }));
      }));

  abrirGaveta({
    rotulo: c.nome,
    titulo: 'Na pasta do Drive',
    subtitulo: 'O app não copia nada: mostra o que está lá e abre',
    miolo: [
      h('section', { class: 'secao-gaveta', style: { '--i': 0 } }, h('h3', {}, 'Documentos do cliente'),
        h('div', { class: 'botoes' }, buscar), miolo),
    ],
  });
  buscar.click();
}

// ── APRESENTAÇÃO DE IDENTIDADE VISUAL ────────────────────────────────────────

async function telaApresentacao() {
  const d = await chamar('apresentacoes');

  const nova = h('button', { class: 'botao chamar' }, icone('mais'), 'Nova apresentação');
  nova.addEventListener('click', () => {
    if (!d.projetos.length) return aviso('Nenhum projeto de identidade visual aberto.', 'erro');
    const escolha = h('select', {}, d.projetos.map((p) => h('option', { value: p.id }, `${p.nome} · ${p.cliente}`)));
    const criar = h('button', { class: 'botao chamar' }, icone('check'), 'Abrir o deck');
    criar.addEventListener('click', () =>
      executar(criar, () => chamar('apresentacaoNova', { projetoId: escolha.value }), 'Apresentação aberta').then((r) => r && (fecharGaveta(), recarregar())));
    abrirGaveta({
      rotulo: 'Identidade visual',
      titulo: 'Nova apresentação',
      subtitulo: 'O briefing preenche o que a cliente já contou',
      miolo: [h('section', { class: 'secao-gaveta', style: { '--i': 0 } }, h('div', { class: 'caixa' }, h('label', { class: 'campo' }, 'De qual projeto', escolha)))],
      pe: [criar],
    });
  });

  const cartao = (a, i) => {
    const pct = a.total ? Math.round((a.prontos / a.total) * 100) : 0;
    const abrir = h('button', { class: 'botao pequeno secundario' }, icone('olho'), 'Ver o deck');
    abrir.addEventListener('click', (e) => {
      e.stopPropagation();
      executar(abrir, () => chamar('apresentacaoVer', { id: a.id }), 'Abrindo…');
    });
    const pdf = h('button', { class: 'botao pequeno' }, icone('documento'), 'Salvar PDF');
    pdf.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (a.falta.length && !await confirmarNaTela(`Ainda faltam ${a.falta.length} slides:\n\n• ${a.falta.map((x) => `${x.titulo}: ${x.o}`).join('\n• ')}\n\nGerar assim mesmo?`)) return;
      executar(pdf, () => chamar('apresentacaoPdf', { id: a.id }), (r) => (r && r.drive ? 'PDF na pasta do cliente no Drive' : 'PDF salvo')).then((r) => r && recarregar());
    });

    return h('div', { class: 'cartao-contrato', style: { '--i': i }, onclick: () => abrirApresentacao(a.id) },
      h('div', { class: 'topo' },
        h('div', {}, h('strong', {}, a.titulo), h('span', {}, `${a.prontos} de ${a.total} slides`)),
        h('div', { style: { 'text-align': 'right' } }, h('strong', {}, `${pct}%`))),
      h('div', { style: { 'margin-top': '10px' } }, h('div', { class: 'barra' }, h('i', { style: { width: `${pct}%` } }))),
      h('div', { class: 'linha-ciclo' },
        a.temPosts ? h('span', { class: 'etiqueta verde' }, 'com posts') : null,
        a.falta.length ? h('span', { class: 'etiqueta alerta' }, `faltam ${a.falta.length}`) : h('span', { class: 'etiqueta verde' }, 'pronto'),
        a.pdf ? h('span', { class: 'etiqueta' }, 'PDF gerado') : null),
      h('div', { class: 'botoes', style: { 'margin-top': '10px' } }, abrir, pdf));
  };

  return h('div', { class: 'tela' },
    cabeca('Apresentações', `${d.lista.length} ${d.lista.length === 1 ? 'deck' : 'decks'}`, [nova]),
    d.lista.length
      ? h('div', { class: 'grade tres' }, d.lista.map(cartao))
      : h('div', { class: 'vazio' },
          h('strong', {}, 'Nenhuma apresentação ainda'),
          'O deck nasce do briefing respondido: conceito, público, personalidade e cores proibidas já estão lá. Você acrescenta a paleta, as fontes e as artes.'));
}

/** A ficha do deck: o que falta em cada slide, e onde completar. */
async function abrirApresentacao(id) {
  const d = await chamar('apresentacoes');
  const a = d.lista.find((x) => x.id === id);
  if (!a) return;

  // ── conceito
  const conceito = h('textarea', { rows: 6, placeholder: 'O presente projeto de identidade visual foi desenvolvido para…' }, a.conceito);
  const salvarConceito = h('button', { class: 'botao pequeno' }, 'Salvar o conceito');
  salvarConceito.addEventListener('click', () =>
    executar(salvarConceito, () => chamar('apresentacaoConceito', { id, texto: conceito.value }), 'Conceito guardado').then((r) => r !== undefined && atualizar()));

  // ── paleta: de 3 a 6 cores, cada uma com nome e onde se usa
  const linhasDeCor = (a.paleta.length ? a.paleta : [{ hex: '#000000', nome: '', uso: '' }, { hex: '#ffffff', nome: '', uso: '' }, { hex: '#888888', nome: '', uso: '' }]).map((c) => ({
    hex: h('input', { type: 'color', value: c.hex || '#000000' }),
    nome: h('input', { type: 'text', value: c.nome || '', placeholder: 'Laranja' }),
    uso: h('input', { type: 'text', value: c.uso || '', placeholder: 'marca, fundos…' }),
  }));
  const salvarPaleta = h('button', { class: 'botao pequeno' }, 'Salvar a paleta');
  salvarPaleta.addEventListener('click', () =>
    executar(salvarPaleta, () => chamar('apresentacaoPaleta', {
      id,
      cores: linhasDeCor.filter((l) => l.nome.value.trim()).map((l) => ({ hex: l.hex.value, nome: l.nome.value, uso: l.uso.value })),
    }), 'Paleta guardada').then((r) => r && atualizar()));

  // ── tipografia
  const fonteTitulos = h('input', { type: 'text', value: a.tipografia.display || '', placeholder: 'Supersonic Rocketship' });
  const fonteTexto = h('input', { type: 'text', value: a.tipografia.texto || '', placeholder: 'SF Pro Display' });
  const notaTitulos = h('textarea', { rows: 2, placeholder: 'é uma tipografia com personalidade marcante…' }, a.tipografia.notasDisplay);
  const notaTexto = h('textarea', { rows: 2, placeholder: 'é uma sem serifa moderna, de alta legibilidade…' }, a.tipografia.notasTexto);
  const salvarFontes = h('button', { class: 'botao pequeno' }, 'Salvar as fontes');
  salvarFontes.addEventListener('click', () =>
    executar(salvarFontes, () => chamar('apresentacaoFontes', { id, display: fonteTitulos.value, texto: fonteTexto.value, notasDisplay: notaTitulos.value, notasTexto: notaTexto.value }), 'Tipografia guardada').then((r) => r && atualizar()));

  // ── os slides, com o que falta em cada um
  const linhaDoSlide = (s) => {
    const arte = ['logo', 'construcao', 'versoes', 'usos', 'grafismos', 'aplicacoes', 'posts'].includes(s.id);
    const subir = arte
      ? (() => {
          const b = h('button', { class: 'botao pequeno secundario' }, icone('subir'), s.artes.length ? 'Mais uma' : 'Subir arte');
          b.addEventListener('click', () => executar(b, () => chamar('apresentacaoArte', { id, slideId: s.id }), 'Arte guardada').then((r) => r && atualizar()));
          return b;
        })()
      : null;
    const alternar = s.opcional
      ? (() => {
          const b = h('button', { class: 'botao pequeno secundario' }, 'Tirar do deck');
          b.addEventListener('click', () => executar(b, () => chamar('apresentacaoSlide', { id, slideId: s.id, dentro: false }), 'Slide fora').then((r) => r && atualizar()));
          return b;
        })()
      : null;

    return h('li', {},
      h('strong', {}, s.titulo),
      h('span', { class: `etiqueta ${s.pronto ? 'verde' : s.opcional ? '' : 'alerta'}`, style: { 'margin-left': '8px' } }, s.pronto ? 'pronto' : `falta ${s.falta.join(' e ')}`),
      s.artes.length ? h('small', {}, `${s.artes.length} arte(s)`) : null,
      subir || alternar ? h('div', { class: 'botoes', style: { 'margin-top': '6px' } }, subir, alternar) : null);
  };

  const fora = d.slides.filter((s) => a.slidesFora.includes(s.id)).map((s) => {
    const b = h('button', { class: 'botao pequeno secundario' }, s.titulo);
    b.addEventListener('click', () => executar(b, () => chamar('apresentacaoSlide', { id, slideId: s.id, dentro: true }), 'Slide de volta').then((r) => r && atualizar()));
    return b;
  });

  const verDeck = h('button', { class: 'botao secundario' }, icone('olho'), 'Ver o deck');
  verDeck.addEventListener('click', () => executar(verDeck, () => chamar('apresentacaoVer', { id }), 'Abrindo…'));

  function atualizar() {
    fecharGaveta();
    abrirApresentacao(id);
    recarregar();
  }

  abrirGaveta({
    rotulo: 'Identidade visual',
    titulo: a.titulo,
    subtitulo: `${a.prontos} de ${a.total} slides prontos`,
    larga: true,
    miolo: [
      h('section', { class: 'secao-gaveta', style: { '--i': 0 } }, h('h3', {}, 'Os slides'),
        h('ul', { class: 'historico' }, a.slides.map(linhaDoSlide)),
        fora.length ? h('div', { style: { 'margin-top': '10px' } }, h('p', { class: 'dica' }, 'Fora do deck:'), h('div', { class: 'botoes' }, fora)) : null),
      h('section', { class: 'secao-gaveta', style: { '--i': 1 } }, h('h3', {}, 'O conceito'),
        h('div', { class: 'caixa' },
          h('p', { class: 'dica' }, 'A carta de abertura, que o cliente lê antes de ver a marca.'),
          h('label', { class: 'campo', style: { 'margin-bottom': '10px' } }, 'Texto', conceito),
          salvarConceito)),
      h('section', { class: 'secao-gaveta', style: { '--i': 2 } }, h('h3', {}, 'Paleta'),
        h('div', { class: 'caixa' },
          h('p', { class: 'dica' }, 'De 3 a 6 cores. A mais colorida vira a cor do deck — assinatura, títulos e capa.'),
          ...linhasDeCor.map((l) => h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Cor', l.hex), h('label', { class: 'campo' }, 'Nome', l.nome), h('label', { class: 'campo' }, 'Onde se usa', l.uso))),
          salvarPaleta)),
      h('section', { class: 'secao-gaveta', style: { '--i': 3 } }, h('h3', {}, 'Tipografia'),
        h('div', { class: 'caixa' },
          h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Títulos', fonteTitulos), h('label', { class: 'campo' }, 'Texto', fonteTexto)),
          h('label', { class: 'campo', style: { margin: '10px 0' } }, 'Por que essa fonte nos títulos', notaTitulos),
          h('label', { class: 'campo', style: { 'margin-bottom': '10px' } }, 'Por que essa fonte no texto', notaTexto),
          salvarFontes)),
    ],
    pe: [verDeck, botaoApagar('esta apresentação', 'apresentacaoApagar', { id }, () => (fecharGaveta(), irPara('apresentacoes')), { pequeno: false })],
  });
}

// ── MENSAIS (contratos recorrentes) ──────────────────────────────────────────

const ESTADO_CICLO = { pago: 'verde', aberto: 'alerta', atrasado: 'perigo', futuro: '', pausado: '' };

async function telaMensais() {
  const d = await chamar('contratos');
  const r = d.receita;

  const selos = h('div', { class: 'grade quatro' },
    h('div', { class: 'selo verde', style: { '--i': 0 } }, h('small', {}, 'Todo mês'), contar(h('strong'), r.ativo, real), h('span', {}, `${r.contratos} ${r.contratos === 1 ? 'contrato' : 'contratos'} · ${r.clientes} ${r.clientes === 1 ? 'cliente' : 'clientes'}`)),
    h('div', { class: 'selo', style: { '--i': 1 } }, h('small', {}, 'Recebido este mês'), contar(h('strong'), r.recebidoNoMes, real), h('span', {}, `de ${real(r.previstoNoMes)} previstos`)),
    h('div', { class: `selo ${r.emAtraso ? 'grafite' : 'grafite'}`, style: { '--i': 2 } }, h('small', {}, 'Em atraso'), contar(h('strong'), r.emAtraso, real), h('span', {}, r.atrasados ? `${r.atrasados} ${r.atrasados === 1 ? 'mês' : 'meses'} sem entrar` : 'nada atrasado')),
    h('div', { class: 'selo grafite', style: { '--i': 3 } }, h('small', {}, 'Falta este mês'), contar(h('strong'), r.faltaNoMes, real), h('span', {}, 'para fechar o previsto')),
  );

  const cartao = (c, i) => {
    const ciclo = c.cicloDoMes;
    const feitas = c.entreguesNoMes;
    const combinadas = c.entregasPorCiclo;
    const pct = combinadas ? Math.min(100, Math.round((feitas / combinadas) * 100)) : 0;

    const receber = h('button', { class: 'botao pequeno' }, icone('dinheiro'), 'Recebi a mensalidade');
    receber.addEventListener('click', (e) => {
      e.stopPropagation();
      executar(receber, () => chamar('contratoPago', { id: c.id, mes: ciclo ? ciclo.mes : undefined }), 'Mensalidade registrada').then((x) => x !== undefined && recarregar());
    });

    const entrega = h('button', { class: 'botao pequeno secundario' }, icone('mais'), 'Entrega');
    entrega.addEventListener('click', (e) => {
      e.stopPropagation();
      perguntar({ titulo: 'Entrega do mês', rotulo: `O que você entregou para ${c.cliente}?`, dica: 'Carrossel de lançamento, Reels…' }).then((titulo) => {
        if (!titulo) return;
        executar(entrega, () => chamar('contratoEntrega', { id: c.id, titulo }), 'Entrega registrada').then((x) => x !== undefined && recarregar());
      });
    });

    return h('div', { class: 'cartao-contrato', style: { '--i': i }, onclick: () => abrirContrato(c.id) },
      h('div', { class: 'topo' },
        h('div', {}, h('strong', {}, c.cliente), h('span', {}, c.servico)),
        h('div', { style: { 'text-align': 'right' } }, h('strong', {}, `${real(c.valor)}`), h('span', {}, `todo dia ${c.diaCobranca}`))),
      ciclo
        ? h('div', { class: 'linha-ciclo' },
            h('span', { class: `etiqueta ${ESTADO_CICLO[ciclo.estado] || ''}` }, `${mesCurto(ciclo.mes)} · ${ciclo.pago ? 'pago' : ciclo.estado === 'atrasado' ? 'venceu ' + dataCurta(ciclo.vence).slice(0, 5) : 'vence ' + dataCurta(ciclo.vence).slice(0, 5)}`),
            c.atrasados ? h('span', { class: 'etiqueta perigo' }, `${c.atrasados} ${c.atrasados === 1 ? 'mês' : 'meses'} em atraso`) : null,
            c.status !== 'ativo' ? h('span', { class: 'etiqueta' }, d.status[c.status]) : null)
        : h('p', { class: 'dica', style: { margin: '6px 0 0' } }, 'sem ciclo neste mês'),
      combinadas
        ? h('div', { style: { 'margin-top': '10px' } },
            h('div', { class: 'barra' }, h('i', { style: { width: `${pct}%` } })),
            h('small', { class: 'dica', style: { margin: '4px 0 0', display: 'block' } }, `${feitas} de ${combinadas} peças entregues este mês`))
        : h('small', { class: 'dica', style: { margin: '6px 0 0', display: 'block' } }, `${feitas} ${feitas === 1 ? 'peça entregue' : 'peças entregues'} este mês · sem limite combinado`),
      h('div', { class: 'botoes', style: { 'margin-top': '10px' } }, ciclo && !ciclo.pago ? receber : null, entrega));
  };

  const novo = h('button', { class: 'botao chamar' }, icone('mais'), 'Novo contrato');
  novo.addEventListener('click', () => novoContrato(d));

  const corpo = d.lista.length
    ? h('div', { class: 'grade tres' }, d.lista.map(cartao))
    : h('div', { class: 'vazio' },
        h('strong', {}, 'Nenhum cliente mensal ainda'),
        'Contrato mensal é o piso do faturamento: ele se repete sem você vender de novo. Crie um a partir de uma proposta mensal fechada, ou à mão.');

  return h('div', { class: 'tela' },
    cabeca('Mensais', `${real(r.ativo)} por mês garantidos`, [novo]),
    selos,
    d.propostasMensais.length
      ? h('section', { class: 'cartao', style: { '--i': 4, 'margin-top': '18px' } },
          h('h2', {}, 'Propostas mensais fechadas sem contrato'),
          h('p', { class: 'dica' }, 'Elas já foram vendidas — vire contrato para o app cobrar e contar as entregas.'),
          h('div', { class: 'botoes' }, d.propostasMensais.map((p) => {
            const b = h('button', { class: 'botao secundario pequeno' }, `${p.numero} · ${p.cliente} — ${real(p.valor)}/mês`);
            b.addEventListener('click', () => executar(b, () => chamar('contratoDaProposta', { numero: p.numero }), 'Contrato criado').then((x) => x && recarregar()));
            return b;
          })))
      : null,
    h('div', { style: { 'margin-top': '18px' } }, corpo));
}

/** O cadastro do contrato, na gaveta: cliente, marca, valor, dia e o que foi combinado. */
function novoContrato(d) {
  const cliente = h('select', {}, d.clientes.map((c) => h('option', { value: c.id }, [c.nome, c.empresa].filter(Boolean).join(' · '))));
  const marca = h('select', {});
  const desenharMarcas = () => {
    const c = d.clientes.find((x) => x.id === cliente.value);
    const ativas = (c ? c.marcas : []).filter((m) => m.ativo !== false);
    marca.replaceChildren(h('option', { value: '' }, ativas.length ? 'Sem marca (pessoa)' : 'Este cliente não tem marca'), ...ativas.map((m) => h('option', { value: m.id }, m.nome)));
  };
  cliente.addEventListener('change', desenharMarcas);
  desenharMarcas();

  const servico = h('input', { type: 'text', placeholder: 'Social media, Gestão de redes…' });
  const valor = h('input', { type: 'text', inputmode: 'decimal', placeholder: '900' });
  const entregas = h('input', { type: 'number', min: '1', placeholder: 'vazio = sem limite' });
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

  abrirGaveta({
    rotulo: 'Mensal',
    titulo: 'Novo contrato',
    subtitulo: 'O que se repete todo mês',
    miolo: [
      h('section', { class: 'secao-gaveta', style: { '--i': 0 } }, h('h3', {}, 'De quem'),
        h('div', { class: 'caixa' }, h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Cliente', cliente), h('label', { class: 'campo' }, 'Marca', marca)))),
      h('section', { class: 'secao-gaveta', style: { '--i': 1 } }, h('h3', {}, 'O combinado'),
        h('div', { class: 'caixa' },
          h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Serviço', servico), h('label', { class: 'campo' }, 'Valor por mês', valor)),
          h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Entregas por mês', entregas), h('label', { class: 'campo' }, 'Cobrança no dia', dia)),
          h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'Início', inicio), h('label', { class: 'campo' }, 'Meses de contrato', meses)),
          h('p', { class: 'dica' }, 'Sem meses combinados, o contrato corre até você encerrar.'))),
    ],
    pe: criar,
  });
}

async function abrirContrato(id) {
  const d = await chamar('contratos');
  const c = d.lista.find((x) => x.id === id);
  if (!c) return;

  const acao = (rotulo, classe, fn, confirmar) => {
    const b = h('button', { class: `botao pequeno ${classe}` }, rotulo);
    b.addEventListener('click', async () => {
      if (confirmar && !await confirmarNaTela(confirmar)) return;
      fn(b);
    });
    return b;
  };

  const renovar = acao('Renovar por 6 meses', 'secundario', (b) =>
    executar(b, () => chamar('contratoRenovar', { id, meses: 6 }), 'Contrato renovado').then((r) => r && (fecharGaveta(), recarregar())));
  const mudarEstado = (nome, rotulo, pergunta) => acao(rotulo, nome === 'encerrar' ? 'perigo' : 'secundario', (b) =>
    executar(b, () => chamar('contratoEstado', { id, acao: nome }), `Contrato ${rotulo.toLowerCase()}`).then((r) => r && (fecharGaveta(), recarregar())), pergunta);

  const ehThumb = /thumb/i.test(String((c && c.servico) || ''));
  const titulo = h('input', { type: 'text', placeholder: ehThumb ? 'Thumb — nome do vídeo' : 'Post carrossel — lançamento' });
  const tipo = h('select', {}, ['post', 'carrossel', 'reels', 'story', 'thumbnail', 'arte', 'outro'].map((x) => h('option', { value: x, selected: ehThumb && x === 'thumbnail' }, x)));
  const quando = h('input', { type: 'date', value: hojeISO() });
  const guardar = h('button', { class: 'botao' }, icone('mais'), 'Guardar entrega');
  guardar.addEventListener('click', () =>
    executar(guardar, () => chamar('contratoEntrega', { id, titulo: titulo.value, tipo: tipo.value, em: quando.value }), 'Entrega registrada').then((r) => {
      if (!r) return;
      fecharGaveta();
      recarregar();
    }));

  abrirGaveta({
    rotulo: d.status[c.status],
    titulo: c.servico,
    subtitulo: `${c.cliente} · ${real(c.valor)}/mês · cobrança dia ${c.diaCobranca}${c.terminaEm ? ` · até ${mesCurto(c.terminaEm)}` : ' · sem prazo'}`,
    miolo: [
      h('section', { class: 'secao-gaveta', style: { '--i': 0 } }, h('h3', {}, 'Os meses'),
        h('div', { class: 'caixa' }, c.ciclos.map((x) => {
          const pagar = h('button', { class: 'botao pequeno' }, 'Recebi');
          pagar.addEventListener('click', () => executar(pagar, () => chamar('contratoPago', { id, mes: x.mes }), `${mesCurto(x.mes)} recebido`).then((r) => r !== undefined && (fecharGaveta(), recarregar())));
          return h('div', { class: 'opcao-linha' },
            h('div', {}, h('strong', {}, mesCurto(x.mes)), h('div', { class: 'dica', style: { margin: 0 } }, `vence ${dataCurta(x.vence)}${c.entregasPorCiclo ? ` · ${x.entregues}/${c.entregasPorCiclo} peças` : ''}`)),
            h('div', { style: { 'text-align': 'right' } },
              h('span', { class: `etiqueta ${ESTADO_CICLO[x.estado] || ''}` }, x.pago ? `pago ${dataCurta(x.pagoEm).slice(0, 5)}` : x.estado),
              x.pago || x.estado === 'futuro' ? null : h('div', { style: { 'margin-top': '6px' } }, pagar)));
        }))),
      h('section', { class: 'secao-gaveta', style: { '--i': 1 } }, h('h3', {}, 'Peças entregues'),
        c.entregas.length
          ? h('ul', { class: 'historico' }, c.entregas.slice().reverse().map((e) => h('li', {}, h('strong', {}, e.titulo), ` — ${e.tipo}`, h('small', {}, dataCurta(e.em)))))
          : h('p', { class: 'dica' }, 'Nenhuma peça registrada ainda.'),
        h('div', { class: 'caixa', style: { 'margin-top': '10px' } },
          h('div', { class: 'linha-campos' }, h('label', { class: 'campo' }, 'O que saiu', titulo), h('label', { class: 'campo' }, 'Tipo', tipo), h('label', { class: 'campo' }, 'Quando', quando)),
          guardar)),
      c.historico.length
        ? h('section', { class: 'secao-gaveta', style: { '--i': 2 } }, h('h3', {}, 'Histórico'),
            h('ul', { class: 'historico' }, c.historico.map((x) => h('li', {}, x.texto, h('small', {}, dataCurta(x.em))))))
        : null,
      h('section', { class: 'secao-gaveta', style: { '--i': 3 } }, h('h3', {}, 'O contrato'),
        h('div', { class: 'botoes' },
          renovar,
          c.status === 'ativo' ? mudarEstado('pausar', 'Pausar') : mudarEstado('retomar', 'Retomar'),
          c.status === 'encerrado' ? null : mudarEstado('encerrar', 'Encerrar', 'Encerrar este contrato? Os meses já corridos continuam no histórico.'),
          botaoApagar('este contrato', 'contratoApagar', { id }, () => (fecharGaveta(), irPara('mensais'))))),
    ],
  });
}

// ── PORTFÓLIO ────────────────────────────────────────────────────────────────

function etiquetaRede(l) {
  const nome = l.rede === 'instagram' ? 'Instagram' : 'Behance';
  return h('button', { class: `rede ${l.rede}`, title: l.url, onclick: (e) => { e.stopPropagation(); chamar('abrirLink', { url: l.url }); } }, h('i', {}, l.rede === 'instagram' ? 'IG' : 'Bē'), nome);
}

async function telaPortfolio() {
  const d = await chamar('portfolio');
  const ativos = d.lista.filter((x) => x.ativo !== false);
  const cartoes = d.lista.map((x, i) => {
    const posicao = ativos.indexOf(x) + 1;
    const fora = x.ativo === false;
    const mover = (delta) => executar(null, () => chamar('portfolioMover', { id: x.id, posicao: posicao + delta })).then((r) => r && recarregar());
    const alternar = h('button', { class: 'botao pequeno secundario' }, fora ? 'Voltar' : 'Tirar');
    alternar.addEventListener('click', () => executar(alternar, () => chamar('portfolioAtivo', { id: x.id, ativo: fora })).then((r) => r !== undefined && recarregar()));
    const ehSite = x.tipo === 'site';
    const refazer = ehSite ? h('button', { class: 'icone', title: x.capa ? 'Tirar o print de novo' : 'Tirar o print' }, icone('refazer')) : null;
    if (refazer) refazer.addEventListener('click', () => executar(refazer, () => chamar('portfolioSitePrint', { id: x.id, refazer: true }), 'Print novo').then((r) => r && recarregar()));
    return h('article', { class: `projeto ${fora ? 'fora' : ''}`, style: { '--i': i } },
      h('div', { class: 'capa' }, x.capa ? h('img', { src: x.capa, alt: x.nome, loading: 'lazy' }) : ehSite ? h('div', { class: 'sem-capa' }, 'Sem print ainda') : null, fora ? null : h('span', { class: 'ordem' }, posicao)),
      h('div', { class: 'corpo' },
        h('strong', {}, x.nome),
        h('div', { class: 'links' },
          ehSite ? h('button', { class: 'rede', title: x.url, onclick: (e) => { e.stopPropagation(); chamar('abrirLink', { url: x.url }); } }, h('i', {}, 'www'), x.url.replace(/^https:\/\//, '').replace(/\/$/, '')) : null,
          x.links.map(etiquetaRede), fora ? h('span', { class: 'etiqueta' }, 'fora das propostas') : null),
        h('div', { class: 'controles' },
          fora ? null : h('button', { class: 'icone', title: 'Mais para o começo', disabled: posicao <= 1, onclick: () => mover(-1) }, icone('esquerda')),
          fora ? null : h('button', { class: 'icone', title: 'Mais para o fim', disabled: posicao >= ativos.length, onclick: () => mover(1) }, icone('direita')),
          refazer,
          h('button', { class: 'icone', title: 'Ligar a um link do Behance ou Instagram', onclick: () => vincularProjeto(x) }, icone('link')),
          alternar)));
  });
  return h('div', { class: 'tela' },
    cabeca('Portfólio', `${ativos.length} ${ativos.length === 1 ? 'projeto entra' : 'projetos entram'} nas propostas, nesta ordem`, [
      h('button', { class: 'botao secundario', onclick: siteNoPortfolio }, icone('mais'), 'Site'),
      h('button', { class: 'botao secundario', onclick: projetoDeFora }, icone('mais'), 'Projeto de fora'),
      h('button', { class: 'botao secundario', onclick: () => colarLink() }, icone('link'), 'Colar link'),
      h('button', { class: 'botao chamar', onclick: doBehance }, 'Do Behance'),
    ]),
    d.sitePendente ? faixaSitePendente() : null,
    cartoes.length ? h('div', { class: 'galeria' }, cartoes) : h('div', { class: 'vazio' }, h('strong', {}, 'Nenhum projeto ainda'), 'Ponha aqui os trabalhos que você quer mostrar nas propostas.'));
}

async function doBehance() {
  const lista = h('div', { class: 'lista-behance' }, h('div', { class: 'carregando-tela', style: { 'min-height': '200px' } }));
  abrirGaveta({ rotulo: 'Portfólio', titulo: 'Projetos do Behance', subtitulo: 'Lidos do seu perfil público agora. Os que já estão no portfólio vêm marcados.', miolo: lista });
  try {
    const itens = await chamar('portfolioBehance');
    lista.replaceChildren(...itens.map((x, i) => {
      const trazer = h('button', { class: 'botao pequeno' }, 'Trazer');
      trazer.addEventListener('click', () => colarLink(x.url));
      return h('div', { class: 'item-behance', style: { '--i': i } },
        h('div', {}, h('strong', {}, x.nomeProvavel), h('span', {}, x.dono ? `no portfólio como "${x.dono.nome}"` : x.url.replace('https://www.', ''))),
        x.dono ? h('span', { class: 'etiqueta verde' }, icone('check'), 'no portfólio') : trazer);
    }));
  } catch (erro) {
    lista.replaceChildren(h('div', { class: 'vazio' }, h('strong', {}, 'O Behance não respondeu'), erro.message));
  }
}

function colarLink(url = '') {
  const endereco = h('input', { type: 'url', value: url, placeholder: 'https://www.behance.net/gallery/... ou https://www.instagram.com/p/...' });
  const ler = h('button', { class: 'botao' }, 'Ler link');
  const previa = h('div', {});
  const pe = h('div', { class: 'botoes' });

  const mostrar = (lido) => {
    const nome = h('input', { type: 'text', value: lido.titulo || '' });
    const importarBotao = h('button', { class: 'botao chamar' }, icone('check'), 'Colocar no portfólio');
    const escolher = h('button', { class: 'botao secundario' }, lido.imagem ? 'Usar outra imagem' : 'Escolher imagem');
    const concluir = async (botao, escolherArquivo) => {
      const r = await executar(botao, () => chamar('portfolioImportar', { lido, nome: nome.value, escolherArquivo }), (x) => (x ? `${x.nome} entrou no portfólio` : null));
      if (r) {
        fecharGaveta();
        irPara('portfolio');
      }
    };
    importarBotao.addEventListener('click', () => concluir(importarBotao, false));
    escolher.addEventListener('click', () => concluir(escolher, true));
    if (!lido.imagem) importarBotao.disabled = true;
    previa.replaceChildren(h('div', { class: 'previa-link' },
      lido.imagem ? h('img', { src: lido.imagem, alt: '' }) : h('div', { class: 'sem-capa' }, 'O link não trouxe a capa. Escolha a imagem no computador.'),
      h('div', {}, h('span', { class: `rede ${lido.tipo.startsWith('instagram') ? 'instagram' : ''}` }, h('i', {}, lido.tipo.startsWith('instagram') ? 'IG' : 'Bē'), lido.tipo.startsWith('instagram') ? 'Instagram' : 'Behance'),
        h('label', { class: 'campo', style: { 'margin-top': '12px' } }, 'Nome no portfólio', nome),
        h('p', { class: 'dica', style: { margin: '8px 0 0' } }, lido.url))));
    pe.replaceChildren(escolher, importarBotao);
  };

  ler.addEventListener('click', () => executar(ler, () => chamar('portfolioLerLink', { url: endereco.value })).then((lido) => lido && mostrar(lido)));
  endereco.addEventListener('keydown', (e) => e.key === 'Enter' && ler.click());

  abrirGaveta({
    rotulo: 'Portfólio',
    titulo: 'Projeto a partir de um link',
    subtitulo: 'Projeto do Behance ou post do Instagram. O link fica guardado no projeto.',
    miolo: [h('div', { class: 'linha-acao', style: { 'margin-top': '0' } }, h('label', { class: 'campo' }, 'Link', endereco), ler), h('div', { style: { 'margin-top': '16px' } }, previa)],
    pe: [pe],
  });
  if (url) ler.click();
  else endereco.focus();
}

function projetoDeFora() {
  const nome = h('input', { type: 'text', placeholder: 'ex.: Identidade visual Lume' });
  const escolher = h('button', { class: 'botao chamar' }, 'Escolher imagem e salvar');
  escolher.addEventListener('click', async () => {
    const r = await executar(escolher, () => chamar('portfolioNovo', { nome: nome.value }), (x) => (x ? `${x.nome} entrou no portfólio` : null));
    if (r) {
      fecharGaveta();
      irPara('portfolio');
    }
  });
  abrirGaveta({ rotulo: 'Portfólio', titulo: 'Projeto de fora', subtitulo: 'Um trabalho que não está no Behance nem no Instagram: uma arte inteira, até 1600 px.', miolo: [h('label', { class: 'campo' }, 'Nome', nome)], pe: [escolher] });
  nome.focus();
}

function siteNoPortfolio() {
  const nome = h('input', { type: 'text', placeholder: 'ex.: Feira Exemplo' });
  const endereco = h('input', { type: 'url', placeholder: 'https://...' });
  const salvar = h('button', { class: 'botao chamar' }, icone('check'), 'Pôr no portfólio');
  salvar.addEventListener('click', async () => {
    const r = await executar(salvar, () => chamar('portfolioSite', { nome: nome.value, url: endereco.value }), (x) => (x ? `${x.nome} entrou no portfólio — o print sai em alguns segundos` : null));
    if (!r) return;
    fecharGaveta();
    await irPara('portfolio');
    chamar('portfolioSitePrint', { id: r.id })
      .then(() => telaAtual === 'portfolio' && recarregar())
      .catch((erro) => aviso(`${r.nome}: ${erro.message}`, 'erro'));
  });
  endereco.addEventListener('keydown', (e) => e.key === 'Enter' && salvar.click());
  abrirGaveta({ rotulo: 'Portfólio', titulo: 'Site', subtitulo: 'Um site que você fez. Na proposta, o print da primeira tela abre o site numa aba nova.', miolo: [h('label', { class: 'campo' }, 'Nome', nome), h('label', { class: 'campo' }, 'Endereço', endereco)], pe: [salvar] });
  nome.focus();
}

function vincularProjeto(x) {
  const endereco = h('input', { type: 'url', placeholder: 'link do projeto no Behance ou do post no Instagram' });
  const ligar = h('button', { class: 'botao' }, icone('link'), 'Ligar');
  ligar.addEventListener('click', () => executar(ligar, () => chamar('portfolioVincular', { id: x.id, url: endereco.value }), 'Link guardado').then((r) => {
    if (!r) return;
    fecharGaveta();
    recarregar();
  }));
  const atuais = x.links.map((l) => {
    const tirar = h('button', { class: 'icone', title: 'Desligar' }, icone('lixo'));
    tirar.addEventListener('click', () => executar(tirar, () => chamar('portfolioDesvincular', { id: x.id, chave: l.chave }), 'Link desligado').then((r) => {
      if (!r) return;
      fecharGaveta();
      recarregar();
    }));
    return h('div', { class: 'link-caixa', style: { 'margin-bottom': '8px' } }, h('code', {}, l.url), tirar);
  });
  abrirGaveta({
    rotulo: 'Portfólio',
    titulo: x.nome,
    subtitulo: 'Onde este trabalho está publicado.',
    miolo: [atuais, h('div', { class: 'linha-acao' }, h('label', { class: 'campo' }, 'Novo link', endereco), ligar)],
    pe: [botaoApagar('este projeto do portfólio', 'portfolioApagar', { id: x.id }, () => (fecharGaveta(), irPara('portfolio')), { pequeno: false })],
  });
  endereco.focus();
}

// ── BRIEFING ─────────────────────────────────────────────────────────────────

const CLASSE_BRIEFING = { rascunho: '', enviado: 'alerta', incompleto: 'alerta', respondido: 'verde' };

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
  const data = (iso) => (iso ? dataCurta(String(iso).slice(0, 10)) : '');
  const botao = (rotulo, nomeIcone, aoClicar, classe = 'botao pequeno secundario') => {
    const b = h('button', { class: classe }, icone(nomeIcone), rotulo);
    b.addEventListener('click', () => aoClicar(b));
    return b;
  };
  const ligar = (id) => (b) => executar(b, () => chamar('briefingLigar', { id, projetoId: p.id }), 'Briefing ligado a este projeto').then((r) => r && recarregar());

  const novo = botao('Novo briefing', 'mais', () => {
    const escolha = h('select', {}, roteiros.map((r) => h('option', { value: r.id, selected: r.id === p.briefingSugerido }, r.nome)));
    const criar = botao('Criar o briefing', 'check', (b) =>
      executar(b, () => chamar('projetoBriefingNovo', { id: p.id, roteiro: escolha.value }), (r) => `Briefing de ${r.servicoNome} criado — falta pôr no ar e mandar`).then((r) => r && recarregar()), 'botao chamar');
    abrirGaveta({
      rotulo: p.nome,
      titulo: 'Novo briefing',
      subtitulo: 'Já nasce ligado a este projeto, com o cliente e a marca dele',
      miolo: [h('label', { class: 'campo' }, 'Roteiro', escolha), h('p', { class: 'dica' }, 'O sugerido é o do tipo do projeto. As perguntas ficam copiadas no briefing: mudar o roteiro depois não muda o que o cliente já viu.')],
      pe: [criar],
    });
  });

  const cartao = (b) => {
    const acoes = [];
    if (b.respostas) acoes.push(botao('Ver respostas', 'olho', () => verRespostas(b), 'botao pequeno'));
    if (b.link) acoes.push(botao('Copiar link', 'copiar', (x) => executar(x, () => chamar('copiar', { texto: b.link }), 'Link do briefing copiado')));
    else if (!b.respondidoEm) acoes.push(botao('Pôr no ar', 'subir', (x) => executar(x, () => chamar('briefingPublicar', { id: b.id }), (pub) => `No ar: ${pub.url}`).then((r) => r && recarregar())));
    if (!b.respondidoEm) {
      acoes.push(botao('Mandar no WhatsApp', 'chat', (x) =>
        executar(x, async () => {
          const m = await chamar('briefingMandar', { id: b.id });
          if (m.whatsapp) await chamar('abrirLink', { url: m.whatsapp });
          else await chamar('copiar', { texto: m.texto });
          return m;
        }, (m) => (m.whatsapp ? `WhatsApp de ${m.cliente} aberto, com o link do briefing` : `${m.cliente} não tem WhatsApp cadastrado — a mensagem foi copiada`)).then((r) => r && recarregar()), 'botao pequeno chamar'));
    }
    if (b.ambiguo) acoes.push(botao('Ligar a este projeto', 'check', ligar(b.id)));
    else {
      acoes.push(botao('Desligar do projeto', 'fechar', async (x) => {
        if (!await confirmarNaTela(`Tirar o briefing de ${b.servicoNome} deste projeto? Ele continua na aba Briefing, sem projeto.`)) return;
        executar(x, () => chamar('briefingDesligar', { id: b.id }), 'Briefing desligado do projeto').then((r) => r && recarregar());
      }));
    }
    const datas = [`criado ${data(b.criadoEm)}`, b.publicadaEm ? `no ar ${data(b.publicadaEm)}` : '', b.respondidoEm ? `respondido ${data(b.respondidoEm)}` : ''].filter(Boolean).join(' · ');
    return h('article', { class: 'caixa briefing-do-projeto', id: `briefing-${b.id}` },
      h('div', { class: 'briefing-cabeca' },
        h('strong', {}, b.servicoNome),
        h('span', { class: `etiqueta ${{ enviado: 'alerta', incompleto: 'alerta', respondido: 'verde' }[b.estado] || ''}` }, b.rotuloEstado || b.estado),
        b.faltando && b.faltando.length && b.respondidoEm ? h('span', { class: 'etiqueta' }, `faltam ${b.faltando.length}`) : null,
        b.ambiguo ? h('span', { class: 'etiqueta alerta' }, 'pela proposta, em mais de um projeto') : null),
      h('small', {}, datas),
      h('div', { class: 'botoes', style: { 'margin-top': '8px' } }, acoes));
  };

  return h('section', { class: 'briefings-do-projeto', style: { 'margin-bottom': '16px' } },
    h('div', { class: 'briefing-cabeca' }, h('h3', {}, `Briefings (${lista.length})`), novo),
    lista.length ? lista.map(cartao) : h('p', { class: 'dica' }, 'Nenhum briefing neste projeto ainda. "Novo briefing" cria, com ou sem proposta.'),
    paraLigar.length
      ? h('div', { class: 'caixa' },
          h('strong', {}, 'Outros briefings deste cliente'),
          paraLigar.map((x) => h('div', { class: 'opcao-linha' },
            h('span', {}, `${x.servicoNome} · ${x.rotuloEstado || x.estado}${x.projetoId ? ` · no projeto ${x.projetoId}` : ' · sem projeto'}`),
            botao('Ligar a este projeto', 'check', ligar(x.id)))))
      : null);
}
// FIM DA SEÇÃO BRIEFINGS DO PROJETO

// CARTÃO DO BRIEFING
function cartaoDoBriefing(b, estados, i) {
  const acoes = [];
  if (b.respostas) acoes.push(h('button', { class: 'botao pequeno', onclick: () => verRespostas(b) }, icone('olho'), 'Ver respostas'));
  if (b.link) {
    acoes.push(h('button', { class: 'botao pequeno secundario', onclick: () => executar(null, () => chamar('copiar', { texto: b.link }), 'Link copiado') }, icone('copiar'), 'Copiar link'));
  } else if (!b.respondidoEm) {
    const publicar = h('button', { class: 'botao pequeno chamar' }, icone('subir'), 'Pôr no ar');
    publicar.addEventListener('click', () => executar(publicar, () => chamar('briefingPublicar', { id: b.id }), (pub) => `No ar: ${pub.url}`).then((r) => r && recarregar()));
    acoes.push(publicar);
  }
  const projetosDele = (b.projetos || []).map((pj) =>
    h('button', { class: 'link-projeto', title: `Abrir o projeto ${pj.nome}`, onclick: () => abrirProjeto(pj.id) }, `Projeto: ${pj.nome} ↗`));
  const linha = [b.cliente.empresa, b.servicoNome, b.propostaNumero ? `proposta ${b.propostaNumero}` : 'sem proposta'].filter(Boolean).join(' · ');
  return h('article', { class: 'cartao-briefing', style: { '--i': i } },
    h('div', { class: 'cb-topo' },
      h('div', { class: 'cb-quem' },
        h('strong', {}, b.cliente.nome),
        h('span', { class: 'cb-linha' }, linha),
        projetosDele.length ? h('div', { class: 'cb-projetos' }, projetosDele) : h('span', { class: 'cb-linha' }, 'sem projeto')),
      h('div', { class: 'cb-etiquetas' },
        h('span', { class: `etiqueta ${CLASSE_BRIEFING[b.estado] || ''}` }, estados[b.estado] || b.estado),
        b.faltando && b.faltando.length ? h('span', { class: 'etiqueta' }, `faltam ${b.faltando.length}`) : null)),
    h('div', { class: 'cb-acoes' },
      h('div', { class: 'botoes' }, acoes),
      botaoApagar('este briefing', 'briefingApagar', { id: b.id }, recarregar,
        { pergunta: `Apagar o briefing de ${b.cliente.nome}? As respostas que ele já mandou somem junto.`, soIcone: true })));
}
// FIM DO CARTÃO DO BRIEFING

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
    rotulo: `Briefing ${b.id}`,
    titulo: b.cliente.nome,
    subtitulo: [b.cliente.empresa, b.servicoNome, b.propostaNumero ? `proposta ${b.propostaNumero}` : ''].filter(Boolean).join(' · '),
    larga: true,
    miolo: [blocoRespostas(v)],
  });
}
// FIM DAS RESPOSTAS DO BRIEFING

async function telaBriefing() {
  const d = await chamar('briefings');
  const ativos = d.lista.filter((b) => b.estado !== 'respondido');
  const prontos = d.lista.filter((b) => b.estado === 'respondido');

  const cartaoBriefing = (b, i) => cartaoDoBriefing(b, d.estados, i);

  const sincronizar = h('button', { class: 'botao secundario' }, icone('refazer'), 'Buscar respostas');
  sincronizar.addEventListener('click', () => executar(sincronizar, () => chamar('briefingSincronizar'), (n) => `${n} respondido(s)`).then((r) => r !== undefined && recarregar()));

  const pendentes = d.semBriefing.map((p) => {
    const b = h('button', { class: 'botao pequeno chamar' }, icone('mais'), 'Criar e pôr no ar');
    b.addEventListener('click', () => executar(b, () => chamar('briefingPublicar', { numero: p.numero }), (pub) => `No ar: ${pub.url}`).then((r) => r && recarregar()));
    return h('div', { class: 'opcao-linha' }, h('div', {}, h('strong', {}, p.cliente), h('div', { class: 'dica', style: { margin: 0 } }, `proposta ${p.numero} fechada, sem briefing`)), b);
  });

  return h('div', { class: 'tela' },
    cabeca('Briefing', 'O que o cliente responde depois de fechar — e o que já voltou', [sincronizar]),
    pendentes.length ? h('section', { class: 'cartao', style: { '--i': 0, 'margin-bottom': '18px' } }, h('h2', {}, 'Proposta fechada esperando briefing'), pendentes) : null,
    h('h2', { class: 'categoria-nome' }, `Esperando resposta (${ativos.length})`),
    ativos.length ? ativos.map(cartaoBriefing) : h('p', { class: 'dica' }, 'Nenhum briefing no ar.'),
    h('h2', { class: 'categoria-nome', style: { 'margin-top': '22px' } }, `Respondidos (${prontos.length})`),
    prontos.length ? prontos.map(cartaoBriefing) : h('p', { class: 'dica' }, 'Nenhum respondido ainda.'),
    h('h2', { class: 'categoria-nome', style: { 'margin-top': '26px' } }, 'Roteiros por serviço'),
    h('div', { class: 'grade quatro' }, d.roteiros.map((r, i) =>
      h('section', { class: 'cartao', style: { '--i': i }, onclick: () => verRoteiro(r) },
        h('h2', {}, r.nome),
        h('strong', { style: { 'font-size': '22px' } }, r.perguntas),
        h('p', { class: 'dica', style: { margin: '2px 0 0' } }, `perguntas · ${r.obrigatorias} obrigatórias`),
        h('p', { class: 'dica', style: { margin: '8px 0 0' } }, r.secoes.join(' · ') || 'sem blocos'),
        h('button', { class: 'botao pequeno secundario', style: { 'margin-top': '10px' }, onclick: () => verRoteiro(r) }, 'Ver perguntas')))));
}

async function verRoteiro(r) {
  const roteiro = await chamar('briefingRoteiro', { id: r.id }).catch(() => null);
  if (!roteiro) return;
  let secao = null;
  const itens = [];
  for (const p of roteiro.perguntas) {
    if (p.secao && p.secao !== secao) itens.push(h('h3', { class: 'categoria-nome' }, (secao = p.secao)));
    itens.push(h('div', { class: 'caixa', style: { 'margin-bottom': '6px' } },
      h('strong', {}, p.titulo), p.obrigatoria ? h('span', { class: 'etiqueta verde', style: { 'margin-left': '8px' } }, 'obrigatória') : null,
      p.dica ? h('p', { class: 'dica', style: { margin: '4px 0 0' } }, p.dica) : null,
      p.opcoes ? h('p', { class: 'dica', style: { margin: '4px 0 0' } }, p.opcoes.join(' · ')) : null));
  }
  abrirGaveta({ rotulo: 'Roteiro', titulo: r.nome, subtitulo: `${r.perguntas} perguntas, ${r.obrigatorias} obrigatórias`, larga: true, miolo: itens });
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
  let i = 0;
  const salvarCampo = (s, campos, texto) => executar(null, () => chamar('servicoEditar', { id: s.id, campos }), texto);

  const tabelas = [...grupos].map(([g, itens], k) => h('section', { class: 'cartao', style: { '--i': k, 'margin-bottom': '16px' } },
    h('h2', {}, g),
    h('table', { class: 'tabela' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Serviço'), h('th', {}, 'Valor sugerido'), h('th', {}, 'A partir de'), h('th', {}, 'Dias'), h('th', {}, ''))),
      h('tbody', {}, itens.map((s) => {
        const preco = h('input', { type: 'text', inputmode: 'decimal', class: 'preco', value: String(s.preco) });
        const dias = h('input', { type: 'number', class: 'dias', min: '1', value: String(s.prazoDias) });
        const aPartir = h('input', { type: 'checkbox', checked: Boolean(s.aPartirDe) });
        preco.addEventListener('change', () => salvarCampo(s, { preco: preco.value }, `${s.nome}: ${real(preco.value)}`));
        dias.addEventListener('change', () => salvarCampo(s, { prazoDias: dias.value }, `${s.nome}: ${dias.value} dias úteis`));
        aPartir.addEventListener('change', () => salvarCampo(s, { aPartirDe: aPartir.checked }, aPartir.checked ? `${s.nome}: "a partir de"` : `${s.nome}: valor fechado`));
        const remover = h('button', { class: 'icone', title: 'Tirar da tabela' }, icone('lixo'));
        remover.addEventListener('click', async () => await confirmarNaTela(`Tirar "${s.nome}" da tabela? Propostas antigas não mudam.`) && executar(remover, () => chamar('servicoRemover', { id: s.id }), `${s.nome} saiu da tabela`).then((r) => r && recarregar()));
        return h('tr', { style: { '--i': i++ } },
          h('td', {}, h('strong', {}, s.nome), h('div', { class: 'dica', style: { margin: '0' } }, `${s.id}${s.recorrencia === 'mensal' ? ' · mensal' : ''}${s.provisorio ? ' · provisório' : ''}`)),
          h('td', {}, preco), h('td', {}, aPartir), h('td', {}, dias), h('td', {}, remover));
      })))));

  return h('div', { class: 'tela' },
    cabeca('Serviços', 'O valor aqui é sugerido: em cada proposta personalizada você decide o final. Salva ao sair do campo.', [h('button', { class: 'botao chamar', onclick: () => novoServico(d.categorias) }, icone('mais'), 'Novo serviço')]),
    tabelas.length ? tabelas : h('div', { class: 'vazio' }, h('strong', {}, 'Nenhum serviço ainda'), 'Cadastre o que você vende: é daqui que a proposta tira nome, valor e prazo.'));
}

function novoServico(categorias) {
  const c = {
    nome: h('input', { type: 'text' }),
    categoria: h('input', { type: 'text', list: 'lista-categorias' }),
    preco: h('input', { type: 'text', inputmode: 'decimal' }),
    prazoDias: h('input', { type: 'number', min: '1' }),
    resumo: h('input', { type: 'text', placeholder: 'uma frase sobre o serviço' }),
    inclui: h('textarea', { placeholder: 'O que inclui — um item por linha' }),
  };
  const mensal = h('input', { type: 'checkbox' });
  const aPartirDe = h('input', { type: 'checkbox' });
  const salvar = h('button', { class: 'botao' }, icone('check'), 'Cadastrar');
  salvar.addEventListener('click', async () => {
    const campos = { nome: c.nome.value, categoria: c.categoria.value, preco: c.preco.value, prazoDias: c.prazoDias.value, resumo: c.resumo.value, inclui: c.inclui.value.split('\n'), mensal: mensal.checked, aPartirDe: aPartirDe.checked };
    const s = await executar(salvar, () => chamar('servicoNovo', campos), (x) => `${x.nome} entrou na tabela`);
    if (!s) return;
    fecharGaveta();
    irPara('servicos');
  });
  const campo = (rotulo, el) => h('label', { class: 'campo' }, rotulo, el);
  abrirGaveta({
    rotulo: 'Serviços',
    titulo: 'Novo serviço',
    miolo: [
      h('datalist', { id: 'lista-categorias' }, categorias.map((x) => h('option', { value: x }))),
      h('div', { class: 'linha-campos' }, campo('Nome', c.nome), campo('Categoria', c.categoria)),
      h('div', { class: 'linha-campos' }, campo('Valor sugerido', c.preco), campo('Prazo (dias úteis)', c.prazoDias)),
      h('div', { class: 'escolhas' }, h('label', { class: 'escolha' }, mensal, h('div', { class: 'texto' }, h('strong', {}, 'Mensal'))), h('label', { class: 'escolha' }, aPartirDe, h('div', { class: 'texto' }, h('strong', {}, 'A partir de')))),
      h('div', { class: 'linha-campos' }, campo('Resumo', c.resumo)),
      campo('O que inclui', c.inclui),
    ],
    pe: [salvar],
  });
  c.nome.focus();
}

// ── início ───────────────────────────────────────────────────────────────────

const TELAS = { inicio: telaInicio, configuracoes: telaConfiguracoes, operacao: telaOperacao, documentos: telaDocumentos, apresentacoes: telaApresentacao, propostas: telaPropostas, clientes: telaClientes, projetos: telaProjetos, calendario: telaCalendario, mensais: telaMensais, portfolio: telaPortfolio, briefing: telaBriefing, servicos: telaServicos };

for (const b of document.querySelectorAll('.lateral button[data-tela]')) b.addEventListener('click', () => irPara(b.dataset.tela));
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
