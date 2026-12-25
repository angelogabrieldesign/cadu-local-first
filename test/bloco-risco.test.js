'use strict';

/**
 * A página de aprovação usa a descrição da tarefa quando a versão não tem "o que mudou" — e o
 * bloco traz riscos, cores proibidas, o "por quê" e os prompts. Aqui a Paleta e a Logo principal
 * recebem o bloco como uma versão anterior o gravava (`apoio/escolha-antiga.js`), vão para aprovação sem "o que mudou" e a página
 * do cliente é conferida.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

process.env.DESIGN_HOJE = '2026-10-01';

const store = require('../src/core/store/base');
const clientes = require('../src/core/clientes');
const projetos = require('../src/core/projetos');
const briefing = require('../src/core/briefing');
const antiga = require('./apoio/escolha-antiga');
const aprovacao = require('../src/core/aprovacao');
const perguntas = require('../src/core/perguntas');
const paginaAprovacao = require('../src/core/pagina-aprovacao');
const bloco = require('../src/core/bloco-risco');
const { semBloco, paraCliente } = bloco;
const { MARCA } = require('../src/core/marca');

/** `risco: null` tira a marca que a versão anterior punha na tarefa: é a base mais antiga ainda, sem ela. */
function editar(base, projetoId, demandaId, { risco, ...campos }) {
  const d = projetos.editarDemanda(base, projetoId, demandaId, campos);
  if (risco === null) delete d.risco;
  return d;
}

const CASA_IAIA = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'analise-antiga.json'), 'utf8'));

test('semBloco: par completo sai; o texto dele fica; início sem fim corta até o final; fim solto sai', () => {
  const bloco = '— risco · caminho B · 01/10 —\nA espiral\n\nNegative prompt\npurple\n— fim do risco —';
  assert.equal(semBloco(bloco), '');
  assert.equal(semBloco(`minha nota\n\n${bloco}\n\noutra nota`), 'minha nota\n\noutra nota');
  assert.equal(semBloco('antes\n— risco · caminho A · 01/10 —\nprompt secreto\nresto'), 'antes');
  assert.equal(semBloco('antes\n— fim do risco —\ndepois'), 'depois', 're-QA N-1 (b): fim sem início corta do começo do texto até ele');
  assert.equal(semBloco(null), '');
  assert.equal(semBloco('sem bloco nenhum'), 'sem bloco nenhum');
});

test('H-1: Paleta e Logo principal com o bloco não levam nada do risco à página de aprovação', () => {
  const base = store.baseVazia();
  const c = clientes.criar(base, { nome: 'Iara Santos', empresa: 'Casa Iaiá', em: '2026-09-01' });
  const pj = projetos.criar(base, { clienteId: c.id, nome: 'Identidade — Casa Iaiá', tipo: 'identidade', em: '2026-09-30T09:00' });
  const b = briefing.doProjeto(base, pj, { roteiro: 'identidade-visual' });
  briefing.registrarRespostas(base, b.id, { marca: 'Casa Iaiá', cores_nao: 'roxo' }, { em: '2026-09-30T08:00' });
  const paleta = pj.demandas.find((d) => d.titulo === 'Paleta de cores');
  const logo = pj.demandas.find((d) => d.titulo === 'Logo principal');
  editar(base, pj.id, logo.id, { descricao: 'Logo para a fachada nova' });
  antiga.escolher(pj, b, 'B', CASA_IAIA);
  assert.match(paleta.descricao, /— risco · caminho B/);
  assert.match(logo.descricao, /negative prompt/i);

  for (const d of [paleta, logo]) aprovacao.novaVersao(base, pj.id, d.id, { imagem: `aprovacao/${d.id}.png`, em: '2026-10-01T11:00' });
  const envio = aprovacao.preparar(base, pj.id, { demandaIds: [paleta.id, logo.id], em: '2026-10-01T11:00' });
  const p = aprovacao.payload(base, envio, { marca: MARCA });
  const html = paginaAprovacao.html(p, { marca: MARCA, envioUrl: '/a/x/resposta', id: 'x' });
  const doRisco = /— risco|fim do risco|Negative prompt|Cores proibidas|Não pode entrar|Prompt genérico|Ideogram|purple|D2553F|bolo de rolo/i;
  assert.doesNotMatch(JSON.stringify(p), doRisco, 'o payload não leva o bloco');
  assert.doesNotMatch(html, doRisco, 'nem a página');
  assert.deepEqual(p.pecas.map((x) => [x.titulo, x.descricao]), [['Logo principal', 'Logo para a fachada nova'], ['Paleta de cores', '']]);
  assert.match(html, /Logo para a fachada nova/, 'o texto dele continua indo');
  assert.equal((html.match(/class="descricao"/g) || []).length, 1, 'a Paleta, só com o bloco, fica sem descrição na página');

  // a página também se protege sozinha (payload antigo, já com o bloco)
  const velho = { ...p, pecas: p.pecas.map((x) => ({ ...x, descricao: paleta.descricao })) };
  assert.doesNotMatch(paginaAprovacao.html(velho, { marca: MARCA, envioUrl: '/a/x/resposta', id: 'x' }), doRisco);

  const ctx = perguntas.doProjeto(base, pj.id);
  assert.doesNotMatch(typeof ctx === 'string' ? ctx : JSON.stringify(ctx), /— risco · caminho/);
});

function comPaletaELogo() {
  const base = store.baseVazia();
  const c = clientes.criar(base, { nome: 'Iara Santos', empresa: 'Casa Iaiá', em: '2026-09-01' });
  const pj = projetos.criar(base, { clienteId: c.id, nome: 'Identidade — Casa Iaiá', tipo: 'identidade', em: '2026-09-30T09:00' });
  const b = briefing.doProjeto(base, pj, { roteiro: 'identidade-visual' });
  briefing.registrarRespostas(base, b.id, { marca: 'Casa Iaiá', cores_nao: 'roxo' }, { em: '2026-09-30T08:00' });
  const paleta = pj.demandas.find((d) => d.titulo === 'Paleta de cores');
  const logo = pj.demandas.find((d) => d.titulo === 'Logo principal');
  editar(base, pj.id, logo.id, { descricao: 'Logo para a fachada nova' });
  antiga.escolher(pj, b, 'B', CASA_IAIA);
  return { base, pj, paleta, logo };
}
const VAZA = /— risco|fim do risco|Negative prompt|Não pode entrar|Pra gerar|Por que funciona|Cuidado com|Ideogram|purple|D2553F|bolo de rolo|Magic Prompt/i;
const EDICOES = {
  'apagar a linha de início': (t) => t.split('\n').filter((l) => !/^— risco · caminho/.test(l)).join('\n'),
  'caminho b em minúscula': (t) => t.replace('caminho B', 'caminho b'),
  'sem a data': (t) => t.replace(' · 01/10 —', ' —'),
  'início e fim apagados': (t) => t.split('\n').filter((l) => !/^— (risco · caminho|fim do risco)/.test(l)).join('\n'),
};

for (const [edicao, mexer] of Object.entries(EDICOES)) {
  test(`re-QA N-1: ${edicao} — Paleta e Logo principal não vazam para o cliente`, () => {
    const { base, pj, paleta, logo } = comPaletaELogo();
    for (const d of [paleta, logo]) {
      editar(base, pj.id, d.id, { descricao: mexer(d.descricao) });
      aprovacao.novaVersao(base, pj.id, d.id, { imagem: `aprovacao/${d.id}.png`, em: '2026-10-01T11:00' });
    }
    const envio = aprovacao.preparar(base, pj.id, { demandaIds: [paleta.id, logo.id], em: '2026-10-01T11:00' });
    const p = aprovacao.payload(base, envio, { marca: MARCA });
    const html = paginaAprovacao.html(p, { marca: MARCA, envioUrl: '/a/x/resposta', id: 'x' });
    assert.doesNotMatch(JSON.stringify(p), VAZA, 'payload');
    assert.doesNotMatch(html, VAZA, 'página');
    // a página, sozinha (sem `demanda.risco`), também segura o texto editado cru
    const cru = { ...p, pecas: [{ ...p.pecas[0], descricao: logo.descricao }, { ...p.pecas[1], descricao: paleta.descricao }] };
    assert.doesNotMatch(paginaAprovacao.html(cru, { marca: MARCA, envioUrl: '/a/x/resposta', id: 'x' }), VAZA, 'página com payload cru');
  });
}

test('re-QA N-1 (c, d): linhas gravadas saem; sobrou assinatura → a descrição não vai e o publicar avisa', () => {
  const { base, pj, paleta, logo } = comPaletaELogo();
  const semMarcas = paleta.descricao.split('\n').filter((l) => !/^— /.test(l)).join('\n');
  assert.equal(semBloco(`${semMarcas}\nminha linha nova`, { risco: paleta.risco }), 'minha linha nova');
  // (d) sem `demanda.risco` e sem marcadores: o texto do bloco reescrito à mão ainda tem assinatura
  const reescrito = 'Logo para a fachada\n\nPor que funciona\n• porque sim\n\nNegative prompt\npurple';
  assert.equal(paraCliente(reescrito).retida, true);
  assert.equal(paraCliente(reescrito).descricao, '');
  assert.deepEqual(paraCliente('só o texto dele'), { descricao: 'só o texto dele', retida: false, cortada: false, motivo: null });
  editar(base, pj.id, logo.id, { descricao: reescrito, risco: null });
  for (const d of [paleta, logo]) aprovacao.novaVersao(base, pj.id, d.id, { imagem: `aprovacao/${d.id}.png`, em: '2026-10-01T11:00' });
  const envio = aprovacao.preparar(base, pj.id, { demandaIds: [paleta.id, logo.id], em: '2026-10-01T11:00' });
  const p = aprovacao.payload(base, envio, { marca: MARCA });
  assert.deepEqual(p.pecas.map((x) => [x.titulo, x.descricao]), [['Logo principal', ''], ['Paleta de cores', '']]);
  assert.deepEqual(aprovacao.retidas(base, envio), [{ titulo: 'Logo principal', motivo: 'sobrou texto do bloco do risco: a descrição ficou fora' }], 'o publicar diz qual ficou de fora');
  // "o que mudou" da versão com assinatura também não vai (e não cai para a da tarefa)
  assert.deepEqual(aprovacao.descricaoParaCliente({ descricao: 'texto limpo da tarefa' }, { descricao: 'Negative prompt: purple' }), { descricao: '', retida: true, cortada: false, motivo: 'sobrou texto do bloco do risco: a descrição ficou fora' });
  assert.deepEqual(aprovacao.descricaoParaCliente({ descricao: 'texto limpo da tarefa' }, { descricao: '' }), { descricao: 'texto limpo da tarefa', retida: false, cortada: false, motivo: null });
});

test('re-QA N-1: o publicar devolve as retidas (CLI e tela avisam)', async () => {
  const { base, pj, logo } = comPaletaELogo();
  editar(base, pj.id, logo.id, { descricao: 'Pra gerar\nNegative prompt: purple', risco: null });
  aprovacao.novaVersao(base, pj.id, logo.id, { imagem: `aprovacao/${logo.id}.png`, em: '2026-10-01T11:00' });
  const envio = aprovacao.preparar(base, pj.id, { demandaIds: [logo.id], em: '2026-10-01T11:00' });
  const acoes = require('../src/core/acoes');
  const subidos = [];
  const nuvem = {
    exigirContaPessoal: async () => {},
    publicarSite: async () => {},
    subirAprovacao: async (_e, { payload, slug }) => { subidos.push(payload); return { slug, url: `https://x/a/${slug}`, publicadaEm: '2026-10-01T11:00' }; },
  };
  const r = await acoes.publicarAprovacao(base, envio.id, { nuvem, marca: MARCA, publicarOSite: false });
  assert.deepEqual(r.retidas.map((x) => x.titulo), ['Logo principal']);
  assert.doesNotMatch(JSON.stringify(subidos), VAZA);
  const fonte = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'render', 'app.js'), 'utf8');
  assert.match(fonte, /if \(r\.retidas && r\.retidas\.length\) aviso\(`Na página do cliente: \$\{r\.retidas\.map\(\(x\) => `\$\{x\.titulo\} — \$\{x\.motivo\}`\)/);
});

test('re-QA N-1 (a): início frouxo — caixa, sem data, sem travessão; o texto dele acima e abaixo fica', () => {
  for (const inicio of ['— risco · caminho b · 01/10 —', '— RISCO · CAMINHO B —', '- risco, caminho B', 'Risco — caminho C']) {
    assert.equal(semBloco(`antes\n${inicio}\nNome\n\ncorpo secreto\n— fim do risco —\ndepois`), 'antes\ndepois', inicio);
  }
});

test('L-a: a nota de versão "Refiz o risco do símbolo seguindo o caminho B…" é cortada, mas o publicar avisa', async () => {
  const { base, pj, logo } = comPaletaELogo();
  const nota = 'Ajustei a cor da fachada.\nRefiz o risco do símbolo seguindo o caminho B, com a espiral mais grossa.\nVeja a versão em uma cor.';
  aprovacao.novaVersao(base, pj.id, logo.id, { imagem: `aprovacao/${logo.id}.png`, descricao: nota, em: '2026-10-01T11:00' });
  const envio = aprovacao.preparar(base, pj.id, { demandaIds: [logo.id], em: '2026-10-01T11:00' });
  const p = aprovacao.payload(base, envio, { marca: MARCA });
  assert.equal(p.pecas[0].descricao, 'Ajustei a cor da fachada.', 'a camada (a) corta da linha com "risco" e "caminho" até o fim');
  assert.deepEqual(aprovacao.retidas(base, envio), [{ titulo: 'Logo principal', motivo: 'parte do texto foi cortada por parecer o bloco do risco' }]);
  const nuvem = { exigirContaPessoal: async () => {}, publicarSite: async () => {}, subirAprovacao: async (_e, { slug }) => ({ slug, url: `https://x/a/${slug}`, publicadaEm: '2026-10-01T11:00' }) };
  const r = await require('../src/core/acoes').publicarAprovacao(base, envio.id, { nuvem, marca: MARCA, publicarOSite: false });
  assert.deepEqual(r.retidas, [{ titulo: 'Logo principal', motivo: 'parte do texto foi cortada por parecer o bloco do risco' }], 'o aviso de publicar mostra a peça');
});

test('L-a: o bloco inteiro, com os marcadores exatos, não avisa; fim sem início e início sem fim avisam', () => {
  const { base, pj, paleta, logo } = comPaletaELogo();
  for (const d of [paleta, logo]) aprovacao.novaVersao(base, pj.id, d.id, { imagem: `aprovacao/${d.id}.png`, em: '2026-10-01T11:00' });
  const envio = aprovacao.preparar(base, pj.id, { demandaIds: [paleta.id, logo.id], em: '2026-10-01T11:00' });
  assert.deepEqual(aprovacao.retidas(base, envio), [], 'o caso normal não avisa');
  assert.equal(paraCliente('antes\n— fim do risco —\ndepois').cortada, true);
  assert.equal(paraCliente('— fim do risco —\ndepois').cortada, false, 'nada acima para cortar');
  assert.equal(paraCliente('antes\n— risco · caminho B · 01/10 —\nresto').cortada, true, 'exato, mas sem fim: cortou até o final');
  assert.equal(paraCliente('antes\n— risco · caminho B · 01/10 —\nx\n— fim do risco —\ndepois').cortada, false);
  assert.equal(paraCliente('antes\n— risco · caminho b —\nx\n— fim do risco —\ndepois').cortada, true, 'início frouxo');
});

test('L-a: nota de versão cortada inteira não troca pela descrição da tarefa', () => {
  const d = aprovacao.descricaoParaCliente({ descricao: 'texto da tarefa' }, { descricao: 'Novo risco no caminho B.\nmais detalhe' });
  assert.deepEqual(d, { descricao: '', retida: false, cortada: true, motivo: 'parte do texto foi cortada por parecer o bloco do risco' });
});

const escHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const TITULOS_TROCADOS = {
  'As cores': 'Tons', 'Em uma cor só': 'Monocromia', 'Não pode entrar': 'Evitar', 'A ideia': 'Ideia', 'A forma': 'Forma',
  'Por que funciona': 'Motivos', 'Cuidado com': 'Atenção', 'Pra gerar': 'Para a IA', 'Prompt genérico': 'Texto 1',
  'Ideogram': 'Texto 2', 'Negative prompt': 'Fora', 'Variação com o nome': 'Texto 3',
};
// o caso L-b: tira os dois marcadores, troca os títulos e reescreve cada linha (sem a assinatura do Ideogram)
const reescrever = (l) => (TITULOS_TROCADOS[l.trim()] ?? (l.trim() ? `- ${l.replace(/^•\s*/, '').replace(/Ajustes do Ideogram:|Magic Prompt Off|Style Design/g, '').trim()}` : l));
const EDICOES_11_2 = {
  'L-b: marcadores tirados + títulos trocados + linhas reescritas': (t) => t.split('\n').filter((l) => !/^— (risco · caminho|fim do risco)/.test(l)).map(reescrever).join('\n'),
  'só o marcador de início tirado': (t) => t.split('\n').filter((l) => !/^— risco · caminho/.test(l)).join('\n'),
  'só o marcador de fim tirado': (t) => t.split('\n').filter((l) => l !== '— fim do risco —').join('\n'),
  '"caminho b" minúsculo': (t) => t.replace('caminho B', 'caminho b'),
  'data tirada': (t) => t.replace(' · 01/10 —', ' —'),
};

// as linhas do bloco como o app gravou, e como ficaram depois da edição (as duas não podem aparecer)
function linhasDoBloco(original, editado) {
  const deDentro = (t) => t.split('\n').map((l) => l.trim()).filter((l) => l.length > 3 && !/^(Logo|Paleta) para a fachada/.test(l));
  return [...new Set([...deDentro(original), ...deDentro(editado)])];
}

function publicarEPegar(base, pj, demandas) {
  for (const d of demandas) aprovacao.novaVersao(base, pj.id, d.id, { imagem: `aprovacao/${d.id}.png`, em: '2026-10-01T11:00' });
  const envio = aprovacao.preparar(base, pj.id, { demandaIds: demandas.map((d) => d.id), em: '2026-10-01T11:00' });
  const p = aprovacao.payload(base, envio, { marca: MARCA });
  const html = paginaAprovacao.html(p, { marca: MARCA, envioUrl: '/a/x/resposta', id: 'x' });
  return { envio, p, html };
}

function semNenhumaLinha(html, p, linhas, rotulo) {
  const json = JSON.stringify(p);
  for (const l of linhas) {
    assert.ok(!html.includes(l) && !html.includes(escHtml(l)), `${rotulo}: a linha do bloco "${l.slice(0, 60)}" foi à página`);
    assert.ok(!json.includes(JSON.stringify(l).slice(1, -1)), `${rotulo}: a linha "${l.slice(0, 60)}" foi no payload`);
  }
  assert.doesNotMatch(html, /#D2553F|Negative prompt|Por que funciona|Cuidado com|Não pode entrar|purple/i, rotulo);
}

for (const comRisco of [true, false]) {
  for (const [edicao, mexer] of Object.entries(EDICOES_11_2)) {
    test(`11.2 AC 5 (${comRisco ? 'com' : 'sem'} demanda.risco): ${edicao} — nenhuma linha do bloco vai ao cliente`, () => {
      const { base, pj, paleta, logo } = comPaletaELogo();
      const linhas = [];
      for (const d of [paleta, logo]) {
        const editado = mexer(d.descricao);
        linhas.push(...linhasDoBloco(d.descricao, editado));
        editar(base, pj.id, d.id, comRisco ? { descricao: editado } : { descricao: editado, risco: null });
      }
      const { envio, p, html } = publicarEPegar(base, pj, [paleta, logo]);
      semNenhumaLinha(html, p, linhas, edicao);
      assert.deepEqual(p.pecas.map((x) => x.descricao), ['', ''], 'as duas peças ficam sem a descrição da tarefa');
      const avisos = aprovacao.retidas(base, envio);
      assert.deepEqual(avisos.map((x) => x.titulo), ['Logo principal', 'Paleta de cores'], 'o publicar lista as duas');
      for (const a of avisos) assert.ok([bloco.MOTIVOS.editado, bloco.MOTIVOS.retida, bloco.MOTIVOS.vestigio].includes(a.motivo), a.motivo);
      if (edicao.startsWith('L-b')) assert.ok(avisos.some((a) => a.motivo === "tem texto da análise do risco fora do bloco desta tarefa: escreva o 'o que mudou' da versão"), 'o motivo do vestígio aparece');
      else assert.ok(avisos.some((a) => a.motivo === "o bloco do risco desta tarefa foi editado: escreva o 'o que mudou' da versão"), 'com marcador mexido, o motivo é "bloco editado"');
      // o "o que mudou" da versão continua indo, pelas camadas de sempre
      const v2 = aprovacao.descricaoParaCliente(logo, { descricao: 'Engrossei a espiral.' }, { tocada: true });
      assert.equal(v2.descricao, 'Engrossei a espiral.');
    });
  }
}

test('11.2 AC 5: bloco íntegro com uma anotação dele dentro — some junto, sem vazar; o texto de fora vai', () => {
  const { base, pj, paleta, logo } = comPaletaELogo();
  for (const d of [paleta, logo]) {
    const linhas = d.descricao.split('\n');
    const fim = linhas.indexOf('— fim do risco —');
    linhas.splice(fim, 0, 'anotação minha: testar a espiral em tinta só');
    editar(base, pj.id, d.id, { descricao: linhas.join('\n') });
  }
  const { envio, p, html } = publicarEPegar(base, pj, [paleta, logo]);
  assert.doesNotMatch(html, /anotação minha|testar a espiral/);
  semNenhumaLinha(html, p, linhasDoBloco(paleta.descricao, '').concat(linhasDoBloco(logo.descricao, '')), 'anotação dentro');
  assert.deepEqual(p.pecas.map((x) => [x.titulo, x.descricao]), [['Logo principal', 'Logo para a fachada nova'], ['Paleta de cores', '']]);
  assert.deepEqual(aprovacao.retidas(base, envio), [], 'íntegro não avisa');
});

test('11.2 AC 5 (regressão): bloco íntegro e o texto dele fora do bloco — o texto continua indo, com e sem demanda.risco', () => {
  for (const comRisco of [true, false]) {
    const { base, pj, paleta, logo } = comPaletaELogo();
    editar(base, pj.id, paleta.id, { descricao: `Paleta para a fachada e o uniforme.\n\n${paleta.descricao}\n\nConferir na gráfica.`, ...(comRisco ? {} : { risco: null }) });
    if (!comRisco) editar(base, pj.id, logo.id, { descricao: logo.descricao, risco: null });
    const { envio, p, html } = publicarEPegar(base, pj, [paleta, logo]);
    assert.deepEqual(p.pecas.map((x) => [x.titulo, x.descricao]), [['Logo principal', 'Logo para a fachada nova'], ['Paleta de cores', 'Paleta para a fachada e o uniforme.\n\nConferir na gráfica.']]);
    assert.match(html, /Logo para a fachada nova/);
    assert.match(html, /Conferir na gráfica/);
    assert.deepEqual(aprovacao.retidas(base, envio), []);
  }
});

test('11.2 AC 5: tarefa que NÃO recebeu o risco (sem demanda.risco, projeto sem escolha) — nada muda', () => {
  const base = store.baseVazia();
  const c = clientes.criar(base, { nome: 'Iara Santos', empresa: 'Casa Iaiá', em: '2026-09-01' });
  const pj = projetos.criar(base, { clienteId: c.id, nome: 'Identidade — Casa Iaiá', tipo: 'identidade', em: '2026-09-30T09:00' });
  briefing.doProjeto(base, pj, { roteiro: 'identidade-visual' });
  const logo = pj.demandas.find((d) => d.titulo === 'Logo principal');
  const paleta = pj.demandas.find((d) => d.titulo === 'Paleta de cores');
  const dele = 'Fiz o risco a lápis antes de vetorizar.\nO caminho da fachada é pela rua de trás.';
  const comAsDuas = 'Ajustei a fachada.\nRefiz o risco seguindo o caminho B.';
  editar(base, pj.id, logo.id, { descricao: dele });
  editar(base, pj.id, paleta.id, { descricao: comAsDuas });
  assert.equal(aprovacao.tocadaPeloRisco(base, pj, logo), false);
  const { envio, p } = publicarEPegar(base, pj, [paleta, logo]);
  assert.deepEqual(p.pecas.map((x) => [x.titulo, x.descricao]), [['Logo principal', dele], ['Paleta de cores', 'Ajustei a fachada.']]);
  assert.deepEqual(aprovacao.descricaoParaCliente(paleta, null), paraCliente(comAsDuas));
  assert.deepEqual(aprovacao.retidas(base, envio), [{ titulo: 'Paleta de cores', motivo: bloco.MOTIVOS.cortada }]);
});

test('11.2 AC 4: integro — par exato, fim depois do início; sem bloco, quebrado ou aninhado não é', () => {
  const I = '— risco · caminho B · 01/10 —';
  const F = '— fim do risco —';
  assert.equal(bloco.integro(`antes\n${I}\nx\n${F}\ndepois`), true);
  assert.equal(bloco.integro(`${I}\nx\n${F}\n${I.replace('B', 'C')}\ny\n${F}`), true, 'dois blocos inteiros');
  assert.equal(bloco.integro('só o texto dele'), false, 'sem bloco');
  assert.equal(bloco.integro(`${F}\nx\n${I}`), false, 'fim antes do início');
  assert.equal(bloco.integro(`${I}\nx`), false);
  assert.equal(bloco.integro(`x\n${F}`), false);
  assert.equal(bloco.integro(`${I.replace('B', 'b')}\nx\n${F}`), false);
  assert.equal(bloco.integro(`${I}\n${I}\nx\n${F}`), false, 'início dentro de início');
  assert.equal(bloco.integro(`${I}\nx\n${F} `), true, 'espaço nas pontas não conta (como hoje)');
});

test('11.2 AC 4: o contexto das perguntas segue a mesma regra', () => {
  const { base, pj, logo } = comPaletaELogo();
  const reescrito = EDICOES_11_2['L-b: marcadores tirados + títulos trocados + linhas reescritas'](logo.descricao);
  editar(base, pj.id, logo.id, { descricao: reescrito, risco: null });
  const ctx = perguntas.doProjeto(base, pj.id);
  const texto = typeof ctx === 'string' ? ctx : JSON.stringify(ctx);
  assert.doesNotMatch(texto, /espiral|Logo para a fachada/, 'a descrição mexida não vai ao contexto');
});

const FIM_EXATO = '— fim do risco —';
const moverFim = (t) => {
  const a = t.split('\n').filter((l) => l !== FIM_EXATO);
  const k = a.findIndex((l) => /^(Negative prompt|Não pode entrar)$/.test(l));
  a.splice(k + 1, 0, FIM_EXATO);
  return a.join('\n');
};
// reescrita leve das linhas que ficaram abaixo do fim: tira a camada (c), que confere linha exata
const reescreverDepoisDoFim = (t) => {
  const a = t.split('\n');
  const k = a.indexOf(FIM_EXATO);
  return a.map((l, i) => (i > k && l.trim() ? `${l.replace('•', '-')} ` : l)).join('\n');
};
const lbLimpo = (t) => t.split('\n').filter((l) => !/^— (risco · caminho|fim do risco)/.test(l))
  .map((l) => `${l.replace('•', '-').replace(/Negative prompt/, 'Evitar').replace(/^Ideogram$/, 'Ferr').replace(/Ideogram/g, 'I.').replace(/Pra gerar|Prompt genérico|Por que funciona|Cuidado com|Não pode entrar|As cores|Em uma cor só|Magic Prompt|Style Design/g, 'X')} `).join('\n');

for (const comRisco of [true, false]) {
  for (const [nome, mexer] of [['fim movido', moverFim], ['fim movido + linhas abaixo reescritas de leve', (t) => reescreverDepoisDoFim(moverFim(t))]]) {
    test(`QA M-1 da 11.2 (${comRisco ? 'com' : 'sem'} demanda.risco): ${nome} — Paleta e Logo não levam o resto do bloco ao cliente`, () => {
      const { base, pj, paleta, logo } = comPaletaELogo();
      const linhas = [];
      for (const d of [paleta, logo]) {
        const editado = mexer(d.descricao);
        assert.ok(bloco.integro(editado), 'os marcadores continuam exatos: a forma sozinha não acusa');
        linhas.push(...linhasDoBloco(d.descricao, editado));
        editar(base, pj.id, d.id, comRisco ? { descricao: editado } : { descricao: editado, risco: null });
      }
      const { envio, p, html } = publicarEPegar(base, pj, [paleta, logo]);
      semNenhumaLinha(html, p, linhas, nome);
      assert.doesNotMatch(html, /roxo|lilás|violeta|lavanda|uva\/berinjela/, 'as cores proibidas da Paleta');
      assert.deepEqual(p.pecas.map((x) => x.descricao), ['', '']);
      assert.deepEqual(aprovacao.retidas(base, envio).map((x) => x.titulo), ['Logo principal', 'Paleta de cores'], 'o publicar avisa das duas');
      const ctx = JSON.stringify(perguntas.doProjeto(base, pj.id));
      assert.doesNotMatch(ctx, /roxo|lilás|D2553F|espiral|purple/i, 'nem o contexto das perguntas');
    });
  }
}

test('QA M-1 da 11.2: integro com o texto gravado — todas as linhas dele entre os marcadores; anotação a mais dentro pode', () => {
  const g = '— risco · caminho B · 01/10 —\nA espiral\n• roxo\n— fim do risco —';
  assert.equal(bloco.integro(`nota\n${g}`, { esperado: g }), true);
  assert.equal(bloco.integro(g.replace('• roxo', 'minha nota\n• roxo'), { esperado: g }), true, 'anotação dentro');
  const movido = '— risco · caminho B · 01/10 —\nA espiral\n— fim do risco —\n• roxo';
  assert.equal(bloco.integro(movido), true, 'sem o gravado, os marcadores bastam');
  assert.equal(bloco.integro(movido, { esperado: g }), false, 'com o gravado, "• roxo" ficou de fora');
  assert.equal(bloco.paraCliente(movido.replace('• roxo', '- roxo '), { risco: { texto: g }, tocada: true }).retida, true);
});

test('QA L-1 da 11.2: tarefa do mapa renomeada com o bloco legado e a edição L-b conta como tocada e não vaza', () => {
  const { base, pj, paleta, logo } = comPaletaELogo();
  for (const d of [paleta, logo]) editar(base, pj.id, d.id, { titulo: `${d.titulo} (v2)`, descricao: lbLimpo(d.descricao), risco: null });
  assert.equal(aprovacao.tocadaPeloRisco(base, pj, paleta), true, 'pelo vestígio da análise, não pelo título');
  const { envio, p, html } = publicarEPegar(base, pj, [paleta, logo]);
  assert.doesNotMatch(html, /espiral|Vermelho-goiaba|D2553F|roxo|purple/i);
  assert.deepEqual(p.pecas.map((x) => x.descricao), ['', '']);
  assert.equal(aprovacao.retidas(base, envio).length, 2);
  editar(base, pj.id, logo.id, { descricao: 'Logo para a fachada nova' });
  assert.equal(aprovacao.tocadaPeloRisco(base, pj, logo), false);
});

test('QA da 11.2: desfeita a escolha até o fim, a tarefa do mapa com o texto dele volta a ir ao cliente', () => {
  const { base, pj, logo } = comPaletaELogo();
  const b = briefing.briefingsDoProjeto(base, pj)[0];
  antiga.desfazer(pj, b);
  assert.equal(logo.descricao, 'Logo para a fachada nova');
  assert.equal(aprovacao.tocadaPeloRisco(base, pj, logo), false);
  const { p } = publicarEPegar(base, pj, [logo]);
  assert.equal(p.pecas[0].descricao, 'Logo para a fachada nova');
});

test('QA L-2 da 11.2: o contexto das perguntas segura o L-b SEM assinatura sobrando (com e sem demanda.risco)', () => {
  for (const comRisco of [true, false]) {
    const { base, pj, paleta, logo } = comPaletaELogo();
    for (const d of [paleta, logo]) {
      const editado = lbLimpo(d.descricao);
      assert.equal(bloco.ASSINATURAS.test(semBloco(editado, { risco: comRisco ? d.risco : null })), false, 'sem assinatura: a camada (d) não segura');
      editar(base, pj.id, d.id, comRisco ? { descricao: editado } : { descricao: editado, risco: null });
    }
    const ctx = JSON.stringify(perguntas.doProjeto(base, pj.id));
    assert.doesNotMatch(ctx, /espiral|D2553F|Vermelho-goiaba|roxo|purple/i, comRisco ? 'com risco' : 'sem risco');
  }
});

test('QA L-2 da 11.2: início exato e fim mexido ("— fim do risco", sem o travessão final) — a tarefa tocada fica RETIDA, não só cortada', () => {
  const t = 'Minha nota\n— risco · caminho B · 01/10 —\nA espiral\n— fim do risco';
  assert.equal(bloco.integro(t), false);
  const r = paraCliente(t, { tocada: true });
  assert.deepEqual([r.retida, r.descricao, r.motivo], [true, '', bloco.MOTIVOS.editado]);
  assert.equal(paraCliente(t).retida, false, 'sem `tocada`, as camadas de sempre cortam e avisam');
});

/** Projeto com escolha + uma tarefa FORA do mapa ("Cartão de visita") com a descrição dada. */
function cartaoCom(descricao) {
  const { base, pj } = comPaletaELogo();
  const cartao = projetos.adicionar(base, pj.id, { titulo: 'Cartão de visita' });
  editar(base, pj.id, cartao.id, { descricao });
  const { envio, p } = publicarEPegar(base, pj, [cartao]);
  return { descricao: p.pecas[0].descricao, retidas: aprovacao.retidas(base, envio), tocada: aprovacao.tocadaPeloRisco(base, pj, cartao) };
}

test('re-QA R-2 da 11.2: linha curta da análise e o nome da marca não retêm a tarefa fora do mapa', () => {
  for (const texto of ['Frente e verso, papel couché', 'Pedido 123456', 'Frente e verso\nFinal', 'Aplicar:\nLogotipo', 'Formato\n1:1', 'Casa Iaiá', 'Tom\nAlegre']) {
    const r = cartaoCom(texto);
    assert.deepEqual([r.descricao, r.retidas, r.tocada], [texto, [], false], texto);
  }
});

test('re-QA R-2/R-3 da 11.2: hex da análise, trecho longo dela e linha do bloco remontado continuam retidos, com o motivo do vestígio', () => {
  const casos = {
    'hex (só a busca por hex pega)': 'Frente na cor #D2553F, verso creme',
    'trecho longo contido (só a busca por trecho longo pega)': 'Usar a espiral do bolo de rolo na frente',
    // a abertura da Paleta é montada pelo app ("X manda, Y respira…"): não existe no resultado cru
    'linha do bloco remontado (só o texto-antigo.montar pega)': 'Vermelho-goiaba manda, creme de massa respira, castanho torrado segura o peso e amarelo-aipim pontua.',
  };
  for (const [nome, texto] of Object.entries(casos)) {
    const r = cartaoCom(texto);
    assert.equal(r.descricao, '', nome);
    assert.equal(r.tocada, true, nome);
    assert.deepEqual(r.retidas, [{ titulo: 'Cartão de visita', motivo: bloco.MOTIVOS.vestigio }], `${nome}: sem marcador, o aviso é o do vestígio, não "bloco editado"`);
  }
});

test('re-QA R-2 da 11.2: item das travas é sinal mesmo curto — o legado com o fim movido e a lista solta segue retido', () => {
  const { base, pj, paleta } = comPaletaELogo();
  const a = moverFim(paleta.descricao).split('\n');
  const k = a.indexOf(FIM_EXATO);
  const editado = [...a.slice(0, k + 1), ...a.slice(k + 1).filter((l) => /^• \S+$/.test(l)).map((l) => l.slice(2))].join('\n');
  assert.match(editado, /\nroxo\nlilás\n/);
  editar(base, pj.id, paleta.id, { descricao: editado, risco: null });
  const { envio, p } = publicarEPegar(base, pj, [paleta]);
  assert.equal(p.pecas[0].descricao, '');
  assert.deepEqual(aprovacao.retidas(base, envio).map((x) => x.motivo), [bloco.MOTIVOS.vestigio]);
});

test('com a escolha valendo, tarefa do mapa sem o bloco (e sem vestígio) ainda conta como tocada: só pelo título', () => {
  const { base, pj, logo } = comPaletaELogo();
  editar(base, pj.id, logo.id, { descricao: 'Vai na placa', risco: null });
  assert.equal(aprovacao.tocadaPeloRisco(base, pj, logo), true);
  editar(base, pj.id, logo.id, { titulo: 'Placa da loja' });
  assert.equal(aprovacao.tocadaPeloRisco(base, pj, logo), false);
});
