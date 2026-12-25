'use strict';

const fs = require('node:fs');
const path = require('node:path');

/**
 * Em `<diretorioDados>/retratos/` — fora de `Documents` (iCloud) e fora do git. O nome é
 * `url-<id>.png`, estável e sobrescrito ao refazer. Quem leva o print para `site/img/portfolio/`
 * (de onde a proposta o mostra) é `acoes.usarPrintDoSite`.
 */

const PRAZO_MS = 15000;

/** A primeira tela: largura de computador e a altura de um notebook. */
const LARGURA = 1280;
const ALTURA_TELA = 800;

/** A mesma espera do PDF da apresentação (`main.js`, 1200ms): fontes e fotos desenhadas. */
const ESPERA_MS = 1200;

const PASTA = 'retratos';
const INDICE = 'index.json';

// ── nomes ───────────────────────────────────────────────────────────────────

/**
 * `/`, `\` e `..` sairiam de `retratos/`; ponto no começo esconderia o arquivo.
 */
function nomeArquivo(id) {
  const v = String(id ?? '');
  if (!v.trim()) throw new Error('o retrato precisa do id do site');
  // eslint-disable-next-line no-control-regex
  if (/[/\\\u0000-\u001f]/.test(v) || v.includes('..') || v.startsWith('.')) {
    throw new Error(`"${v}" não serve como id de retrato (sem barra, ".." ou ponto no começo)`);
  }
  return `url-${v}.png`;
}

/** Nome que o motor escreve. Qualquer outro arquivo da pasta (imagem posta à mão) é intocável. */
const ehDoMotor = (nome) => typeof nome === 'string' && /^url-[^/\\]+\.png$/.test(nome) && !nome.includes('..');

function pedidoDe({ id, url = '', http = false } = {}) {
  const nome = nomeArquivo(id);
  let alvo;
  try {
    alvo = new URL(String(url));
  } catch {
    throw new Error(`"${url}" não é um endereço`);
  }
  const aceitos = http ? ['https:', 'http:'] : ['https:'];
  if (!aceitos.includes(alvo.protocol)) throw new Error(`o print de site só aceita ${http ? 'http:// ou https://' : 'https://'} (veio "${alvo.protocol}")`);
  return { url: alvo.href, nome };
}

// ── o prazo ─────────────────────────────────────────────────────────────────

class PrazoEsgotado extends Error {
  constructor(oque, ms) {
    super(`${oque} passou de ${ms}ms`);
    this.name = 'PrazoEsgotado';
  }
}

/** A promessa, ou um erro próprio depois de `ms` — o que vier primeiro. */
function comPrazo(promessa, ms = PRAZO_MS, oque = 'o retrato') {
  let relogio;
  const estouro = new Promise((_resolve, rejeitar) => {
    relogio = setTimeout(() => rejeitar(new PrazoEsgotado(oque, ms)), ms);
  });
  return Promise.race([Promise.resolve(promessa), estouro]).finally(() => clearTimeout(relogio));
}

const dormirDe = (ms) => new Promise((r) => setTimeout(r, ms));

// ── a janela ────────────────────────────────────────────────────────────────

const OPCOES_JANELA = Object.freeze({
  show: false,
  width: LARGURA,
  height: ALTURA_TELA,
  webPreferences: Object.freeze({ offscreen: true, sandbox: true, contextIsolation: true, nodeIntegration: false, partition: 'retratos' }),
});

/**
 * Tira o print da primeira tela. Nunca lança: falha vira `{ pagina: null, falhas }`. A janela é
 * destruída em qualquer caminho. `gravar(nome, png)` só recebe nome do motor.
 */
async function retratar({ url, nome, criarJanela, gravar, dormir = dormirDe, espera = ESPERA_MS, prazo = PRAZO_MS }) {
  const r = { pagina: null, falhas: [] };
  const falhar = (erro) => r.falhas.push({ item: 'pagina', erro: erro && erro.message ? erro.message : String(erro) });
  let janela = null;
  try {
    if (!ehDoMotor(nome)) throw new Error(`"${nome}" não é um nome do motor — o retrato não escreve arquivo alheio`);
    janela = criarJanela({ ...OPCOES_JANELA, webPreferences: { ...OPCOES_JANELA.webPreferences } });
    const wc = janela.webContents;
    wc.setWindowOpenHandler(() => ({ action: 'deny' }));
    await comPrazo(janela.loadURL(url), prazo, 'carregar a página');
    await dormir(espera);
    const img = await comPrazo(wc.capturePage(), prazo, 'o print da primeira tela');
    if (img.isEmpty()) throw new Error('o print da primeira tela saiu vazio');
    gravar(nome, img.toPNG());
    r.pagina = nome;
    return r;
  } catch (erro) {
    falhar(erro);
    return r;
  } finally {
    try {
      if (janela && !(janela.isDestroyed && janela.isDestroyed())) janela.destroy();
    } catch {
      /* janela que já caiu não impede a resposta */
    }
  }
}

function lerIndice(pasta) {
  try {
    const i = JSON.parse(fs.readFileSync(path.join(pasta, INDICE), 'utf8'));
    return i && typeof i === 'object' && !Array.isArray(i) ? i : {};
  } catch {
    return {};
  }
}

/** Grava por arquivo temporário + rename: um índice pela metade faria refazer tudo. */
function gravarIndice(pasta, indice) {
  const alvo = path.join(pasta, INDICE);
  const tmp = `${alvo}.tmp.${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(indice, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, alvo);
}

/**
 * Devolve `{ pagina: caminho absoluto|null, refeito, geradoEm, falhas }`. Captura que falha não
 * mexe no registro nem apaga o print antigo.
 */
async function obter({ pedido, pasta, retratar: tirar, agora, refazer = false }) {
  const p = pedidoDe(pedido);
  const indice = lerIndice(pasta);
  const antes = indice[p.nome];
  const absoluto = path.join(pasta, p.nome);
  if (!refazer && antes && antes.url === p.url && fs.existsSync(absoluto)) {
    return { pagina: absoluto, refeito: false, geradoEm: antes.geradoEm, falhas: [] };
  }
  const geradoEm = agora();
  fs.mkdirSync(pasta, { recursive: true });
  const r = await tirar({ url: p.url, nome: p.nome });
  if (!r.pagina) return { pagina: null, refeito: false, geradoEm: null, falhas: r.falhas };
  indice[p.nome] = { geradoEm, url: p.url };
  gravarIndice(pasta, indice);
  return { pagina: absoluto, refeito: true, geradoEm, falhas: r.falhas };
}

module.exports = {
  PRAZO_MS,
  LARGURA,
  ALTURA_TELA,
  ESPERA_MS,
  PASTA,
  INDICE,
  OPCOES_JANELA,
  PrazoEsgotado,
  nomeArquivo,
  ehDoMotor,
  pedidoDe,
  comPrazo,
  retratar,
  lerIndice,
  gravarIndice,
  obter,
};
