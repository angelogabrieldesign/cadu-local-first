#!/usr/bin/env node
'use strict';

/**
 * `electron-builder` e `electron-packager` fariam isto, e trariam algumas centenas de
 * pacotes para um trabalho que é copiar uma pasta e editar um arquivo de texto. A regra do
 * projeto é zero dependência fora do Electron, e ela vale mais aqui do que em qualquer
 * outro lugar: empacotador é exatamente o tipo de ferramenta que quebra sozinha na versão
 * seguinte do macOS.
 *
 *  1. copia o `Electron.app` que já veio em `node_modules` e renomeia
 *  2. põe o código dentro de `Contents/Resources/app`
 *  3. reescreve o `Info.plist` com o nome, a versão e o ícone
 *  4. renomeia o binário para o app não aparecer como "Electron" no Monitor de Atividade
 *  5. assina localmente (ad-hoc), para o macOS abrir sem reclamar
 */

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');

const RAIZ = path.join(__dirname, '..');
const pacote = require(path.join(RAIZ, 'package.json'));

// O nome aparece no Launchpad. O binário e o ID são internos e não mudam com ele: é por eles que o
// macOS e este empacotador reconhecem o mesmo aplicativo.
const NOME = 'Cadu';
// até 31/12/2026 o aplicativo instalado tinha este nome: sai no fim, para não ficar duplicado
const NOME_ANTIGO = 'App de Design';
const BINARIO = 'design-local-first';
const ID = 'app.design-local-first';

/**
 * O que vai para dentro do aplicativo. Tudo o mais é ferramenta de quem desenvolve.
 */
const LEVAR = ['src', 'site', 'assets', 'package.json', 'marca.local.json'];

if (process.platform !== 'darwin') {
  console.error('  este empacotador é do macOS. No Windows e no Linux o caminho é outro.');
  process.exit(2);
}

const origem = path.join(RAIZ, 'node_modules', 'electron', 'dist', 'Electron.app');
// o Electron 44 só baixa o programa no primeiro uso: num clone novo ele ainda não está aqui
const instalador = path.join(RAIZ, 'node_modules', 'electron', 'install.js');
if (!fs.existsSync(origem) && fs.existsSync(instalador)) {
  console.log('  baixando o Electron…');
  execFileSync(process.execPath, [instalador], { stdio: 'inherit' });
}
if (!fs.existsSync(origem)) {
  console.error('  não achei o Electron em node_modules. Rode `npm install` antes.');
  process.exit(3);
}

/**
 * O pacote se monta FORA do repositório, e isso não é capricho.
 */
const oficina = fs.mkdtempSync(path.join(os.tmpdir(), 'design-pacote-'));
const alvo = path.join(oficina, `${NOME}.app`);

const destinoFinal = path.join(os.homedir(), 'Applications', `${NOME}.app`);
const destinoAntigo = path.join(os.homedir(), 'Applications', `${NOME_ANTIGO}.app`);

// outro aplicativo com o mesmo nome nunca é apagado: confere a identidade antes de fechar ou copiar
const idDoApp = (app) => { try { return execFileSync('defaults', ['read', path.join(app, 'Contents', 'Info'), 'CFBundleIdentifier'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; } };
if (fs.existsSync(destinoFinal) && idDoApp(destinoFinal) !== ID) {
  console.error(`  ✗ já existe outro aplicativo em ${destinoFinal}, que não é este. Não mexi nele: renomeie-o ou mova-o e rode de novo.`);
  process.exit(4);
}

/**
 * O app aberto continua com o código ANTIGO em memória.
 *
 * A checagem tem que ser AQUI, antes de qualquer coisa: a instalação apaga o .app para copiar
 * o novo, e isso já derruba o processo — perguntar depois sempre responderia "não estava
 * aberto". Reabrir no fim é seguro porque cada ação do app grava na base na hora; não existe
 * trabalho não salvo esperando numa janela.
 */
const estavaAberto = (() => {
  try {
    // Pelo nome do BINÁRIO, não pelo caminho: o "Â" da pasta vai para o argv em NFD (macOS
    // decompõe acento em nome de arquivo) e nunca casa com o NFC daqui.
    return execFileSync('pgrep', ['-f', 'MacOS/design-local-first'], { encoding: 'utf8' }).trim().length > 0;
  } catch {
    return false;
  }
})();
if (estavaAberto) {
  // Pelo caminho: o que está aberto pode ser o de nome antigo, e uma cópia guardada tem o mesmo ID.
  for (const app of [destinoFinal, destinoAntigo]) {
    if (!fs.existsSync(app) || idDoApp(app) !== ID) continue;
    try {
      execFileSync('osascript', ['-e', 'on run argv', '-e', 'tell application (item 1 of argv) to quit', '-e', 'end run', app], { stdio: 'ignore' });
    } catch {
      // Já fechou sozinho, ou nunca respondeu ao AppleScript: a cópia continua do mesmo jeito.
    }
  }
}

/**
 * `ditto --noextattr --noacl`, e nem `cp -R` nem `fs.cpSync` servem aqui.
 *
 * `ditto` é a ferramenta que a Apple usa para copiar bundle: preserva o que importa e, com
 * estas duas bandeiras, deixa os atributos para trás.
 */
const copiar = (de, para) => execFileSync('ditto', ['--noextattr', '--noacl', de, para]);

copiar(origem, alvo);

const conteudo = path.join(alvo, 'Contents');
const recursos = path.join(conteudo, 'Resources');

// ── o código ───────────────────────────────────────────────────────────────────────────

const destinoApp = path.join(recursos, 'app');
fs.rmSync(path.join(recursos, 'default_app.asar'), { force: true });
fs.mkdirSync(destinoApp, { recursive: true });
for (const item of LEVAR) {
  const de = path.join(RAIZ, item);
  if (!fs.existsSync(de)) continue;
  copiar(de, path.join(destinoApp, item));
}

/**
 * O `main` do package.json aponta para o Electron rodar.
 */
const dentro = JSON.parse(fs.readFileSync(path.join(destinoApp, 'package.json'), 'utf8'));
dentro.main = 'src/ui/main.js';
delete dentro.devDependencies;
delete dentro.scripts;
dentro.raizProjeto = RAIZ;
fs.writeFileSync(path.join(destinoApp, 'package.json'), `${JSON.stringify(dentro, null, 2)}\n`);

// ── ícone ──────────────────────────────────────────────────────────────────────────────

const icone = path.join(RAIZ, 'assets', 'icone.icns');
if (fs.existsSync(icone)) {
  fs.copyFileSync(icone, path.join(recursos, 'icone.icns'));
  fs.rmSync(path.join(recursos, 'electron.icns'), { force: true });
} else {
  console.log('  (sem assets/icone.icns: o app sai com o ícone do Electron)');
}

// ── Info.plist ─────────────────────────────────────────────────────────────────────────

/**
 * O `defaults` do próprio macOS edita o plist.
 *
 * Reescrever XML na unha funcionaria, e quebraria na primeira chave que o Electron mudar de
 * formato. `defaults` é a ferramenta que o sistema usa para isso, e já está na máquina.
 */
const plist = path.join(conteudo, 'Info.plist');
const definir = (chave, valor) =>
  execFileSync('defaults', ['write', plist, chave, '-string', valor], { stdio: 'ignore' });

definir('CFBundleName', NOME);
definir('CFBundleDisplayName', NOME);
definir('CFBundleExecutable', BINARIO);
definir('CFBundleIdentifier', ID);
definir('CFBundleShortVersionString', pacote.version);
definir('CFBundleVersion', pacote.version);
if (fs.existsSync(icone)) definir('CFBundleIconFile', 'icone');

// `defaults` grava o plist em binário; o bundle aceita, mas o texto é o que se lê num diff.
execFileSync('plutil', ['-convert', 'xml1', plist]);

// ── o binário ──────────────────────────────────────────────────────────────────────────

// Sem isto o app aparece como "Electron" no Monitor de Atividade e no Force Quit.
const macos = path.join(conteudo, 'MacOS');
fs.renameSync(path.join(macos, 'Electron'), path.join(macos, BINARIO));

// ── assinatura ─────────────────────────────────────────────────────────────────────────

/**
 * Assinatura ad-hoc: sem certificado, só para o macOS abrir sem reclamar.
 */
try {
  /**
   * De dentro para fora, e sem `--deep`.
   *
   * A ordem certa é a de baixo: cada helper e cada framework primeiro, o pacote por último.
   */
  const frameworks = path.join(conteudo, 'Frameworks');
  if (fs.existsSync(frameworks)) {
    for (const nome of fs.readdirSync(frameworks)) {
      if (!nome.endsWith('.app') && !nome.endsWith('.framework')) continue;
      const dentroDe = path.join(frameworks, nome);
      try {
        execFileSync('xattr', ['-c', dentroDe], { stdio: 'ignore' });
      } catch {
        // atributo que o sistema recusa apagar não impede a assinatura do helper
      }
      execFileSync('codesign', ['--force', '--sign', '-', dentroDe], { stdio: 'pipe' });
    }
  }

  execFileSync('xattr', ['-cr', alvo], { stdio: 'ignore' });
  execFileSync('codesign', ['--force', '--sign', '-', alvo], { stdio: 'pipe' });
  execFileSync('codesign', ['--verify', '--strict', alvo], { stdio: 'pipe' });
  console.log('  ✓ assinado e verificado');
} catch (erro) {
  const motivo = String(erro.stderr || erro.message)
    .split('\n')
    .filter((l) => l.trim() && !l.includes('replacing existing signature'))
    .pop();
  console.log(`  ⚠ não assinou: ${(motivo || '').trim()}`);
  console.log('    o app abre assim mesmo; se o macOS reclamar, botão direito → Abrir');
  console.log('    na primeira abertura, clique com o botão direito → Abrir');
}

// ── instalar ───────────────────────────────────────────────────────────────────────────

fs.mkdirSync(path.dirname(destinoFinal), { recursive: true });
// Copia ao lado e só então troca: se a cópia parar no meio (disco cheio), o aplicativo que já estava
// instalado continua inteiro, e rodar de novo funciona.
const chegando = path.join(path.dirname(destinoFinal), `.${BINARIO}-instalando.app`);
fs.rmSync(chegando, { recursive: true, force: true });
copiar(alvo, chegando);
fs.rmSync(destinoFinal, { recursive: true, force: true });
fs.renameSync(chegando, destinoFinal);
fs.rmSync(oficina, { recursive: true, force: true });

// O mesmo aplicativo com o nome antigo só sai depois que o novo está no lugar, e só se for este.
if (fs.existsSync(destinoAntigo) && idDoApp(destinoFinal) === ID && idDoApp(destinoAntigo) === ID) {
  fs.rmSync(destinoAntigo, { recursive: true, force: true });
  console.log(`  ✓ saiu o "${NOME_ANTIGO}", o nome antigo (os dados são os mesmos)`);
}

const tamanho = execFileSync('du', ['-sh', destinoFinal], { encoding: 'utf8' }).split('\t')[0];
console.log(`\n  ✓ ${destinoFinal.replace(os.homedir(), '~')} · ${tamanho}`);

if (estavaAberto) {
  try {
    execFileSync('open', ['-a', destinoFinal]);
    console.log('    ✓ reaberto já com as mudanças (ele estava aberto na versão anterior)');
  } catch {
    console.log('    ⚠ não consegui reabrir: abra pelo Launchpad');
  }
}
console.log('    abra pelo Launchpad ou pelo Spotlight — procure "Cadu"\n');
