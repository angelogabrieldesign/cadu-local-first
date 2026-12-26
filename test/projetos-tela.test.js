'use strict';

/** Projetos e tarefas na janela: as funções REAIS, recortadas de `app.js`. O caminho dos cliques está no `teste:tela`. */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const APP = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'render', 'app.js'), 'utf8');
const trecho = (ini, fim) => {
  const i = APP.indexOf(ini);
  const j = APP.indexOf(fim, i);
  assert.ok(i >= 0 && j > i, `achei "${ini}" em app.js`);
  return APP.slice(i, j + fim.length);
};
const funcao = (nome) => trecho(`function ${nome}(`, '\n}\n');

/** Um campo de mentira: guarda valor e ouvintes. */
const campo = (value = '') => ({ value, ouvintes: {}, addEventListener(tipo, f) { this.ouvintes[tipo] = f; }, avisar(tipo) { if (this.ouvintes[tipo]) this.ouvintes[tipo](); } });

test('a situação do projeto sai das tarefas: revisão e ajuste também são produção', () => {
  const fase = new Function(`${funcao('faseDoProjeto')}; return faseDoProjeto;`)();
  const p = (...etapas) => ({ demandas: etapas.map((etapa) => ({ etapa })), andamento: { total: etapas.length, prontas: etapas.filter((e) => e === 'pronto').length } });
  const casos = [[[], 0], [['a-fazer'], 0], [['fazendo', 'com-cliente'], 1], [['revisao'], 1], [['ajustes', 'com-cliente'], 1], [['com-cliente', 'a-fazer'], 2], [['pronto', 'a-fazer'], 1], [['pronto', 'pronto'], 3]];
  for (const [etapas, esperada] of casos) assert.equal(fase(p(...etapas)), esperada, etapas.join(' + ') || 'sem tarefa');
});

test('o número de cada filtro é o tamanho da lista que ele abre, e pronta não conta como aberta', () => {
  const filtroProjetos = { tarefa: 'designer:g1' };
  const filtros = new Function('filtroProjetos', `${trecho('const FILTROS_DE_TAREFA = [', '\n];\n')}${funcao('filtrosDeTarefa')}; return filtrosDeTarefa;`)(filtroProjetos);
  const d = {
    hoje: '2026-08-18',
    rotulos: { ajustes: 'Ajustes pedidos' },
    equipe: [{ id: 'g1', nome: 'João' }],
    todasDemandas: [
      { id: 'a', etapa: 'a-fazer', prazo: '2026-08-18', designerId: null },
      { id: 'b', etapa: 'ajustes', prazo: null, designerId: 'g1' },
      { id: 'c', etapa: 'pronto', prazo: '2026-08-01', designerId: 'g1' },
    ],
  };
  const ids = () => Object.fromEntries(filtros(d).map((x) => [x.valor, x.lista.map((t) => t.id).join('')]));
  assert.deepEqual(ids(), { todas: 'ab', hoje: 'a', comigo: 'a', designers: 'b', 'sem-prazo': 'b', prontas: 'c', 'designer:g1': 'b' });
  filtroProjetos.tarefa = 'etapa:ajustes';
  assert.equal(ids()['etapa:ajustes'], 'b', 'a etapa que veio da Operação');
  filtroProjetos.tarefa = 'designer:quem-saiu';
  assert.equal(ids().todas, 'ab');
  assert.equal(filtroProjetos.tarefa, 'todas', 'filtro que não existe mais volta ao começo');
});

test('os números da Operação caem no filtro certo', () => {
  const f = { aberto: 'pj1', busca: 'x' };
  const ir = new Function('filtroProjetos', 'irPara', `${funcao('irParaOperacao')}; return irParaOperacao;`)(f, () => {});
  for (const [filtro, tarefa] of [[{ atrasadas: true }, 'atrasadas'], [{ hoje: true }, 'hoje'], [{ etapa: 'com-cliente' }, 'etapa:com-cliente'], [{ etapa: 'revisao' }, 'etapa:revisao']]) {
    ir({ destino: 'projetos', filtro });
    assert.deepEqual([f.visao, f.tarefa, f.aberto, f.busca], ['tarefas', tarefa, null, ''], tarefa);
    if (tarefa.startsWith('etapa:')) assert.ok(APP.includes(`['${tarefa}',`), 'com botão próprio');
  }
  ir({ destino: 'projetos' });
  assert.equal(f.visao, 'projetos');
});

test('quem faz: o nome livre vai depois de tirar o designer, que o apagaria; com designer, o nome não vai', async () => {
  const feitas = [];
  const gravar = new Function('chamar', `return async ${funcao('gravarQuemFaz')}`)(async (canal, d) => { feitas.push([canal, d.designerId === undefined ? d.campos.responsavel : d.designerId, d.custo]); });
  const rodar = async (...a) => { feitas.length = 0; await gravar('p', 'd', ...a); return feitas.slice(); };
  assert.deepEqual(await rodar({ designerId: null, responsavel: 'Gráfica' }, 'g1'), [['projetoAtribuir', null, undefined], ['projetoEditarDemanda', 'Gráfica', undefined]]);
  assert.deepEqual(await rodar({ designerId: 'g1', responsavel: '' }), [['projetoAtribuir', 'g1', undefined]], 'sem custo: o núcleo usa o valor da pessoa');
  assert.deepEqual(await rodar({ designerId: null, responsavel: 'Gráfica' }), [['projetoEditarDemanda', 'Gráfica', undefined]]);
  assert.deepEqual(await rodar({ designerId: null, responsavel: 'Gráfica' }, null, '80,50'), [['projetoAtribuir', null, '80,50'], ['projetoEditarDemanda', 'Gráfica', undefined]], 'mudar o valor não apaga o nome');
});

test('a pergunta curta entrega o que foi escrito, e não o nulo de quem fecha a gaveta', async () => {
  const visto = { avisos: [], voltou: 0 };
  let aoFechar;
  const h = (tag, attrs, ...filhos) => Object.assign(campo((attrs && attrs.value) || ''), { tag, attrs, filhos: filhos.flat(Infinity), focus() {}, click() { this.avisar('click'); }, checked: Boolean(attrs && attrs.checked) });
  let pe;
  const fechar = () => { const f = aoFechar; aoFechar = null; if (f) f(); };
  const perguntar = new Function('h', 'icone', 'fecharGaveta', 'voltarGaveta', 'abrirGaveta', 'aviso', 'ligarRascunho', 'avisoDeRascunho', 'setTimeout', `${funcao('perguntar')}; return perguntar;`)(
    h, () => null, fechar, () => { visto.voltou += 1; fechar(); }, (g) => { aoFechar = g.aoFechar; pe = g.pe; visto.miolo = g.miolo; }, (t) => visto.avisos.push(t), null, null, () => {});
  const campos = (el, tag) => (el && el.filhos ? [...(el.tag === tag ? [el] : []), ...el.filhos.flatMap((x) => campos(x, tag))] : []);

  const resposta = perguntar({ titulo: 'Devolver', rotulo: 'O quê?', multilinha: true });
  campos({ filhos: visto.miolo }, 'textarea')[0].value = 'ficou pesado';
  pe[1].click();
  assert.equal(await resposta, 'ficou pesado');
  const desistiu = perguntar({ titulo: 'Devolver', rotulo: 'O quê?' });
  fechar();
  assert.equal(await desistiu, null);

  const varias = perguntar({ titulo: 'Mandar', rotulo: 'Recado', permitirVazio: true, voltar: true, escolha: { rotulo: 'O que vai', opcoes: [['a', 'A']], valor: ['a'], falta: 'Marque uma' } });
  const caixa = campos({ filhos: visto.miolo }, 'input')[0];
  caixa.checked = false;
  caixa.avisar('change');
  pe[1].click();
  assert.deepEqual(visto.avisos, ['Marque uma'], 'sem nada marcado não manda');
  caixa.checked = true;
  caixa.avisar('change');
  pe[1].click();
  assert.deepEqual(await varias, { texto: '', escolhas: ['a'] });
  assert.equal(visto.voltou, 1, 'e volta para a ficha de baixo');
});

test('o rascunho devolve só o que a pessoa mexeu, mesmo se o valor mudou ao trocar quem faz', () => {
  const guardado = new Map();
  const guardaLocal = { ler: (k) => guardado.get(k) || null, gravar: (k, v) => guardado.set(k, JSON.parse(JSON.stringify(v))), apagar: (k) => guardado.delete(k) };
  const ligar = new Function('guardaLocal', `${funcao('ligarRascunho')}; return ligarRascunho;`)(guardaLocal);
  const abrir = (descricao, custo, titulo = 'Logo') => { const c = { titulo: campo(titulo), descricao: campo(descricao), custo: campo(custo) }; return { c, r: ligar('k', c, { mudamPorFora: ['custo'] }) }; };
  const antes = abrir('', '');
  antes.c.descricao.value = 'texto por salvar';
  antes.r.agora();
  const depois = abrir('', '120');
  assert.deepEqual([depois.c.descricao.value, depois.c.custo.value, depois.r.recuperado], ['texto por salvar', '120', true]);
  const mudouFora = abrir('', '120', 'Outro título');
  assert.deepEqual([mudouFora.c.descricao.value, guardado.size], ['', 0], 'a tarefa mudou em outro lugar: o rascunho velho não volta');
});

test('o que o núcleo chama de demanda chega à tela como tarefa, menos o que é da pessoa', () => {
  const emTarefas = new Function(`${trecho('const emTarefas = ', ';\n')} return emTarefas;`)();
  assert.equal(emTarefas('Demanda "Pauta de demandas" apagada; 2 demandas'), 'Tarefa "Pauta de demandas" apagada; 2 tarefas');
  assert.equal(emTarefas(null), '');
  assert.match(APP, /throw new Error\(emFala\(r\.erro\)\)/);

  const emFala = new Function(`${trecho('const emTarefas = ', ';\n')}${funcao('emFala')} return emFala;`)();
  assert.equal(emFala('Lia — 2 demandas — atrasadas'), 'Lia: 2 tarefas, atrasadas', 'erro e resposta saem sem travessão');
  assert.equal(emFala('valor inválido: "a — b" — escreva um número'), 'valor inválido: "a — b", escreva um número', 'e o que é da pessoa fica');
  assert.equal(emFala('toque "t9" não encontrado — veja com: toque lista'), 'toque "t9" não encontrado', 'comando de terminal não chega à tela');
  assert.match(emFala('a conta do Google ainda não está conectada — rode: google conectar'), /Ajustes, na aba Contas ligadas/);
  const codigo = APP.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  // O campo do Biel tem esse nome lá; os outros são canal, chave de rascunho ou tipo de pendência.
  const textos = [...codigo.matchAll(/'([^'\n]*)'|`([^`\n]*)`/g)].map((m) => (m[1] ?? m[2]).replace(/\$\{[^}]*\}/g, '')).filter((t) => /\bdemandas?\b/i.test(t) && !/^(nova-)?demanda:?:?$/.test(t));
  assert.deepEqual(textos, ['Link copiado. No Biel, cole em "Editar espaços", no campo da pasta das demandas']);
});

test('montar o mês e colar conteúdo só em social media; nada dos agentes nem das funções que ficaram de fora', () => {
  const pagina = funcao('paginaDoProjeto');
  assert.match(pagina, /p\.tipo === 'social' \? h\('div'[\s\S]*?montarMes\(p[\s\S]*?colarConteudo\(p\)[\s\S]*?\) : null/);
  assert.equal(pagina.match(/montarMes\(/g).length, 1);
  for (const fora of ['Próximos passos', 'Escrever textos', 'Textos escritos', 'Análise do caminho', 'Montar a semana', 'Ideias de post', 'Cobrar resposta']) assert.ok(!APP.includes(fora), fora);
});

test('abrir o projeto por um briefing cai na aba dele, com o cartão à vista; sem briefing, nas tarefas', async () => {
  const f = {};
  const vistos = [];
  const documento = { getElementById: (id) => ({ scrollIntoView: () => vistos.push([id, f.aba]) }) };
  const abrir = new Function('fecharGaveta', 'filtroProjetos', 'irPara', 'document', `return async ${funcao('abrirProjeto')}`)(() => {}, f, async (t) => vistos.push([t, f.aba]), documento);
  await abrir('pj1', 'b2');
  assert.deepEqual(vistos, [['projetos', 'briefing'], ['briefing-b2', 'briefing']]);
  await abrir('pj1');
  assert.deepEqual([f.aberto, f.aba, vistos.length], ['pj1', 'tarefas', 3]);
});
