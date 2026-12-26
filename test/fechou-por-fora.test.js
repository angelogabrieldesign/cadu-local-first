'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

/**
 * `registrarVenda()` chamava `arrumarCliente()` — que chama `arrumarProjeto()` — antes da linha
 * do `const arrumarProjeto`. Isso é `ReferenceError` (zona morta do `const`), a função morria
 * antes do `abrirGaveta` e o botão não fazia nada: o erro só aparecia no console.
 *
 * `app.js` roda na janela, sem `require`: o teste recorta a função REAL e roda com um DOM
 * mínimo, como `test/gaveta.test.js`. O cliente da lista tem projeto aberto, então o caminho
 * que quebrava (`arrumarProjeto` montando as opções) é exercido de verdade.
 */
function funcao(fonte, nome) {
  const ini = fonte.indexOf(`async function ${nome}(`);
  const fim = fonte.indexOf('\n}\n', ini);
  assert.ok(ini >= 0 && fim > ini, `${nome} existe em app.js`);
  return fonte.slice(ini, fim + 3);
}

function montar(opcoes) {
  const fonte = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'render', 'app.js'), 'utf8');
  const el = (tag, attrs = {}, filhos = []) => ({
    tag, attrs, filhos, hidden: false, value: attrs.value || '',
    replaceChildren(...f) { this.filhos = f; if (this.tag === 'select' && f[0]) this.value = f[0].value; },
    addEventListener(tipo, fn) { this[`on${tipo}`] = fn; },
    focus() {},
  });
  const h = (tag, attrs = {}, ...filhos) => {
    const e = el(tag, attrs, filhos.flat());
    if (tag === 'option') e.value = attrs.value;
    if (tag === 'select' && e.filhos[0]) e.value = e.filhos[0].value;
    return e;
  };
  const abertas = [];
  const avisos = [];
  const vendas = [];
  const registrarVenda = new Function(
    'h', 'chamar', 'abrirGaveta', 'aviso', 'icone', 'real', 'executar', 'fecharGaveta', 'recarregar', 'grupo', 'abreEFecha',
    `${funcao(fonte, 'registrarVenda')}\nreturn registrarVenda;`,
  )(h, async (canal, dados) => { if (canal === 'vendaRegistrar') vendas.push(dados); return opcoes; }, (g) => abertas.push(g), (m, t) => avisos.push([m, t]), () => null, (v) => `R$ ${v}`, (_b, fn) => { fn(); return Promise.resolve(); }, () => {}, () => {}, (_t, ...f) => el('section', {}, f.flat()), (_t, ...f) => el('details', {}, f.flat()));
  return { registrarVenda, abertas, avisos, vendas };
}

const OPCOES = {
  clientes: [{ id: 'c1', nome: 'Iara Santos', empresa: 'Casa Iaiá', marcas: [{ id: 'm1', nome: 'Casa Iaiá' }], projetos: [{ id: 'pj3', nome: 'Identidade visual — Casa Iaiá' }] }],
  servicos: [{ id: 'logo', nome: 'Logo', preco: 500 }],
};

test('Fechou por fora: a gaveta abre (sem ReferenceError) e o cliente com projeto mostra o campo Projeto', async () => {
  const g = montar(OPCOES);
  await g.registrarVenda();
  assert.equal(g.abertas.length, 1, 'a gaveta abriu');
  assert.equal(g.abertas[0].titulo, 'Registrar venda');

  // o seletor de cliente é o primeiro select da primeira seção; escolher o cliente com projeto
  const achar = (no, f) => { if (!no || typeof no !== 'object') return null; if (f(no)) return no; for (const x of no.filhos || []) { const r = achar(x, f); if (r) return r; } return null; };
  const miolo = { filhos: g.abertas[0].miolo };
  const cliente = achar(miolo, (n) => n.tag === 'select' && (n.filhos || []).some((o) => o.value === 'c1'));
  const campoProjeto = achar(miolo, (n) => n.tag === 'label' && n.filhos[0] === 'Projeto');
  assert.ok(cliente && campoProjeto, 'os campos existem');
  assert.equal(campoProjeto.hidden, true, 'cliente novo: sem projeto para ligar');
  cliente.value = 'c1';
  cliente.onchange();
  assert.equal(campoProjeto.hidden, false, 'cliente com projeto aberto: aparece o campo Projeto');
  assert.deepEqual(campoProjeto.filhos[1].filhos.map((o) => o.value), ['', 'pj3']);
});

test('cliente com várias marcas: nenhuma vem escolhida, e a venda espera a escolha', async () => {
  const g = montar({ ...OPCOES, clientes: [{ id: 'c1', nome: 'Iara Santos', empresa: 'Casa Iaiá', marcas: [{ id: 'm1', nome: 'Casa Iaiá' }, { id: 'm2', nome: 'Doces da Iara' }], projetos: [] }] });
  await g.registrarVenda();
  const todos = (no, f) => (!no || typeof no !== 'object' ? [] : [...(f(no) ? [no] : []), ...(no.filhos || []).flatMap((x) => todos(x, f))]);
  const miolo = { filhos: g.abertas[0].miolo };
  const cliente = todos(miolo, (n) => n.tag === 'select' && (n.filhos || []).some((o) => o.value === 'c1'))[0];
  cliente.value = 'c1';
  cliente.onchange();
  const marca = todos(miolo, (n) => n.tag === 'label' && n.filhos[0] === 'Empresa')[0].filhos[1];
  const registrar = g.abertas[0].pe[0];
  registrar.onclick();
  assert.equal(marca.value, '');
  assert.deepEqual(g.vendas, []);
  assert.match(g.avisos[0][0], /Escolha para qual empresa/);
  marca.value = 'm2';
  registrar.onclick();
  assert.equal(g.vendas[0].marcaId, 'm2');
});
