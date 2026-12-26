'use strict';

/**
 * O app não traz agente de IA, prospecção nem aba Comercial. Aqui se confere que nenhum botão, canal ou
 * comando ficou apontando para o que não existe, e que uma base que os teve abre em todas as telas.
 */

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

const RAIZ = path.join(__dirname, '..');
const ler = (...p) => fs.readFileSync(path.join(RAIZ, ...p), 'utf8');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'design-sem-agentes-'));
after(() => fs.rmSync(TMP, { recursive: true, force: true }));

function arquivos(dir) {
  return fs.readdirSync(path.join(RAIZ, dir), { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? arquivos(`${dir}/${x.name}`) : [`${dir}/${x.name}`]));
}
const CODIGO = ['src', 'worker', 'scripts'].flatMap(arquivos).filter((f) => /\.(m?js|html|css)$/.test(f));

const APP = ler('src', 'ui', 'render', 'app.js');
const HTML = ler('src', 'ui', 'render', 'index.html');
const preload = ler('src', 'ui', 'preload.js');
const PONTE = [...preload.slice(preload.indexOf('const canais = ['), preload.indexOf('];')).matchAll(/'(\w+)'/g)].map((m) => m[1]);

/** Os canais do main.js de verdade, com um Electron falso; `chamadas` roda alguns deles. */
function main(dados, chamadas = []) {
  const script = `
    const Module = require('node:module');
    const handlers = {};
    const falso = {
      app: { isPackaged: false, getPath: () => ${JSON.stringify(TMP)}, setPath() {}, setName() {}, on() {}, whenReady: () => new Promise(() => {}), setAppUserModelId() {} },
      ipcMain: { handle: (n, f) => { handlers[n] = f; } },
      BrowserWindow: class { static getAllWindows() { return []; } },
      dialog: {}, shell: { openPath: (caminho) => { abertos.push(caminho); return Promise.resolve(''); } }, clipboard: { writeText() {} }, nativeTheme: {},
      nativeImage: {}, Notification: class { static isSupported() { return false; } },
    };
    const carregar = Module._load;
    Module._load = function (pedido, ...resto) { return pedido === 'electron' ? falso : carregar.call(this, pedido, ...resto); };
    global.setInterval = () => 0;
    require(${JSON.stringify(path.join(RAIZ, 'src', 'ui', 'main.js'))});
    const abertos = [];
    (async () => {
      const respostas = [];
      for (const [canal, arg] of ${JSON.stringify(chamadas)}) respostas.push(await handlers[canal]({}, arg));
      process.stdout.write(JSON.stringify({ canais: Object.keys(handlers), respostas, abertos }), () => process.exit(0));
    })();
  `;
  return JSON.parse(execFileSync(process.execPath, ['-e', script], { encoding: 'utf8', timeout: 30000, maxBuffer: 64 * 1024 * 1024, env: { ...process.env, DESIGN_DIR_DADOS: dados, DESIGN_RAIZ_PROJETO: TMP } }));
}

test('ponte, janela e main.js conversam: nenhum canal sem dono, nenhum dono sem canal', () => {
  const dados = path.join(TMP, 'vazio');
  fs.mkdirSync(dados);
  const { canais } = main(dados);
  assert.deepEqual([...canais].sort(), [...PONTE].sort());
  const chamados = [...new Set([...APP.matchAll(/chamar\(\s*'(\w+)'/g), ...APP.matchAll(/botaoApagar\([^\n]*?'(\w+Apagar)'/g)].map((m) => m[1]))];
  assert.ok(chamados.length > 80, 'o teste está mesmo lendo a janela');
  assert.deepEqual(chamados.filter((c) => !PONTE.includes(c)), []);
});

test('abrirArquivo não segue link simbólico da pasta de dados para fora dela', () => {
  const dados = path.join(TMP, 'arquivos-seguros');
  const fora = path.join(TMP, 'fora.txt');
  const dentro = path.join(dados, 'dentro.txt');
  const atalho = path.join(dados, 'atalho');
  fs.mkdirSync(dados);
  fs.writeFileSync(fora, 'não abrir');
  fs.writeFileSync(dentro, 'pode abrir');
  // Junction não pede privilégio de administrador no Windows; nos outros sistemas é um link de pasta.
  fs.symlinkSync(path.dirname(fora), atalho, process.platform === 'win32' ? 'junction' : 'dir');

  const r = main(dados, [['abrirArquivo', { caminho: dentro }], ['abrirArquivo', { caminho: path.join(atalho, 'fora.txt') }]]);
  assert.equal(r.respostas[0].ok, true);
  assert.equal(r.respostas[1].ok, false);
  assert.match(r.respostas[1].erro, /não é do app/);
  assert.deepEqual(r.abertos, [fs.realpathSync(dentro)]);
});

test('toda tela do menu e todo irPara() existem em TELAS, e não há Comercial', () => {
  const telas = [...APP.match(/const TELAS = \{([^}]*)\}/)[1].matchAll(/(\w+): tela/g)].map((m) => m[1]);
  const areas = APP.match(/const OPERACAO = \[(.*)\];/)[1];
  const pedidas = new Set([...HTML.matchAll(/data-tela="(\w+)"/g), ...APP.matchAll(/irPara\('(\w+)'/g), ...areas.matchAll(/\['(\w+)'/g)].map((m) => m[1]));
  assert.ok(pedidas.size >= 13);
  assert.deepEqual([...pedidas].filter((t) => !telas.includes(t)), []);
  assert.deepEqual(telas.filter((t) => !pedidas.has(t)), [], 'toda tela tem um caminho');
  assert.ok(!telas.includes('comercial'));
});

test('nada do código, da ajuda ou dos pacotes cita os agentes, a prospecção ou a pasta deles', () => {
  assert.equal(fs.existsSync(path.join(RAIZ, 'agentes')), false);
  // só quem lê base antiga conhece esses nomes
  const LEITORES = /src\/core\/(bloco-guia|bloco-risco|texto-antigo|fusao-antiga|sincronia|aprovacao|perguntas|pagina-aprovacao)\.js$/;
  const NOMES = /agentes\/|'agentes'|\b(rumo|verbo|prancha|nena|cacador|caca\w*|segunda(Rodar|Desfazer))\b|acharClaude|[Pp]lacesChave|[Pp]rospec(ção|cao)\b(?!\()|Claude Code|recursos\.(claude|comercial)/;
  const achados = CODIGO.filter((f) => !LEITORES.test(f)).flatMap((f) => ler(f).split('\n').map((l, i) => [`${f}:${i + 1}`, l]).filter(([, l]) => NOMES.test(l) && !/\bprospeccao\b/.test(l)));
  assert.deepEqual(achados, []);
  for (const doc of ['README.md', 'GUIA-DA-IA.md', 'AGENTS.md', 'CLAUDE.md', 'LICENSE', 'marca.exemplo.json']) {
    assert.doesNotMatch(ler(doc), /agentes\/|cacador|recursos\.claude|"claude"|"comercial"|Places API|Agentes de IA|aba Comercial/, doc);
  }
});

test('os comandos que saíram não respondem como comando: só a ajuda, que também não os cita', () => {
  const cli = (...a) => execFileSync(process.execPath, [path.join(RAIZ, 'src', 'cli', 'index.js'), ...a], { encoding: 'utf8', env: { ...process.env, DESIGN_DIR_DADOS: path.join(TMP, 'cli') } });
  const ajuda = cli('ajuda');
  assert.match(ajuda, /proposta nova/);
  for (const c of ['guia', 'rumo', 'verbo', 'prancha', 'nena', 'segunda', 'comercial', 'caca', 'bloqueio']) {
    assert.equal(cli(c, 'ver'), ajuda, c);
    assert.doesNotMatch(ajuda, new RegExp(`^ {2}${c} `, 'm'), c);
  }
  assert.doesNotMatch(ajuda, /analisar|--caminho|agente/);
  assert.match(cli('contatos'), /contatos — meta de 2 por dia útil/);
});

test('todo comando que só lê responde, com a base vazia e com a que teve agentes', () => {
  const vazia = path.join(TMP, 'le-vazia');
  const antiga = path.join(TMP, 'le-antiga');
  for (const d of [vazia, antiga]) fs.mkdirSync(d);
  fs.writeFileSync(path.join(antiga, 'base.json'), JSON.stringify({ versao: 1, ...JSON.parse(ler('test', 'fixtures', 'base-antiga.json')) }));
  const COMANDOS = ['servico lista', 'proposta lista', 'proposta secoes', 'proposta pendencias', 'proposta numeros', 'portfolio lista', 'reuniao lista', 'briefing lista', 'cliente lista', 'contrato lista', 'contrato receita', 'projeto lista', 'projeto lista --todos', 'projeto hoje', 'designer lista', 'aprovacao lista', 'biel', 'angeloia', 'apresentacao lista', 'painel', 'assistente', 'meu', 'documento lista', 'perguntar', 'memoria lista', 'memoria sugestoes', 'contatos', 'toque', 'sync estado', 'google estado', 'modelo lista'];
  const ver = { [vazia]: [], [antiga]: ['projeto ver pj-antigo', 'projeto briefings pj-antigo', 'cliente ver c-antigo'] };
  for (const d of [vazia, antiga]) {
    for (const c of [...COMANDOS, ...ver[d]]) {
      const r = spawnSync(process.execPath, [path.join(RAIZ, 'src', 'cli', 'index.js'), ...c.split(' ')], { encoding: 'utf8', env: { ...process.env, DESIGN_DIR_DADOS: d } });
      assert.equal(r.status, 0, `${c} (${path.basename(d)}): ${r.stderr}${r.stdout}`);
      assert.doesNotMatch(r.stdout, /comercial ver|nena|prancha|\bcaca\b/, c);
    }
    // sem projeto do Instagram o calendário não abre: diz como marcar o seu
    const r = spawnSync(process.execPath, [path.join(RAIZ, 'src', 'cli', 'index.js'), 'calendario'], { encoding: 'utf8', env: { ...process.env, DESIGN_DIR_DADOS: d } });
    assert.match(r.stderr + r.stdout, /projeto editar <id> --papel instagram/);
  }
});

test('nenhum aviso ao usuário manda usar botão ou comando que saiu', () => {
  const { MOTIVOS } = require('../src/core/bloco-guia');
  for (const m of [...Object.values(MOTIVOS), ...Object.values(require('../src/core/bloco-risco').MOTIVOS)]) assert.doesNotMatch(m, /Usar esta copy|verbo|prancha|nena|rumo/, m);
});

test('"Criar meu Instagram": a tela oferece quando dá, o canal cria uma vez, e o papel não entra em projeto de cliente', () => {
  const dados = path.join(TMP, 'instagram');
  fs.mkdirSync(dados);
  const arquivo = path.join(dados, 'base.json');
  const cli = (...a) => spawnSync(process.execPath, [path.join(RAIZ, 'src', 'cli', 'index.js'), ...a], { encoding: 'utf8', env: { ...process.env, DESIGN_DIR_DADOS: dados } });
  cli('cliente', 'novo', '--nome', 'Cliente Exemplo');
  cli('projeto', 'novo', '--cliente', 'c1', '--nome', 'Site', '--tipo', 'site');
  assert.equal(main(dados, [['projetos', {}]]).respostas[0].dados.instagram.podeCriar, false, 'sem o cadastro "é você" não há onde criar');
  cli('cliente', 'novo', '--nome', 'Alex', '--pessoal');
  const [antes, criou, deNovo, depois] = main(dados, [['projetos', {}], ['projetoInstagramCriar', {}], ['projetoInstagramCriar', {}], ['projetos', {}]]).respostas.map((r) => r.dados);
  assert.deepEqual([antes.instagram.existe, antes.instagram.podeCriar], [false, true]);
  assert.deepEqual([criou.criado, deNovo.criado, deNovo.id], [true, false, criou.id]);
  assert.equal(depois.instagram.existe, true);

  const gravado = fs.readFileSync(arquivo, 'utf8');
  const doCliente = JSON.parse(gravado).projetos.find((p) => p.clienteId === 'c1');
  const r = cli('projeto', 'editar', doCliente.id, '--nome', 'Outro', '--papel', 'instagram');
  assert.notEqual(r.status, 0);
  assert.equal(fs.readFileSync(arquivo, 'utf8'), gravado, 'recusado: nem o nome muda');
});

test('o botão de apagar só pergunta de novo quando o núcleo pede "mesmo assim"', async () => {
  const fonte = APP.slice(APP.indexOf('function botaoApagar('), APP.indexOf("const DDI = "));
  const rodar = async (respostas, chamar) => {
    const visto = { perguntas: [], chamadas: [], avisos: [], depois: 0 };
    let clique;
    const h = () => ({ addEventListener: (_, f) => { clique = f; }, classList: { add() {}, remove() {} } });
    const confirmar = async (p) => { visto.perguntas.push(p); return respostas.shift(); };
    const fazer = new Function('h', 'icone', 'confirmarNaTela', 'chamar', 'aviso', `${fonte}; return botaoApagar;`)(h, () => null, confirmar, async (c, d) => { visto.chamadas.push(d); return chamar(d); }, (t) => visto.avisos.push(t));
    fazer('Projeto', 'projetoApagar', { id: 'p1' }, () => { visto.depois++; });
    await clique({ stopPropagation() {} });
    return visto;
  };
  const segura = (d) => { if (!d.mesmoAssim) throw new Error('tem trabalho: apague mesmo assim'); };
  const sim = await rodar([true, true], segura);
  assert.deepEqual([sim.chamadas, sim.perguntas.length, sim.depois], [[{ id: 'p1' }, { id: 'p1', mesmoAssim: true }], 2, 1]);
  const nao = await rodar([true, false], segura);
  assert.deepEqual([nao.chamadas.length, nao.depois], [1, 0]);
  const outroErro = await rodar([true, true], () => { throw new Error('não achei'); });
  assert.deepEqual([outroErro.perguntas.length, outroErro.chamadas.length, outroErro.avisos], [1, 1, ['não achei']]);
  assert.equal((await rodar([false], segura)).chamadas.length, 0);
});

test('uma base que teve agentes abre em todas as telas, com o projeto Comercial de antes à vista, e nada se perde', () => {
  const dados = path.join(TMP, 'antiga');
  fs.mkdirSync(dados);
  const antiga = JSON.parse(ler('test', 'fixtures', 'base-antiga.json'));
  antiga.clientes.push({ id: 'c-eu', nome: 'Alex', empresa: '', contato: '', instagram: '', cidade: '', etapa: 'novo', pessoal: true, criadoEm: '2026-10-01', contatos: [], notas: [] });
  antiga.projetos.push({ id: 'pj-comercial-1', clienteId: 'c-eu', nome: 'Comercial', tipo: 'outro', papel: 'comercial', pessoal: true, status: 'aberto', criadoEm: '2026-10-01T09:00', historico: [], demandas: [] });
  const arquivo = path.join(dados, 'base.json');
  fs.writeFileSync(arquivo, JSON.stringify({ versao: 1, ...antiga }));
  const { respostas } = main(dados, [
    ['inicio', {}], ['projetos', {}], ['briefings', {}], ['clientes', {}], ['propostas', {}], ['documentos', {}], ['apresentacoes', {}], ['portfolio', {}], ['servicos', {}], ['contratos', {}], ['configuracoes', {}], ['perguntasPara', { projetoId: 'pj-antigo' }],
    ['perguntaMontar', { assunto: 'entregaveis', projetoId: 'pj-antigo' }],
    ['clienteNota', { id: 'c-antigo', nota: 'grava a base de novo' }],
  ]);
  assert.deepEqual(respostas.filter((r) => !r.ok), []);
  const lista = respostas[1].dados.lista;
  assert.ok(lista.some((p) => p.id === 'pj-comercial-1'), 'sem a aba, o projeto aparece em Projetos');
  assert.ok(respostas[1].dados.todasDemandas.some((d) => d.projetoId === 'pj-antigo'));
  const depois = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
  for (const k of ['segundas', 'cacaDias', 'cacaNichos', 'cacaVistos', 'cacaRodizio', 'cacaUso', 'bloqueio', 'cacaTeto', 'memoria']) assert.deepEqual(depois[k], antiga[k], k);
  const pj = depois.projetos.find((p) => p.id === 'pj-antigo');
  assert.deepEqual([pj.rodadas, pj.demandas], [antiga.projetos[0].rodadas, antiga.projetos[0].demandas]);
  assert.deepEqual(depois.briefings[0].analise, antiga.briefings[0].analise);
  assert.equal(depois.clientes[0].contatos[0].autor, 'caca-rascunho');
});

test('o segredo do Google sai da entrada sem aparecer: teclado sem eco, apagar, Enter e Ctrl+C', async () => {
  const { lerSegredo } = require('../src/cli/segredo');
  const { EventEmitter } = require('node:events');
  const terminal = () => Object.assign(new EventEmitter(), { isTTY: true, cru: [], setRawMode(v) { this.cru.push(v); }, resume() {}, pause() {}, setEncoding() {} });
  const saida = { texto: '', write(t) { this.texto += t; } };
  const entrada = terminal();
  const lido = lerSegredo('cole: ', { entrada, saida });
  entrada.emit('data', 'segrex');
  entrada.emit('data', '\u007fdo\r');
  assert.equal(await lido, 'segredo');
  assert.equal(saida.texto, 'cole: \n', 'só a pergunta foi escrita');
  assert.deepEqual(entrada.cru, [true, false]);
  const outra = terminal();
  const cancelado = lerSegredo('cole: ', { entrada: outra, saida });
  outra.emit('data', 'abc\u0003');
  await assert.rejects(cancelado, /cancelado/);
  const cano = Object.assign(new EventEmitter(), { setEncoding() {} });
  const doCano = lerSegredo('cole: ', { entrada: cano, saida });
  cano.emit('data', ' do-cano\n');
  cano.emit('end');
  assert.equal(await doCano, 'do-cano');
});
