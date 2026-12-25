'use strict';

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const logo = require('../src/core/logo');
const loops = require('../src/core/loops');
const ffmpeg = require('../src/core/ffmpeg');
const videoLogo = require('../src/core/video-logo');

const CLI = path.join(__dirname, '..', 'src', 'cli', 'index.js');
const criadas = [];
const temp = (nome) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), `design-9-1-${nome}-`));
  criadas.push(d);
  return d;
};
after(() => { for (const d of criadas) fs.rmSync(d, { recursive: true, force: true }); });
const CASA = temp('casa');
const TEM_FFMPEG = fs.existsSync(ffmpeg.NO_MAC) && fs.existsSync('/opt/homebrew/bin/ffprobe');

const SVG = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 200 100" onload="alert(1)">
  <script>alert('x')</script>
  <script type="text/javascript"><![CDATA[ fetch('https://fora.com') ]]></script>
  <foreignObject width="10" height="10"><div xmlns="http://www.w3.org/1999/xhtml"><foreignObject/>oi</div></foreignObject>
  <rect x="10" y="10" width="80" height="80" fill="#e4572e" onclick="roubar()"/>
  <circle cx="150" cy="50" r="38" fill="url(https://fora.com/g.svg#x)"/>
  <path d="M100 20 L130 80 L70 80 Z" fill="#2e282a" style="fill:url('http://fora.com/a')"/>
  <a xlink:href="javascript:alert(1)"><rect width="1" height="1"/></a>
  <a href="&#106;avascript:alert(1)"><rect width="1" height="1"/></a>
  <use href="https://fora.com/logo.svg#x"/>
  <use href="#dentro"/>
  <image href="https://fora.com/foto.png" width="5" height="5"/>
  <image href="data:image/png;base64,iVBORw0KGgo=" width="5" height="5"/>
  <style>@import url(https://fora.com/a.css); rect { fill: url(#g) }</style>
  <set attributeName="href" to="javascript:alert(1)"/>
</svg>`;

function cli(args, env = {}) {
  return execFileSync(process.execPath, [CLI, ...args], { encoding: 'utf8', stdio: 'pipe', env: { ...process.env, HOME: CASA, ...env } });
}
function erroDa(args, env = {}) {
  try {
    cli(args, env);
  } catch (e) {
    return String(e.stderr || e.message);
  }
  throw new Error('o comando devia ter falhado');
}
function comLogo() {
  const dados = temp('dados');
  const arquivo = path.join(temp('svg'), 'marca.svg');
  fs.writeFileSync(arquivo, SVG);
  return { dados, arquivo, env: { DESIGN_DIR_DADOS: dados } };
}
const idDe = (saida) => /\((logo-[0-9a-f]{10})\)/.exec(saida)[1];

test('AC 2: depois de importado, o SVG sai sem script, on*, foreignObject nem referência de fora', () => {
  const { dados, arquivo, env } = comLogo();
  const id = idDe(cli(['logo', 'importar', arquivo], env));
  const guardado = fs.readFileSync(path.join(dados, 'logos', `${id}.svg`), 'utf8');
  assert.doesNotMatch(guardado, /<script/i);
  assert.doesNotMatch(guardado, /\son\w+\s*=/i);
  assert.doesNotMatch(guardado, /foreignObject/i);
  assert.doesNotMatch(guardado, /javascript/i);
  assert.doesNotMatch(guardado, /https?:\/\/fora/);
  assert.doesNotMatch(guardado, /@import/);
  assert.doesNotMatch(guardado, /<set\b/);
  assert.doesNotMatch(guardado, /&#106;/);
  // o que é de dentro fica: a forma, a referência interna, a imagem embutida, o url(#g)
  assert.match(guardado, /<rect x="10"/);
  assert.match(guardado, /<use href="#dentro"\/>/);
  assert.match(guardado, /data:image\/png;base64/);
  assert.equal((guardado.match(/<image\b/g) || []).length, 1, 'a <image> de fora sai inteira, não só o href');
  assert.match(guardado, /url\(#g\)/);
  assert.equal(logo.conferirXml(guardado), true);
});

test('AC 1: importa para <dados>/logos/, com id estável (a mesma logo não duplica)', () => {
  const { dados, arquivo, env } = comLogo();
  const saida = cli(['logo', 'importar', arquivo], env);
  assert.match(saida, /logo guardada: marca/);
  const id = idDe(saida);
  assert.deepEqual(fs.readdirSync(path.join(dados, 'logos')).sort(), [`${id}.json`, `${id}.svg`]);
  const denovo = cli(['logo', 'importar', arquivo], env);
  assert.equal(idDe(denovo), id);
  assert.match(denovo, /já estava guardada/);
  assert.equal(logo.listar(dados).length, 1);
  assert.match(cli(['logo', 'lista'], env), new RegExp(id));
});

test('AC 1: arquivo que não existe ou não é XML dá erro claro, sem gravar nada', () => {
  const dados = temp('vazia');
  const env = { DESIGN_DIR_DADOS: dados };
  assert.match(erroDa(['logo', 'importar', path.join(dados, 'nao-existe.svg')], env), /não achei o arquivo/);
  const pasta = temp('ruins');
  const casos = {
    'quebrado.svg': '<svg viewBox="0 0 1 1"><g></svg>',
    'sem-fim.svg': '<svg viewBox="0 0 1 1"><g>',
    'texto.svg': 'isto não é um svg',
    'html.svg': '<html><body></body></html>',
    'sem-tamanho.svg': '<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1"/></svg>',
  };
  for (const [nome, conteudo] of Object.entries(casos)) {
    fs.writeFileSync(path.join(pasta, nome), conteudo);
    assert.match(erroDa(['logo', 'importar', path.join(pasta, nome)], env), /não é um SVG|não diz o próprio tamanho/, nome);
  }
  assert.equal(fs.existsSync(path.join(dados, 'logos')), false);
});

test('a importação avisa texto sem contorno e logo achatada num caminho só', () => {
  const pasta = temp('avisos');
  const env = { DESIGN_DIR_DADOS: temp('dados') };
  fs.writeFileSync(path.join(pasta, 'texto.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><text x="1" y="5">Oi</text><rect width="2" height="2"/><rect width="3" height="3"/></svg>');
  fs.writeFileSync(path.join(pasta, 'um.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0h10v10z"/></svg>');
  assert.match(cli(['logo', 'importar', path.join(pasta, 'texto.svg')], env), /texto que não virou contorno/);
  assert.match(cli(['logo', 'importar', path.join(pasta, 'um.svg')], env), /caminho só \(achatada\)/);
});

test('id de logo que não é do motor não vira caminho (sem .. nem barra)', () => {
  assert.throws(() => logo.caminhoDe('/tmp', '../../base', 'svg'), /não é um id de logo/);
  assert.throws(() => logo.buscar(temp('d'), 'logo-../x'), /não é um id de logo/);
});

test('AC 3: os 4 loops de D4 existem e o quadro muda com o tempo', () => {
  assert.deepEqual(loops.IDS.slice(0, 4), ['pulso', 'mascara', 'brilho', 'traco']);
  for (const loop of loops.IDS.slice(0, 4)) {
    const noMeio = [0.1, 0.25, 0.4, 0.5, 0.7, 0.9].map((t) => loops.quadro(loop, t, { svg: SVG }));
    assert.ok(new Set(noMeio).size >= 4, `${loop}: o quadro quase não muda com t`);
    assert.notDeepEqual(loops.estado(loop, 0), loops.estado(loop, 0.3), loop);
    // o quadro é um SVG de 1080 (o padrão provisório) com a logo JÁ limpa
    const q = noMeio[2];
    assert.match(q, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"[^>]* width="1080" height="1080"/);
    assert.doesNotMatch(q, /<script|onload|foreignObject|fora\.com/);
    assert.equal(logo.conferirXml(q), true);
  }
  assert.throws(() => loops.quadro('girar', 0.5, { svg: SVG }), /loop desconhecido/);
  assert.throws(() => loops.estado('pulso', 1.2), /vai de 0 a 1/);
});

test('AC 3: cada loop mexe no que diz mexer', () => {
  assert.equal(loops.estado('pulso', 0.5).escala, 1.08);
  assert.match(loops.quadro('pulso', 0.5, { svg: SVG }), /scale\(1\.08\)/);
  assert.equal(loops.estado('mascara', 0.5).x, 0); // cortina inteira sobre a logo
  assert.match(loops.quadro('mascara', 0.5, { svg: SVG }), /<mask id="agd-cortina"[^]*<rect x="0"/);
  assert.match(loops.quadro('brilho', 0.4, { svg: SVG }), /<linearGradient id="agd-faixa"/);
  assert.deepEqual(loops.estado('traco', 0.7), { tracado: 0, contorno: 0, preenchimento: 1 }); // a logo pronta
  assert.match(loops.quadro('traco', 0.2, { svg: SVG }), /pathLength="1" data-agd-forma=""/);
  assert.match(loops.quadro('traco', 0.2, { svg: SVG }), /<g opacity="0">/);
  // com non-scaling-stroke o Chromium ignora o pathLength e o t=0 sai com o contorno inteiro
  assert.doesNotMatch(loops.quadro('traco', 0, { svg: SVG }), /non-scaling-stroke/);
});

test('AC 4: loop sem emenda — o quadro de t=0 é o mesmo de t=1, nos 4 loops', () => {
  for (const loop of loops.IDS.slice(0, 4)) {
    assert.deepEqual(loops.estado(loop, 1), loops.estado(loop, 0), loop);
    assert.equal(loops.quadro(loop, 1, { svg: SVG }), loops.quadro(loop, 0, { svg: SVG }), loop);
    // e a volta não inclui o t=1 (senão o mesmo instante tocaria duas vezes seguidas)
    const q = loops.quadros(loop, { svg: SVG, fps: 10, duracao: 1 });
    assert.equal(q.length, 10);
    assert.equal(q[0], loops.quadro(loop, 1, { svg: SVG }));
    assert.equal(q[9], loops.quadro(loop, 0.9, { svg: SVG }));
    assert.ok(new Set(q).size > 3, `${loop}: a volta quase não se mexe`); // (no brilho, o fim é pausa: igual ao começo de propósito)
  }
});

test('AC 13: o MP4 leva fundo sólido; o quadro do ProRes, não', () => {
  assert.doesNotMatch(loops.quadro('pulso', 0, { svg: SVG }), /<rect x="0" y="0" width="1080" height="1080" fill=/);
  assert.match(loops.quadro('pulso', 0, { svg: SVG, fundo: '#ffffff' }), /<rect x="0" y="0" width="1080" height="1080" fill="#ffffff"\/>/);
  assert.deepEqual({ ...loops.PADRAO }, { largura: 1080, altura: 1080, fps: 30, duracao: 3 });
});

test('AC 6/8: o ffmpeg por sistema — Homebrew no Mac, dentro do pacote no Windows', () => {
  assert.equal(ffmpeg.caminho({ plataforma: 'darwin', env: {}, existe: () => true }), '/opt/homebrew/bin/ffmpeg');
  assert.equal(ffmpeg.caminho({ plataforma: 'darwin', env: {}, existe: (f) => f.startsWith('/usr/local/') }), '/usr/local/bin/ffmpeg', 'Mac com Intel');
  assert.equal(ffmpeg.caminho({ plataforma: 'darwin', env: {}, existe: () => false }), '/opt/homebrew/bin/ffmpeg', 'sem nenhum, o erro cita o caminho comum');
  assert.equal(ffmpeg.caminho({ plataforma: 'win32', env: {}, recursos: 'C:\\App\\resources' }), 'C:\\App\\resources\\ffmpeg\\ffmpeg.exe');
  // CLI pelo .exe como Node: sem resourcesPath, a pasta é a vizinha do executável
  assert.equal(ffmpeg.caminho({ plataforma: 'win32', env: {}, recursos: '', execPath: '/App/design-local-first.exe' }), path.win32.join('/App', 'resources', 'ffmpeg', 'ffmpeg.exe'));
  assert.equal(ffmpeg.caminho({ plataforma: 'darwin', env: { DESIGN_FFMPEG: '/x/ffmpeg' } }), '/x/ffmpeg');
  assert.throws(() => ffmpeg.exigir({ plataforma: 'win32', env: {}, recursos: 'C:\\x', existe: () => false }), /falta o ffmpeg neste pacote do Windows — gere o zip de novo/);
  assert.throws(() => ffmpeg.exigir({ plataforma: 'darwin', env: {}, existe: () => false }), /falta o ffmpeg .*brew install ffmpeg/);
  assert.equal(ffmpeg.exigir({ plataforma: 'win32', env: {}, recursos: 'C:\\x', existe: () => true }), 'C:\\x\\ffmpeg\\ffmpeg.exe');
  // os dois formatos saem do mesmo ffmpeg nos dois sistemas
  const a = { pasta: '/q', fps: 30, saida: '/s' };
  assert.ok(ffmpeg.argumentos('prores', a).join(' ').includes('-c:v prores_ks -profile:v 4444 -pix_fmt yuva444p10le'));
  assert.ok(ffmpeg.argumentos('mp4', a).join(' ').includes('-c:v libx264 -pix_fmt yuv420p'));
});

test('AC 5: sem ffmpeg, a exportação falha com a mensagem e não deixa arquivo nenhum', () => {
  const { arquivo, env } = comLogo();
  cli(['logo', 'importar', arquivo], env);
  const saida = path.join(temp('saida'), 'x.mov');
  const antes = fs.readdirSync(os.tmpdir()).filter((f) => f.startsWith(videoLogo.PREFIXO_TEMP)).length;
  const erro = erroDa(['logo', 'exportar', '--loop', 'pulso', '--formato', 'prores', '--saida', saida], { ...env, DESIGN_FFMPEG: '/nao/existe/ffmpeg', DESIGN_QUADROS_DE_TESTE: '1' });
  assert.match(erro, /falta o ffmpeg/);
  assert.equal(fs.existsSync(saida), false);
  assert.deepEqual(fs.readdirSync(path.dirname(saida)), []);
  assert.equal(fs.readdirSync(os.tmpdir()).filter((f) => f.startsWith(videoLogo.PREFIXO_TEMP)).length, antes);
});

test('exportar recusa loop e formato desconhecidos antes de desenhar', () => {
  const { arquivo, env } = comLogo();
  cli(['logo', 'importar', arquivo], env);
  assert.match(erroDa(['logo', 'exportar', '--loop', 'girar', '--formato', 'prores'], env), /loop desconhecido/);
  assert.match(erroDa(['logo', 'exportar', '--loop', 'pulso', '--formato', 'avi'], env), /formato desconhecido: "avi" — use prores, mp4, webm, gif/);
  assert.match(erroDa(['logo', 'exportar', '--loop', 'pulso', '--formato', 'mp4'], { DESIGN_DIR_DADOS: temp('sem-logo') }), /nenhuma logo importada/);
});

const vigiada = () => temp('tmp');
const ffmpegQueExiste = { env: { DESIGN_FFMPEG: process.execPath } };

test('AC 14: os quadros vão para uma pasta fora do iCloud e ela some quando o desenho falha no meio', async () => {
  const pastaTemp = vigiada();
  const saida = path.join(temp('saida'), 'x.mov');
  let pastaDosQuadros = null;
  await assert.rejects(
    videoLogo.exportar({
      svg: SVG,
      loop: 'pulso',
      formato: 'prores',
      saida,
      pastaTemp,
      ffmpegOpcoes: ffmpegQueExiste,
      opcoes: { fps: 4, duracao: 1 },
      rasterizar: async ({ pasta }) => {
        pastaDosQuadros = pasta;
        assert.ok(fs.readdirSync(pasta).includes('q00000.svg')); // os quadros estavam lá
        throw new Error('o Chromium caiu');
      },
    }),
    /o Chromium caiu/,
  );
  assert.ok(pastaDosQuadros.startsWith(pastaTemp));
  assert.doesNotMatch(pastaDosQuadros, /Documents|Mobile Documents/);
  assert.deepEqual(fs.readdirSync(pastaTemp), []);
  assert.equal(fs.existsSync(saida), false);
});

test('AC 14: quadro faltando ou ffmpeg que falha também limpam tudo, sem vídeo pela metade', async () => {
  const pastaTemp = vigiada();
  const saida = path.join(temp('saida'), 'x.mp4');
  const base = { svg: SVG, loop: 'traco', formato: 'mp4', saida, pastaTemp, ffmpegOpcoes: ffmpegQueExiste, opcoes: { fps: 4, duracao: 1 } };
  const png = require('../src/core/png-simples');
  await assert.rejects(videoLogo.exportar({ ...base, rasterizar: async () => {} }), /o desenho dos quadros parou no 1 de 4/);
  await assert.rejects(
    videoLogo.exportar({
      ...base,
      rasterizar: async ({ pasta, total }) => {
        for (let i = 0; i < total; i++) fs.writeFileSync(path.join(pasta, videoLogo.nomeDoQuadro(i, 'png')), png.quadradoTransparente(8, 8, 0));
      },
      executar: async (_b, args) => {
        fs.writeFileSync(args[args.length - 1], 'meio vídeo');
        throw new Error('o ffmpeg não gerou o vídeo: disco cheio');
      },
    }),
    /disco cheio/,
  );
  assert.deepEqual(fs.readdirSync(pastaTemp), []);
  assert.deepEqual(fs.readdirSync(path.dirname(saida)), []);
});

// ── o desenho no Chromium e o Electron da CLI (sem Electron) ────────────────────────────

/** Uma janela oculta falsa: guarda o que o núcleo pediu (sessão, filtro, navegação) para conferir. */
function janelaFalsa(janelas, comportamento = {}) {
  return (opcoes) => {
    const j = {
      opcoes,
      destruida: false,
      carregou: null,
      navegar: null,
      filtro: null,
      isDestroyed: () => j.destruida,
      destroy: () => { j.destruida = true; },
      loadURL: async (u) => { j.carregou = u; },
      webContents: {
        setWindowOpenHandler() {},
        on: (ev, fn) => { if (ev === 'will-navigate') j.navegar = fn; },
        session: { webRequest: { onBeforeRequest: (fn) => { j.filtro = fn; } } },
        executeJavaScript: async (codigo) => {
          const n = /n=\\"(\d)\\"/.exec(codigo)[1];
          if (comportamento.rejeitar && n === '2') throw comportamento.rejeitar;
          if (comportamento.erro && n === '2') return { erro: comportamento.erro };
          return { png: Buffer.from(`png ${n}`).toString('base64') };
        },
      },
    };
    janelas.push(j);
    return j;
  };
}

test('o desenho no Chromium escreve um PNG por quadro e fecha a janela, mesmo com erro', async () => {
  const pasta = temp('quadros');
  for (let i = 0; i < 3; i++) fs.writeFileSync(path.join(pasta, videoLogo.nomeDoQuadro(i, 'svg')), `<svg n="${i}"/>`);
  const janelas = [];
  await videoLogo.rasterizarNoChromium({ pasta, total: 3, largura: 1080, altura: 1080, criarJanela: janelaFalsa(janelas) });
  assert.equal(fs.readFileSync(path.join(pasta, 'q00002.png'), 'utf8'), 'png 2');
  assert.ok(janelas[0].destruida);
  await assert.rejects(videoLogo.rasterizarNoChromium({ pasta, total: 3, largura: 10, altura: 10, criarJanela: janelaFalsa(janelas, { erro: 'o Chromium não conseguiu ler o SVG' }) }), /o quadro 3 não saiu: o Chromium não conseguiu ler o SVG/);
  assert.ok(janelas[1].destruida);
});

test('QA L-1/L-2: a janela oculta — sandbox, sessão só dela, página sem script, rede cortada, navegação bloqueada', async () => {
  const pasta = temp('quadros-l1');
  fs.writeFileSync(path.join(pasta, 'q00000.svg'), '<svg n="0"/>');
  const janelas = [];
  await videoLogo.rasterizarNoChromium({ pasta, total: 1, largura: 10, altura: 10, criarJanela: janelaFalsa(janelas) });
  await videoLogo.rasterizarNoChromium({ pasta, total: 1, largura: 10, altura: 10, criarJanela: janelaFalsa(janelas) });
  const [j, k] = janelas;
  const wp = j.opcoes.webPreferences;
  assert.equal(j.opcoes.show, false);
  assert.equal(wp.sandbox, true);
  assert.equal(wp.nodeIntegration, false);
  assert.equal(wp.contextIsolation, true);
  assert.equal('preload' in wp, false);
  assert.match(wp.partition, /^design-quadros-/);
  assert.doesNotMatch(wp.partition, /^persist:/, 'sessão em memória: nada fica no disco');
  assert.notEqual(wp.partition, k.opcoes.webPreferences.partition, 'uma sessão por desenho');
  assert.equal(j.carregou, videoLogo.PAGINA_EM_BRANCO);
  assert.match(decodeURIComponent(j.carregou), /Content-Security-Policy" content="default-src 'none'; img-src data:"/);
  // navegação: bloqueada
  let impediu = false;
  j.navegar({ preventDefault: () => { impediu = true; } }, 'http://isca/');
  assert.ok(impediu);
  // rede: só a página e as imagens data:
  const decide = (url) => new Promise((r) => j.filtro({ url }, (x) => r(x.cancel)));
  assert.equal(await decide(videoLogo.PAGINA_EM_BRANCO), false);
  assert.equal(await decide('data:image/svg+xml;base64,PHN2Zy8+'), false);
  for (const url of ['http://isca/1', 'https://isca/2', 'file:///etc/passwd', 'data:text/html,<script>x</script>', 'blob:null/1', 'ws://isca']) assert.equal(await decide(url), true, url);
});

test('QA M-1: erro sem mensagem do Chromium vira frase (nunca ✗ vazio)', async () => {
  const pasta = temp('quadros-vazio');
  for (let i = 0; i < 3; i++) fs.writeFileSync(path.join(pasta, videoLogo.nomeDoQuadro(i, 'svg')), `<svg n="${i}"/>`);
  await assert.rejects(
    videoLogo.rasterizarNoChromium({ pasta, total: 3, largura: 10, altura: 10, criarJanela: janelaFalsa([], { rejeitar: { type: 'error' } }) }),
    (e) => /o quadro 3 não saiu: o Chromium parou com "error"/.test(e.message),
  );
  assert.equal(videoLogo.mensagemDe({}), 'falhou sem dizer o motivo (erro sem mensagem)');
  assert.equal(videoLogo.mensagemDe(new Error('')), 'falhou sem dizer o motivo (erro sem mensagem)');
  assert.equal(videoLogo.mensagemDe('texto'), 'texto');
  // o desenho que rejeita com um objeto vazio, na exportação: também vira frase
  await assert.rejects(
    videoLogo.exportar({ svg: SVG, loop: 'pulso', formato: 'prores', saida: path.join(temp('s'), 'x.mov'), pastaTemp: vigiada(), ffmpegOpcoes: ffmpegQueExiste, opcoes: { fps: 2, duracao: 1 }, rasterizar: async () => { throw {}; } }),
    /falhou sem dizer o motivo/,
  );
  // e pela CLI, o ✗ sai com texto
  const { arquivo, env } = comLogo();
  cli(['logo', 'importar', arquivo], env);
  assert.match(erroDa(['logo', 'exportar', '--loop', 'pulso', '--formato', 'mp4', '--saida', path.join(temp('s'), 'x.mp4')], { ...env, DESIGN_QUADROS_DE_TESTE: 'sem-mensagem' }), /✗ \S/);
});

test('QA L-2: o núcleo confere o ffmpeg antes de tudo, sem a CLI na frente', async () => {
  const pastaTemp = vigiada();
  let desenhou = false;
  await assert.rejects(
    videoLogo.exportar({ svg: SVG, loop: 'pulso', formato: 'webm', saida: path.join(temp('s'), 'x.webm'), pastaTemp, ffmpegOpcoes: { env: { DESIGN_FFMPEG: '/nao/existe' } }, rasterizar: async () => { desenhou = true; } }),
    /falta o ffmpeg/,
  );
  assert.equal(desenhou, false);
  assert.deepEqual(fs.readdirSync(pastaTemp), []);
});

test('o Electron da CLI: o do node_modules no Mac; o próprio .exe quando a CLI roda por ele', () => {
  const noPc = videoLogo.electronDaCli({ versoes: { electron: '44.4.1' }, execPath: 'C:\\App\\design-local-first.exe', raiz: '/r' });
  assert.equal(noPc.binario, 'C:\\App\\design-local-first.exe');
  assert.deepEqual(noPc.args, []);
  const noMac = videoLogo.electronDaCli({ versoes: {}, raiz: '/r', resolver: () => process.execPath });
  assert.deepEqual(noMac, { binario: process.execPath, args: ['.'], cwd: '/r' });
  assert.throws(() => videoLogo.electronDaCli({ versoes: {}, raiz: '/r', resolver: () => '/nao/existe' }), /precisa do Electron do app/);
});

// ── com o ffmpeg de verdade ────────────────────────────────────────────────────────────

/** O primeiro quadro do vídeo, decodificado em RGBA: é aí que se vê se o alfa existe. */
function alfaDoPrimeiroQuadro(arquivo) {
  const raw = execFileSync(ffmpeg.NO_MAC, ['-v', 'error', '-i', arquivo, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { timeout: 60000, maxBuffer: 64 * 1024 * 1024 });
  return (x, y) => raw[(y * 1080 + x) * 4 + 3];
}
function sonda(arquivo) {
  const s = execFileSync('/opt/homebrew/bin/ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name,profile,pix_fmt,width,height,nb_frames', '-of', 'json', arquivo], { encoding: 'utf8', timeout: 60000 });
  return JSON.parse(s).streams[0];
}

test('ffmpeg real: a CLI exporta MOV ProRes 4444 com alfa e MP4 H.264', { skip: !TEM_FFMPEG && 'sem ffmpeg do Homebrew nesta máquina', timeout: 120000 }, () => {
  const { arquivo, env } = comLogo();
  cli(['logo', 'importar', arquivo], env);
  const pasta = temp('video');
  const mov = path.join(pasta, 'marca-pulso.mov');
  const saida = cli(['logo', 'exportar', '--loop', 'pulso', '--formato', 'prores', '--saida', mov], { ...env, DESIGN_QUADROS_DE_TESTE: '1' });
  assert.match(saida, /1080×1080 · 30 fps · 90 quadros/);
  const s = sonda(mov);
  assert.equal(s.codec_name, 'prores');
  assert.equal(s.profile, '4444');
  assert.match(s.pix_fmt, /^yuva444p1[02]le$/); // o "a" é o canal alfa
  assert.equal(s.nb_frames, '90');
  const alfa = alfaDoPrimeiroQuadro(mov);
  assert.equal(alfa(3, 3), 0, 'o canto devia ser transparente');
  assert.equal(alfa(540, 540), 255, 'o centro devia ser opaco');

  const mp4 = path.join(pasta, 'marca-traco.mp4');
  cli(['logo', 'exportar', '--loop', 'traco', '--formato', 'mp4', '--saida', mp4], { ...env, DESIGN_QUADROS_DE_TESTE: '1' });
  const m = sonda(mp4);
  assert.equal(m.codec_name, 'h264');
  assert.equal(m.pix_fmt, 'yuv420p');
  assert.deepEqual(fs.readdirSync(pasta).sort(), ['marca-pulso.mov', 'marca-traco.mp4']); // sem .parcial
});

test('ffmpeg real: desenho que falha pela CLI não deixa vídeo', { skip: !TEM_FFMPEG && 'sem ffmpeg', timeout: 60000 }, () => {
  const { arquivo, env } = comLogo();
  cli(['logo', 'importar', arquivo], env);
  const mov = path.join(temp('video'), 'x.mov');
  assert.match(erroDa(['logo', 'exportar', '--loop', 'brilho', '--formato', 'prores', '--saida', mov], { ...env, DESIGN_QUADROS_DE_TESTE: 'falha' }), /desenho dos quadros falhou/);
  assert.equal(fs.existsSync(mov), false);
});
