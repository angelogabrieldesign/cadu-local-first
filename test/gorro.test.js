'use strict';

/**
 * Animar logo não é mais deste app: o menu leva ao site do Gorro. Aqui se confere que o caminho
 * abre o endereço certo, que ele não se comporta como tela, e que nada ficou apontando para o que saiu.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const RAIZ = path.join(__dirname, '..');
const ler = (...p) => fs.readFileSync(path.join(RAIZ, ...p), 'utf8');
const GORRO = 'https://angelogabrieldesigner.com.br/animador-de-logo/';
const APP = ler('src', 'ui', 'render', 'app.js');
const HTML = ler('src', 'ui', 'render', 'index.html');
const arquivos = (dir) => fs.readdirSync(path.join(RAIZ, dir), { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? arquivos(`${dir}/${x.name}`) : [`${dir}/${x.name}`]));

/** Os botões do menu, com o mínimo do DOM que as linhas do app.js usam. */
function menu() {
  const nav = HTML.slice(HTML.indexOf('<nav '), HTML.indexOf('</aside>'));
  return [...nav.matchAll(/<button ([^>]*)>([\s\S]*?)<\/button>/g)].map(([, atributos, miolo]) => {
    const at = Object.fromEntries([...atributos.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
    const b = {
      at, dataset: { tela: at['data-tela'], link: at['data-link'] }, textContent: miolo.replace(/<[^>]+>/g, ''), ativo: false, cliques: [],
      title: at.title || '',
      getAttribute: (n) => at[n] || null,
      setAttribute() {},
      removeAttribute() {},
      addEventListener: (_, f) => b.cliques.push(f),
      click: () => b.cliques.forEach((f) => f()),
      classList: { toggle: (_, v) => { b.ativo = v; } },
    };
    return b;
  });
}
const documento = (botoes) => ({
  querySelectorAll: (s) => botoes.filter((b) => (/\[data-tela\]/.test(s) ? b.dataset.tela : /\[data-link\]/.test(s) && b.dataset.link)),
  getElementById: () => null,
});

test('o item do menu diz para onde vai e abre exatamente o site do Gorro, sem virar tela', () => {
  const botoes = menu();
  const gorro = botoes.filter((b) => b.dataset.link);
  assert.equal(gorro.length, 1);
  assert.equal(gorro[0].textContent.trim(), 'Animar no Gorro');
  assert.equal(gorro[0].at.title, 'Animar logo no Gorro (abre no navegador)');
  // começa pelo texto que se lê: é por ele que o comando de voz acha o item
  assert.equal(gorro[0].at['aria-label'], 'Animar no Gorro: animar logo, abre no navegador');
  assert.equal(gorro[0].dataset.tela, undefined);

  const abertos = [];
  const telas = [];
  const linhas = APP.split('\n').filter((l) => /^for \(const b of document\.querySelectorAll\('(\.lateral button\[data-tela\]|\[data-link\])'\)\) b\.addEventListener/.test(l));
  assert.equal(linhas.length, 2);
  new Function('document', 'chamar', 'irPara', linhas.join('\n'))(documento(botoes), (canal, d) => abertos.push([canal, d.url]), (t) => telas.push(t));
  gorro[0].click();
  assert.deepEqual([abertos, telas], [[['abrirLink', GORRO]], []], 'só abre o navegador');
  botoes.find((b) => b.dataset.tela === 'projetos').click();
  assert.deepEqual(telas, ['projetos']);
  assert.equal(abertos.length, 1);
});

test('trocar de tela nunca marca o Gorro como ativo', () => {
  const botoes = menu();
  const fonte = APP.slice(APP.indexOf('const OPERACAO ='), APP.indexOf('/** Os números do menu'));
  const marcar = new Function('document', `${fonte}; return marcarNoMenu;`)(documento(botoes));
  for (const [nome, item] of [['inicio', 'inicio'], ['projetos', 'projetos'], ['configuracoes', 'configuracoes'], ['mensais', 'operacao'], ['servicos', 'operacao']]) {
    marcar(nome);
    assert.deepEqual(botoes.filter((b) => b.ativo).map((b) => b.dataset.tela), [item]);
  }
});

test('a busca ⌘K acha o Gorro e abre pelo mesmo botão', async () => {
  const botoes = menu();
  let cliques = 0;
  botoes.find((b) => b.dataset.link).addEventListener('click', () => { cliques++; });
  const fonte = APP.slice(APP.indexOf('const nomeDoBotao ='), APP.indexOf('let buscaAberta'));
  const lista = await new Function('document', 'chamar', 'irPara', 'abrirProjeto', 'abrirCliente', 'abrirProposta', 'OPERACAO', `${fonte}; return comandosAgora();`)(documento(botoes), async (canal) => (canal === 'propostas' ? [{ numero: '2026-001', cliente: { nome: 'Helena', empresa: 'Café Exemplo' } }] : { lista: [] }), () => {}, () => {}, () => {}, () => {}, [['operacao', 'Resumo'], ['mensais', 'Mensais']]);
  assert.ok(lista.some((x) => x.grupo === 'Proposta' && x.nome === '2026-001, Helena · Café Exemplo'));
  assert.ok(lista.some((x) => x.grupo === 'Ir para' && x.nome === 'Mensais'));
  const achados = lista.filter((x) => /Gorro/.test(x.nome));
  assert.deepEqual(achados.map((x) => [x.grupo, x.nome]), [['Ir para', 'Animar logo no Gorro (abre no navegador)']]);
  achados[0].fazer();
  assert.equal(cliques, 1);
  assert.equal(lista.filter((x) => x.grupo === 'Ir para').length, botoes.filter((b) => b.dataset.tela || b.dataset.link).length + 1);
});

test('o endereço está num lugar só do código, e no README', () => {
  const com = [...arquivos('src'), ...arquivos('worker'), ...arquivos('scripts')].filter((f) => /\.(m?js|html|css)$/.test(f) && ler(f).includes('animador-de-logo'));
  assert.deepEqual(com, ['src/ui/render/index.html']);
  assert.ok(ler('README.md').includes(`(${GORRO})`));
});

test('nada cita o animador que saiu: código, ajuda, documentos e pacotes', () => {
  const NOMES = /ffmpeg|telaLogo|logoImportar|logoQuadros|logoExportar|'logos'(?!\])|videoLogo|video-logo|core\/(logo|loops|curvas|png-simples|pecas)\b|DESIGN_LOGO|DESIGN_QUADROS|logo (importar|exportar|lista|loops)|palco-logo|galeria-logo/i;
  const codigo = [...arquivos('src'), ...arquivos('worker'), ...arquivos('scripts')].filter((f) => /\.(m?js|html|css)$/.test(f));
  const achados = [...codigo, 'README.md', 'GUIA-DA-IA.md', 'AGENTS.md', 'CLAUDE.md', 'LICENSE', 'package.json', '.gitignore'].flatMap((f) => ler(f).split('\n').map((l, i) => [`${f}:${i + 1}`, l]).filter(([, l]) => NOMES.test(l)));
  assert.deepEqual(achados, []);
  const dados = fs.mkdtempSync(path.join(os.tmpdir(), 'design-gorro-'));
  try {
    const cli = (...a) => execFileSync(process.execPath, [path.join(RAIZ, 'src', 'cli', 'index.js'), ...a], { encoding: 'utf8', env: { ...process.env, DESIGN_DIR_DADOS: dados } });
    const ajuda = cli('ajuda');
    assert.equal(cli('logo', 'lista'), ajuda, 'o comando antigo só mostra a ajuda');
    assert.doesNotMatch(ajuda, /^ {2}logo /m);
  } finally {
    fs.rmSync(dados, { recursive: true, force: true });
  }
});
