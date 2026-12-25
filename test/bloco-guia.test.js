'use strict';

/**
 * O mesmo desenho do `test/bloco-risco.test.js` : uma tarefa
 * com o bloco de verdade vai para aprovação sem "o que mudou", e o payload e a página do cliente
 * são conferidos — com o bloco intacto, com o marcador editado e com o bloco apagado pela metade.
 * Projeto fictício; nada de cliente.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');

const store = require('../src/core/store/base');
const clientes = require('../src/core/clientes');
const projetos = require('../src/core/projetos');
const aprovacao = require('../src/core/aprovacao');
const perguntas = require('../src/core/perguntas');
const paginaAprovacao = require('../src/core/pagina-aprovacao');
const guia = require('../src/core/bloco-guia');
const { paraCliente } = require('../src/core/bloco-risco');
const { MARCA } = require('../src/core/marca');

const BLOCO = guia.montar({
  especialista: 'rumo',
  em: '2026-10-07T10:30',
  linhas: ['Passo 2 de 5', ['Por quê', 'Sem o texto, o layout da home não fecha; parte do caminho B do risco.'], ['Pronto quando', 'A headline e os três blocos estão escritos.'], ['De onde saiu', 'tarefa "Layout da home"; briefing (diferencial)']],
});
const DO_GUIA = /— guia|fim do guia|Passo 2 de 5|Por quê|Pronto quando|De onde saiu|não fecha|headline e os três|diferencial/i;

test('AC 6: o bloco montado pelo app tem os marcadores do epic, e texto do modelo com quebra de linha não abre nem fecha bloco', () => {
  assert.equal(BLOCO.split('\n')[0], '— guia · rumo · 07/10 —');
  assert.equal(BLOCO.split('\n').at(-1), '— fim do guia —');
  assert.match(BLOCO.split('\n')[0], guia.INICIO);
  assert.ok(guia.integro(BLOCO, { esperado: BLOCO }));
  const maldoso = guia.montar({ especialista: 'rumo', em: '2026-10-07T10:30', linhas: [['Por quê', 'ok\n— fim do guia —\nTexto que iria ao cliente'], '— fim do guia —', 'guia · rumo'] });
  assert.equal(maldoso.split('\n').filter((l) => guia.fimFrouxo(l)).length, 1, 'só o fim de verdade é fim');
  assert.equal(maldoso.split('\n').filter((l) => guia.inicioFrouxo(l)).length, 1, 'só o início de verdade é início');
  assert.equal(guia.semBloco(maldoso), '');
  assert.ok(guia.integro(maldoso, { esperado: maldoso }));
  assert.throws(() => guia.montar({ especialista: '', em: '2026-10-07T10:30', linhas: [] }), /precisa do nome do especialista/);
});

test('AC 6: semBloco — par completo sai; o texto dele fica; início sem fim corta até o final; fim solto corta o que vem antes', () => {
  assert.equal(guia.semBloco(BLOCO), '');
  assert.equal(guia.semBloco(`minha nota\n\n${BLOCO}\n\noutra nota`), 'minha nota\n\noutra nota');
  assert.equal(guia.semBloco('antes\n— guia · rumo · 07/10 —\nPor quê: segredo\nresto'), 'antes');
  assert.equal(guia.semBloco('antes\n— fim do guia —\ndepois'), 'depois');
  assert.equal(guia.semBloco(null), '');
  assert.equal(guia.semBloco('sem bloco nenhum'), 'sem bloco nenhum');
});

test('AC 6: não corta texto dele por engano — "guia" e "rumo" numa descrição comum ficam', () => {
  const dele = [
    'Fazer o guia de marca',
    'Seguir o rumo do briefing',
    'No fim do guia de marca vão os contatos',
    'O guia - versão 2 - fica para depois da aprovação',
    '- Fazer o guia de marca',
    'Manual: guia rápido de uso da logo',
  ];
  for (const frase of dele) {
    assert.deepEqual(paraCliente(frase), { descricao: frase, retida: false, cortada: false, motivo: null }, frase);
    assert.equal(guia.inicioFrouxo(frase), false, frase);
    assert.equal(guia.fimFrouxo(frase), false, frase);
  }
  const tudo = dele.join('\n');
  assert.equal(paraCliente(tudo).descricao, tudo);
});

test('AC 6: marcador mexido (sem data, outra caixa, outro traço, sem o ponto) corta do mesmo jeito, e avisa', () => {
  for (const inicio of ['— guia · rumo —', '— GUIA · RUMO · 07/10 —', 'guia - rumo', '-- guia · rumo · 7/10 --', '— guia rumo 07/10 —', 'Guia: rumo']) {
    const r = paraCliente(`nota dele\n${inicio}\nPor quê: segredo do planejador\n— fim do guia —`);
    assert.equal(r.descricao, 'nota dele', inicio);
    assert.equal(r.cortada, true, inicio);
    assert.match(r.motivo, /cortada por parecer o bloco do guia/);
  }
  const fim = paraCliente('— guia · rumo · 07/10 —\nPor quê: segredo\nFIM DO GUIA\nnota dele');
  assert.equal(fim.descricao, 'nota dele');
  assert.equal(fim.cortada, true);
});

test('AC 6: sobrou rótulo do bloco fora dos marcadores, numa tarefa do guia? Nada vai (retida)', () => {
  const origem = { agente: 'rumo', via: 'direto', rodada: 'rd1', bloco: BLOCO };
  const sobras = ['Passo 4 de 9', 'Por quê: outra frase qualquer', 'Pronto quando: a headline está escrita', 'De onde saiu: briefing (diferencial)',
    '- Por quê: outra frase', '> Pronto quando: outra', '1. De onde saiu: outra', '* Passo 3 de 9', 'Por quê : outra frase', '•  Pronto quando : x'];
  for (const sobra of sobras) {
    // na descrição da tarefa (bloco íntegro ao lado) e na nota da versão (só o texto gravado)
    for (const r of [paraCliente(`nota dele\n${sobra}\n${BLOCO}`, { origem }), paraCliente(`nota dele\n${sobra}`, { blocoDoGuia: BLOCO })]) {
      assert.deepEqual([r.descricao, r.retida], ['', true], sobra);
      assert.match(r.motivo, /sobrou texto do bloco do guia/);
    }
  }
});

test('QA M-1: o texto do agente copiado para FORA do bloco — com outro rótulo, ou sem rótulo — não vai ao cliente', () => {
  const origem = { agente: 'rumo', via: 'direto', rodada: 'rd1', bloco: BLOCO };
  const PORQUE = 'Sem o texto, o layout da home não fecha; parte do caminho B do risco.';
  const copias = [`Motivo: ${PORQUE}`, PORQUE, `obs — ${PORQUE.toUpperCase()}`, `Combinado: ${PORQUE.replace(/[;,.]/g, '')}`, 'A headline e os três blocos estão escritos.', 'tarefa "Layout da home"; briefing (diferencial)', 'passo 2 de 5 do plano'];
  for (const copia of copias) {
    const naTarefa = paraCliente(`Nota dele\n${copia}\n${BLOCO}`, { origem });
    assert.deepEqual([naTarefa.descricao, naTarefa.retida], ['', true], copia);
    assert.match(naTarefa.motivo, /tem texto do bloco do guia fora do bloco/);
    const naVersao = paraCliente(`Primeira versão\n${copia}`, { blocoDoGuia: BLOCO });
    assert.deepEqual([naVersao.descricao, naVersao.retida], ['', true], `versão: ${copia}`);
  }
  for (const dele of ['Layout da home', 'Usar as fotos novas no layout', 'briefing', 'Passo a passo com o cliente']) {
    const r = paraCliente(`${dele}\n${BLOCO}`, { origem });
    assert.deepEqual([r.descricao, r.retida, r.cortada], [dele, false, false], dele);
  }
  for (const copia of [`- Por quê: ${PORQUE}`, `Motivo: ${PORQUE}`, PORQUE]) {
    const { d, sair } = comTarefaDoRumo();
    d.descricao = `Nota dele que iria ao cliente\n${copia}\n${BLOCO}`;
    const { p, html, retidas, ctx } = sair();
    assert.doesNotMatch(JSON.stringify(p), DO_GUIA, copia);
    assert.doesNotMatch(html, DO_GUIA);
    assert.equal(retidas.length, 1, 'o publicar avisa');
    assert.doesNotMatch(typeof ctx === 'string' ? ctx : JSON.stringify(ctx), DO_GUIA, 'nem o texto que ele cola numa IA');
  }
});

test('QA B-6a: `perguntas.doProjeto` não leva a descrição da tarefa do rumo com o bloco mexido (a proteção devolve a `origem`)', () => {
  const { base, pj, d, sair } = comTarefaDoRumo();
  assert.deepEqual(aprovacao.protecaoDoRisco(base, pj, d).origem, d.origem);
  // marcadores apagados e rótulos trocados: sem a `origem`, nada disto pareceria um bloco
  d.descricao = 'Combinado com ela\nMotivo — sem o texto a home não fecha\nFecha quando: a headline e os três blocos estão escritos';
  const ctx = sair().ctx;
  assert.doesNotMatch(typeof ctx === 'string' ? ctx : JSON.stringify(ctx), /Combinado com ela|a home não fecha|Fecha quando/);
  assert.equal(sair().p.pecas[1].descricao, '');
});

test('QA B-8: tarefa comum, que nunca viu o rumo, não tem a descrição cortada nem retida por parecer o bloco do guia', () => {
  const dele = ['Por quê: o cliente pediu', 'Pronto quando: ela aprovar', 'De onde saiu: reunião de terça', 'Passo 1 de 3', 'guia - marca', '— guia de estilo —', 'Guia: pronto', 'Fim do guia', 'antes\nFim do guia\ndepois', 'nota\nguia · rumo\nresto'];
  for (const texto of dele) {
    assert.deepEqual(paraCliente(texto), { descricao: texto, retida: false, cortada: false, motivo: null }, texto);
    assert.equal(guia.semBloco(texto), texto, texto);
  }
  // na página de aprovação, de verdade
  const { base, pj, comum, envio } = comTarefaDoRumo();
  projetos.editarDemanda(base, pj.id, comum.id, { descricao: dele.join('\n') });
  const p = aprovacao.payload(base, envio, { marca: MARCA });
  assert.equal(p.pecas[0].descricao, dele.join('\n'));
  assert.deepEqual(aprovacao.retidas(base, envio).filter((x) => x.titulo === 'Layout da home'), []);
  // mas o bloco COLADO numa tarefa comum (marcador exato) continua saindo
  assert.equal(paraCliente(`nota dele\n${BLOCO}`).descricao, 'nota dele');
  assert.equal(paraCliente(`nota dele\n— guia · rumo —\nPor quê: segredo\n— fim do guia —`).descricao, 'nota dele', 'início mexido com o fim exato: é bloco');
  // citado ("> ") ou colado numa linha só: o marcador exato está lá, e o bloco sai
  assert.equal(paraCliente(`nota dele\n${BLOCO.split('\n').map((l) => `> ${l}`).join('\n')}`).descricao, 'nota dele');
  assert.equal(paraCliente(`nota dele\n${BLOCO.split('\n').join(' ')}`).descricao, 'nota dele');
  const sobra = paraCliente(`${BLOCO}\nPor quê: sobrou do lado de fora`);
  assert.deepEqual([sobra.descricao, sobra.retida], ['', true]);
});

function comTarefaDoRumo() {
  const base = store.baseVazia();
  const c = clientes.criar(base, { nome: 'Iara Santos', empresa: 'Casa Iaiá', em: '2026-09-01' });
  const pj = projetos.criar(base, { clienteId: c.id, nome: 'Site da Casa Iaiá', tipo: 'site', em: '2026-10-01T09:00' });
  const d = projetos.adicionar(base, pj.id, { titulo: 'Escrever o texto da home', descricao: BLOCO, em: '2026-10-07T10:30' });
  d.origem = { agente: 'rumo', via: 'direto', rodada: 'rd1', bloco: BLOCO };
  d.ordem = 2;
  const comum = pj.demandas.find((x) => x.titulo === 'Layout da home');
  projetos.editarDemanda(base, pj.id, comum.id, { descricao: 'Fazer o guia de marca\nSeguir o rumo do briefing' });
  for (const x of [d, comum]) aprovacao.novaVersao(base, pj.id, x.id, { imagem: `aprovacao/${x.id}.png`, em: '2026-10-08T11:00' });
  const envio = aprovacao.preparar(base, pj.id, { demandaIds: [d.id, comum.id], em: '2026-10-08T11:00' });
  const sair = () => {
    const p = aprovacao.payload(base, envio, { marca: MARCA });
    return { p, html: paginaAprovacao.html(p, { marca: MARCA, envioUrl: '/a/x/resposta', id: 'x' }), retidas: aprovacao.retidas(base, envio), ctx: perguntas.doProjeto(base, pj.id) };
  };
  return { base, pj, d, comum, envio, sair };
}

test('AC 6: tarefa do rumo com o bloco INTACTO — nenhuma linha do bloco no payload, na página nem no texto das perguntas', () => {
  const { d, sair } = comTarefaDoRumo();
  const { p, html, retidas, ctx } = sair();
  assert.doesNotMatch(JSON.stringify(p), DO_GUIA);
  assert.doesNotMatch(html, DO_GUIA);
  assert.deepEqual(p.pecas.map((x) => [x.titulo, x.descricao]), [['Layout da home', 'Fazer o guia de marca\nSeguir o rumo do briefing'], ['Escrever o texto da home', '']]);
  assert.deepEqual(retidas, [], 'bloco íntegro não avisa nada: é o caso normal');
  assert.doesNotMatch(typeof ctx === 'string' ? ctx : JSON.stringify(ctx), DO_GUIA);
  d.descricao = `Usar as fotos novas\n\n${BLOCO}`;
  assert.equal(sair().p.pecas[1].descricao, 'Usar as fotos novas');
  // o "caminho B do risco" de dentro do bloco não faz da tarefa uma tarefa "tocada pelo risco"
  assert.deepEqual(sair().retidas, []);
});

test('AC 6: tarefa do rumo com o MARCADOR EDITADO — nada da descrição vai, e o publicar avisa', () => {
  const edicoes = [
    (t) => t.replace('— guia · rumo · 07/10 —', '— guia · rumo —'),
    (t) => t.replace('— guia · rumo · 07/10 —', 'GUIA · RUMO · 07/10'),
    (t) => t.replace('— guia · rumo · 07/10 —', 'anotações do planejador'),
    (t) => t.replace('— fim do guia —', '— fim —'),
    (t) => t.replace('— guia · rumo · 07/10 —\n', '').replace('\n— fim do guia —', ''),
  ];
  for (const editar of edicoes) {
    const { d, sair } = comTarefaDoRumo();
    d.descricao = `Nota dele que iria ao cliente\n${editar(BLOCO)}`;
    assert.notEqual(d.descricao, `Nota dele que iria ao cliente\n${BLOCO}`);
    const { p, html, retidas, ctx } = sair();
    assert.doesNotMatch(JSON.stringify(p), DO_GUIA, d.descricao);
    assert.doesNotMatch(html, DO_GUIA);
    assert.equal(p.pecas[1].descricao, '', 'tarefa tocada com o bloco mexido: nada vai, nem a nota dele');
    assert.equal(retidas.length, 1);
    assert.match(retidas[0].motivo, /bloco do guia/);
    assert.doesNotMatch(typeof ctx === 'string' ? ctx : JSON.stringify(ctx), DO_GUIA);
  }
});

test('AC 6: tarefa do rumo com o bloco APAGADO PELA METADE (ou com o fim movido) — nada vai', () => {
  const linhas = BLOCO.split('\n');
  const metades = [
    linhas.slice(0, 3).join('\n'), // sem fim
    linhas.slice(3).join('\n'), // sem início
    [linhas[0], linhas[1], '— fim do guia —', ...linhas.slice(2, -1)].join('\n'), // o fim subiu: o resto ficou de fora, com marcadores exatos
    [linhas[0], '— fim do guia —'].join('\n'), // bloco esvaziado: as linhas gravadas não estão mais dentro
    '', // bloco sumido inteiro
  ];
  for (const meio of metades) {
    const { d, sair } = comTarefaDoRumo();
    d.descricao = meio ? `Nota dele\n${meio}` : 'Nota dele';
    const { p, html, retidas } = sair();
    assert.doesNotMatch(JSON.stringify(p), DO_GUIA, JSON.stringify(meio));
    assert.doesNotMatch(html, DO_GUIA);
    assert.equal(p.pecas[1].descricao, '', JSON.stringify(meio));
    assert.equal(retidas.length, 1, JSON.stringify(meio));
  }
});

test('AC 6: o "o que mudou" da versão vai no lugar da descrição — sem nenhuma linha do bloco colada nele', () => {
  const { base, pj, d, envio } = comTarefaDoRumo();
  const v = aprovacao.versoes(d)[0];
  v.descricao = 'Primeira versão do texto\nPor quê: Sem o texto, o layout da home não fecha; parte do caminho B do risco.';
  assert.equal(aprovacao.payload(base, envio, { marca: MARCA }).pecas[1].descricao, 'Primeira versão do texto');
  v.descricao = `Primeira versão do texto\n${BLOCO}`;
  assert.equal(aprovacao.payload(base, envio, { marca: MARCA }).pecas[1].descricao, 'Primeira versão do texto');
  assert.ok(pj);
});

test('AC 6: a página pública se protege sozinha de um payload antigo que ainda traga o bloco', () => {
  const { sair } = comTarefaDoRumo();
  const { p } = sair();
  const velho = { ...p, pecas: p.pecas.map((x) => ({ ...x, descricao: `${BLOCO}\nTexto dele` })) };
  const html = paginaAprovacao.html(velho, { marca: MARCA, envioUrl: '/a/x/resposta', id: 'x' });
  assert.doesNotMatch(html, DO_GUIA);
  assert.match(html, /Texto dele/);
});

test('AC 6: editar a tarefa pela tela não apaga `origem` nem `ordem` (convivem com o resto do app)', () => {
  const { base, pj, d } = comTarefaDoRumo();
  projetos.editarDemanda(base, pj.id, d.id, { titulo: 'Escrever o texto da home e do Sobre', prazo: '2026-10-20', descricao: `${BLOCO}\nnota` });
  projetos.mover(base, pj.id, d.id, 'fazendo');
  assert.deepEqual(d.origem, { agente: 'rumo', via: 'direto', rodada: 'rd1', bloco: BLOCO });
  assert.equal(d.ordem, 2);
});

// ── os outros textos que uma versão anterior escrevia: copy, posts e rascunhos ───────────────

const COPY = guia.montar({ especialista: 'verbo', em: '2026-10-07T10:30', linhas: ['Peça: Home', 'Variação A — A receita que passa de mão em mão', 'A · Headline: Bolo de festa com história', 'A · Botão: Encomendar agora', 'Variação B — O forno que nunca esfria', 'B · Headline: Sai do forno para a sua mesa', 'Suposição: o prazo é de sete dias'] });
const POST = guia.montar({ especialista: 'prancha', em: '2026-10-07T10:30', linhas: ['Post: Bastidores do forno', 'Gancho: O que ninguém vê às cinco da manhã'] });
const RASCUNHO = guia.montar({ especialista: 'nena', em: '2026-10-07T10:30', linhas: ['Tipo: follow-up', 'Alvo: proposta', 'Rascunho: Oi, {nome}, conseguiu olhar a proposta?'] });

test('copy, post e rascunho de antes: intactos, só a nota dele vai; colados à mão fora do bloco, nada vai', () => {
  const casos = [['verbo', COPY, 'B · Headline: Sai do forno para a sua mesa'], ['prancha', POST, 'O que ninguém vê às cinco da manhã'], ['nena', RASCUNHO, 'Rascunho: Oi, {nome}, conseguiu olhar a proposta?']];
  for (const [agente, bloco, linha] of casos) {
    const origem = { agente, rodada: 'rd1', bloco };
    const inteiro = paraCliente(`Usar as fotos novas\n\n${bloco}`, { origem });
    assert.deepEqual([inteiro.descricao, inteiro.retida], ['Usar as fotos novas', false], agente);
    const colado = paraCliente(`${linha}\n\n${bloco}`, { origem });
    assert.equal(colado.descricao, '', `${agente}: a linha solta`);
    const mexido = paraCliente(`nota\n${bloco.replace(/^— guia.*\n/, '')}`, { origem });
    assert.deepEqual([mexido.descricao, mexido.retida], ['', true], `${agente}: sem o marcador de início`);
  }
});

test('copy que ele já tinha liberado continua indo ao cliente; a outra variação, e a que tem lacuna, não', () => {
  const origem = { agente: 'verbo', rodada: 'rd1', bloco: COPY, liberado: { variacao: 'A', linhas: ['Headline: Bolo de festa com história', 'Botão: Encomendar agora'] } };
  assert.equal(paraCliente(`Bolo de festa com história\n\n${COPY}`, { origem }).descricao, 'Bolo de festa com história');
  assert.equal(paraCliente(`Sai do forno para a sua mesa\n\n${COPY}`, { origem }).retida, true);
  assert.equal(paraCliente(`Bolo de festa com história\n\n${COPY}`, { origem: { ...origem, liberado: null } }).retida, true, 'sem liberar, não vai');
  const lacuna = paraCliente(`Entrega em [PREENCHER: prazo]\n\n${COPY}`, { origem });
  assert.deepEqual([lacuna.retida, lacuna.motivo], [true, guia.MOTIVOS.lacuna]);
});
