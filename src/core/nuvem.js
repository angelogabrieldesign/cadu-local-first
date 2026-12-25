'use strict';

const { MARCA } = require('./marca');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');

const tempo = require('./tempo');
const propostas = require('./propostas');
const publicacao = require('./publicacao');

/**
 * A Cloudflare: pôr proposta no ar, tirar, trazer aberturas e aceites, publicar o site.
 *
 * Tudo passa por `rodar(args)`, que devolve a saída do wrangler. Os testes trocam por um
 * falso; a CLI e a tela usam `rodarWrangler(raiz)`.
 */

/**
 * Onde o wrangler deve estar: FORA do iCloud, junto dos dados do app.
 */
function pastaFerramentas() {
  // A pasta de verdade, mesmo com DESIGN_DIR_DADOS apontando para uma base de teste: o
  // wrangler é ferramenta da máquina, não dado da base.
  const salvo = process.env.DESIGN_DIR_DADOS;
  delete process.env.DESIGN_DIR_DADOS;
  try {
    return path.join(require('./store/base').diretorioDados(), 'ferramentas');
  } finally {
    if (salvo !== undefined) process.env.DESIGN_DIR_DADOS = salvo;
  }
}

/**
 * Qual wrangler usar, na ordem: o que `DESIGN_WRANGLER` apontar; o de fora do iCloud; o do
 * projeto (último recurso — funciona, mas pode ficar lento do jeito descrito acima).
 */
function acharWrangler(raiz, { bin = process.env.DESIGN_WRANGLER, ferramentas = pastaFerramentas(), existe = fs.existsSync } = {}) {
  if (bin) return bin;
  const fora = path.join(ferramentas, 'node_modules', 'wrangler', 'wrangler-dist', 'cli.js');
  if (existe(fora)) return fora;
  return path.join(raiz, 'node_modules', 'wrangler', 'wrangler-dist', 'cli.js');
}

/**
 * O wrangler de verdade, sempre rodado pelo executável que está rodando este código.
 *
 * Na CLI é o Node. Na tela é o Electron: o app aberto pelo Launchpad não tem Node no PATH (o
 * macOS dá a app gráfica só /usr/bin:/bin), então o Electron roda o wrangler como Node, por
 * `wrangler-no-electron.js`.
 */
function rodarWrangler(raiz, { bin, ferramentas, limiteMs = 300000 } = {}) {
  const cli = acharWrangler(raiz, { bin, ferramentas });
  const noElectron = Boolean(process.versions.electron);
  const antes = noElectron ? ['--no-warnings', path.join(__dirname, 'wrangler-no-electron.js'), cli] : ['--no-warnings', cli];
  const ambiente = { ...process.env, WRANGLER_SEND_METRICS: 'false', ...(noElectron ? { ELECTRON_RUN_AS_NODE: '1' } : {}) };
  return (args, { entrada } = {}) =>
    new Promise((resolve, reject) => {
      if (!fs.existsSync(cli)) {
        reject(new Error('wrangler não encontrado — rode: npm run wrangler:instalar'));
        return;
      }
      const filho = execFile(
        process.execPath,
        [...antes, ...args],
        { cwd: raiz, encoding: 'utf8', timeout: limiteMs, maxBuffer: 20 * 1024 * 1024, env: ambiente },
        (erro, stdout, stderr) => {
          if (erro) {
            const motivo = erro.killed ? `passou de ${Math.round(limiteMs / 1000)}s sem responder` : String(stderr || erro.message).trim().split('\n').slice(-3).join(' ');
            const falha = new Error(`o wrangler falhou (${args.slice(0, 3).join(' ')}): ${motivo}`);
            falha.saida = `${stdout || ''}\n${stderr || ''}`;
            reject(falha);
            return;
          }
          resolve(stdout);
        },
      );
      if (entrada !== undefined) filho.stdin.end(entrada);
    });
}

function rodarPelaApi({ sincronia = require('./sincronia'), pastaDoSite } = {}) {
  const valor = (args, nome) => {
    const i = args.indexOf(nome);
    return i >= 0 ? args[i + 1] : undefined;
  };
  // a chave é o último argumento que não é opção nem valor de opção
  const chaveDo = (args) => args.slice(3).filter((x, i, a) => !x.startsWith('--') && !['--binding', '--expiration', '--path'].includes(a[i - 1])).at(-1);
  return async (args) => {
    const [cmd, sub, acao] = args;
    if (cmd === 'whoami') return 'conta pessoal (pela sincronia)';
    if (cmd === 'deploy') {
      const r = await sincronia.subirSite(pastaDoSite);
      return `imagens do site: ${r.enviadas} enviada(s)`;
    }
    if (cmd === 'kv' && sub === 'key' && valor(args, '--binding') === 'PROPOSTAS') {
      const chave = encodeURIComponent(chaveDo(args));
      if (acao === 'put') {
        const exp = valor(args, '--expiration');
        const corpo = fs.readFileSync(valor(args, '--path'), 'utf8');
        await sincronia.pedirApi('PUT', 'kv', exp ? `${chave}?expiracao=${exp}` : chave, corpo, 'bruto', { 'content-type': 'application/json' });
        return '';
      }
      if (acao === 'get') {
        // chave que não existe volta "servidor respondeu 404", e o lerDoKv já lê isso como "ninguém abriu"
        return (await sincronia.pedirApi('GET', 'kv', chave, undefined, 'bruto')).toString('utf8');
      }
      if (acao === 'delete') {
        await sincronia.pedirApi('DELETE', 'kv', chave, undefined, 'bruto');
        return '';
      }
    }
    throw new Error(`comando que a nuvem pela API não conhece: ${args.slice(0, 3).join(' ')}`);
  };
}

/**
 * Qual das duas usar, na hora de cada comando: com a sincronia ligada, a API (nos dois
 * computadores — o Mac também deixa de depender do login do wrangler); sem ela, o wrangler do Mac.
 */
function rodarAutomatico(raiz, { sincronia = require('./sincronia'), pastaDoSite } = {}) {
  const api = rodarPelaApi({ sincronia, pastaDoSite });
  const wrangler = rodarWrangler(raiz);
  return (args, opcoes) => (sincronia.configuracao().ligada ? api(args, opcoes) : wrangler(args, opcoes));
}

function criar({ rodar, marca }) {
  /** Sem endereço o link sairia só `/b/…`, que não abre em lugar nenhum. */
  function exigirEndereco() {
    if (marca && 'nome' in marca && !String(marca.nome || '').trim()) throw new Error('o nome da sua marca não está configurado (marca.local.json)');
    if (!marca || !marca.urlBase) throw new Error('o endereço do site de propostas não está configurado (marca.local.json)');
  }

  async function exigirContaPessoal() {
    const quem = await rodar(['whoami']);
    if (/not authenticated|não autenticado/i.test(quem)) throw new Error('o wrangler não está logado — rode: npx wrangler login');
    const errada = (MARCA.contasBloqueadas || []).find((d) => quem.toLowerCase().includes(`@${String(d).toLowerCase()}`));
    if (errada) throw new Error(`o wrangler está numa conta de ${errada}, que está em contasBloqueadas. Nada foi enviado.\n  Troque: npx wrangler logout && npx wrangler login`);
  }

  async function subirNoKv(p) {
    const pub = p.publicacao && !p.publicacao.retiradaEm ? p.publicacao : { slug: publicacao.gerarSlug() };
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'proposta-'));
    const arquivo = path.join(pasta, 'payload.json');
    try {
      fs.writeFileSync(arquivo, JSON.stringify(publicacao.payload(p)), { mode: 0o600 });
      const ate = publicacao.expiracao(p.validaAte);
      await rodar(['kv', 'key', 'put', '--binding', 'PROPOSTAS', '--remote', '--expiration', String(ate), pub.slug, '--path', arquivo]);
      p.publicacao = { slug: pub.slug, url: publicacao.link(marca, pub.slug), publicadaEm: tempo.agora(), expiraEm: p.validaAte, retiradaEm: null };
    } finally {
      // O arquivo tem nome e preço do cliente; não fica no /tmp esperando o sistema limpar.
      fs.rmSync(pasta, { recursive: true, force: true });
    }
    return p.publicacao;
  }

  /** Chave que não existe não é erro: é "ninguém abriu ainda". O que não for JSON conta como ausência. */
  async function lerDoKv(chave) {
    let saida;
    try {
      saida = await rodar(['kv', 'key', 'get', '--binding', 'PROPOSTAS', '--remote', chave]);
    } catch (erro) {
      if (/not found|não encontrad|404/i.test(`${erro.message}\n${erro.saida || ''}`)) return null;
      throw erro;
    }
    const texto = String(saida).trim();
    if (!/^[[{]/.test(texto)) return null;
    try {
      return JSON.parse(texto);
    } catch {
      return null;
    }
  }

  /** Só as publicadas e com a validade dentro da janela de retenção dos registros (60 dias). */
  async function sincronizar(base, numero) {
    const hoje = tempo.hoje();
    const alvo = propostas.garantir(base).filter((p) => p.publicacao && (!numero || p.numero === numero) && tempo.diasEntre(p.validaAte, hoje) <= 60);
    for (const p of alvo) {
      const visitas = await lerDoKv(`v:${p.publicacao.slug}`);
      const aceites = await lerDoKv(`a:${p.publicacao.slug}`);
      const eDireta = p.formato === 'direta';
      const validos = (Array.isArray(aceites) ? aceites : []).filter((a) => (!p.formatoMudouEm || String(a.em) >= p.formatoMudouEm) && Array.isArray(a.itens) === eDireta);
      p.acompanhamento = { visitas, aceites: validos, sincronizadoEm: tempo.agora() };
    }
    return alvo;
  }

  async function tirarDoKv(p) {
    if (!p.publicacao || p.publicacao.retiradaEm) return false;
    await rodar(['kv', 'key', 'delete', '--binding', 'PROPOSTAS', '--remote', p.publicacao.slug]);
    p.publicacao.retiradaEm = tempo.agora();
    return true;
  }

  /**
   * Põe o briefing no ar. Mesma ideia da proposta: o payload vai para o KV com prazo, e o
   * link é o que o cliente abre. Sem preço dentro, e sem nada da base além das perguntas.
   */
  async function subirBriefing(b, { payload, expiracao, slug }) {
    exigirEndereco();
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'briefing-'));
    const arquivo = path.join(pasta, 'briefing.json');
    try {
      fs.writeFileSync(arquivo, JSON.stringify(payload), { mode: 0o600 });
      await rodar(['kv', 'key', 'put', '--binding', 'PROPOSTAS', '--remote', '--expiration', String(expiracao), slug, '--path', arquivo]);
      b.publicacao = { slug, url: `${String(marca.urlBase).replace(/\/+$/, '')}/b/${slug}`, publicadaEm: tempo.agora(), retiradaEm: null };
    } finally {
      fs.rmSync(pasta, { recursive: true, force: true });
    }
    return b.publicacao;
  }

  /**
   * Igual ao briefing, com uma diferença: o payload leva só o CAMINHO das artes dentro do
   * site, nunca a imagem. Arte de identidade tem megabytes, o KV é para texto, e o site já
   * serve as imagens do portfólio pelo mesmo caminho.
   */
  async function subirAprovacao(envio, { payload, expiracao, slug }) {
    exigirEndereco();
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'aprovacao-'));
    const arquivo = path.join(pasta, 'aprovacao.json');
    try {
      fs.writeFileSync(arquivo, JSON.stringify(payload), { mode: 0o600 });
      await rodar(['kv', 'key', 'put', '--binding', 'PROPOSTAS', '--remote', '--expiration', String(expiracao), `ap:${slug}`, '--path', arquivo]);
      return { slug, url: `${String(marca.urlBase).replace(/\/+$/, '')}/a/${slug}` };
    } finally {
      fs.rmSync(pasta, { recursive: true, force: true });
    }
  }

  /** O que o cliente respondeu na página de aprovação. */
  async function lerAprovacao(slug) {
    return lerDoKv(`ra:${slug}`);
  }

  /** As respostas que o cliente mandou, se já mandou. */
  async function lerRespostas(slug) {
    return lerDoKv(`r:${slug}`);
  }

  /**
   * Publica o Worker e a pasta `site/`. É o que faz uma imagem nova do portfólio aparecer
   * no link do cliente — a proposta guarda só o caminho da imagem.
   */
  async function publicarSite() {
    return rodar(['deploy']);
  }

  return { exigirContaPessoal, subirNoKv, lerDoKv, sincronizar, tirarDoKv, publicarSite, subirBriefing, lerRespostas, subirAprovacao, lerAprovacao };
}

module.exports = {
  rodarPelaApi,
  rodarAutomatico, pastaFerramentas, acharWrangler, rodarWrangler, criar };
