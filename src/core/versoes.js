'use strict';

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');

const store = require('./store/base');
const sincronia = require('./sincronia');

/**
 * `npm run empacotar:windows` (e `npm run publicar:versao`, sem montar zip) publica o código —
 * `src`, `assets`, `site` e `package.json` — no Worker das propostas. O app no Windows confere ao
 * abrir e a cada 3 horas; se há versão mais nova, baixa, confere o sha256 e grava em
 * `<dados>/versoes/<versao>`. Na próxima abertura, `ui/inicio.js` carrega essa pasta.
 */

const LEVAR = ['src', 'assets', 'site', 'package.json', 'marca.local.json'];
/** Nunca no pacote: arte de aprovação (é de cliente) — mesmo que um dia entre no git por engano. */
const FORA = (rel) => rel.startsWith('site/aprovacao/');

function rastreados(raiz) {
  try {
    const git = (...args) => require('node:child_process').execFileSync('git', ['ls-files', '-z', ...args], { cwd: raiz, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\0').filter(Boolean);
    return new Set([...git('--cached', ...LEVAR), ...git('--others', '--exclude-standard', ...LEVAR.filter((i) => i !== 'site'))]);
  } catch {
    return null;
  }
}

const pastaVersoes = () => path.join(store.diretorioDados(), 'versoes');

const arquivoDeAjustes = () => path.join(store.diretorioDados(), 'este-computador.json');
function ajustesDaqui() {
  try { return JSON.parse(fs.readFileSync(arquivoDeAjustes(), 'utf8')) || {}; } catch { return {}; }
}
const atualizaSozinho = () => ajustesDaqui().atualizar_sozinho !== false;
function definirAtualizaSozinho(ligada) {
  fs.mkdirSync(store.diretorioDados(), { recursive: true });
  fs.writeFileSync(arquivoDeAjustes(), JSON.stringify({ ...ajustesDaqui(), atualizar_sozinho: !!ligada }));
  return atualizaSozinho();
}
const maiorElectron = () => Number(String(process.versions.electron || '0').split('.')[0]);

function lerJson(f) {
  try {
    return JSON.parse(fs.readFileSync(f, 'utf8'));
  } catch {
    return null;
  }
}

/** A versão que veio dentro do pacote (o `versao.json` que o empacotador grava). */
function embutida(raiz) {
  return lerJson(path.join(raiz, 'versao.json'));
}

/** A versão baixada que está valendo, se houver. */
function instalada() {
  const v = lerJson(path.join(pastaVersoes(), 'atual.json'));
  return v && fs.existsSync(path.join(pastaVersoes(), v.versao, 'src', 'ui', 'main.js')) ? v : null;
}

/**
 * Qual código abrir: a pasta da versão baixada, quando ela é mais nova que a embutida; senão
 * `null` (o código do próprio pacote).
 */
function pastaParaCarregar(raiz) {
  const e = embutida(raiz);
  const i = instalada();
  if (!i || (e && e.em >= i.em)) return null;
  return path.join(pastaVersoes(), i.versao);
}

/** A marca de uma versão. `electron` é o maior da versão com que o pacote foi montado. */
function carimbo(git, electron = maiorElectron() || null) {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return { versao: `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${git ? `-${git}` : ''}`, em: d.getTime(), electron };
}

function listar(raiz, rel = '') {
  const abs = path.join(raiz, rel);
  if (fs.statSync(abs).isFile()) return [rel];
  return fs.readdirSync(abs).filter((n) => !n.startsWith('.')).flatMap((n) => listar(raiz, path.join(rel, n)));
}

function montarPacote(raiz, marca, { extra = {} } = {}) {
  const arquivos = { ...extra };
  const doGit = rastreados(raiz);
  for (const item of LEVAR) {
    if (!fs.existsSync(path.join(raiz, item))) continue;
    for (const rel of listar(raiz, item)) {
      const chave = rel.split(path.sep).join('/');
      if (FORA(chave) || (doGit && chave !== 'marca.local.json' && !doGit.has(chave))) continue;
      arquivos[chave] = fs.readFileSync(path.join(raiz, rel)).toString('base64');
    }
  }
  const gz = zlib.gzipSync(Buffer.from(JSON.stringify({ ...marca, arquivos })));
  return { gz, meta: { ...marca, sha256: crypto.createHash('sha256').update(gz).digest('hex'), bytes: gz.length } };
}

/** Publica a versão para o PC buscar. `marca` é a mesma que foi no `versao.json` do pacote. */
async function publicar(raiz, marca, opcoes) {
  const { gz, meta } = montarPacote(raiz, marca, opcoes);
  await sincronia.pedirApi('PUT', 'versao', 'publicar', gz, 'bruto', { 'x-versao': JSON.stringify(meta) });
  return meta;
}

/** Caminho relativo seguro: nada de `..` nem caminho absoluto vindo de fora. */
const relativoSeguro = (rel) => typeof rel === 'string' && rel && !path.isAbsolute(rel) && !rel.split(/[\\/]/).includes('..');

/**
 * Confere e instala a versão publicada, se ela for mais nova. Devolve a meta instalada, ou
 * `null` quando não há nada novo. A versão nova só vale na próxima abertura do app.
 */
async function atualizar(raiz) {
  if (!atualizaSozinho() || !sincronia.configuracao().ligada) return null;
  let meta;
  try {
    meta = await sincronia.pedirApi('GET', 'versao', '');
  } catch (erro) {
    if (/404/.test(erro.message)) return null;
    throw erro;
  }
  const atual = Math.max(embutida(raiz)?.em || 0, instalada()?.em || 0);
  if (!meta?.em || meta.em <= atual) return null;
  if (meta.electron && maiorElectron() && meta.electron > maiorElectron()) {
    throw new Error(`a versão nova pede o Electron ${meta.electron} e este app tem o ${maiorElectron()} — gere um zip novo no Mac (npm run empacotar:windows)`);
  }

  const gz = await sincronia.pedirApi('GET', 'versao', 'pacote', undefined, 'bruto');
  if (crypto.createHash('sha256').update(gz).digest('hex') !== meta.sha256) throw new Error('o pacote baixado não confere com a versão publicada — não instalei');
  const { arquivos } = JSON.parse(zlib.gunzipSync(gz).toString());
  if (!arquivos?.['src/ui/main.js']) throw new Error('pacote sem o app dentro — não instalei');

  // monta ao lado e renomeia: uma versão pela metade nunca vira "a atual"
  const dir = pastaVersoes();
  const destino = path.join(dir, meta.versao);
  const obra = `${destino}.baixando`;
  fs.rmSync(obra, { recursive: true, force: true });
  for (const [rel, b64] of Object.entries(arquivos)) {
    if (!relativoSeguro(rel)) throw new Error(`caminho estranho no pacote: ${rel}`);
    const f = path.join(obra, rel);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, Buffer.from(b64, 'base64'));
  }
  fs.writeFileSync(path.join(obra, 'versao.json'), JSON.stringify({ versao: meta.versao, em: meta.em, electron: meta.electron }));
  fs.rmSync(destino, { recursive: true, force: true });
  fs.renameSync(obra, destino);

  const anterior = instalada();
  fs.writeFileSync(path.join(dir, 'atual.json'), JSON.stringify({ versao: meta.versao, em: meta.em }));
  // guarda a atual e a anterior; o resto sai
  const manter = new Set([meta.versao, anterior?.versao, 'atual.json'].filter(Boolean));
  for (const n of fs.readdirSync(dir)) if (!manter.has(n)) fs.rmSync(path.join(dir, n), { recursive: true, force: true });
  return meta;
}

module.exports = { atualizaSozinho, definirAtualizaSozinho, LEVAR, FORA, rastreados, embutida, instalada, pastaParaCarregar, carimbo, montarPacote, publicar, atualizar, pastaVersoes };
