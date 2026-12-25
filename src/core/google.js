'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { execFile } = require('node:child_process');

/**
 * Duas coisas, e só:
 */

const AUTORIZAR = 'https://accounts.google.com/o/oauth2/v2/auth';
const TROCAR = 'https://oauth2.googleapis.com/token';
const ESCOPOS = ['https://www.googleapis.com/auth/drive.readonly', 'https://www.googleapis.com/auth/drive.file'];
const ESCOPO = ESCOPOS.join(' ');
const API = 'https://www.googleapis.com/drive/v3';

const arquivo = (diretorioDados) => path.join(diretorioDados, 'google.json');

function ler(diretorioDados) {
  const f = arquivo(diretorioDados);
  if (!fs.existsSync(f)) return null;
  try {
    return JSON.parse(fs.readFileSync(f, 'utf8'));
  } catch {
    return null;
  }
}

function gravar(diretorioDados, dados) {
  fs.writeFileSync(arquivo(diretorioDados), `${JSON.stringify(dados, null, 2)}\n`, { mode: 0o600 });
  return dados;
}

const base64url = (b) => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/**
 * `abrirNavegador` e `esperar` são injetáveis para o teste não precisar de navegador nem de
 * internet — o que se testa aqui é a montagem do endereço e o que fica gravado.
 */
async function conectar({ diretorioDados, clientId, clientSecret, abrirNavegador = padraoAbrir, aoReceberCodigo = esperarCodigo }) {
  if (!clientId || !clientSecret) throw new Error('faltou o ID e o segredo do cliente OAuth (crie um "Aplicativo para computador" no Google Cloud)');

  // PKCE: o código só serve para quem começou a conversa.
  const verificador = base64url(crypto.randomBytes(48));
  const desafio = base64url(crypto.createHash('sha256').update(verificador).digest());

  const { porta, aguardar, fechar } = await aoReceberCodigo();
  const redirecionar = `http://127.0.0.1:${porta}/retorno`;
  const endereco = `${AUTORIZAR}?${new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirecionar,
    response_type: 'code',
    scope: ESCOPO,
    code_challenge: desafio,
    code_challenge_method: 'S256',
    access_type: 'offline',
    prompt: 'consent',
  })}`;

  try {
    await abrirNavegador(endereco);
    const codigo = await aguardar();
    const resposta = await fetch(TROCAR, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code: codigo, client_id: clientId, client_secret: clientSecret, redirect_uri: redirecionar, grant_type: 'authorization_code', code_verifier: verificador }),
    });
    const dados = await resposta.json();
    if (!resposta.ok) throw new Error(`o Google recusou a autorização: ${dados.error_description || dados.error || resposta.status}`);
    return gravar(diretorioDados, {
      clientId,
      clientSecret,
      refreshToken: dados.refresh_token,
      accessToken: dados.access_token,
      expiraEm: Date.now() + (dados.expires_in || 3600) * 1000,
      escopo: dados.scope || '',
      conectadoEm: new Date().toISOString(),
    });
  } finally {
    fechar();
  }
}

/** O servidor que recebe o retorno do Google, vivo só durante a autorização. */
function esperarCodigo() {
  return new Promise((resolve) => {
    let entregar;
    const promessa = new Promise((r, rejeitar) => {
      entregar = { r, rejeitar };
    });
    const servidor = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      if (url.pathname !== '/retorno') {
        res.writeHead(404);
        res.end();
        return;
      }
      const codigo = url.searchParams.get('code');
      const erro = url.searchParams.get('error');
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(
        `<meta charset="utf-8"><body style="font:16px/1.6 system-ui;padding:60px;text-align:center">
         <h2>${codigo ? 'Pronto! Pode fechar esta aba.' : 'Autorização cancelada.'}</h2>
         <p>${codigo ? 'O app já está conectado à sua conta.' : 'Volte ao app e tente de novo.'}</p></body>`,
      );
      if (codigo) entregar.r(codigo);
      else entregar.rejeitar(new Error(`o Google devolveu: ${erro || 'sem código'}`));
    });
    servidor.listen(0, '127.0.0.1', () => {
      resolve({
        porta: servidor.address().port,
        aguardar: () => promessa,
        fechar: () => servidor.close(),
      });
    });
  });
}

function padraoAbrir(endereco) {
  // o endereço vai para a tela sempre: sem navegador que abra sozinho, a pessoa copia
  console.log(`\n  ${endereco}\n`);
  // rundll32 abre o navegador padrão sem passar pelo cmd, que cortaria o endereço no primeiro "&"
  const [cmd, args] = process.platform === 'darwin' ? ['open', [endereco]] : process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', endereco]] : ['xdg-open', [endereco]];
  return new Promise((r) => execFile(cmd, args, () => r()));
}

/** O token válido do momento. Renova sozinho quando venceu — é o que evita reautorizar toda hora. */
async function token(diretorioDados, { agora = Date.now() } = {}) {
  const dados = ler(diretorioDados);
  if (!dados || !dados.refreshToken) throw new Error('a conta do Google ainda não está conectada — rode: google conectar');
  if (dados.accessToken && dados.expiraEm - 60000 > agora) return dados.accessToken;

  const resposta = await fetch(TROCAR, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: dados.clientId, client_secret: dados.clientSecret, refresh_token: dados.refreshToken, grant_type: 'refresh_token' }),
  });
  const novo = await resposta.json();
  if (!resposta.ok) {
    // Acontece quando a tela de consentimento está em "Teste": o Google expira o refresh em
    // 7 dias. A mensagem diz o que fazer, em vez de deixar o erro cru do Google aparecer.
    throw new Error(`o acesso ao Google expirou (${novo.error || resposta.status}) — rode: google conectar`);
  }
  gravar(diretorioDados, { ...dados, accessToken: novo.access_token, expiraEm: agora + (novo.expires_in || 3600) * 1000, escopo: novo.scope || dados.escopo || '' });
  return novo.access_token;
}

async function pedir(diretorioDados, caminho, { buscar = fetch } = {}) {
  const chave = await token(diretorioDados);
  const r = await buscar(`${API}${caminho}`, { headers: { authorization: `Bearer ${chave}` } });
  if (!r.ok) throw new Error(`o Drive respondeu ${r.status}`);
  return r;
}

async function transcricoes(diretorioDados, { desde = null, limite = 20, buscar } = {}) {
  const nomes = ["name contains 'Transcript'", "name contains 'Transcrição'", "name contains 'Anotações do Gemini'", "name contains 'Notas da reunião'"];
  const filtros = ["mimeType = 'application/vnd.google-apps.document'", `(${nomes.join(' or ')})`, 'trashed = false'];
  if (desde) filtros.push(`createdTime > '${desde}T00:00:00'`);
  const params = new URLSearchParams({
    q: filtros.join(' and '),
    orderBy: 'createdTime desc',
    pageSize: String(limite),
    fields: 'files(id,name,createdTime,webViewLink)',
  });
  const r = await pedir(diretorioDados, `/files?${params}`, { buscar });
  return (await r.json()).files || [];
}
/** O texto da transcrição. Documento do Google exporta como texto puro, que é o que interessa. */
async function textoDaTranscricao(diretorioDados, fileId, { buscar } = {}) {
  const r = await pedir(diretorioDados, `/files/${encodeURIComponent(fileId)}/export?mimeType=text/plain`, { buscar });
  return r.text();
}

/** Como está a conexão, para a tela e a CLI dizerem a verdade sem tentar usar. */
/**
 * A conexão atual dá para escrever no Drive?
 */
function podeEscrever(diretorioDados) {
  const dados = ler(diretorioDados);
  return Boolean(dados && String(dados.escopo || '').includes('drive.file'));
}

function exigirEscrita(diretorioDados) {
  if (!ler(diretorioDados)) throw new Error('a conta do Google ainda não está conectada — rode: google conectar');
  if (!podeEscrever(diretorioDados)) {
    throw new Error('a conexão atual é só de leitura. Rode "google conectar" de novo para autorizar a criação das pastas do projeto (o app só enxerga o que ele mesmo cria)');
  }
}

function estado(diretorioDados) {
  const dados = ler(diretorioDados);
  if (!dados || !dados.refreshToken) return { conectado: false };
  return { conectado: true, conectadoEm: dados.conectadoEm, expiraEm: dados.expiraEm };
}

function desconectar(diretorioDados) {
  const f = arquivo(diretorioDados);
  if (fs.existsSync(f)) fs.rmSync(f);
  return true;
}

module.exports = { ESCOPO, ESCOPOS, API, arquivo, conectar, token, transcricoes, textoDaTranscricao, estado, desconectar, esperarCodigo, podeEscrever, exigirEscrita, ler };
