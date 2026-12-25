'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const acoes = require('../src/core/acoes');
const projetos = require('../src/core/projetos');
const propostas = require('../src/core/propostas');
const clientes = require('../src/core/clientes');
const agenda = require('../src/core/agenda');
const google = require('../src/core/google');
const { MARCA } = require('../src/core/marca');

function cenario({ comGoogle = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'design-fim-'));
  if (comGoogle) {
    fs.writeFileSync(
      google.arquivo(dir),
      JSON.stringify({ clientId: 'x', clientSecret: 'y', refreshToken: 'r', accessToken: 'tok', expiraEm: Date.now() + 3600000, escopo: 'https://www.googleapis.com/auth/drive.file' }),
      { mode: 0o600 },
    );
  }
  const base = {};
  const p = propostas.criar(base, { cliente: 'Helena Exemplo', empresa: 'Lume', marcados: [{ id: 'logo' }], em: '2026-09-10' });
  acoes.confirmar(base, p.numero, { fechouPorFora: true });
  const projeto = projetos.garantir(base)[0];
  return { base, dir, proposta: p, projeto };
}

test('finaliza sem Google: encerra, registra a entrega e começa o pós-venda', async () => {
  const { base, dir, projeto, proposta } = cenario();
  try {
    for (const d of projeto.demandas) projetos.mover(base, projeto.id, d.id, 'pronto', { em: '2026-09-18T10:00' });
    const r = await acoes.finalizarProjeto(base, projeto.id, { diretorioDados: dir, marca: MARCA, hoje: '2026-09-18', em: '2026-09-18T11:00' });

    assert.strictEqual(r.projeto.status, 'concluido');
    assert.strictEqual(r.entrega.em, '2026-09-18T11:00');
    assert.deepStrictEqual(r.toques.map((t) => t.tipo), agenda.CADENCIA_POS_VENDA);
    assert.strictEqual(r.toques[0].quando, '2026-09-25', 'o depoimento conta da ENTREGA, não do pagamento');
    assert.strictEqual(clientes.buscar(base, proposta.clienteId).etapa, 'pos-venda');
    assert.match(r.mensagem.texto, /arquivos finais estão prontos/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('avisa o que está em aberto, mas encerra assim mesmo', async () => {
  const { base, dir, projeto } = cenario();
  try {
    projetos.mover(base, projeto.id, projeto.demandas[0].id, 'com-cliente', { em: '2026-09-18T10:00' });
    propostas.registrarPagamento(base, projeto.propostaNumero, { parte: 'sinal', valor: 200, em: '2026-09-11' });

    const avisos = acoes.avisosDeFinalizar(base, projeto, { hoje: '2026-09-18' });
    assert.ok(avisos.some((a) => /demandas ainda não estão prontas/.test(a)));
    assert.ok(avisos.some((a) => /esperando resposta do cliente/.test(a)));
    assert.ok(avisos.some((a) => /faltam R\$ 300,00 a receber/.test(a)));

    const r = await acoes.finalizarProjeto(base, projeto.id, { diretorioDados: dir, marca: MARCA, hoje: '2026-09-18', em: '2026-09-18T11:00' });
    assert.strictEqual(r.projeto.status, 'concluido', 'o app avisa, quem decide é ele');
    assert.deepStrictEqual(r.entrega.avisos, avisos, 'o que estava em aberto fica registrado na entrega');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('finalizar duas vezes é recusado, com a data da primeira', async () => {
  const { base, dir, projeto } = cenario();
  try {
    await acoes.finalizarProjeto(base, projeto.id, { diretorioDados: dir, marca: MARCA, hoje: '2026-09-18', em: '2026-09-18T11:00' });
    await assert.rejects(
      () => acoes.finalizarProjeto(base, projeto.id, { diretorioDados: dir, marca: MARCA, hoje: '2026-09-19' }),
      /já foi finalizado em 2026-09-18/,
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('com o Drive ligado, o material final vai para "Entrega Final" dentro da pasta do projeto', async (t) => {
  const { base, dir, projeto } = cenario({ comGoogle: true });
  const arquivo = path.join(dir, 'manual-da-marca.pdf');
  fs.writeFileSync(arquivo, 'pdf de mentira');

  const criadas = [];
  t.mock.method(globalThis, 'fetch', async (url, opcoes = {}) => {
    const u = String(url);
    if (u.includes('/upload/drive')) {
      return { ok: true, status: 200, json: async () => ({ id: 'arq1', name: 'manual-da-marca.pdf', webViewLink: 'https://drive/arq1' }) };
    }
    if ((opcoes.method || 'GET') === 'GET') return { ok: true, status: 200, json: async () => ({ files: [] }) };
    const corpo = JSON.parse(opcoes.body);
    criadas.push(corpo.name);
    return { ok: true, status: 200, json: async () => ({ id: `id${criadas.length}`, name: corpo.name, webViewLink: `https://drive/id${criadas.length}` }) };
  });

  try {
    const r = await acoes.finalizarProjeto(base, projeto.id, { diretorioDados: dir, marca: MARCA, arquivos: [arquivo], hoje: '2026-09-18', em: '2026-09-18T11:00' });

    assert.ok(criadas.includes('Entrega Final'));
    assert.ok(criadas.includes('Identidade Visual'), 'o projeto de marca mora no apoio da marca');
    assert.deepStrictEqual(r.subidos, [{ nome: 'manual-da-marca.pdf', url: 'https://drive/arq1' }]);
    assert.match(r.entrega.pastaUrl, /^https:\/\/drive\.google\.com\/drive\/folders\//);
    assert.match(r.mensagem.texto, /drive\.google\.com/, 'a mensagem de entrega leva o link da pasta');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
