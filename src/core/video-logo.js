'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');

const loops = require('./loops');
const ffmpeg = require('./ffmpeg');

const FORMATOS = Object.freeze({
  prores: { ext: 'mov', nome: 'MOV ProRes 4444', botao: 'MOV (Premiere)', linha: 'transparente, direto na timeline', uso: 'transparente, para o Premiere e o After Effects' },
  mp4: { ext: 'mp4', nome: 'MP4', botao: 'MP4', linha: 'fundo sólido, para celular e redes', uso: 'fundo sólido (preto ou branco, pela logo), para celular, WhatsApp e redes' },
  webm: { ext: 'webm', nome: 'WebM VP9', botao: 'WebM', linha: 'transparente, para site', uso: 'transparente, para site e navegador (o Premiere não lê a transparência dele)' },
  gif: { ext: 'gif', nome: 'GIF', botao: 'GIF', linha: 'transparente e leve, para e-mail', uso: 'transparente e leve, para e-mail e Notion (600 px, 15 fps, borda serrilhada)', padrao: { largura: 600, altura: 600, fps: 15 } },
});
const PREFIXO_TEMP = 'design-logo-';

const nomeDoQuadro = (i, ext) => `q${String(i).padStart(5, '0')}.${ext}`;
/** Na pasta temporária, quando há motion blur: a logo e os instantes de cada quadro borrado. */
const ARQUIVO_LOGO = 'logo.svg';
const ARQUIVO_BORRAO = 'borrao.json';

function somarAmostra(soma, rgba) {
  for (let i = 0; i < rgba.length; i += 4) {
    const a = rgba[i + 3];
    if (!a) continue;
    soma[i] += rgba[i] * a;
    soma[i + 1] += rgba[i + 1] * a;
    soma[i + 2] += rgba[i + 2] * a;
    soma[i + 3] += a;
  }
}
function mediaDasAmostras(soma, quantas, saida) {
  for (let i = 0; i < saida.length; i += 4) {
    const A = soma[i + 3];
    if (!A) {
      saida[i] = saida[i + 1] = saida[i + 2] = saida[i + 3] = 0;
      continue;
    }
    saida[i] = Math.round(soma[i] / A);
    saida[i + 1] = Math.round(soma[i + 1] / A);
    saida[i + 2] = Math.round(soma[i + 2] / A);
    saida[i + 3] = Math.round(A / quantas);
  }
  return saida;
}

function conferirFormato(formato) {
  if (!Object.prototype.hasOwnProperty.call(FORMATOS, formato)) throw new Error(`formato desconhecido: "${formato}" — use ${Object.keys(FORMATOS).join(', ')}`);
  return formato;
}

function mensagemDe(erro) {
  if (erro && typeof erro.message === 'string' && erro.message.trim()) return erro.message;
  if (typeof erro === 'string' && erro.trim()) return erro;
  if (erro && typeof erro === 'object' && erro.type) return `o Chromium parou com "${erro.type}" (sem mais detalhe)`;
  return 'falhou sem dizer o motivo (erro sem mensagem)';
}

function destinoLivre(saida, { sobrescrever = false, existe = fs.existsSync } = {}) {
  const alvo = path.resolve(saida);
  if (sobrescrever || !existe(alvo)) return alvo;
  const ext = path.extname(alvo);
  const base = alvo.slice(0, alvo.length - ext.length);
  for (let n = 2; n < 1000; n++) {
    const outro = `${base} (${n})${ext}`;
    if (!existe(outro)) return outro;
  }
  throw new Error(`já existem 999 cópias de ${path.basename(alvo)} — use --sobrescrever ou outro --saida`);
}

function nomeSugerido(nomeLogo, loop, formato) {
  const base = String(nomeLogo || 'logo').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '').trim() || 'logo';
  return `${base}-${loop}.${FORMATOS[conferirFormato(formato)].ext}`;
}

function rodarFfmpeg(binario, args, { prazo = 5 * 60 * 1000 } = {}) {
  return new Promise((resolve, reject) => {
    execFile(binario, args, { timeout: prazo, maxBuffer: 8 * 1024 * 1024 }, (erro, _saida, stderr) => {
      if (erro) {
        const motivo = String(stderr || '').trim().split('\n').slice(-3).join(' · ') || erro.message;
        reject(new Error(`o ffmpeg não gerou o vídeo: ${motivo}`));
        return;
      }
      resolve();
    });
  });
}

async function exportar({ svg, loop, formato, saida, rasterizar, opcoes = {}, ffmpegOpcoes = {}, pastaTemp = os.tmpdir(), executar = rodarFfmpeg }) {
  loops.conferirLoop(loop);
  conferirFormato(formato);
  if (!saida) throw new Error('faltou onde salvar o vídeo (--saida)');
  if (typeof rasterizar !== 'function') throw new Error('faltou quem desenha os quadros');
  const binario = ffmpeg.exigir(ffmpegOpcoes); // antes de tudo: sem ffmpeg, nada é criado
  const doFormato = FORMATOS[formato].padrao || {};
  const largura = opcoes.largura || doFormato.largura || loops.PADRAO.largura;
  const altura = opcoes.altura || doFormato.altura || loops.PADRAO.altura;
  const fps = opcoes.fps || doFormato.fps || loops.PADRAO.fps;
  const duracao = opcoes.duracao || loops.PADRAO.duracao;
  const preparada = loops.preparar(svg);
  const fundo = formato === 'mp4' ? opcoes.fundo || preparada.fundo : null;
  const lista = loops.quadros(loop, { svg: preparada, largura, altura, fps, duracao, fundo });
  const borrao = {};
  lista.forEach((_q, i) => {
    const ts = loops.amostras(loop, i, lista.length, { svg: preparada, largura, altura, semBorrao: opcoes.semBorrao });
    if (ts.length > 1) borrao[i] = ts;
  });

  const pasta = fs.mkdtempSync(path.join(pastaTemp, PREFIXO_TEMP));
  const destino = path.resolve(saida);
  const parcial = `${destino}.parcial-${process.pid}`;
  try {
    lista.forEach((q, i) => fs.writeFileSync(path.join(pasta, nomeDoQuadro(i, 'svg')), q));
    // Os sub-quadros não vão para o disco um por um (9 cópias de uma logo de 2 MB por quadro
    // encheriam o tmp): vão a logo e os instantes, e quem desenha monta cada sub-quadro na hora.
    if (Object.keys(borrao).length) {
      fs.writeFileSync(path.join(pasta, ARQUIVO_LOGO), svg);
      fs.writeFileSync(path.join(pasta, ARQUIVO_BORRAO), JSON.stringify({ loop, largura, altura, fundo, quadros: borrao }));
    }
    try {
      await rasterizar({ pasta, total: lista.length, largura, altura });
    } catch (erro) {
      throw new Error(mensagemDe(erro));
    }
    for (let i = 0; i < lista.length; i++) {
      const png = path.join(pasta, nomeDoQuadro(i, 'png'));
      if (!fs.existsSync(png) || fs.statSync(png).size === 0) throw new Error(`o desenho dos quadros parou no ${i + 1} de ${lista.length}`);
    }
    const noTemp = path.join(pasta, `saida.${FORMATOS[formato].ext}`);
    await executar(binario, ffmpeg.argumentos(formato, { pasta, fps, saida: noTemp }));
    if (!fs.existsSync(noTemp) || fs.statSync(noTemp).size === 0) throw new Error('o ffmpeg terminou sem gerar o vídeo');
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    fs.copyFileSync(noTemp, parcial);
    fs.renameSync(parcial, destino);
    return { arquivo: destino, quadros: lista.length, bytes: fs.statSync(destino).size, largura, altura, fps, borrados: Object.keys(borrao).length };
  } finally {
    fs.rmSync(parcial, { force: true });
    fs.rmSync(pasta, { recursive: true, force: true });
  }
}

const DESENHAR_NA_JANELA = `async (svg, largura, altura) => {
  try {
    const img = new Image();
    img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
    try {
      await img.decode();
    } catch (e) {
      return { erro: 'o Chromium não conseguiu ler o SVG deste quadro (a logo tem algo que o navegador não desenha)' };
    }
    const c = document.createElement('canvas');
    c.width = largura;
    c.height = altura;
    const g = c.getContext('2d');
    g.clearRect(0, 0, largura, altura);
    g.drawImage(img, 0, 0, largura, altura);
    return { png: c.toDataURL('image/png').split(',')[1] };
  } catch (e) {
    return { erro: 'o desenho do quadro falhou: ' + ((e && e.message) || String(e)) };
  }
}`;

/**
 * O quadro com motion blur: desenha cada amostra no canvas, soma com o alfa pré-multiplicado e
 * devolve a média (as funções acima, levadas como texto). Nunca rejeita: devolve `{ erro }`.
 */
const DESENHAR_MEDIA_NA_JANELA = `async (svgs, largura, altura) => {
  const somarAmostra = ${somarAmostra.toString()};
  const mediaDasAmostras = ${mediaDasAmostras.toString()};
  try {
    const c = document.createElement('canvas');
    c.width = largura;
    c.height = altura;
    const g = c.getContext('2d', { willReadFrequently: true });
    const soma = new Float64Array(largura * altura * 4);
    for (const svg of svgs) {
      const img = new Image();
      img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
      try {
        await img.decode();
      } catch (e) {
        return { erro: 'o Chromium não conseguiu ler o SVG deste quadro (a logo tem algo que o navegador não desenha)' };
      }
      g.clearRect(0, 0, largura, altura);
      g.drawImage(img, 0, 0, largura, altura);
      somarAmostra(soma, g.getImageData(0, 0, largura, altura).data);
    }
    const saida = g.createImageData(largura, altura);
    mediaDasAmostras(soma, svgs.length, saida.data);
    g.putImageData(saida, 0, 0);
    return { png: c.toDataURL('image/png').split(',')[1] };
  } catch (e) {
    return { erro: 'o desenho do quadro falhou: ' + ((e && e.message) || String(e)) };
  }
}`;

const PAGINA_EM_BRANCO = `data:text/html;charset=utf-8,${encodeURIComponent('<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:"><title>quadros</title>')}`;

function pedidoPermitido(url) {
  return url === PAGINA_EM_BRANCO || /^data:image\/(svg\+xml|png|jpeg|gif|webp)[;,]/.test(url);
}

let janelasOcultas = 0;

function lerBorrao(pasta) {
  const arq = path.join(pasta, ARQUIVO_BORRAO);
  if (!fs.existsSync(arq)) return null;
  const b = JSON.parse(fs.readFileSync(arq, 'utf8'));
  loops.conferirLoop(b.loop);
  const svg = loops.preparar(fs.readFileSync(path.join(pasta, ARQUIVO_LOGO), 'utf8'));
  return { loop: b.loop, quadros: b.quadros || {}, opcoes: { svg, largura: b.largura, altura: b.altura, fundo: b.fundo || undefined } };
}

async function rasterizarNoChromium({ pasta, total, largura, altura, criarJanela }) {
  const janela = criarJanela({
    show: false,
    width: 400,
    height: 400,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, offscreen: false, javascript: true, webSecurity: true, partition: `design-quadros-${process.pid}-${++janelasOcultas}` },
  });
  try {
    const wc = janela.webContents;
    wc.setWindowOpenHandler(() => ({ action: 'deny' }));
    wc.on('will-navigate', (e) => e.preventDefault());
    wc.session.webRequest.onBeforeRequest((detalhe, responder) => responder({ cancel: !pedidoPermitido(detalhe.url) }));
    await janela.loadURL(PAGINA_EM_BRANCO);
    const borrao = lerBorrao(pasta);
    for (let i = 0; i < total; i++) {
      const svg = fs.readFileSync(path.join(pasta, nomeDoQuadro(i, 'svg')), 'utf8');
      const ts = borrao && borrao.quadros[i];
      let r;
      try {
        r = ts
          ? await wc.executeJavaScript(`(${DESENHAR_MEDIA_NA_JANELA})(${JSON.stringify(ts.map((t) => loops.quadro(borrao.loop, t, borrao.opcoes)))}, ${Number(largura)}, ${Number(altura)})`)
          : await wc.executeJavaScript(`(${DESENHAR_NA_JANELA})(${JSON.stringify(svg)}, ${Number(largura)}, ${Number(altura)})`);
      } catch (erro) {
        throw new Error(`o quadro ${i + 1} não saiu: ${mensagemDe(erro)}`);
      }
      if (!r || r.erro || !r.png) throw new Error(`o quadro ${i + 1} não saiu: ${(r && r.erro) || 'veio vazio'}`);
      fs.writeFileSync(path.join(pasta, nomeDoQuadro(i, 'png')), Buffer.from(r.png, 'base64'));
    }
  } finally {
    try {
      if (!janela.isDestroyed || !janela.isDestroyed()) janela.destroy();
    } catch {
      /* janela que já caiu não impede a resposta */
    }
  }
}

function electronDaCli({ versoes = process.versions, execPath = process.execPath, raiz, resolver = () => require('electron') } = {}) {
  if (versoes.electron) return { binario: execPath, args: [], cwd: path.dirname(execPath) };
  let binario = null;
  try {
    binario = resolver();
  } catch {
    binario = null;
  }
  if (typeof binario !== 'string' || !fs.existsSync(binario)) throw new Error('desenhar os quadros precisa do Electron do app — rode npm install');
  return { binario, args: ['.'], cwd: raiz };
}

module.exports = { FORMATOS, PREFIXO_TEMP, ARQUIVO_BORRAO, ARQUIVO_LOGO, somarAmostra, mediaDasAmostras, lerBorrao, DESENHAR_MEDIA_NA_JANELA, nomeDoQuadro, nomeSugerido, destinoLivre, mensagemDe, exportar, rasterizarNoChromium, pedidoPermitido, PAGINA_EM_BRANCO, electronDaCli, rodarFfmpeg, DESENHAR_NA_JANELA };
