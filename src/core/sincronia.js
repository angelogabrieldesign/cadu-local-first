'use strict';

const { MARCA } = require('./marca');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const store = require('./store/base');
const { COLECOES: DO_STUDIO } = require('./fim-do-studio');

/**
 * Cada computador continua com a sua base e funciona sem internet. De tempos em tempos este
 * módulo conversa com o Worker do site de propostas (`/api/sync`) e os dois ficam iguais.
 *
 * O hash de cada registro na última sincronia (`sincronia.json`, ao lado da base). O que tem hash
 * diferente mudou aqui; o que sumiu foi apagado aqui.
 */

/** O seu Worker. Sem `urlBase` na marca não há servidor nenhum, e a sincronia não liga. */
const SERVIDOR = MARCA.urlBase;
const FORA = new Set(['versao', 'atualizadoEm', ...DO_STUDIO]);
/** O registro (`lista/id` ou `@chave`) é de uma chave que não sincroniza? */
const deFora = (chave) => FORA.has(chave.startsWith('@') ? chave.slice(1) : chave.split('/')[0]);
// logos/ vem de quando o app animava logo: as que a pessoa guardou continuam viajando
const PASTAS = ['documentos', 'contratos', 'diagnostico', 'referencias', 'logos'];
const PASTAS_SITE = ['img', 'aprovacao', 'apresentacao'];
const E_TEMPORARIO = (nome) => nome.startsWith('.') || nome.endsWith('.tmp') || nome.endsWith('.baixando');

/**
 * O servidor só vê impressões e blocos embaralhados. Quem tem a chave de acesso (a
 * Cloudflare, por exemplo) consegue apagar ou atrapalhar, mas não ler nem forjar: o GCM
 * recusa qualquer bloco que não tenha saído desta chave.
 */
const PROTOCOLO = 2;

function derivar(chave, uso) {
  return Buffer.from(crypto.hkdfSync('sha256', Buffer.from(chave, 'utf8'), Buffer.from('design-sync'), Buffer.from(uso), 32));
}
function chavesDe(chave) {
  return { acesso: derivar(chave, 'acesso').toString('base64url'), cripto: derivar(chave, 'cripto'), nomes: derivar(chave, 'nomes') };
}
/** O token que o servidor conhece — o `SYNC_TOKEN` do Worker é ESTE, não a chave. */
const tokenDeAcesso = (chave) => chavesDe(chave).acesso;

function selarBytes(k, dados) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', k.cripto, iv);
  const corpo = Buffer.concat([c.update(dados), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), corpo]);
}
function abrirBytes(k, selado) {
  const d = crypto.createDecipheriv('aes-256-gcm', k.cripto, selado.subarray(0, 12));
  d.setAuthTag(selado.subarray(12, 28));
  try {
    return Buffer.concat([d.update(selado.subarray(28)), d.final()]);
  } catch {
    throw new Error('um dado do servidor não abre com esta chave — a chave deste computador é outra?');
  }
}
const selar = (k, obj) => selarBytes(k, Buffer.from(JSON.stringify(obj))).toString('base64');
const abrir = (k, texto) => JSON.parse(abrirBytes(k, Buffer.from(String(texto), 'base64')).toString());
const impressao = (k, nome) => crypto.createHmac('sha256', k.nomes).update(nome).digest('hex').slice(0, 40);

/** Arquivo selado: o nome vai dentro, junto do conteúdo — o servidor só vê a impressão. */
function selarArquivo(k, nome, conteudo) {
  const n = Buffer.from(nome, 'utf8');
  const tam = Buffer.alloc(2);
  tam.writeUInt16BE(n.length);
  return selarBytes(k, Buffer.concat([tam, n, conteudo]));
}
function abrirArquivo(k, selado) {
  const b = abrirBytes(k, selado);
  const t = b.readUInt16BE(0);
  return { nome: b.subarray(2, 2 + t).toString('utf8'), conteudo: b.subarray(2 + t) };
}

function caminhoEstado() {
  return path.join(store.diretorioDados(), 'sincronia.json');
}

function lerEstado() {
  try {
    return JSON.parse(fs.readFileSync(caminhoEstado(), 'utf8'));
  } catch {
    return {};
  }
}

function gravarEstado(e) {
  fs.mkdirSync(path.dirname(caminhoEstado()), { recursive: true });
  const tmp = `${caminhoEstado()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(e, null, 2));
  fs.renameSync(tmp, caminhoEstado());
}

/** JSON com as chaves em ordem: o mesmo objeto dá o mesmo hash nas duas máquinas. */
function estavel(v) {
  if (Array.isArray(v)) return `[${v.map(estavel).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => `${JSON.stringify(k)}:${estavel(v[k])}`).join(',')}}`;
  }
  return JSON.stringify(v === undefined ? null : v);
}
const hash = (v) => crypto.createHash('sha1').update(estavel(v)).digest('hex');

/** Uma lista sincroniza item a item quando TODO item é objeto com `id`. */
const listaDeRegistros = (v) => Array.isArray(v) && v.every((x) => x && typeof x === 'object' && x.id != null);

/**
 * Daqui: o caminho da pasta de dados vira `@dados/…` (com `/`), e volta com o da outra máquina.
 * Só troca string que COMEÇA com a pasta — texto que só cita um caminho no meio fica como está.
 */
function trocarCaminhos(v, troca) {
  if (typeof v === 'string') return troca(v);
  if (Array.isArray(v)) return v.map((x) => trocarCaminhos(x, troca));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, trocarCaminhos(x, troca)]));
  return v;
}
function portavel(v, dir = store.diretorioDados()) {
  const prefixo = dir + path.sep;
  return trocarCaminhos(v, (s) => (s.startsWith(prefixo) ? `@dados/${s.slice(prefixo.length).split(path.sep).join('/')}` : s));
}
function local(v, dir = store.diretorioDados()) {
  return trocarCaminhos(v, (s) => (s.startsWith('@dados/') ? path.join(dir, ...s.slice(7).split('/')) : s));
}

/** Arquivos da pasta de dados que viajam como registro (`#nome`), fora da base. */
const EXTRAS = {
  'google-cliente': {
    ler(dir) {
      try {
        const g = JSON.parse(fs.readFileSync(path.join(dir, 'google.json'), 'utf8'));
        if (g.clientId && g.clientSecret) return { clientId: g.clientId, clientSecret: g.clientSecret };
      } catch { /* sem google.json */ }
      try {
        return JSON.parse(fs.readFileSync(path.join(dir, 'google-cliente.json'), 'utf8'));
      } catch {
        return undefined;
      }
    },
    gravar(dir, v) {
      if (v && v.clientId) fs.writeFileSync(path.join(dir, 'google-cliente.json'), JSON.stringify(v), { mode: 0o600 });
    },
  },
};

/** A base em registros: `{ chave: valor }`. */
function decompor(base, dir = store.diretorioDados()) {
  const regs = {};
  for (const [nome, extra] of Object.entries(EXTRAS)) {
    const v = extra.ler(dir);
    if (v !== undefined) regs[`#${nome}`] = v;
  }
  for (const [k, bruto] of Object.entries(base)) {
    if (FORA.has(k)) continue;
    const v = portavel(bruto, dir);
    // lista vazia não vira registro nenhum: se virasse `@lista`, o primeiro item a faria
    // "sumir", e o outro computador receberia a ordem de apagar a lista inteira
    if (listaDeRegistros(v)) for (const x of v) regs[`${k}/${x.id}`] = x;
    else regs[`@${k}`] = v;
  }
  return regs;
}

const FUSOES = {
  briefings(atual, vindo) {
    const { mesclarAnalise } = require('./fusao-antiga');
    let junto = vindo;
    const fica = mesclarAnalise(atual.analise, vindo.analise);
    if (fica !== vindo.analise) {
      junto = { ...vindo };
      if (fica === undefined) delete junto.analise;
      else junto.analise = fica;
    }
    if (!Object.prototype.hasOwnProperty.call(vindo, 'projetoId') && atual.projetoId !== undefined && vindo.projetoApagado !== atual.projetoId) {
      if (junto === vindo) junto = { ...vindo };
      junto.projetoId = atual.projetoId;
    }
    return junto;
  },
  projetos(atual, vindo, base) {
    return require('./fusao-antiga').mesclarProjeto(atual, vindo, { base });
  },
  segundas(atual, vindo) {
    return require('./fusao-antiga').mesclarSegunda(atual, vindo);
  },
  cacaDias(atual, vindo) {
    return require('./fusao-antiga').mesclarDia(atual, vindo);
  },
};

function aplicar(base, chave, bruto, apagado, dir = store.diretorioDados()) {
  if (chave.startsWith('#')) {
    if (!apagado) EXTRAS[chave.slice(1)]?.gravar(dir, bruto);
    return;
  }
  if (deFora(chave)) return;
  const valor = local(bruto, dir);
  if (chave.startsWith('@')) {
    const k = chave.slice(1);
    if (apagado) delete base[k];
    else base[k] = valor;
    return;
  }
  const i = chave.indexOf('/');
  const lista = chave.slice(0, i);
  const id = chave.slice(i + 1);
  if (!Array.isArray(base[lista])) base[lista] = [];
  const pos = base[lista].findIndex((x) => String(x.id) === id);
  if (apagado) {
    if (pos >= 0) base[lista].splice(pos, 1);
  } else if (pos >= 0) {
    const fundido = FUSOES[lista] ? FUSOES[lista](base[lista][pos], valor, base) : valor;
    base[lista][pos] = fundido;
    return fundido !== valor;
  } else base[lista].push(valor);
  return false;
}

function migracaoNaoEhEdicao(antes, depois) {
  const e = lerEstado();
  if (!e.hashes) return 0;
  let n = 0;
  for (const [k, v] of Object.entries(depois)) {
    if (!(k in antes) || !(k in e.hashes) || hash(antes[k]) !== e.hashes[k]) continue;
    const h = hash(v);
    if (h === e.hashes[k]) continue;
    e.hashes[k] = h;
    n++;
  }
  if (n) gravarEstado(e);
  return n;
}

function configuracao() {
  const e = lerEstado();
  return { ligada: !!e.chave, servidor: e.servidor || SERVIDOR, ultima: e.ultima || null, erro: e.erro || null };
}

/** Liga a sincronia com a chave dos dois computadores. Na primeira vez, o servidor vence. */
function configurar({ chave, servidor } = {}) {
  const c = String(chave || '').trim();
  if (c.length < 32) throw new Error('chave de sincronia inválida — copie a chave inteira do outro computador');
  const e = lerEstado();
  if (!(servidor || e.servidor || SERVIDOR)) throw new Error('falta o endereço do seu servidor: preencha urlBase no marca.local.json');
  gravarEstado({ ...e, chave: c, servidor: servidor || e.servidor || SERVIDOR, rev: 0, hashes: null, protocolo: PROTOCOLO });
  return configuracao();
}

/** A chave deste computador — o `sync chave` mostra para colar no outro. */
function chaveAtual() {
  return lerEstado().chave || null;
}

function novaChave() {
  return crypto.randomBytes(32).toString('base64url');
}

function desligar() {
  const e = lerEstado();
  delete e.chave;
  gravarEstado(e);
}

async function pedir(e, metodo, rota, corpo, tipo = 'json', area = 'sync', cabecalhos = {}) {
  const r = await fetch(`${e.servidor || SERVIDOR}/api/${area}/${rota}`, {
    method: metodo,
    headers: { authorization: `Bearer ${tokenDeAcesso(e.chave)}`, ...(tipo === 'json' && corpo ? { 'content-type': 'application/json' } : {}), ...cabecalhos },
    body: corpo === undefined ? undefined : tipo === 'json' ? JSON.stringify(corpo) : corpo,
  });
  if (r.status === 401) throw new Error('a chave de sincronia não confere com a do servidor');
  if (!r.ok) throw new Error(`servidor respondeu ${r.status} em ${rota}`);
  return tipo === 'json' ? r.json() : Buffer.from(await r.arrayBuffer());
}

/** Outras áreas da mesma porta (as versões do app), com a mesma chave. */
async function pedirApi(metodo, area, rota, corpo, tipo = 'json', cabecalhos = {}) {
  const e = lerEstado();
  if (!e.chave) throw new Error('sincronia desligada neste computador');
  return pedir(e, metodo, rota, corpo, tipo, area, cabecalhos);
}

/**
 * Um ciclo completo. Devolve o que aconteceu: quantos registros subiram, desceram, e os
 * arquivos trocados. Sem chave configurada, não faz nada.
 */
async function sincronizar({ agora = Date.now, aoAplicar, emFila = (fn) => fn(), site = PASTA_SITE_PADRAO } = {}) {
  const e = lerEstado();
  if (!e.chave) return { ligada: false };
  const reenviarTudo = !!e.hashes && e.protocolo !== PROTOCOLO;
  if (e.protocolo !== PROTOCOLO) e.rev = 0;
  const k = chavesDe(e.chave);
  try {
    // 1. o que mudou lá — cada registro abre com a chave daqui e revela o nome verdadeiro
    const vindos = [];
    let rev = e.rev || 0;
    for (;;) {
      const r = await pedir(e, 'GET', `mudancas?desde=${rev}`);
      for (const x of r.registros) {
        const { c, v } = abrir(k, x.dados);
        vindos.push({ chave: c, dados: v, apagado: x.apagado });
      }
      rev = r.rev;
      if (!r.mais) break;
    }

    // 2. aplicar — síncrono daqui até montar o envio, e na fila de gravação da tela (daqui)
    const passo = await emFila(() => {
    const base = store.carregar();
    const locais = decompor(base);
    const antes = e.hashes;
    const mudouAqui = (k) => antes && (k in locais ? hash(locais[k]) !== antes[k] : k in antes);
    let desceram = 0;
    const doServidor = new Set();
    const fundidos = new Set();
    for (const r of vindos) {
      doServidor.add(r.chave);
      if (deFora(r.chave) || mudouAqui(r.chave)) continue;
      const igual = r.apagado ? !(r.chave in locais) : r.chave in locais && hash(locais[r.chave]) === hash(r.dados);
      if (igual) continue;
      if (aplicar(base, r.chave, r.dados, r.apagado)) fundidos.add(r.chave);
      desceram++;
    }
    if (desceram) {
      store.salvar(base);
      aoAplicar?.(desceram);
    }

    // 3. o que mudou aqui
    const depois = decompor(base);
    const envio = [];
    const t = agora();
    if (antes) {
      for (const [k, v] of Object.entries(depois)) if (hash(v) !== antes[k] && mudouAqui(k)) envio.push({ chave: k, dados: v, em: t });
      // um `#arquivo` que esta versão não conhece (veio de uma anterior) não foi apagado: fica como está lá
      const desconhecido = (k) => k.startsWith('#') && !EXTRAS[k.slice(1)];
      for (const k of Object.keys(antes)) if (!(k in depois) && !desconhecido(k)) envio.push({ chave: k, dados: null, em: t, apagado: true });
    } else {
      // primeira vez: sobe só o que o servidor ainda não conhece (o resto acabou de descer
      // igual — reenviar seria só gravação à toa)
      for (const [k, v] of Object.entries(depois)) if (!doServidor.has(k)) envio.push({ chave: k, dados: v, em: t });
    }
    // o que a fusão manteve daqui sobe de volta, senão o servidor ficaria com o que perdeu
    for (const k of fundidos) if (k in depois && !envio.some((r) => r.chave === k)) envio.push({ chave: k, dados: depois[k], em: t });
    if (reenviarTudo) {
      const ja = new Set(envio.map((r) => r.chave));
      for (const [c, v] of Object.entries(depois)) if (!ja.has(c)) envio.push({ chave: c, dados: v, em: 1 });
    }
    return { envio, depois, desceram, t };
    });
    const { envio, depois, desceram, t } = passo;
    // o servidor recebe a impressão do nome e o bloco selado (com o nome verdadeiro dentro)
    const selados = envio.map((r) => ({ chave: impressao(k, r.chave), dados: selar(k, { c: r.chave, v: r.dados }), em: r.em, apagado: !!r.apagado }));
    if (selados.length) await pedir(e, 'POST', 'enviar', { registros: selados });

    // 4. arquivos: os selados da pasta de dados, e as imagens do site pelo R2 (daqui)
    const arquivos = await trocarArquivos(e, k);
    const imagens = await trocarSite(e, site);

    gravarEstado({ ...lerEstado(), site: imagens.estado, protocolo: PROTOCOLO, rev, hashes: Object.fromEntries(Object.entries(depois).map(([k, v]) => [k, hash(v)])), ultima: new Date(t).toISOString(), erro: null });
    return { ligada: true, desceram, subiram: envio.length, ...arquivos, imagensEnviadas: imagens.enviadas, imagensBaixadas: imagens.baixadas };
  } catch (erro) {
    gravarEstado({ ...lerEstado(), erro: erro.message });
    throw erro;
  }
}

/** Os arquivos de uma pasta, com caminho relativo em `/` — subpastas incluídas. */
function listarArquivos(raiz, rel = '') {
  const abs = path.join(raiz, ...rel.split('/').filter(Boolean));
  let nomes = [];
  try {
    nomes = fs.readdirSync(abs);
  } catch {
    return [];
  }
  return nomes.filter((n) => !E_TEMPORARIO(n)).flatMap((n) => {
    const r = rel ? `${rel}/${n}` : n;
    return fs.statSync(path.join(abs, n)).isDirectory() ? listarArquivos(raiz, r) : [r];
  });
}
/** Caminho relativo que veio de fora: nada de `..`, de absoluto nem de arquivo escondido. */
const relativoSeguro = (rel) => typeof rel === 'string' && rel.length < 300 && !path.isAbsolute(rel) && !/^[a-z]:/i.test(rel) && !rel.split(/[\\/]/).some((p) => !p || p === '..' || p.startsWith('.'));
const sha1 = (b) => crypto.createHash('sha1').update(b).digest('hex');

/**
 * Os arquivos da pasta de dados (documentos e contratos), selados. O nome de cada um no servidor
 * é a impressão do caminho E do conteúdo (daqui): um contrato refeito com o mesmo nome sobe de
 * novo e desce por cima no outro. Um arquivo apagado não some do outro lado.
 *
 * `meus` (nome → impressão que ESTE computador subiu) apaga do servidor a versão velha quando sobe
 * a nova; `vistos` (o que já desceu) impede baixar de novo uma versão velha que ainda esteja lá —
 * sem os dois, o outro computador alternava entre as versões a cada ciclo.
 */
async function trocarArquivos(e, k) {
  const { arquivos } = await pedir(e, 'GET', 'arquivos');
  const la = new Set(arquivos.map((a) => a.nome.replace(/^dados\//, '')));
  const dir = store.diretorioDados();
  const memoria = lerEstado().dados || {};
  const meus = { ...(memoria.meus || {}) };
  const vistos = new Set(memoria.vistos || []);
  const pastaNova = memoria.vistos && (!Array.isArray(memoria.pastas) || PASTAS.some((p) => !memoria.pastas.includes(p)));
  const esquecidos = new Set();
  let enviados = 0;
  let baixados = 0;
  const conhecidas = new Set();
  for (const pasta of PASTAS) {
    for (const rel of listarArquivos(path.join(dir, pasta))) {
      const nome = `${pasta}/${rel}`;
      const conteudo = fs.readFileSync(path.join(dir, pasta, ...rel.split('/')));
      const imp = impressao(k, `${nome}\n${sha1(conteudo)}`);
      conhecidas.add(imp);
      // já esteve no servidor e saiu: é a versão velha que o outro computador trocou — não sobe de novo
      if (la.has(imp) || vistos.has(imp)) continue;
      await pedir(e, 'PUT', `arquivo/dados/${imp}`, selarArquivo(k, nome, conteudo), 'bruto');
      if (meus[nome] && meus[nome] !== imp && la.has(meus[nome])) await pedir(e, 'DELETE', `arquivo/dados/${meus[nome]}`);
      meus[nome] = imp;
      vistos.add(imp);
      enviados++;
    }
  }
  if (pastaNova) {
    for (const imp of vistos) {
      if (conhecidas.has(imp)) continue;
      vistos.delete(imp);
      esquecidos.add(imp);
    }
  }
  for (const imp of la) {
    if (conhecidas.has(imp) || vistos.has(imp)) continue;
    vistos.add(imp);
    const { nome, conteudo } = abrirArquivo(k, await pedir(e, 'GET', `arquivo/dados/${imp}`, undefined, 'bruto'));
    // o nome veio de dentro do bloco selado, mas ainda assim: só as pastas daqui, e nada de sair delas
    if (!relativoSeguro(nome) || !PASTAS.includes(nome.split('/')[0])) continue;
    const f = path.join(dir, ...nome.split('/'));
    // O que foi esquecido só volta se FALTA aqui: uma versão velha que ainda esteja no servidor
    // não passa por cima do arquivo que este computador já tem.
    if (esquecidos.has(imp) && fs.existsSync(f)) continue;
    fs.mkdirSync(path.dirname(f), { recursive: true });
    // grava num temporário e renomeia: um download interrompido nunca vira arquivo "pronto"
    const tmp = path.join(path.dirname(f), `.${path.basename(f)}.baixando`);
    fs.writeFileSync(tmp, conteudo);
    fs.renameSync(tmp, f);
    baixados++;
  }
  // só guarda o que ainda está no servidor: a lista não cresce para sempre
  gravarEstado({ ...lerEstado(), dados: { meus, vistos: [...vistos].filter((i) => la.has(i) || conhecidas.has(i)), pastas: [...PASTAS] } });
  return { enviados, baixados };
}

const PASTA_SITE_PADRAO = path.join(process.env.DESIGN_RAIZ_PROJETO || path.join(__dirname, '..', '..'), 'site');
const TIPOS = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.gif': 'image/gif', '.pdf': 'application/pdf', '.html': 'text/html; charset=utf-8', '.json': 'application/json' };

/**
 * As imagens do site (daqui): vão para o R2 do Worker, que as serve no endereço público — é o
 * que põe no ar uma imagem nova sem `wrangler deploy`, e é de lá que o outro computador as baixa.
 *
 * Quem mudou o quê se sabe pelo sha1 da última troca (`estado`, no sincronia.json):
 *  - só aqui, ou diferente do servidor e igual ao da última troca → mudou LÁ: baixa;
 *  - diferente do servidor e da última troca → mudou AQUI: sobe;
 *  - sumiu daqui, mas estava na última troca → apagado aqui: apaga lá; e o contrário.
 * Na primeira vez (sem estado) nada se apaga: só sobe e desce o que falta.
 */
async function trocarSite(e, raiz) {
  const antes = lerEstado().site || null;
  const { arquivos } = await pedir(e, 'GET', '', undefined, 'json', 'site');
  const la = new Map(arquivos.map((a) => [a.nome, a.sha1]));
  const aqui = new Map();
  for (const pasta of PASTAS_SITE) {
    for (const rel of listarArquivos(path.join(raiz, pasta))) aqui.set(`${pasta}/${rel}`, sha1(fs.readFileSync(path.join(raiz, pasta, ...rel.split('/')))));
  }
  const estado = {};
  let enviadas = 0;
  let baixadas = 0;
  const caminhoRemoto = (rel) => rel.split('/').map(encodeURIComponent).join('/');
  for (const [rel, h] of aqui) {
    const remoto = la.get(rel);
    if (remoto === h) { estado[rel] = h; continue; }
    if (remoto && antes && antes[rel] === h) continue; // mudou lá: desce abaixo
    if (!remoto && antes && antes[rel] === h) {
      // estava nos dois e sumiu de lá: apagado no outro computador
      fs.rmSync(path.join(raiz, ...rel.split('/')), { force: true });
      continue;
    }
    const tipo = TIPOS[path.extname(rel).toLowerCase()] || 'application/octet-stream';
    await pedir(e, 'PUT', caminhoRemoto(rel), fs.readFileSync(path.join(raiz, ...rel.split('/'))), 'bruto', 'site', { 'content-type': tipo, 'x-sha1': h });
    estado[rel] = h;
    enviadas++;
  }
  for (const [rel, remoto] of la) {
    if (estado[rel] || !relativoSeguro(rel) || !PASTAS_SITE.includes(rel.split('/')[0])) continue;
    if (!aqui.has(rel) && antes && antes[rel]) {
      // estava nos dois e sumiu daqui: apagado aqui
      await pedir(e, 'DELETE', caminhoRemoto(rel), undefined, 'json', 'site');
      continue;
    }
    const conteudo = await pedir(e, 'GET', caminhoRemoto(rel), undefined, 'bruto', 'site');
    const f = path.join(raiz, ...rel.split('/'));
    fs.mkdirSync(path.dirname(f), { recursive: true });
    const tmp = path.join(path.dirname(f), `.${path.basename(f)}.baixando`);
    fs.writeFileSync(tmp, conteudo);
    fs.renameSync(tmp, f);
    estado[rel] = remoto || sha1(conteudo);
    baixadas++;
  }
  return { enviadas, baixadas, estado };
}

/** Só as imagens do site, para o "pôr no ar" da proposta sem esperar o ciclo inteiro. */
async function subirSite(raiz = PASTA_SITE_PADRAO) {
  const e = lerEstado();
  if (!e.chave) throw new Error('para pôr imagem no ar pelo app, ligue a sincronia (Ajustes → Sincronia)');
  const r = await trocarSite(e, raiz);
  gravarEstado({ ...lerEstado(), site: r.estado });
  return r;
}

module.exports = { EXTRAS, migracaoNaoEhEdicao, PROTOCOLO, PASTAS, PASTAS_SITE, tokenDeAcesso, pedirApi, subirSite, portavel, local, chaveAtual, novaChave, SERVIDOR, decompor, aplicar, hash, configurar, configuracao, desligar, sincronizar, caminhoEstado };
