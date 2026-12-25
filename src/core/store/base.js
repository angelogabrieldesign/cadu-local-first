'use strict';

/**
 * Onde os dados do negócio moram.
 *
 * A base é um JSON único, gravado **fora do repositório**, na pasta de aplicação do
 * sistema. Nunca dentro do projeto, nunca em pasta sincronizada: histórico de git não se
 * apaga, e um arquivo commitado por engano continua recuperável por `git reflog` mesmo
 * depois de removido.
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const VERSAO_BASE = 1;
const NOME_APP = 'design-local-first';

/** Diretório de dados do sistema operacional. */
function diretorioDados() {
  if (process.env.DESIGN_DIR_DADOS) return process.env.DESIGN_DIR_DADOS; // testes
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', NOME_APP);
  }
  if (process.platform === 'win32') {
    const appdata = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    return path.join(appdata, NOME_APP);
  }
  return path.join(os.homedir(), '.local', 'share', NOME_APP);
}

function caminhoBase() {
  return path.join(diretorioDados(), 'base.json');
}

/**
 * Base vazia — quando ainda não existe arquivo.
 *
 * As duas listas são as duas coisas que a proposta precisa: a tabela de serviços
 * (`servicos`) e as propostas emitidas (`propostas`). Cada módulo ainda cria a sua lista
 * sob demanda com `garantir()`, então uma base antiga sem alguma chave continua abrindo.
 */
function baseVazia() {
  return {
    versao: VERSAO_BASE,
    atualizadoEm: null,
    servicos: [],
    propostas: [],
  };
}

function carregar() {
  const p = caminhoBase();
  if (!fs.existsSync(p)) return baseVazia();
  let bruto;
  try {
    bruto = fs.readFileSync(p, 'utf8');
  } catch (erro) {
    throw new Error(`não consegui ler a base em ${p}: ${erro.message}`);
  }
  try {
    const base = JSON.parse(bruto);
    if (typeof base !== 'object' || base === null) {
      throw new Error('o arquivo não é um objeto JSON');
    }
    return base;
  } catch (erro) {
    throw new Error(
      `base corrompida em ${p}: ${erro.message}\n` +
        `  Backups automáticos ficam em ${diretorioBackups()}. O arquivo NÃO foi alterado.`,
    );
  }
}

/** Quantas gerações anteriores da base ficam guardadas. */
const BACKUPS = 10;

/**
 * Intervalo mínimo entre backups.
 *
 * A UI salva a cada campo que perde o foco. Sem espaçamento, as gerações se consumiam
 * em 21 segundos — e um estrago percebido meia hora depois não tinha mais de onde
 * voltar. Dez gerações a dez minutos cobrem pelo menos uma hora e meia de trabalho.
 */
const INTERVALO_BACKUP_MS = 10 * 60 * 1000;

function diretorioBackups() {
  return path.join(diretorioDados(), 'backups');
}

/**
 * Guarda a base atual antes de sobrescrevê-la.
 *
 * Falhar aqui nunca impede a gravação — não ter backup é ruim, não gravar é pior.
 */
function guardarBackup({ forcar = false } = {}) {
  const atual = caminhoBase();

  try {
    const dir = diretorioBackups();
    fs.mkdirSync(dir, { recursive: true });

    const listar = () =>
      fs
        .readdirSync(dir)
        .filter((f) => f.startsWith('base-') && f.endsWith('.json'))
        .sort();

    // A poda vem ANTES do intervalo: se ela ficasse depois, um excesso herdado de uma
    // versão anterior nunca seria removido enquanto os backups estivessem espaçados.
    const podar = () => {
      const todos = listar();
      for (const f of todos.slice(0, Math.max(0, todos.length - BACKUPS))) {
        fs.rmSync(path.join(dir, f), { force: true });
      }
    };
    podar();

    const ultimo = listar().at(-1);
    if (ultimo && !forcar) {
      const idade = Date.now() - fs.statSync(path.join(dir, ultimo)).mtimeMs;
      if (idade < INTERVALO_BACKUP_MS) return null;
    }

    // Só há o que guardar se já existe uma base. A poda acima roda de qualquer jeito:
    // um excesso herdado precisa sair mesmo na primeira gravação.
    if (!fs.existsSync(atual)) return null;

    const carimbo = new Date().toISOString().replace(/[:.]/g, '-');
    const alvo = path.join(dir, `base-${carimbo}.json`);
    fs.copyFileSync(atual, alvo);
    podar();
    return alvo;
  } catch {
    return null;
  }
}

/**
 * Se já existe, não sobrescreve: a primeira cópia é a de antes. Ao contrário de `guardarBackup`,
 * aqui a falha LANÇA — quem pede esta cópia não deve seguir sem ela.
 */
function guardarCopiaFixa(nome) {
  if (!/^[a-z0-9][a-z0-9.-]*\.json$/.test(nome) || nome.startsWith('base-')) throw new Error(`nome de cópia fixa inválido: ${nome}`);
  const alvo = path.join(diretorioBackups(), nome);
  if (fs.existsSync(alvo)) return alvo;
  fs.mkdirSync(diretorioBackups(), { recursive: true });
  const tmp = `${alvo}.tmp.${process.pid}`;
  fs.copyFileSync(caminhoBase(), tmp);
  fs.renameSync(tmp, alvo);
  return alvo;
}

/** Os backups disponíveis, do mais recente para o mais antigo. */
function backups() {
  const dir = diretorioBackups();
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.startsWith('base-') && f.endsWith('.json'))
    .sort()
    .reverse()
    .map((f) => {
      const caminho = path.join(dir, f);
      const st = fs.statSync(caminho);
      return { arquivo: f, caminho, bytes: st.size, em: st.mtime.toISOString() };
    });
}

/**
 * Grava a base de forma atômica.
 *
 * Escreve num temporário e renomeia por cima. `rename` no mesmo sistema de arquivos
 * é atômico: ou o arquivo antigo está inteiro, ou o novo está inteiro — nunca metade
 * dos dois. O temporário PRECISA ficar no mesmo diretório do destino, senão o rename
 * vira cópia e perde a atomicidade.
 */
function salvar(base) {
  const dir = diretorioDados();
  fs.mkdirSync(dir, { recursive: true });

  const destino = caminhoBase();
  const temporario = path.join(dir, `.base.${process.pid}.tmp`);

  guardarBackup();

  const carimbadaEm = base.atualizadoEm;
  const versaoAnterior = base.versao;
  base.atualizadoEm = new Date().toISOString();
  base.versao = base.versao || VERSAO_BASE;

  let fd = null;
  try {
    fd = fs.openSync(temporario, 'w');
    fs.writeFileSync(fd, JSON.stringify(base, null, 1), 'utf8');
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = null;
    fs.renameSync(temporario, destino);
  } catch (erro) {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        /* ignora */
      }
    }
    try {
      fs.rmSync(temporario, { force: true });
    } catch {
      /* ignora */
    }
    // a gravação não aconteceu: o objeto em memória não pode dizer que aconteceu
    base.atualizadoEm = carimbadaEm;
    base.versao = versaoAnterior;
    throw new Error(`falha ao gravar a base: ${erro.message}`);
  }
  return destino;
}

module.exports = {
  carregar,
  salvar,
  guardarBackup,
  guardarCopiaFixa,
  backups,
  diretorioBackups,
  baseVazia,
  caminhoBase,
  diretorioDados,
  VERSAO_BASE,
};
