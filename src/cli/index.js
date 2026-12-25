#!/usr/bin/env node
'use strict';

/**
 * O app de design por linha de comando.
 *
 * CLI antes da UI: o núcleo funciona inteiro aqui antes de qualquer tela existir. A tela
 * vai desenhar o que estes comandos já resolvem — nunca decidir nada que eles não decidam.
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const store = require('../core/store/base');
const tempo = require('../core/tempo');
const servicos = require('../core/servicos');
const propostas = require('../core/propostas');
const direta = require('../core/direta');
const pagina = require('../core/pagina');
const publicacao = require('../core/publicacao');
const portfolio = require('../core/portfolio');
const funil = require('../core/funil');
const clientes = require('../core/clientes');
const modelosProposta = require('../core/modelos-proposta');
const contrato = require('../core/contrato');
const { MARCA } = require('../core/marca');
const nuvemModulo = require('../core/nuvem');
const imagens = require('../core/imagens');
const importar = require('../core/importar');
const acoes = require('../core/acoes');
const followup = require('../core/followup');
const previa = require('../core/previa');
const documentos = require('../core/documentos');
const assistente = require('../core/assistente');
const pessoal = require('../core/pessoal');
const briefing = require('../core/briefing');
const aReceber = require('../core/a-receber');
const reunioes = require('../core/reunioes');
const google = require('../core/google');
const paginaBriefing = require('../core/pagina-briefing');
const agenda = require('../core/agenda');
const contratos = require('../core/contratos');
const projetos = require('../core/projetos');
const designers = require('../core/designers');
const aprovacao = require('../core/aprovacao');
const drive = require('../core/drive');
const apresentacao = require('../core/apresentacao');
const perguntas = require('../core/perguntas');
const conteudo = require('../core/conteudo');
const memoria = require('../core/memoria');
const painel = require('../core/painel');
const retratos = require('../core/retratos');
const pix = require('../core/pix');
const referencias = require('../core/referencias');
const delegacao = require('../core/delegacao');
const logo = require('../core/logo');
const loops = require('../core/loops');
const videoLogo = require('../core/video-logo');

const RAIZ_APP = path.resolve(__dirname, '..', '..');
const real = propostas.real;

function opcoes(args) {
  const o = {};
  const soltos = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith('--')) {
      const chave = a.slice(2);
      const proximo = args[i + 1];
      const valor = proximo === undefined || proximo.startsWith('--') ? true : proximo;
      if (valor !== true) i++;
      // A mesma chave repetida vira lista: é assim que uma proposta recebe vários --servico
      if (chave in o) o[chave] = [].concat(o[chave], valor);
      else o[chave] = valor;
    } else soltos.push(a);
  }
  return { o, soltos };
}

const lista = (v) => [].concat(v ?? []).filter((x) => x !== true);
const valorDe = (v) => (v === true ? undefined : v);

const carregarBase = () => acoes.abrirBase(store);

function comBase(fn) {
  const base = carregarBase();
  const r = fn(base);
  store.salvar(base);
  return r;
}

/** `logo` ou `logo=250` — o valor só vale em proposta personalizada. */
function marcadoDoTexto(t) {
  const [id, valor] = String(t).split('=');
  return { id: id.trim(), valor: valor === undefined ? undefined : valor.trim() };
}

/** `--bloco "Título|item|item"`, repetível. Sem nenhum, `null` — o serviço usa --inclui. */
function blocosDoTexto(v) {
  const textos = lista(v);
  if (!textos.length) return null;
  return textos.map((t) => { const [titulo, ...itens] = String(t).split('|'); return { titulo, itens }; });
}

function extraDoTexto(t) {
  const partes = String(t).split('|');
  if (partes.length >= 3) {
    const por = partes.pop();
    const valor = partes.pop();
    return { nome: partes.join('|'), valor, por };
  }
  const valor = partes.pop();
  return { nome: partes.join('|'), valor };
}

// ── Cloudflare ─────────────────────────────────────────────────────────────

// O mesmo código da tela (src/core/nuvem.js): a CLI e o app publicam, sincronizam e retiram igual.
const nuvem = nuvemModulo.criar({ rodar: nuvemModulo.rodarWrangler(RAIZ_APP), marca: MARCA });

// ── serviços ───────────────────────────────────────────────────────────────

function cmdServico([sub, ...resto]) {
  const { o, soltos } = opcoes(resto);

  if (!sub || sub === 'lista') {
    const base = carregarBase();
    const todos = servicos.listar(base, { todos: Boolean(o.todos) });
    console.log('\n  serviços da tabela — valor sugerido:');
    const grupos = new Map();
    for (const s of todos) {
      const g = s.categoria || 'Sem categoria';
      if (!grupos.has(g)) grupos.set(g, []);
      grupos.get(g).push(s);
    }
    for (const [g, itens] of grupos) {
      console.log(`\n  ${g.toUpperCase()}`);
      for (const s of itens) {
        const marca = [s.provisorio ? 'provisório' : '', s.ativo === false ? 'fora da tabela' : ''].filter(Boolean).join(', ');
        const mes = s.recorrencia === 'mensal';
        const preco = (s.aPartirDe ? 'a partir de ' : '') + real(s.preco) + (mes ? '/mês' : '');
        console.log(`  ${s.id.padEnd(24)} ${preco.padStart(26)}  ${String(s.prazoDias).padStart(2)} dias  ${s.nome}${marca ? `  (${marca})` : ''}`);
      }
    }
    console.log('\n  numa proposta, uma categoria como "a consultar":  --outros "Material gráfico,Criação de site"');
    if (todos.some((s) => s.provisorio)) {
      console.log('\n  ⚠ provisório = preço ainda não confirmado. Confirme com: servico editar <id> --preco 350');
    }
    console.log('');
    return;
  }

  if (sub === 'novo') {
    const s = comBase((base) =>
      servicos.criar(base, { nome: valorDe(o.nome), preco: valorDe(o.preco), prazoDias: valorDe(o.prazo), resumo: valorDe(o.resumo), inclui: valorDe(o.inclui), modelo: valorDe(o.modelo), mensal: Boolean(o.mensal), blocos: blocosDoTexto(o.bloco), categoria: valorDe(o.categoria), aPartirDe: Boolean(o['a-partir-de']), id: valorDe(o.id) }),
    );
    console.log(`\n✓ ${s.nome} (${s.id}) · ${s.aPartirDe ? 'a partir de ' : ''}${real(s.preco)}${s.recorrencia === 'mensal' ? '/mês' : ''} · ${s.prazoDias} ${s.prazoDias === 1 ? 'dia útil' : 'dias úteis'}${s.categoria ? ` · ${s.categoria}` : ''}\n`);
    return;
  }

  if (sub === 'editar') {
    const campos = {};
    const mapa = { nome: 'nome', preco: 'preco', prazo: 'prazoDias', resumo: 'resumo', inclui: 'inclui', modelo: 'modelo' };
    for (const [opcao, campo] of Object.entries(mapa)) if (valorDe(o[opcao]) !== undefined) campos[campo] = o[opcao];
    if (blocosDoTexto(o.bloco)) campos.blocos = blocosDoTexto(o.bloco);
    if (o.mensal) campos.mensal = true;
    if (o['valor-unico']) campos.mensal = false;
    if (valorDe(o.categoria) !== undefined) campos.categoria = o.categoria;
    if (o['a-partir-de']) campos.aPartirDe = true;
    if (o['valor-fechado']) campos.aPartirDe = false;
    const s = comBase((base) => servicos.editar(base, soltos[0], campos));
    console.log(`\n✓ ${s.nome} (${s.id}) · ${real(s.preco)} · ${s.prazoDias} dias úteis${s.provisorio ? ' · ainda provisório' : ''}\n`);
    return;
  }

  if (sub === 'remover') {
    const s = comBase((base) => servicos.desativar(base, soltos[0]));
    console.log(`\n✓ ${s.nome} saiu da tabela. As propostas que já o usaram não mudam.\n`);
    return;
  }

  throw new Error(`comando desconhecido: servico ${sub}`);
}

// ── propostas ──────────────────────────────────────────────────────────────

// O servidor é o mesmo da tela (src/core/previa.js); aqui só a rota "/" com esta proposta.
function servirPrevia(p, { porta = 8788, abrir = true } = {}) {
  const servidor = previa.criar({ raiz: RAIZ_APP, paginaDe: (caminho) => (caminho === '/' ? { corpo: pagina.html(p, { hoje: tempo.hoje(), raiz: '/' }) } : null) });
  servidor.listen(porta, '127.0.0.1', () => {
    const url = `http://127.0.0.1:${porta}/`;
    console.log(`\n✓ prévia de ${p.numero} em ${url}`);
    if (!pagina.numeroWa(MARCA.whatsapp)) console.log('  ⚠ sem WhatsApp configurado, a página não mostra o botão de confirmar');
    console.log('  Ctrl+C para fechar\n');
    if (abrir && process.platform === 'darwin') execFileSync('open', [url]);
  });
  servidor.on('error', (erro) => {
    console.error(`\n✗ não consegui abrir a prévia na porta ${porta}: ${erro.code === 'EADDRINUSE' ? 'já tem outra prévia aberta — feche-a ou use --porta 8789' : erro.message}\n`);
    process.exitCode = 1;
  });
  return servidor;
}

const importarImagem = (origem, destino) => imagens.importar(origem, destino, { raiz: RAIZ_APP });

const AVISO_SITE = '  ⚠ imagem nova só aparece no link do cliente depois de: site publicar';

async function cmdPortfolio([sub, ...resto]) {
  const { o, soltos } = opcoes(resto);

  if (!sub || sub === 'lista') {
    const itens = portfolio.listar(carregarBase(), { todos: Boolean(o.todos) });
    console.log('\n  portfólio, na ordem em que aparece na proposta:\n');
    itens.forEach((x, i) => {
      console.log(`  ${String(i + 1).padStart(2)}. ${x.id.padEnd(14)} ${x.tipo.padEnd(7)} ${x.nome}${x.ativo === false ? '  (fora)' : ''}`);
      for (const l of x.links || []) console.log(`${''.padStart(29)}${l.rede}: ${l.url}`);
      if (x.tipo === 'site') console.log(`${''.padStart(29)}${x.url}${x.imagens.length ? '' : '  (sem print: portfolio site --id ' + x.id + ' --refazer)'}`);
    });
    console.log('\n  numa proposta só com alguns:  proposta nova ... --portfolio marca-a,marca-b\n');
    return;
  }

  if (sub === 'novo') {
    const nome = valorDe(o.nome);
    const id = portfolio.idDe(valorDe(o.id) || nome || '');
    if (!id) throw new Error('uso: portfolio novo --nome "Projeto" --imagem arte.jpg   ou   --fotos "a.png|b.png" --texto "parágrafo|parágrafo"');
    const base = carregarBase();
    if (portfolio.listar(base, { todos: true }).some((x) => x.id === id)) throw new Error(`já existe um projeto com o id "${id}"`);
    let item;
    if (valorDe(o.imagem)) {
      const src = importarImagem(o.imagem, `img/portfolio/${id}`);
      item = portfolio.criar(base, { id, nome, tipo: 'imagem', imagens: [src] });
    } else {
      const fotos = String(valorDe(o.fotos) || '').split('|').filter(Boolean).map((f, i) => importarImagem(f.trim(), `img/portfolio/${id}-${i + 1}`));
      const cabecalho = valorDe(o.logo) ? importarImagem(o.logo, `img/portfolio/${id}-logo`) : null;
      item = portfolio.criar(base, { id, nome, tipo: 'ficha', imagens: fotos, cabecalho, texto: String(valorDe(o.texto) || '').split('|') });
    }
    if (valorDe(o.posicao)) portfolio.mover(base, item.id, o.posicao);
    store.salvar(base);
    console.log(`\n✓ ${item.nome} (${item.id}) entrou no portfólio`);
    console.log(`${AVISO_SITE}\n`);
    return;
  }

  if (sub === 'site') {
    let item;
    if (o.refazer) {
      const id = valorDe(o.id) || soltos[0];
      if (!id) throw new Error('qual site?  portfolio site --id feira-exemplo --refazer');
      item = portfolio.buscar(carregarBase(), id);
      if (item.tipo !== 'site') throw new Error(`"${item.nome}" não é um site — o print é só do tipo site`);
    } else {
      if (!valorDe(o.nome) || !valorDe(o.url)) throw new Error('uso: portfolio site --nome "Feira Exemplo" --url https://feiraexemplo.example [--id feira]');
      item = comBase((base) => {
        const novo = acoes.novoSiteNoPortfolio(base, { nome: valorDe(o.nome), url: valorDe(o.url), id: valorDe(o.id) });
        if (valorDe(o.posicao)) portfolio.mover(base, novo.id, o.posicao);
        return novo;
      });
      console.log(`\n✓ ${item.nome} (${item.id}) entrou no portfólio`);
    }
    const r = await tirarPrint({ id: item.id, url: item.url, refazer: Boolean(o.refazer) });
    if (!r.pagina) {
      console.log('\n  ✗ sem print desta vez — o site não abriu:');
      for (const f of r.falhas) console.log(`    ${f.erro}`);
      console.log(`  tente de novo:  portfolio site --id ${item.id} --refazer\n`);
      process.exitCode = 1;
      return;
    }
    const atualizado = comBase((base) => acoes.usarPrintDoSite(base, item.id, r.pagina));
    console.log(`  ${r.refeito ? 'print novo' : 'print que já existia'}: site/${atualizado.imagens[0]}`);
    console.log(`${AVISO_SITE}\n`);
    return;
  }

  if (sub === 'behance') {
    const perfil = valorDe(soltos[0]) || (MARCA.redes.find((r) => r.rede === 'behance') || {}).url;
    const base = carregarBase();
    const itens = await importar.listarPerfilBehance(perfil);
    console.log(`\n  projetos em ${perfil}:\n`);
    for (const x of itens) {
      const dono = portfolio.daChave(base, x.chave);
      console.log(`  ${dono ? '✓' : '·'} ${x.nomeProvavel.padEnd(42)} ${dono ? `no portfólio: ${dono.id}` : x.url}`);
    }
    console.log('\n  trazer um:  portfolio importar <link> [--nome "Nome"]\n');
    return;
  }

  if (sub === 'importar') {
    const base = carregarBase();
    const lido = await importar.lerLink(soltos[0]);
    const item = await importar.projetoDoLink(base, { lido, nome: valorDe(o.nome), arquivo: valorDe(o.imagem), raiz: RAIZ_APP });
    if (valorDe(o.posicao)) portfolio.mover(base, item.id, o.posicao);
    store.salvar(base);
    console.log(`\n✓ ${item.nome} (${item.id}) entrou no portfólio, ligado a ${item.links[0].url}`);
    console.log(`${AVISO_SITE}\n`);
    return;
  }

  if (sub === 'vincular') {
    const url = soltos[1];
    const tipo = importar.tipoDeLink(url);
    if (!tipo || tipo === 'behance-perfil') throw new Error('uso: portfolio vincular <id> <link do projeto no Behance ou do post no Instagram>');
    const item = comBase((base) => portfolio.vincular(base, soltos[0], { url: importar.linkLimpo(url), chave: importar.chaveDoLink(url) }));
    console.log(`\n✓ ${item.nome} ligado a ${importar.linkLimpo(url)}\n`);
    return;
  }

  if (sub === 'remover') {
    const item = comBase((base) => portfolio.desativar(base, soltos[0]));
    console.log(`\n✓ ${item.nome} saiu do portfólio. Propostas já geradas continuam mostrando.\n`);
    return;
  }

  if (sub === 'voltar') {
    const item = comBase((base) => portfolio.reativar(base, soltos[0]));
    console.log(`\n✓ ${item.nome} voltou para o portfólio.\n`);
    return;
  }

  if (sub === 'mover') {
    const ordem = comBase((base) => portfolio.mover(base, soltos[0], soltos[1]));
    console.log(`\n✓ nova ordem: ${ordem.map((x) => x.id).join(', ')}\n`);
    return;
  }

  if (sub === 'apagar') {
    const base = carregarBase();
    const item = portfolio.apagar(base, soltos[0], { mesmoAssim: Boolean(o['mesmo-assim']) });
    store.salvar(base);
    console.log(`\n✓ "${item.nome}" saiu do portfólio\n`);
    return;
  }

  throw new Error(`comando desconhecido: portfolio ${sub}`);
}

// ── clientes ──────────────────────────────────────────────────

async function cmdCliente([sub, ...resto]) {
  const { o, soltos } = opcoes(resto);

  if (!sub || sub === 'lista') {
    const base = carregarBase();
    const lista = clientes.listar(base, { etapa: valorDe(o.etapa) });
    if (!lista.length) {
      console.log('\n  nenhum cliente ainda. Eles entram sozinhos ao gerar proposta, ou: cliente novo --nome "Nome"\n');
      return;
    }
    let etapa = null;
    for (const c of lista) {
      if (c.etapa !== etapa) {
        etapa = c.etapa;
        console.log(`\n  ${clientes.ROTULOS[etapa].toUpperCase()}`);
      }
      const ultimo = c.contatos.length ? ` · último contato ${tempo.curtaComAno(c.contatos[c.contatos.length - 1].em)}` : '';
      console.log(`  ${c.id.padEnd(5)} ${[c.nome, c.empresa].filter(Boolean).join(' · ').padEnd(34)} ${c.propostas.length ? `propostas: ${c.propostas.join(', ')}` : ''}${ultimo}`);
    }
    console.log('');
    return;
  }

  if (sub === 'novo') {
    const c = comBase((base) => clientes.criar(base, { nome: valorDe(o.nome), empresa: valorDe(o.empresa), contato: valorDe(o.contato), instagram: valorDe(o.instagram), cidade: valorDe(o.cidade), etapa: valorDe(o.etapa) || undefined, pessoal: Boolean(o.pessoal) }));
    console.log(`\n✓ ${c.nome}${c.empresa ? ` · ${c.empresa}` : ''} (${c.id}) entrou na lista, em "${clientes.ROTULOS[c.etapa]}"${c.pessoal ? ' · é você: os projetos dele nascem com a régua curta' : ''}\n`);
    return;
  }

  if (sub === 'editar') {
    const campos = {};
    for (const k of ['nome', 'empresa', 'contato', 'instagram', 'cidade', 'etapa']) if (valorDe(o[k]) !== undefined) campos[k] = o[k];
    if (o.pessoal !== undefined) campos.pessoal = o.pessoal !== 'nao' && o.pessoal !== false;
    const c = comBase((base) => clientes.editar(base, soltos[0], campos));
    console.log(`\n✓ ${c.nome}${c.empresa ? ` · ${c.empresa}` : ''} · ${clientes.ROTULOS[c.etapa]}\n`);
    return;
  }

  if (sub === 'ver') {
    const base = carregarBase();
    const c = clientes.buscar(base, soltos[0]);
    console.log(`\n  ${c.nome}${c.empresa ? ` · ${c.empresa}` : ''}  (${c.id}) — ${clientes.ROTULOS[c.etapa]}`);
    for (const [k, v] of [['contato', c.contato], ['instagram', c.instagram], ['cidade', c.cidade]]) if (v) console.log(`  ${k}: ${v}`);
    const suas = propostas.listar(base).filter((p) => p.clienteId === c.id);
    if (suas.length) {
      console.log('\n  propostas:');
      for (const p of suas) console.log(`  ${p.numero}  ${propostas.ESTADOS[p.estado].padEnd(21)} enviada ${tempo.curtaComAno(p.enviadaEm)}${p.escolha ? ` · escolheu ${p.escolha.opcao}` : ''}`);
    }
    if (c.contatos.length) {
      console.log('\n  contatos:');
      for (const k of c.contatos) console.log(`  ${tempo.curtaComAno(k.em)}  ${k.canal.padEnd(10)} ${k.nota}`);
    }
    if (c.notas.length) {
      console.log('\n  notas:');
      for (const n of c.notas) console.log(`  ${n.em.replace('T', ' ')}  ${n.texto}`);
    }
    console.log('');
    return;
  }

  if (sub === 'contato') {
    const base = carregarBase();
    const c = clientes.registrarContato(base, soltos[0], { canal: valorDe(o.canal) || 'whatsapp', nota: valorDe(o.nota), em: valorDe(o.em) || tempo.hoje() });
    store.salvar(base);
    const m = clientes.prospeccao(base);
    console.log(`\n✓ contato com ${c.nome} registrado · hoje ${m.hoje}/${m.metaHoje} · semana ${m.semana}/${m.metaSemana}\n`);
    return;
  }

  if (sub === 'marca' || sub === 'marcas') {
    const acao = sub === 'marcas' ? 'lista' : (soltos[0] || 'lista');
    const resto2 = sub === 'marcas' ? soltos : soltos.slice(1);

    if (acao === 'lista') {
      const base = carregarBase();
      const c = clientes.buscar(base, resto2[0] || valorDe(o.cliente));
      if (!(c.marcas || []).length) {
        console.log(`\n  ${c.nome} não tem marca cadastrada — é pessoa física, ou: cliente marca nova ${c.id} "Nome da marca"\n`);
        return;
      }
      console.log(`\n  marcas de ${c.nome}\n`);
      for (const m of c.marcas) {
        const propostasDela = propostas.garantir(base).filter((p) => p.marcaId === m.id && p.clienteId === c.id).map((p) => p.numero);
        console.log(`  ${m.id.padEnd(4)} ${m.nome.padEnd(28)} ${m.ativo === false ? '(arquivada)' : ''}${m.instagram ? ' ' + m.instagram : ''}${propostasDela.length ? `  propostas: ${propostasDela.join(', ')}` : ''}`);
      }
      console.log('');
      return;
    }

    if (acao === 'nova') {
      const base = carregarBase();
      const c = clientes.buscar(base, resto2[0]);
      const nome = resto2.slice(1).join(' ') || valorDe(o.nome);
      if (!nome) throw new Error('uso: cliente marca nova <id do cliente> "Nome da marca"');
      const m = clientes.garantirMarca(base, c.id, nome, { instagram: valorDe(o.instagram) });
      store.salvar(base);
      console.log(`\n✓ ${m.nome} (${m.id}) é marca de ${c.nome}\n`);
      return;
    }

    if (acao === 'editar') {
      const campos = {};
      for (const k of ['nome', 'instagram', 'observacao']) if (valorDe(o[k]) !== undefined) campos[k] = o[k];
      const m = comBase((base) => clientes.marcaEditar(base, resto2[0], resto2[1], campos));
      console.log(`\n✓ ${m.nome}\n`);
      return;
    }

    if (acao === 'arquivar' || acao === 'voltar') {
      const m = comBase((base) => clientes.marcaArquivar(base, resto2[0], resto2[1], { ativo: acao === 'voltar' }));
      console.log(`\n✓ ${m.nome} ${acao === 'voltar' ? 'de volta' : 'arquivada — o histórico fica'}\n`);
      return;
    }

    if (acao === 'apagar') {
      const m = comBase((base) => clientes.marcaApagar(base, resto2[0], resto2[1]));
      console.log(`\n✓ ${m.nome} apagada\n`);
      return;
    }

    throw new Error(`comando desconhecido: cliente marca ${acao}`);
  }

  if (sub === 'drive') {
    const base = carregarBase();
    const acao = soltos[0] === 'subir' ? 'subir' : 'pastas';
    const clienteId = soltos[acao === 'subir' ? 1 : 0] || valorDe(o.cliente);

    if (acao === 'pastas') {
      const r = await acoes.criarPastasDoCliente(base, clienteId, { diretorioDados: store.diretorioDados(), marcaId: valorDe(o.marca) });
      store.salvar(base);
      console.log(`\n✓ ${r.cliente.nome}${r.marca ? ` · ${r.marca.nome}` : ''}\n  ${r.pastas.url}\n`);
      for (const [nome, area] of Object.entries(r.pastas.areas)) {
        console.log(`  ${nome}`);
        for (const [filha, p] of Object.entries(area.filhas)) console.log(`    ${filha.padEnd(20)} ${p.url}`);
      }
      console.log('');
      return;
    }

    const arquivo = String(soltos[2] || '').replace(/^~/, os.homedir());
    const r = await acoes.subirParaODrive(base, clienteId, arquivo, {
      diretorioDados: store.diretorioDados(),
      onde: valorDe(o.onde) || 'identidade',
      marcaId: valorDe(o.marca),
      mes: valorDe(o.mes),
      dentro: valorDe(o.dentro),
      nome: valorDe(o.nome),
    });
    store.salvar(base);
    console.log(`\n✓ ${r.enviado.name} → ${r.onde}\n  ${r.enviado.webViewLink}\n`);
    return;
  }

  if (sub === 'nota') {
    const c = comBase((base) => clientes.anotar(base, soltos[0], soltos.slice(1).join(' ') || valorDe(o.texto)));
    console.log(`\n✓ nota salva em ${c.nome}\n`);
    return;
  }

  throw new Error(`comando desconhecido: cliente ${sub}`);
}

function cmdContatos() {
  const base = carregarBase();
  const m = clientes.prospeccao(base);
  const barra = (feito, meta) => (meta ? '█'.repeat(Math.min(feito, meta)) + '░'.repeat(Math.max(0, meta - feito)) : '—');
  console.log('\n  contatos — meta de ' + clientes.META_CONTATOS_DIA + ' por dia útil');
  console.log(`\n  hoje    ${barra(m.hoje, m.metaHoje)}  ${m.hoje}/${m.metaHoje}${m.metaHoje && m.hoje >= m.metaHoje ? '  ✓ meta do dia' : ''}`);
  console.log(`  semana  ${barra(m.semana, m.metaSemana)}  ${m.semana}/${m.metaSemana} (desde ${tempo.curtaComAno(m.desde)})`);
  const parados = clientes.listar(base).filter((c) => c.etapa === 'novo' || c.etapa === 'contato');
  if (parados.length) {
    console.log('\n  sem proposta ainda:');
    for (const c of parados) console.log(`  ${c.id.padEnd(5)} ${[c.nome, c.empresa].filter(Boolean).join(' · ').padEnd(34)} ${clientes.ROTULOS[c.etapa]}${c.contatos.length ? ` · último ${tempo.curtaComAno(c.contatos[c.contatos.length - 1].em)}` : ' · sem contato registrado'}`);
  }
  console.log('\n  registrar:  cliente contato <id> --canal whatsapp --nota "..."\n');
}

function cmdPerfil([sub, ...resto]) {
  const { soltos } = opcoes(resto);
  if (sub === 'foto') {
    // Sempre o mesmo nome: a página aponta para img/foto-perfil.png, e trocar a foto não
    // exige mexer em código nem em proposta nenhuma.
    const origem = soltos[0];
    if (!origem) throw new Error('uso: perfil foto caminho/da/foto.png');
    const temp = importarImagem(origem, 'img/foto-perfil-nova');
    const final = path.join(RAIZ_APP, 'site', 'img', 'foto-perfil.png');
    if (temp.endsWith('.png')) fs.copyFileSync(path.join(RAIZ_APP, 'site', temp), final);
    else if (process.platform === 'darwin') execFileSync('sips', ['-s', 'format', 'png', path.join(RAIZ_APP, 'site', temp), '--out', final], { stdio: 'pipe' });
    else {
      fs.rmSync(path.join(RAIZ_APP, 'site', temp), { force: true });
      throw new Error('fora do Mac, a foto precisa ser PNG');
    }
    fs.rmSync(path.join(RAIZ_APP, 'site', temp), { force: true });
    console.log('\n✓ foto trocada. Ela aparece com "foto": "img/foto-perfil.png" no marca.local.json.');
    console.log(`${AVISO_SITE}\n`);
    return;
  }
  throw new Error('uso: perfil foto caminho/da/foto.png');
}

/**
 * Os parâmetros de proposta que vieram nas opções — SÓ os que vieram. É o que deixa o
 * modelo valer para o resto: `--validade 5` troca a validade do modelo e mais nada.
 */
function parametrosDaProposta(o) {
  const p = {};
  if (o.personalizada) p.tipo = 'personalizada';
  if (lista(o.servico).length) p.marcados = lista(o.servico).map(marcadoDoTexto);
  // --quantidade thumbnail-mensal=20: outra quantidade nesta proposta (com --personalizada).
  for (const t of lista(o.quantidade)) {
    const [id, q] = String(t).split('=').map((x) => x.trim());
    const alvo = (p.marcados || []).find((m) => m.id === id);
    if (!alvo) throw new Error(`--quantidade ${t}: marque o serviço "${id}" com --servico antes`);
    alvo.quantidade = q;
  }
  // --pacote "Nome|serviço,serviço[|valor]": vários serviços numa opção só.
  if (lista(o.pacote).length) p.pacotes = lista(o.pacote).map((t) => { const [nome, ids = '', valor] = String(t).split('|'); return { nome, ids: ids.split(','), valor }; });
  if (lista(o.extra).length) p.extras = lista(o.extra).map(extraDoTexto);
  // --outros "Material gráfico,Criação de site": categorias inteiras a consultar, com sub-opções.
  if (lista(o.outros).length) p.outros = lista(o.outros).flatMap((t) => String(t).split(',')).map((x) => x.trim()).filter(Boolean);
  if (valorDe(o.prazo) !== undefined) p.prazoDias = o.prazo;
  if (valorDe(o.validade) !== undefined) p.validadeDias = o.validade;
  if (o['validade-uteis']) p.validadeUteis = true;
  if (valorDe(o.obs) !== undefined) p.observacao = o.obs;
  if (valorDe(o['contrato-minimo']) !== undefined) p.contratoMinimoMeses = o['contrato-minimo'];
  // --sem quem-sou,etapas tira seções; --secao "Título|parágrafo|- item" acrescenta.
  if (valorDe(o.sem) !== undefined) p.ocultar = String(o.sem).split(',');
  if (lista(o.secao).length) p.secoesPersonalizadas = lista(o.secao).map((t) => { const [titulo, ...texto] = String(t).split('|'); return { titulo, texto }; });
  // --portfolio marca-a,marca-b escolhe e ordena; --sem-portfolio tira; nada = todos.
  if (o['sem-portfolio']) p.portfolioIds = [];
  else if (valorDe(o.portfolio) !== undefined) p.portfolioIds = String(o.portfolio).split(',').map((x) => x.trim()).filter(Boolean);
  return p;
}

function parametrosDaDireta(o) {
  const d = {};
  const quebra = (v) => String(v).replace(/\\n/g, '\n');
  if (lista(o.item).length) d.itens = lista(o.item).map(direta.itemDoTexto);
  if (valorDe(o['pacote-valor']) !== undefined) d.pacoteValor = o['pacote-valor'];
  if (valorDe(o.titulo) !== undefined) d.titulo = quebra(o.titulo);
  if (valorDe(o.subtitulo) !== undefined) d.subtitulo = o.subtitulo;
  if (valorDe(o.intro) !== undefined) d.intro = o.intro;
  if (valorDe(o.participacao) !== undefined) d.participacao = { intro: o.participacao };
  if (lista(o.etapa).length) d.etapas = lista(o.etapa);
  if (lista(o.obs).length) d.observacoes = lista(o.obs);
  if (valorDe(o['pix-desconto']) !== undefined) d.descontoPix = o['pix-desconto'];
  return d;
}

function mostrarDireta(p) {
  const t = direta.totalDireta(p.direta, p.direta.itens.map((_, i) => i));
  for (const it of p.direta.itens) console.log(`  ${real(it.valor).padStart(16)}  ${it.nome}${it.descricao ? ` — ${it.descricao}` : ''}`);
  console.log(`  ${''.padStart(16, '─')}`);
  console.log(`  ${real(t.cheio).padStart(16)}  soma avulsa`);
  console.log(`  ${real(t.total).padStart(16)}  pacote com todos${t.economia ? ` · economia de ${real(t.economia)}` : ' (sem desconto)'}`);
  console.log(`  ${''.padStart(16)}  50% + 50%: ${real(t.parcelas[0])} + ${real(t.parcelas[1])}${t.pix !== null ? ` · no Pix à vista: ${real(t.pix)}` : ''}`);
}

function cmdModelo([sub, ...resto]) {
  const { o, soltos } = opcoes(resto);
  if (!sub || sub === 'lista') {
    const lista_ = modelosProposta.garantir(carregarBase());
    if (!lista_.length) {
      console.log('\n  nenhum modelo ainda. Salve um a partir de uma proposta: modelo salvar "Gestão mensal" --de 2026-001\n');
      return;
    }
    console.log('');
    for (const m of lista_) {
      const itens = [...(m.params.pacotes || []).map((x) => x.nome), ...(m.params.marcados || []).map((x) => x.id)];
      console.log(`  ${m.id.padEnd(22)} ${itens.join(', ')}${(m.params.outros || []).length ? ` · a consultar: ${m.params.outros.join(', ')}` : ''}`);
    }
    console.log('\n  usar:  proposta nova --modelo <nome> --cliente "Nome"\n');
    return;
  }
  if (sub === 'salvar') {
    const nome = soltos.join(' ') || valorDe(o.nome);
    const m = comBase((base) => {
      const params = valorDe(o.de) ? { ...modelosProposta.deProposta(propostas.buscar(base, o.de)), ...parametrosDaProposta(o) } : parametrosDaProposta(o);
      return modelosProposta.salvar(base, nome, params, { substituir: Boolean(o.substituir) });
    });
    console.log(`\n✓ modelo "${m.id}" salvo. Usar: proposta nova --modelo ${m.id} --cliente "Nome"\n`);
    return;
  }
  if (sub === 'ver') {
    const m = modelosProposta.buscar(carregarBase(), soltos.join(' '));
    console.log(`\n  ${m.nome} (${m.id})\n`);
    console.log(JSON.stringify(m.params, null, 2).split('\n').map((l) => '  ' + l).join('\n') + '\n');
    return;
  }
  if (sub === 'remover') {
    const m = comBase((base) => modelosProposta.remover(base, soltos.join(' ')));
    console.log(`\n✓ modelo "${m.id}" removido. Propostas já geradas com ele não mudam.\n`);
    return;
  }
  throw new Error(`comando desconhecido: modelo ${sub}`);
}

async function cmdProposta([sub, ...resto]) {
  const { o, soltos } = opcoes(resto);

  if (sub === 'nova' && o.direta) {
    const extras = ['servico', 'pacote', 'extra', 'outros', 'modelo', 'portfolio', 'secao', 'sem'].filter((k) => k in o);
    if (extras.length) throw new Error(`--${extras[0]} é da proposta completa; na direta, use --item "Nome|valor|descrição"`);
    const p = comBase((base) => acoes.criarProposta(base, {
      formato: 'direta',
      direta: parametrosDaDireta(o),
      cliente: valorDe(o.cliente),
      empresa: valorDe(o.empresa),
      contato: valorDe(o.contato),
      ...(valorDe(o.prazo) !== undefined ? { prazoDias: o.prazo } : {}),
      ...(valorDe(o.validade) !== undefined ? { validadeDias: o.validade } : {}),
      ...(o['validade-uteis'] ? { validadeUteis: true } : {}),
    }));
    console.log(`\n✓ Proposta ${p.numero} (direta) para ${p.cliente.nome}\n`);
    mostrarDireta(p);
    console.log(`\n  enviada em ${tempo.curtaComAno(p.enviadaEm)} · válida até ${tempo.curtaComAno(p.validaAte)}${p.validadeUteis ? ` (${p.validadeDias} dias úteis)` : ''}`);
    console.log(`\n  ver como o cliente vai ver:  proposta ver ${p.numero}`);
    console.log(`  pôr no ar e pegar o link:    proposta publicar ${p.numero}\n`);
    return;
  }

  if (sub === 'formato') {
    const [numero, formato] = soltos;
    if (!numero || !formato) throw new Error('uso: proposta formato <número> direta|completa [--item "Nome|valor|descrição" ...] [--pacote-valor 1500]');
    const params = parametrosDaDireta(o);
    if (valorDe(o.prazo) !== undefined) params.prazoDias = o.prazo;
    if (formato !== 'direta' && Object.keys(params).length) throw new Error('as opções --item, --pacote-valor etc. são da proposta direta');
    const p = comBase((base) => propostas.mudarFormato(base, numero, formato, params));
    console.log(`\n✓ ${p.numero} agora é ${formato}\n`);
    if (formato === 'direta') mostrarDireta(p);
    if (p.publicacao && !p.publicacao.retiradaEm) console.log(`\n  ⚠ está no ar com o formato antigo. Para o link mostrar este: proposta publicar ${p.numero} (o link é o mesmo)`);
    console.log(`\n  conferir:  proposta ver ${p.numero}\n`);
    return;
  }

  if (sub === 'nova') {
    // --modelo <nome>: parte de um modelo salvo; o que vier nas outras opções vence.
    const p = comBase((base) => acoes.criarProposta(base, { ...parametrosDaProposta(o), modelo: valorDe(o.modelo), cliente: valorDe(o.cliente), empresa: valorDe(o.empresa), contato: valorDe(o.contato) }));
    console.log(`\n✓ Proposta ${p.numero} (${p.tipo}) para ${p.cliente.nome}`);
    console.log(p.opcoes.length > 1 ? '  o cliente escolhe uma:' : '');
    for (const op of p.opcoes) {
      const ajuste = op.valor === null ? `  (tabela: a partir de ${real(op.precoTabela)})` : op.valor !== op.precoTabela ? `  (tabela: ${real(op.precoTabela)})` : '';
      const mes = op.recorrencia === 'mensal';
      console.log(`  ${(op.valor === null ? 'a consultar' : real(op.valor) + (mes ? '/mês' : '')).padStart(16)}  ${op.nome} · ${mes ? 'início em ' : ''}${op.prazoDias} dias úteis${ajuste}`);
      if (op.servicoIds.length > 1) console.log(`${''.padStart(20)}pacote: ${op.blocos.map((b) => b.titulo).join(' + ')}`);
    }
    for (const a of p.adicionais) console.log(`  ${(a.valor === null ? 'a consultar' : '+ ' + real(a.valor)).padStart(16)}  ${a.nome} (adicional${a.por ? `, pelo ${a.por}` : ''})${a.subopcoes ? `\n${''.padStart(20)}opções: ${a.subopcoes.join(', ')}` : ''}`);
    console.log(`\n  portfólio: ${p.portfolio.length && !p.ocultar.includes('portfolio') ? p.portfolio.map((x) => x.nome).join(', ') : 'nenhum projeto'}`);
    if (p.ocultar.length) console.log(`  sem: ${p.ocultar.join(', ')}`);
    for (const sec of p.secoesPersonalizadas) console.log(`  seção sua: ${sec.titulo}`);
    if (!p.modelos.length) console.log('  sem telas explicativas: nenhum serviço escolhido tem narrativa cadastrada');
    console.log(`\n  enviada em ${tempo.curtaComAno(p.enviadaEm)} · válida até ${tempo.curtaComAno(p.validaAte)}${p.validadeUteis ? ` (${p.validadeDias} dias úteis)` : ''}`);
    const provisorios = p.opcoes.filter((i) => i.provisorio);
    if (provisorios.length) {
      console.log(`\n  ⚠ preço PROVISÓRIO em: ${provisorios.map((i) => i.nome).join(', ')}`);
      console.log('    é um preço provisório: confira antes de mandar ao cliente.');
    }
    console.log(`\n  ver como o cliente vai ver:  proposta ver ${p.numero}`);
    console.log(`  pôr no ar e pegar o link:    proposta publicar ${p.numero}\n`);
    return;
  }

  if (sub === 'secoes') {
    console.log('\n  seções que dá para tirar de uma proposta (--sem a,b):\n');
    for (const [k, v] of Object.entries(propostas.SECOES)) console.log(`  ${k.padEnd(15)} ${v}`);
    console.log('\n  sempre entram: capa, investimento e o fechamento com o botão de confirmar.');
    console.log('  seção sua: --secao "Título|Primeiro parágrafo|- item de lista|- outro item"\n');
    return;
  }

  if (!sub || sub === 'lista') {
    const g = propostas.painel(carregarBase());
    const total = g.ativas.length + g.aprovadas.length + g.vencidas.length + g.recusadas.length;
    if (!total) {
      console.log('\n  nenhuma proposta ainda. Comece com: proposta nova --cliente "Nome" --servico logo --servico completa\n');
      return;
    }
    const valor = (x) => (x.faixa.de === x.faixa.ate ? real(x.faixa.de) : `${real(x.faixa.de)} a ${real(x.faixa.ate)}`) + (x.mensal ? '/mês' : '');
    const secao = (titulo, itens, detalhe) => {
      if (!itens.length) return;
      console.log(`\n  ${titulo} (${itens.length})`);
      for (const x of itens) {
        console.log(`  ${x.numero}  ${x.cliente.padEnd(30)} ${valor(x).padEnd(26)} ${detalhe(x)}`);
        if (x.link) console.log(`${''.padStart(12)}${x.link}`);
        if (x.visitas) console.log(`${''.padStart(12)}👁  aberta ${x.visitas.total} ${x.visitas.total === 1 ? 'vez' : 'vezes'} · última em ${tempo.curtaComAno(funil.diaEmSalvador(x.visitas.ultima))} · ${x.visitas.celular} no celular`);
        if (x.aceites.length && x.estado === 'aberta') console.log(`${''.padStart(12)}✔  aceite recebido: ${x.aceites[x.aceites.length - 1].opcao} — confirme: proposta confirmar ${x.numero}`);
        if (x.escolha) console.log(`${''.padStart(12)}escolheu: ${x.escolha.opcao}${x.escolha.pedidos && x.escolha.pedidos.length ? ` · orçamento de ${x.escolha.pedidos.join(', ')}` : ''}`);
      }
    };
    secao('ATIVAS', g.ativas, (x) => `${propostas.prazoTexto(x.diasRestantes)}${x.publicada ? '  ● no ar' : '  ○ não publicada'}`);
    secao('APROVADAS', g.aprovadas, (x) => (x.link ? `link no ar, ${propostas.prazoTexto(x.diasRestantes)}` : ''));
    secao('VENCIDAS', g.vencidas, (x) => `${propostas.prazoTexto(x.diasRestantes)} · renovar: proposta renovar ${x.numero}`);
    secao('RECUSADAS', g.recusadas, () => '');
    console.log('');
    return;
  }

  if (sub === 'ver') {
    const p = propostas.buscar(carregarBase(), soltos[0]);
    servirPrevia(p, { porta: Number(valorDe(o.porta)) || 8788, abrir: !o['nao-abrir'] });
    return;
  }

  if (sub === 'publicar') {
    const base = carregarBase();
    const { p, pub } = await acoes.publicar(base, soltos[0], { nuvem, marca: MARCA, raiz: RAIZ_APP, mesmoProvisorio: Boolean(o['mesmo-provisorio']) });
    store.salvar(base);
    console.log(`\n✓ ${p.numero} no ar até o fim de ${tempo.curtaComAno(p.validaAte)}`);
    console.log(`\n  ${pub.url}\n`);
    return;
  }

  if (sub === 'retirar') {
    const base = carregarBase();
    const { p, retirada } = await acoes.retirar(base, soltos[0], { nuvem });
    if (!retirada) {
      console.log(`\n  ${p.numero} não está no ar.\n`);
      return;
    }
    store.salvar(base);
    console.log(`\n✓ ${p.numero} saiu do ar. O link agora mostra "proposta expirada".\n`);
    return;
  }

  if (sub === 'renovar') {
    const base = carregarBase();
    const { p, noAr } = await acoes.renovar(base, soltos[0], { nuvem, dias: valorDe(o.dias) ?? propostas.VALIDADE_PADRAO_DIAS });
    store.salvar(base);
    console.log(`\n✓ ${p.numero} válida até ${tempo.curtaComAno(p.validaAte)}${noAr ? ' — o mesmo link segue no ar' : ''}\n`);
    return;
  }

  if (sub === 'sincronizar') {
    const base = carregarBase();
    const feitas = await acoes.sincronizar(base, soltos[0], { nuvem });
    store.salvar(base);
    console.log(`\n✓ ${feitas.length} ${feitas.length === 1 ? 'proposta sincronizada' : 'propostas sincronizadas'}`);
    for (const p of feitas) {
      const v = p.acompanhamento.visitas;
      console.log(`  ${p.numero}  ${p.cliente.nome.padEnd(24)} ${v ? `${v.total} ${v.total === 1 ? 'abertura' : 'aberturas'}` : 'não aberta'}${p.acompanhamento.aceites.length ? ' · ACEITE RECEBIDO' : ''}`);
    }
    console.log('\n  o que fazer agora:  proposta pendencias\n');
    return;
  }

  if (sub === 'pendencias') {
    const lista = funil.pendencias(carregarBase());
    if (!lista.length) {
      console.log('\n  nenhuma pendência. (Aberturas e aceites só contam depois de: proposta sincronizar)\n');
      return;
    }
    console.log('\n  pendências, da mais urgente:\n');
    const marca = { 1: '💰', 2: '⏳', 3: '💬', 4: '↻' };
    for (const x of lista) console.log(`  ${marca[x.prioridade]}  ${(x.numero || '').padEnd(9)} ${x.cliente}\n      ${x.texto}${x.toqueId ? `   [${x.toqueId}]` : ''}`);
    console.log('\n  mensagem pronta para mandar:  proposta mensagem <número>');
    if (lista.some((x) => x.toqueId)) console.log('  depois de falar com o cliente:  toque feito <id>   (ou: toque adiar <id>)');
    console.log('');
    return;
  }

  // O que está para entrar, por mês, gravado também num arquivo à parte.
  if (sub === 'a-receber') {
    const base = carregarBase();
    const r = acoes.atualizarAReceber(base, store);
    if (r.erro) throw new Error(r.erro);
    const meses = Object.entries(r.meses).sort(([a], [b]) => a.localeCompare(b));
    if (!meses.length) {
      console.log('\n  nada previsto — nenhuma proposta fechada com saldo a receber.\n');
      return;
    }
    console.log('\n  previsto entrar:\n');
    for (const [mes, m] of meses) {
      console.log(`  ${mes}  ${real(m.total)}`);
      for (const i of m.itens) console.log(`${''.padStart(12)}${i.parte.padEnd(12)} ${real(i.valor).padStart(12)}  ${i.cliente} (${i.numero})`);
    }
    console.log(`\n  gravei isto em: ${r.arquivo}\n`);
    return;
  }

  if (sub === 'numeros') {
    const n = funil.numeros(carregarBase());
    const dinheiro = (v) => [v.unico ? real(v.unico) : '', v.mensal ? `${real(v.mensal)}/mês` : ''].filter(Boolean).join(' + ') || real(0);
    console.log('\n  funil de propostas\n');
    console.log(`  geradas ${n.total} · enviadas ${n.enviadas} · abertas pelo cliente ${n.abertasPeloCliente}`);
    console.log(`  ativas ${n.ativas} · aprovadas ${n.aprovadas} · recusadas ${n.recusadas} · vencidas ${n.vencidas}`);
    console.log(`  conversão: ${n.conversao === null ? 'sem desfecho ainda' : n.conversao + '% das que tiveram desfecho'}`);
    console.log(`  na mesa (menor opção das ativas): ${dinheiro(n.naMesa)}`);
    console.log(`  fechado: ${dinheiro(n.fechado)}${n.ticketMedioUnico ? ` · ticket médio ${real(n.ticketMedioUnico)}` : ''}\n`);
    return;
  }

  if (sub === 'mensagem') {
    const base = carregarBase();
    const p = propostas.buscar(base, soltos[0]);
    const f = followup.paraProposta(base, p, { marca: MARCA, tipo: valorDe(o.tipo) });
    if (!f) {
      console.log(`\n  ${p.numero} não pede follow-up (está ${propostas.ESTADOS[p.status].toLowerCase()}).\n`);
      return;
    }
    console.log(`\n${f.texto}\n`);
    if (process.platform === 'darwin') {
      execFileSync('pbcopy', { input: f.texto });
      console.log('  ✓ copiada');
    }
    if (f.whatsapp) console.log(`  abrir no WhatsApp: ${f.whatsapp}`);
    else console.log('  sem WhatsApp no cadastro — cadastre com: cliente editar <id> --contato "+55 ..."');
    console.log('');
    return;
  }

  if (sub === 'confirmar') {
    const base = carregarBase();
    const { p, escolha } = acoes.confirmar(base, soltos[0], { fechouPorFora: Boolean(o['fechou-por-fora']) });
    store.salvar(base);
    console.log(`\n✓ ${p.numero} aprovada${escolha ? `: ${escolha.opcao}` : ' (fechada por fora do botão)'}`);
    if (escolha && escolha.pedidos.length) console.log(`  segundo orçamento a preparar: ${escolha.pedidos.join(', ')}`);
    console.log('');
    return;
  }

  // "Recebi o pagamento": registra, garante o briefing no ar e entrega a mensagem pronta.
  if (sub === 'pagamento') {
    const base = carregarBase();
    const r = await acoes.registrarPagamento(base, soltos[0], {
      nuvem,
      marca: MARCA,
      parte: valorDe(o.parte) || 'sinal',
      valor: valorDe(o.valor) ?? null,
    });
    acoes.atualizarAReceber(base, store);
    store.salvar(base);
    console.log(`\n✓ ${valorDe(o.parte) || 'sinal'} registrado em ${r.p.numero}${r.recebido.somado ? ` · ${real(r.recebido.somado)} de ${real(r.recebido.total)}` : ''}`);
    console.log(`  briefing no ar: ${r.pub.url}\n`);
    console.log(`${r.mensagem.texto}\n`);
    if (process.platform === 'darwin') {
      execFileSync('pbcopy', { input: r.mensagem.texto });
      console.log('  ✓ mensagem copiada');
    }
    if (r.mensagem.whatsapp) console.log(`  abrir no WhatsApp: ${r.mensagem.whatsapp}`);
    console.log('');
    return;
  }

  // Material aprovado: a mensagem que cobra os 50% restantes.
  if (sub === 'saldo') {
    const r = acoes.cobrarSaldo(carregarBase(), soltos[0], { marca: MARCA });
    console.log(`\n  falta receber ${real(r.recebido.restante)} de ${real(r.recebido.total)}\n`);
    console.log(`${r.mensagem.texto}\n`);
    if (process.platform === 'darwin') {
      execFileSync('pbcopy', { input: r.mensagem.texto });
      console.log('  ✓ copiada');
    }
    if (r.mensagem.whatsapp) console.log(`  abrir no WhatsApp: ${r.mensagem.whatsapp}`);
    console.log('');
    return;
  }

  if (sub === 'contrato') {
    const destino = acoes.gerarContrato(carregarBase(), soltos[0], { opcao: valorDe(o.opcao), dir: path.join(store.diretorioDados(), 'contratos'), marca: MARCA });
    console.log(`\n✓ contrato: ${destino}`);
    console.log('  preencha os campos em branco, revise as cláusulas marcadas e imprima (Cmd+P → PDF)\n');
    if (!o['nao-abrir'] && process.platform === 'darwin') execFileSync('open', [destino]);
    return;
  }

  if (sub === 'aprovar') {
    const p = comBase((base) => propostas.aprovar(base, soltos[0]));
    console.log(`\n✓ ${p.numero} aprovada. O link continua no ar até a validade, para o cliente reler.\n`);
    return;
  }

  if (sub === 'recusar') {
    const base = carregarBase();
    const { p, retirada } = await acoes.recusar(base, soltos[0], { nuvem, motivo: valorDe(o.motivo) });
    store.salvar(base);
    console.log(`\n✓ ${p.numero} recusada${retirada ? ' e retirada do ar' : ''}\n`);
    return;
  }

  if (sub === 'apagar') {
    const base = carregarBase();
    const p = propostas.apagar(base, soltos[0], { mesmoAssim: Boolean(o['mesmo-assim']) });
    store.salvar(base);
    console.log(`\n✓ proposta ${p.numero} apagada\n`);
    return;
  }

  throw new Error(`comando desconhecido: proposta ${sub}`);
}

const AJUDA = `
  app de design — propostas comerciais

  servico lista [--todos]
  servico novo --nome "Landing page" --preco 1800 --prazo 15 [--resumo "..."] [--inclui "Layout|Versão mobile"] [--mensal]
               [--bloco "Título|item|item"]   (repita; no lugar de --inclui, para blocos com título)
  servico editar <id> [--preco 350] [--prazo 7] [--nome ...] [--resumo ...] [--inclui "a|b"] [--mensal | --valor-unico]
               [--categoria "Material gráfico"] [--a-partir-de | --valor-fechado]
  servico remover <id>

  proposta nova --cliente "Nome" [--empresa "Empresa"] [--contato "..."]
                --servico <id> [--servico <id> ...]     o cliente escolhe UMA das opções
                [--pacote "Nome|id,id,id[|valor]"]      vários serviços numa opção só
                [--extra "Descrição|valor"]              adicional que ele pode marcar junto (valor: número ou consultar)
                [--extra "Produtos em 3D|consultar|Oficina 3D"]   extra atendido por outra frente
                [--outros "Material gráfico,Criação de site"]     categorias a consultar, com sub-opções
                [--personalizada --servico <id>=<valor>]
                [--quantidade thumbnail-mensal=20]               outra quantidade (com --personalizada)
                [--prazo <dias úteis>] [--validade <dias> [--validade-uteis]] [--obs "..."] [--contrato-minimo <meses>]
                [--portfolio marca-a,marca-b | --sem-portfolio]      padrão: todos os projetos
                [--sem quem-sou,etapas]                          tira seções (ver: proposta secoes)
                [--secao "Título|parágrafo|- item"]              acrescenta uma seção sua (repita)
  proposta nova --direta --cliente "Nome" [--empresa "..."]   a proposta DIRETA: uma página, itens marcáveis
                --item "Nome|valor|descrição" [--item ...]       cada item com o valor avulso
                [--pacote-valor 1500]                            preço com todos marcados (padrão: a soma)
                [--titulo "..."] [--subtitulo "..."] [--intro "..."]
                [--participacao "..."] [--etapa "Título|texto" ...]   "Como vocês participam"
                [--obs "..." ...] [--pix-desconto 5] [--prazo <dias úteis>] [--validade <dias>]
  proposta formato <número> direta|completa [--item ... --pacote-valor ...]   troca o formato (só aberta)
  proposta lista
  proposta secoes                                        o que dá para tirar ou acrescentar
  proposta ver <número>                                  prévia no navegador
  proposta publicar <número>                             põe no ar e devolve o link
  proposta retirar <número>                              tira do ar antes da validade
  proposta renovar <número> [--dias 15]                  mais prazo, mesmo link
  proposta sincronizar [número]                           traz aberturas e aceites da Cloudflare
  proposta pendencias                                    o que fazer hoje (follow-up)
  proposta mensagem <número> [--tipo vence]              mensagem de follow-up pronta, já copiada
  proposta numeros                                       funil: enviadas, aprovadas, conversão, valores
  proposta a-receber                                     o que está previsto entrar, por mês (gravado num arquivo à parte)
  proposta confirmar <número> [--fechou-por-fora]        confirma o aceite recebido
  proposta saldo <número>                                material aprovado: cobra o que falta
  pix --proposta <número> --v 80 [--ref "sinal de 50%"] [--abrir]   cobra no Pix pelo WhatsApp, em qualquer etapa
  pix --cliente <id> --v 150                             o Pix direto do cliente (venda sem proposta)
  proposta pagamento <número> [--parte sinal|avista|final] [--valor 375,00]
                                                         registra o recebimento, põe o briefing no ar e escreve a mensagem
  proposta contrato <número> [--opcao N]                 contrato da proposta aprovada (HTML para imprimir)
  proposta aprovar <número>
  proposta recusar <número> [--motivo "..."]             também tira do ar

  portfolio lista [--todos]
  portfolio novo --nome "Projeto" --imagem arte.jpg                       uma arte inteira
  portfolio novo --nome "Projeto" --fotos "a.png|b.png" --texto "p1|p2" [--logo logo.png]
  portfolio site --nome "Feira Exemplo" --url https://feiraexemplo.example [--id feira]
                                                          um site que você fez: print + link na proposta
  portfolio site --id <id> --refazer                     tira o print de novo
  reuniao nova --cliente c1 [--arquivo transcricao.txt] [--tipo meet|presencial|ligacao]
               [--data 2026-09-15] [--titulo "..."] [--link ...] [--nota "o que ficou combinado"]
  reuniao importar [--cliente c1] [--id <transcrição>]   puxa a transcrição do Meet do seu Drive
  reuniao lista [--cliente c1] | reuniao ver <id>
  reuniao contexto <id do cliente>               briefing + reuniões num texto só, já copiado

  briefing novo <número da proposta>             cria o briefing da proposta fechada
  briefing previa <id>                          vê como o cliente vê
  briefing publicar <id|número>                 põe no ar e devolve o link
  briefing sincronizar                          traz as respostas do site
  briefing lista | briefing ver <id>            o que o cliente respondeu
  briefing ligar <id> --projeto <pj> | --desligar   liga (ou desliga) o briefing a um projeto
  briefing mandar <id> [--abrir]                põe no ar, se precisar, e monta o WhatsApp do cliente

  site publicar                                 leva as imagens novas do portfólio ao link do cliente

  portfolio behance [perfil]                    projetos do Behance e quais já estão no portfólio
  portfolio importar <link> [--nome "Nome"] [--imagem arte.jpg]    projeto do Behance ou post do Instagram
  portfolio vincular <id> <link>                liga um projeto que já existe ao link
  portfolio mover <id> <posição>
  portfolio remover <id>         |   portfolio voltar <id>

  perfil foto caminho/da/foto.png                         troca a foto do "Quem sou eu"

  cliente lista [--etapa contato|conversa|proposta|fechado|perdido]
  cliente novo --nome "Nome" [--empresa ...] [--contato ...] [--instagram ...] [--cidade ...] [--etapa contato]
  cliente editar <id> [--nome ...] [--empresa ...] [--contato ...] [--etapa conversa]
  cliente ver <id>                                       propostas, contatos e notas
  cliente contato <id> [--canal whatsapp] [--nota "..."]  conta para a meta de 2 por dia útil
  cliente nota <id> "texto"
  cliente marcas <id>                                    as empresas desse cliente
  cliente marca nova <id> "Nome da marca" [--instagram @]  o mesmo cliente com outra empresa
  cliente marca editar <id> <marca> [--nome ...] [--instagram ...]
  cliente marca arquivar <id> <marca> | cliente marca voltar <id> <marca>
  cliente drive <id> [--marca m2]                        cria as pastas dele no seu Drive
  cliente drive subir <id> arte.png [--onde feed|patrocinado|thumbnails|fotos|identidade|contrato|site]
                                     [--mes 2026-09] [--dentro "Campanha de Natal"]

  contrato lista [--cliente c1] [--status ativo]         clientes mensais e a receita recorrente
  contrato novo --cliente c1 --servico "Social media" --valor 900 [--entregas 12] [--dia 5]
                [--inicio 2026-10-01] [--meses 6] [--marca m2]
  contrato da-proposta <número> [--dia 5] [--entregas 12]  a partir da proposta mensal fechada
  contrato ver <id>                                      os meses, as entregas e o histórico
  contrato pago <id> [--mes 2026-09] [--valor 900]       registra a mensalidade recebida
  contrato entrega <id> "Post carrossel" [--tipo reels] [--em 2026-09-10]
  contrato renovar <id> [--meses 6] | pausar | retomar | encerrar [--motivo "..."]
  contrato receita                                       quanto se repete todo mês

  projeto lista [--todos] [--cliente c1]                 o que está em produção e quanto falta
  projeto novo --cliente c1 --nome "Identidade — Lume" [--tipo identidade] [--prazo 2026-10-05]
               [--marca m2] [--sem-roteiro]              tipos: identidade, social, site, material, outro
  projeto da-proposta <número>                           nasce sozinho ao confirmar o fechamento
  projeto ver <id>                                       as demandas, por etapa
  projeto demanda <id> "Aplicações" [--prazo 2026-10-02] [--prioridade alta] [--responsavel Paula]
               [--formato carrossel --formato storys]      (social media; pode ser mais de um)
  projeto conteudo <id> --arquivo post.txt               um texto colado vira UMA peça
  projeto conteudo <id> --mesmo --arquivo post.txt [--titulo "..."] [--prazo 2026-10-01]
  projeto pauta <id> --arquivo pauta-outubro.txt [--mes 2026-10]      lê o documento e mostra
  projeto pauta <id> --mesmo --arquivo pauta-outubro.txt              cadastra de uma vez
  projeto calendario <id> [--mes 2026-10] [--quantas 12] [--cadencia tres-semana]
               [--estatico 8] [--carrossel 2] [--storys 2] [--mesmo]   o mês inteiro de uma vez
               mostra o mês e copia o prompt para a IA; --ver mostra o texto; --mesmo cria as
               peças vazias (em geral não precisa: a resposta da IA volta por "projeto pauta")
  projeto limpar <id> [--mesmo]                          apaga demandas sem nada dentro
  projeto demanda-apagar <id> <demanda> [--mesmo-assim]  apaga UMA demanda (no ar: retire antes)
  projeto mover <id> <demanda> fazendo|revisao|com-cliente|ajustes|pronto
  projeto editar <id> [--nome "..."] [--tipo site] [--prazo 2026-10-10] [--observacao "..."]
               [--cliente c2] [--marca m3] [--pessoal | --nao-pessoal] [--status pausado]
               [--papel instagram|nenhum]
               conserta o projeto depois de criado; trocar de cliente sem --marca zera a marca;
               --papel marca um projeto seu como o do seu Instagram (é ele que o calendário mostra)
  projeto editar <id> <demanda> [--prazo ...] [--responsavel ...] [--titulo ...]
  projeto comentar <id> <demanda> "o que ela pediu"
  projeto arquivo <id> <demanda> "logo-v2.png" [--link https://drive...]
  projeto prazo <id> 2026-10-10 | projeto concluir <id> | pausar | reabrir
  projeto pasta <id>                                     liga a pasta do projeto no seu Drive
  projeto finalizar <id> [--arquivo final.pdf ...] [--mesmo]   encerra, entrega e abre o pós-venda
  projeto dinheiro <id>                                  total, recebido, pendente e margem
  projeto hoje                                           o que vence hoje e o que atrasou
  projeto atribuir <id> <demanda> <designer|eu> [--custo 150]
  projeto mandar <id> <demanda> [--abrir]                demanda, prazo e referências no WhatsApp do designer
  projeto referencia <id> --url <link> [--aproveitar "a paleta"]      link de site ganha print
  projeto referencia <id> --imagem <arquivo> [--aproveitar "..."]     PNG, JPG ou WEBP
  projeto referencia <id> <ref> --aproveitar "..." | --remover | projeto referencia <id> --refazer-print <ref>
  projeto referencias <id> [--do-briefing]               lista; --do-briefing traz os links de gosto do cliente
  projeto briefing <id> [--roteiro identidade-visual|social-media|landing-page|site|geral]   cria o briefing já ligado
  projeto briefings <id>                                 os briefings do projeto, com estado e link
  projeto aprovar <id> <demanda> ["ficou bom"]           revisão interna → cliente
  projeto devolver <id> <demanda> "o que mudar" [--prazo 2026-09-22]
  projeto custo <id> <demanda> 150 | projeto margem <id>

  designer lista [--todos]                               quem está com o quê
  designer novo --nome "João" [--valor 150] [--capacidade 3] [--especialidade social]
  designer ver <id> | designer editar <id> [--valor 180] | inativar | ativar | apagar

  aprovacao versao <projeto> <demanda> --imagem arte.png [--descricao "..."] [--link ...]
               repita --imagem na ordem dos cards: um carrossel é uma peça só
  aprovacao arte <projeto> <demanda> [--versao 2]        vê as artes da versão
               --imagem card-3.png | --mover 3 --para 1 | --tirar 2
  aprovacao nova <projeto> [--peca d1 --peca d3] [--recado "dá uma olhada com calma"]
  aprovacao publicar <id>                                põe as artes no ar e devolve o link
  aprovacao lista | aprovacao ver <id>                   o que o cliente já respondeu
  aprovacao sincronizar                                  traz as respostas do site
  aprovacao drive [<projeto> <peça>]                     põe no Drive a aprovada que ficou de fora (sem nada: lista)

  calendario [--dia AAAA-MM-DD]                          a semana do Instagram (segunda a domingo), sem data e atrasados
  calendario mover <peça> <AAAA-MM-DD|->                 arrasta a peça para outro dia (a hora fica); "-" tira o dia
  calendario hora <peça> HH:MM                           a hora do post (padrão 18:00)
  calendario redes <peça> instagram[,tiktok,youtube]     onde o post vai (padrão: Instagram)
  calendario legenda <peça> <rede> "texto" | --arquivo x.txt   a legenda daquela rede
  calendario kit <peça> <rede>                           copia a legenda para colar na rede
  calendario postado <peça> <rede> [--desfazer]          marca que já foi postado (só você marca)
  calendario posts-pasta --criar | <link>                a "Posts" do gerador de artes, em "2. Criativos" da sua marca
  calendario buscar-artes | sugestoes                    a arte que o gerador de artes mandou, como sugestão
  calendario juntar <pasta> [peça] | dispensar <pasta>   você confirma (ou dispensa, e ela não volta)

  angeloia                                               os espaços ligados e o link da pasta de cada um
  angeloia espaco <cliente> <marca|-> <slug|->           liga a marca a um espaço (oficina3d, estudio); "-" desliga
  angeloia ver <projeto> <peça>                          o JSON que vai para o gerador de artes
  angeloia publicar                                      deixa as pastas iguais à base (o app faz sozinho ao salvar)

  apresentacao nova <projeto>                            o deck da identidade, a partir do briefing
  apresentacao paleta <id> --cor "#F97C05|Laranja|marca" --cor "#1B1B1D|Preto|textos" …
  apresentacao fontes <id> --titulos "Supersonic" --texto "SF Pro" [--nota-titulos "..."]
  apresentacao conceito <id> "O presente projeto…"       o texto da carta de abertura
  apresentacao arte <id> logo arte.png [--legenda "..."]  slides: logo, versoes, construcao,
                                                          usos, grafismos, aplicacoes
  apresentacao post <id> post.png                        só entra se você já tiver feito
  apresentacao tirar <id> grafismos | voltar <id> grafismos
  apresentacao lista | apresentacao ver <id> | apresentacao gerar <id>
  painel                                                 o que está acontecendo na operação agora

  venda --cliente "Nome" --servico completa --valor 900 [--pago sinal|tudo] [--projeto pj3]
               --projeto liga a venda a um projeto que já existe, em vez de abrir outro
               fechou no WhatsApp? registra sem proposta: projeto, dinheiro e pós-venda
               [--mensal 900 --pecas 12 --dia 10] abre o contrato mensal junto

  APAGAR — tudo tem o seu (20/09/2026)
  proposta apagar <numero> [--mesmo-assim]      contrato apagar <id> [--mesmo-assim]
  projeto apagar <id> [--mesmo-assim]           portfolio apagar <id> [--mesmo-assim]
  briefing apagar <id>                          aprovacao apagar <id>
  apresentacao apagar <id>                      reuniao apagar <id>
  documento apagar <projeto> <posicao>          cliente apagar <id>
  projeto demanda-apagar <projeto> <demanda> [--mesmo-assim]    uma tarefa só
               --mesmo-assim insiste quando há dinheiro, contrato ou trabalho ligado

  assistente                                             o que ele sabe responder
  assistente "quem precisa de mim hoje"                  responde com os dados da operação
  meu                                                    o que é seu: parado, atrasado, sem data

  documento lista                                        o que o app monta a partir da base
  documento entrega <projeto>                            o que foi entregue e onde está
  documento relatorio <projeto> [--mes 2026-10]          o mês do cliente, em números
  documento recibo <projeto> [--pagamento 1]             comprovante de um pagamento
  documento resumo <projeto>                             uso interno: venda, custo, margem
               --ver mostra no terminal em vez de abrir o arquivo

  perguntar                                              as perguntas prontas, com contexto
  perguntar briefing-falta --cliente c2                  monta o texto e copia (cole no Claude)
  perguntar carga | entregaveis --projeto pj1 | oportunidades --cliente c2
  memoria lista | memoria sugestoes                      o que o app sabe do jeito dele
  memoria guardar "Desconto" "Só à vista, até 10%" --assunto precos --quando proposta
  contatos                                               a meta de contatos do dia e da semana

  toque                                                  os toques marcados: hoje, atrasados e os próximos
  toque mensagem <id>                                    a mensagem desse toque, já copiada
  toque feito <id> ["o que ficou combinado"]             baixa o toque
  toque adiar <id> [--dias 3 | --para 2026-10-01]
  toque cancelar <id> [--motivo "..."]
  toque novo --cliente c1 [--tipo reativar|oportunidade|depoimento] [--data 2026-11-20]

  google conectar --id <ID>                              liga a SUA conta do Google: lê transcrições e cria as pastas do Drive
  google estado | google desconectar
  sync estado | ligar | agora | chave | token | desligar   dois computadores com a mesma base

  logo importar <arquivo.svg>                            guarda a logo (limpa) para animar
  logo lista                                             as logos guardadas e os loops
  logo loops                                             os 20 loops e o que cada um faz
  logo exportar --loop <id> --formato prores|mp4|webm|gif [--logo <id>] [--saida arquivo] [--sobrescrever]
                                                         o vídeo do loop: MOV ProRes (Premiere), MP4, WebM ou GIF

  modelo salvar "Nome" --de <número>                     modelo a partir de uma proposta
  modelo salvar "Nome" --servico logo --servico completa   (mesmas opções de proposta nova)
  modelo lista | modelo ver <nome> | modelo remover <nome>
  proposta nova --modelo <nome> --cliente "Nome"          o que vier a mais vence o modelo

  exemplo:
    proposta nova --cliente "Igor Teste" --servico logo --servico completa
`;

async function cmdSite([sub]) {
  if (sub === 'publicar') {
    const base = carregarBase();
    await acoes.publicarSite(base, { nuvem });
    store.salvar(base);
    console.log('\n✓ site publicado: as imagens novas do portfólio já aparecem no link do cliente\n');
    return;
  }
  throw new Error(sub ? `comando desconhecido: site ${sub}` : 'uso: site publicar');
}

// ── briefing ───────────────────────────────────────────────────────────────

const ESTADO_BRIEFING = { rascunho: '○', enviado: '◐', incompleto: '◑', respondido: '●' };

async function cmdBriefing([sub, ...resto]) {
  const { o, soltos } = opcoes(resto);

  if (!sub || sub === 'lista') {
    const lista = briefing.listar(carregarBase());
    if (!lista.length) {
      console.log('\n  nenhum briefing ainda. Depois de fechar uma proposta:  briefing novo <número>   ou, num projeto:  projeto briefing <id>\n');
      return;
    }
    console.log('');
    const base = carregarBase();
    for (const b of lista) {
      console.log(`  ${ESTADO_BRIEFING[b.estado]} ${b.id.padEnd(4)} ${String(b.propostaNumero || 'sem proposta').padEnd(12)} ${b.cliente.nome.padEnd(24)} ${briefing.ESTADOS[b.estado]}`);
      const deles = briefing.projetosDoBriefing(base, briefing.buscar(base, b.id));
      console.log(`${''.padStart(8)}${deles.length ? `projeto ${deles.map((p) => `${p.id} (${p.nome})`).join(' ou ')}${deles.length > 1 ? ` — ambíguo: briefing ligar ${b.id} --projeto <id>` : ''}` : 'sem projeto'}`);
      if (b.publicacao && !b.publicacao.retiradaEm) console.log(`${''.padStart(8)}${b.publicacao.url}`);
      if (b.faltando.length) console.log(`${''.padStart(8)}falta responder: ${b.faltando.length} pergunta(s)`);
    }
    console.log('\n  ver as respostas:  briefing ver <id>\n');
    return;
  }

  if (sub === 'novo') {
    const base = carregarBase();
    const b = briefing.daProposta(base, propostas.buscar(base, soltos[0]));
    store.salvar(base);
    console.log(`\n✓ briefing ${b.id} de ${b.cliente.nome} · ${b.servicoNome} · ${b.perguntas.length} perguntas`);
    console.log(`  ver como o cliente vê:  briefing previa ${b.id}`);
    console.log(`  pôr no ar e pegar o link:  briefing publicar ${b.id}\n`);
    return;
  }

  if (sub === 'previa') {
    const b = briefing.buscar(carregarBase(), soltos[0]);
    const servidor = previa.criar({
      raiz: RAIZ_APP,
      paginaDe: (caminho) => (caminho === '/' ? { corpo: paginaBriefing.html(b, { marca: MARCA, raiz: '/', envioUrl: '/nao-envia' }) } : null),
    });
    const porta = Number(valorDe(o.porta)) || 8790;
    servidor.listen(porta, '127.0.0.1', () => {
      const url = `http://127.0.0.1:${porta}/`;
      console.log(`\n✓ prévia do briefing ${b.id} em ${url}`);
      console.log('  (o botão de enviar não funciona na prévia)\n  Ctrl+C para fechar\n');
      if (!o['nao-abrir'] && process.platform === 'darwin') execFileSync('open', [url]);
    });
    return;
  }

  if (sub === 'publicar') {
    const base = carregarBase();
    const { b, pub } = await acoes.publicarBriefing(base, soltos[0], { nuvem, marca: MARCA });
    store.salvar(base);
    console.log(`\n✓ briefing de ${b.cliente.nome} no ar`);
    console.log(`\n  ${pub.url}\n`);
    return;
  }

  if (sub === 'sincronizar') {
    const base = carregarBase();
    const r = await acoes.sincronizarBriefings(base, { nuvem });
    store.salvar(base);
    console.log(`\n✓ ${r.conferidos} briefing(s) conferido(s), ${r.respondidos.length} respondido(s)`);
    for (const b of r.respondidos) console.log(`  ${b.id}  ${b.cliente.nome}`);
    if (r.referencias.length) console.log(`  ${r.referencias.length} link(s) do cliente viraram referência do projeto`);
    for (const x of r.referencias) await printDaReferencia(x.projetoId, x.ref.id);
    console.log('');
    return;
  }

  if (sub === 'ver') {
    const b = briefing.buscar(carregarBase(), soltos[0]);
    console.log(`\n  ${b.cliente.nome}${b.cliente.empresa ? ` · ${b.cliente.empresa}` : ''} — ${b.servicoNome}`);
    console.log(`  ${b.propostaNumero ? `proposta ${b.propostaNumero}` : 'sem proposta'} · ${briefing.ESTADOS[briefing.estadoDe(b)]}\n`);
    if (!b.respostas) {
      console.log('  ainda sem respostas.\n');
      return;
    }
    for (const p of b.perguntas) {
      const v = b.respostas[p.id];
      if (v === undefined) continue;
      const texto = Array.isArray(v)
        ? v.join(', ')
        : typeof v === 'object'
          ? Object.entries(v).map(([k, n]) => `${k}: ${n}/5`).join(' · ')
          : String(v);
      console.log(`  ${p.titulo}`);
      for (const linha of texto.split('\n')) console.log(`    ${linha}`);
      console.log('');
    }
    const falta = briefing.faltando(b);
    if (falta.length) console.log(`  ⚠ ainda falta: ${falta.join(' · ')}\n`);
    return;
  }

  if (sub === 'ligar') {
    if (!soltos[0] || (!valorDe(o.projeto) && !o.desligar)) throw new Error('uso: briefing ligar <id> --projeto <projetoId>  |  briefing ligar <id> --desligar');
    const b = comBase((base) => (o.desligar ? briefing.desligar(base, soltos[0]) : briefing.ligar(base, soltos[0], projetos.buscar(base, valorDe(o.projeto)))));
    console.log(o.desligar ? `\n✓ briefing ${b.id} sem projeto\n` : `\n✓ briefing ${b.id} ligado ao projeto ${b.projetoId}\n`);
    return;
  }

  if (sub === 'mandar') {
    if (!soltos[0]) throw new Error('uso: briefing mandar <id> [--abrir]');
    const base = carregarBase();
    const m = await acoes.mandarBriefing(base, soltos[0], { nuvem, marca: MARCA });
    store.salvar(base);
    console.log(`\n${m.texto}\n`);
    if (!m.whatsapp) {
      console.log(`  ⚠ ${m.b.cliente.nome} não tem WhatsApp cadastrado — copie a mensagem acima\n`);
      return;
    }
    console.log(`  abrir no WhatsApp: ${m.whatsapp}\n`);
    if (o.abrir) {
      if (process.platform === 'win32') execFileSync('cmd', ['/c', 'start', '', m.whatsapp]);
      else execFileSync('open', [m.whatsapp]);
      console.log(`  ✓ WhatsApp de ${m.b.cliente.nome} aberto com a mensagem\n`);
    }
    return;
  }

  if (sub === 'apagar') {
    const base = carregarBase();
    const b = briefing.apagar(base, soltos[0]);
    store.salvar(base);
    console.log(`\n✓ briefing de ${b.cliente || b.id} apagado\n`);
    return;
  }

  throw new Error(`comando desconhecido: briefing ${sub}`);
}

// ── reuniões ───────────────────────────────────────────────────────────────

async function cmdReuniao([sub, ...resto]) {
  const { o, soltos } = opcoes(resto);

  if (!sub || sub === 'lista') {
    const base = carregarBase();
    const lista = reunioes.listar(base, { clienteId: valorDe(o.cliente) });
    if (!lista.length) {
      console.log('\n  nenhuma reunião registrada. Depois de conversar com o cliente:\n    reuniao nova --cliente c1 --arquivo ~/Downloads/transcricao.txt\n');
      return;
    }
    console.log('');
    for (const r of lista) {
      const c = clientes.buscar(base, r.clienteId);
      console.log(`  ${r.id.padEnd(4)} ${tempo.curtaComAno(r.quando)}  ${c.nome.padEnd(22)} ${reunioes.TIPOS[r.tipo]}${r.transcricao ? ` · transcrição (${r.participantes.map((p) => p.nome).join(', ')})` : ' · anotação'}`);
    }
    console.log('\n  ler uma:  reuniao ver <id>   ·   contexto do cliente:  reuniao contexto <id do cliente>\n');
    return;
  }

  if (sub === 'nova') {
    const base = carregarBase();
    const transcricao = valorDe(o.arquivo) ? reunioes.doArquivo(String(o.arquivo).replace(/^~/, require('node:os').homedir())) : '';
    const r = reunioes.registrar(base, {
      clienteId: valorDe(o.cliente),
      propostaNumero: valorDe(o.proposta) || null,
      quando: valorDe(o.data) || tempo.hoje(),
      tipo: valorDe(o.tipo) || 'meet',
      titulo: valorDe(o.titulo) || '',
      link: valorDe(o.link) || '',
      anotacao: valorDe(o.nota) || '',
      transcricao,
    });
    store.salvar(base);
    console.log(`\n✓ ${r.titulo} (${r.id}) em ${tempo.curtaComAno(r.quando)}`);
    if (r.transcricao) console.log(`  transcrição com ${r.transcricao.split('\n').length} falas · ${r.participantes.map((p) => `${p.nome} (${p.falas})`).join(', ')}`);
    console.log('');
    return;
  }

  // Do Drive, sem baixar arquivo: lista as transcrições do Meet e traz a escolhida.
  if (sub === 'importar') {
    const dir = store.diretorioDados();
    const lista = await google.transcricoes(dir, { limite: Number(valorDe(o.limite)) || 10 });
    if (!lista.length) {
      console.log('\n  nenhuma transcrição encontrada no Drive.\n');
      return;
    }
    const escolhido = valorDe(o.arquivo) || valorDe(o.id);
    if (!escolhido) {
      console.log('\n  transcrições no seu Drive:\n');
      lista.forEach((x, i) => console.log(`  ${String(i + 1).padStart(2)}. ${x.name}\n      ${x.id}`));
      console.log('\n  trazer uma:  reuniao importar --cliente c2 --id <id da transcrição>\n');
      return;
    }
    const alvo = lista.find((x) => x.id === escolhido) || { id: escolhido, name: 'Transcrição', createdTime: new Date().toISOString() };
    const texto = await google.textoDaTranscricao(dir, alvo.id);
    const base = carregarBase();
    const r = reunioes.registrar(base, {
      clienteId: valorDe(o.cliente),
      propostaNumero: valorDe(o.proposta) || null,
      quando: valorDe(o.data) || alvo.createdTime.slice(0, 10),
      tipo: 'meet',
      titulo: reunioes.tituloDoDocumento(alvo.name, clientes.buscar(base, valorDe(o.cliente)).nome),
      link: alvo.webViewLink || '',
      transcricao: texto,
    });
    store.salvar(base);
    console.log(`\n✓ ${r.titulo} (${r.id}) · ${r.transcricao.split('\n').length} falas · ${r.participantes.map((p) => p.nome).join(', ')}\n`);
    return;
  }

  if (sub === 'ver') {
    const r = reunioes.buscar(carregarBase(), soltos[0]);
    console.log(`\n  ${r.titulo} — ${tempo.curtaComAno(r.quando)} (${reunioes.TIPOS[r.tipo]})`);
    if (r.link) console.log(`  ${r.link}`);
    if (r.anotacao) console.log(`\n  ${r.anotacao}`);
    if (r.transcricao) console.log(`\n${r.transcricao}`);
    console.log('');
    return;
  }

  if (sub === 'contexto') {
    const base = carregarBase();
    const clienteId = soltos[0];
    const b = briefing.garantir(base).filter((x) => x.clienteId === clienteId && x.respostas).pop() || null;
    const texto = reunioes.contexto(base, clienteId, { briefing: b });
    console.log(`\n${texto}\n`);
    if (process.platform === 'darwin' && !o['nao-copiar']) {
      execFileSync('pbcopy', { input: texto });
      console.log('  ✓ copiado — é o contexto do projeto, pronto para colar\n');
    }
    return;
  }

  if (sub === 'apagar') {
    const base = carregarBase();
    const r = reunioes.apagar(base, soltos[0]);
    store.salvar(base);
    console.log(`\n✓ reunião de ${tempo.curtaComAno(r.quando)} apagada\n`);
    return;
  }

  throw new Error(`comando desconhecido: reuniao ${sub}`);
}

// ── Google (conta pessoal) ─────────────────────────────────────────────────

const PASSOS_GOOGLE = `
  Antes de conectar, crie o acesso UMA vez, na sua conta pessoal do Google:

  1. console.cloud.google.com → crie um projeto (ex.: "design-local-first")
  2. APIs e serviços → Biblioteca → ative a "Google Drive API"
  3. Tela de permissão OAuth → Externo → preencha nome e seu e-mail
     → em Usuários de teste, adicione o seu próprio e-mail
     → PUBLIQUE o app (botão "Publicar"): em modo de teste o Google derruba o
       acesso a cada 7 dias, e você teria que reconectar toda semana
  4. Credenciais → Criar credencial → ID do cliente OAuth
     → tipo "Aplicativo para computador" → copie o ID e o segredo

  Depois:  google conectar --id <ID>     (o segredo é pedido em seguida, sem aparecer na tela)
`;

async function cmdGoogle([sub, ...resto]) {
  const { o } = opcoes(resto);
  const dir = store.diretorioDados();

  if (!sub || sub === 'estado') {
    const e = google.estado(dir);
    if (!e.conectado) {
      console.log('\n  a conta do Google ainda não está conectada.');
      console.log(PASSOS_GOOGLE);
      return;
    }
    console.log(`\n  ✓ conectado desde ${new Date(e.conectadoEm).toLocaleString('pt-BR', { timeZone: 'America/Bahia' })}`);
    console.log(`  ${google.podeEscrever(dir) ? 'leitura do Drive + as pastas que o app cria' : 'só leitura do Drive — rode "google conectar" para liberar as pastas'} · para desligar: google desconectar\n`);
    return;
  }

  if (sub === 'conectar') {
    const salvo = google.ler(dir) || {};
    const id = valorDe(o.id) || salvo.clientId;
    // sem --segredo, ele é pedido sem aparecer na tela: num argumento, ficaria no histórico do terminal
    const segredo = valorDe(o.segredo) || (valorDe(o.id) ? await require('./segredo').lerSegredo('  cole o segredo do cliente OAuth e aperte Enter (ele não aparece na tela): ') : salvo.clientSecret);
    if (!id || !segredo) {
      console.log(PASSOS_GOOGLE);
      return;
    }
    console.log('\n  abrindo o navegador… aprove com a sua conta Google. Se ele não abrir, use este endereço:');
    await google.conectar({ diretorioDados: dir, clientId: id, clientSecret: segredo });
    console.log(`\n  ✓ conectado${google.podeEscrever(dir) ? ' — já pode criar as pastas do Drive' : ''}.\n`);
    return;
  }

  if (sub === 'desconectar') {
    google.desconectar(dir);
    console.log('\n  ✓ desconectado. O token saiu desta máquina.\n');
    return;
  }

  throw new Error(`comando desconhecido: google ${sub}`);
}

function cmdToque([sub, ...resto]) {
  const { o, soltos } = opcoes(resto);
  const nomeDoCliente = (base, id) => {
    const c = (base.clientes || []).find((x) => x.id === id);
    return c ? [c.nome, c.empresa].filter(Boolean).join(' · ') : id;
  };

  if (!sub || sub === 'hoje' || sub === 'lista') {
    const base = carregarBase();
    const hoje = agenda.pendentes(base);
    const vem = agenda.proximos(base, { dias: Number(valorDe(o.dias) || 14) });
    if (!hoje.length && !vem.length) {
      console.log('\n  nenhum toque marcado. Eles nascem sozinhos ao publicar uma proposta e ao quitar um projeto.\n');
      return;
    }
    if (hoje.length) {
      console.log('\n  para hoje:\n');
      for (const x of hoje) console.log(`  ${x.atrasado ? '⚠' : '•'} ${x.id.padEnd(4)} ${tempo.curtaComAno(x.quando)}  ${nomeDoCliente(base, x.clienteId).padEnd(30)} ${x.rotulo}${x.propostaNumero ? ` (${x.propostaNumero})` : ''}${x.atrasado ? ` — há ${x.diasDeAtraso} dias` : ''}`);
    }
    if (vem.length) {
      console.log('\n  em seguida:\n');
      for (const x of vem) console.log(`    ${x.id.padEnd(4)} ${tempo.curtaComAno(x.quando)}  ${nomeDoCliente(base, x.clienteId).padEnd(30)} ${x.rotulo}`);
    }
    console.log('\n  mensagem pronta:  toque mensagem <id>   ·   depois:  toque feito <id>\n');
    return;
  }

  if (sub === 'mensagem') {
    const base = carregarBase();
    const toque = agenda.buscar(base, soltos[0]);
    // O mesmo alvo que a tela usa: com o link do briefing, o mês da mensalidade e o prazo.
    const montado = funil.alvoDoToque(base, toque);
    if (!montado) throw new Error('este toque não tem cliente nem proposta ligada');
    const m = followup.paraProposta(base, montado.alvo, { marca: MARCA, tipo: agenda.TIPOS[toque.tipo].mensagem });
    console.log(`\n  ${toque.rotulo} · ${nomeDoCliente(base, toque.clienteId)}\n`);
    console.log(`${m.texto}\n`);
    if (process.platform === 'darwin') {
      execFileSync('pbcopy', { input: m.texto });
      console.log('  ✓ copiada');
    }
    if (m.whatsapp) console.log(`  abrir no WhatsApp: ${m.whatsapp}`);
    console.log(`  quando falar com ele:  toque feito ${toque.id}\n`);
    return;
  }

  if (sub === 'feito') {
    const x = comBase((base) => agenda.marcarFeito(base, soltos[0], { nota: soltos.slice(1).join(' ') || valorDe(o.nota) || '' }));
    console.log(`\n✓ ${x.rotulo} — feito\n`);
    return;
  }

  if (sub === 'adiar') {
    const x = comBase((base) => agenda.adiar(base, soltos[0], { dias: valorDe(o.dias) || 3, para: valorDe(o.para) || null }));
    console.log(`\n✓ adiado para ${tempo.curtaComAno(x.quando)}\n`);
    return;
  }

  if (sub === 'cancelar') {
    const base = carregarBase();
    const x = agenda.cancelarToque(base, soltos[0], { motivo: valorDe(o.motivo) || '' });
    store.salvar(base);
    console.log(`\n✓ ${x.rotulo} cancelado\n`);
    return;
  }

  if (sub === 'novo') {
    const base = carregarBase();
    const cliente = clientes.buscar(base, valorDe(o.cliente) || soltos[0]);
    const tipo = valorDe(o.tipo) || 'reativar';
    const [novo] = agenda.agendar(base, { clienteId: cliente.id, tipos: [tipo], desde: valorDe(o.desde) || tempo.hoje(), motivo: valorDe(o.motivo) || 'marcado à mão' });
    if (!novo) throw new Error('já existe um toque desse tipo pendente para este cliente');
    if (valorDe(o.data)) novo.quando = tempo.exigirData(valorDe(o.data));
    store.salvar(base);
    console.log(`\n✓ ${novo.rotulo} · ${cliente.nome} · ${tempo.curtaComAno(novo.quando)} (${novo.id})\n`);
    return;
  }

  throw new Error(`comando desconhecido: toque ${sub}`);
}

const ESTADO_CICLO = { pago: '✓', aberto: '○', atrasado: '⚠', futuro: '·', pausado: '‖' };

function cmdContrato([sub, ...resto]) {
  const { o, soltos } = opcoes(resto);

  if (!sub || sub === 'lista') {
    const base = carregarBase();
    const lista = contratos.listar(base, { clienteId: valorDe(o.cliente), status: valorDe(o.status) });
    if (!lista.length) {
      console.log('\n  nenhum contrato mensal. Crie com:  contrato novo --cliente c1 --servico "Social media" --valor 900\n');
      return;
    }
    const r = contratos.receita(base);
    console.log(`\n  receita recorrente: ${real(r.ativo)}/mês · ${r.contratos} ${r.contratos === 1 ? 'contrato' : 'contratos'} · ${r.clientes} ${r.clientes === 1 ? 'cliente' : 'clientes'}`);
    console.log(`  este mês: ${real(r.recebidoNoMes)} de ${real(r.previstoNoMes)}${r.emAtraso ? `  ⚠ ${real(r.emAtraso)} em atraso (${r.atrasados})` : ''}\n`);
    for (const c of lista) {
      const ciclo = c.cicloDoMes;
      const entregas = c.entregasPorCiclo ? `${c.entreguesNoMes}/${c.entregasPorCiclo} entregas` : `${c.entreguesNoMes} entregas`;
      console.log(`  ${c.id.padEnd(5)} ${c.cliente.padEnd(32)} ${c.servico.padEnd(20)} ${real(c.valor)}/mês  dia ${String(c.diaCobranca).padStart(2)}  ${ciclo ? `${ESTADO_CICLO[ciclo.estado]} ${tempo.mesCurto(ciclo.mes)}` : '—'}  ${entregas}${c.status !== 'ativo' ? `  [${contratos.STATUS[c.status]}]` : ''}`);
    }
    console.log('\n  detalhes:  contrato ver <id>\n');
    return;
  }

  if (sub === 'novo') {
    const base = carregarBase();
    const cliente = clientes.buscar(base, valorDe(o.cliente));
    const marca = valorDe(o.marca) ? clientes.buscarMarca(base, cliente.id, valorDe(o.marca)).m : clientes.marcaPrincipal(cliente);
    const c = contratos.criar(base, {
      clienteId: cliente.id,
      marcaId: marca ? marca.id : null,
      servico: valorDe(o.servico),
      valor: servicos.lerValor(valorDe(o.valor)),
      entregasPorCiclo: valorDe(o.entregas) === undefined ? null : Number(valorDe(o.entregas)),
      diaCobranca: valorDe(o.dia) === undefined ? 5 : Number(valorDe(o.dia)),
      inicio: valorDe(o.inicio) || tempo.hoje(),
      meses: valorDe(o.meses) === undefined ? null : Number(valorDe(o.meses)),
      observacao: valorDe(o.obs),
    });
    store.salvar(base);
    console.log(`\n✓ ${c.servico} · ${cliente.nome}${marca ? ` · ${marca.nome}` : ''} — ${real(c.valor)}/mês, cobrança dia ${c.diaCobranca} (${c.id})\n`);
    return;
  }

  if (sub === 'da-proposta') {
    const base = carregarBase();
    const c = contratos.daProposta(base, soltos[0], {
      diaCobranca: valorDe(o.dia) === undefined ? 5 : Number(valorDe(o.dia)),
      inicio: valorDe(o.inicio) || tempo.hoje(),
      entregasPorCiclo: valorDe(o.entregas) === undefined ? null : Number(valorDe(o.entregas)),
    });
    store.salvar(base);
    console.log(`\n✓ contrato ${c.id} — ${c.servico}, ${real(c.valor)}/mês${c.meses ? `, ${c.meses} meses` : ''}\n`);
    return;
  }

  if (sub === 'ver') {
    const base = carregarBase();
    const c = contratos.buscar(base, soltos[0]);
    const [linha] = contratos.listar(base, { clienteId: c.clienteId }).filter((x) => x.id === c.id);
    console.log(`\n  ${c.servico} · ${linha.cliente}  (${c.id}) — ${contratos.STATUS[c.status]}`);
    console.log(`  ${real(c.valor)}/mês · cobrança dia ${c.diaCobranca} · início ${tempo.curtaComAno(c.inicio)}${c.meses ? ` · ${c.meses} meses (até ${tempo.mesCurto(linha.terminaEm)})` : ' · sem prazo combinado'}`);
    if (c.observacao) console.log(`  ${c.observacao}`);
    console.log('\n  meses:');
    for (const x of contratos.ciclos(c, {})) {
      const entregas = c.entregasPorCiclo ? `  ${x.entregues}/${c.entregasPorCiclo} entregas` : x.entregues ? `  ${x.entregues} entregas` : '';
      console.log(`  ${ESTADO_CICLO[x.estado]} ${tempo.mesCurto(x.mes).padEnd(8)} vence ${tempo.curtaComAno(x.vence)}  ${real(x.valor).padEnd(12)} ${x.pago ? `pago em ${tempo.curtaComAno(x.pagoEm)}` : x.estado}${entregas}`);
    }
    if (c.entregas.length) {
      console.log('\n  entregas:');
      for (const e of c.entregas) console.log(`  ${tempo.curtaComAno(e.em)}  ${e.tipo.padEnd(10)} ${e.titulo}${e.link ? `  ${e.link}` : ''}`);
    }
    if (c.historico.length) {
      console.log('\n  histórico:');
      for (const h of c.historico) console.log(`  ${tempo.curtaComAno(h.em)}  ${h.texto}`);
    }
    console.log('');
    return;
  }

  if (sub === 'pago') {
    const c = comBase((base) => contratos.registrarPagamento(base, soltos[0], { mes: valorDe(o.mes) || tempo.mesAtual(), valor: valorDe(o.valor) === undefined ? null : servicos.lerValor(valorDe(o.valor)), em: valorDe(o.em) || tempo.hoje() }));
    const pago = c.pagamentos[c.pagamentos.length - 1];
    console.log(`\n✓ ${tempo.mesCurto(pago.mes)} de ${c.servico}: ${real(pago.valor)} recebido\n`);
    return;
  }

  if (sub === 'entrega') {
    const e = comBase((base) => contratos.registrarEntrega(base, soltos[0], { titulo: soltos.slice(1).join(' ') || valorDe(o.titulo), tipo: valorDe(o.tipo), em: valorDe(o.em) || tempo.hoje(), link: valorDe(o.link) }));
    console.log(`\n✓ ${e.titulo} entregue em ${tempo.curtaComAno(e.em)}\n`);
    return;
  }

  if (sub === 'renovar') {
    const c = comBase((base) => contratos.renovar(base, soltos[0], { meses: valorDe(o.meses) || 6 }));
    console.log(`\n✓ ${c.servico} renovado — ${c.meses} meses no total\n`);
    return;
  }

  if (sub === 'pausar' || sub === 'retomar' || sub === 'encerrar') {
    const c = comBase((base) => contratos[sub](base, soltos[0], { motivo: valorDe(o.motivo), em: valorDe(o.em) || tempo.hoje() }));
    console.log(`\n✓ ${c.servico} · ${contratos.STATUS[c.status]}\n`);
    return;
  }

  if (sub === 'receita') {
    const base = carregarBase();
    const r = contratos.receita(base);
    console.log(`\n  receita recorrente\n`);
    console.log(`  todo mês      ${real(r.ativo)}  (${r.contratos} ${r.contratos === 1 ? 'contrato' : 'contratos'}, ${r.clientes} ${r.clientes === 1 ? 'cliente' : 'clientes'})`);
    console.log(`  este mês      ${real(r.recebidoNoMes)} recebido de ${real(r.previstoNoMes)} previsto`);
    if (r.faltaNoMes > 0) console.log(`  falta         ${real(r.faltaNoMes)}`);
    if (r.emAtraso > 0) console.log(`  em atraso     ${real(r.emAtraso)} em ${r.atrasados} ${r.atrasados === 1 ? 'mês' : 'meses'}`);
    console.log('');
    return;
  }

  if (sub === 'apagar') {
    const base = carregarBase();
    const c = contratos.apagar(base, soltos[0], { mesmoAssim: Boolean(o['mesmo-assim']) });
    store.salvar(base);
    console.log(`\n✓ contrato ${c.id} apagado\n`);
    return;
  }

  throw new Error(`comando desconhecido: contrato ${sub}`);
}

const SIMBOLO_ETAPA = { 'a-fazer': '○', fazendo: '◐', revisao: '◑', 'com-cliente': '◔', ajustes: '⚠', pronto: '✓' };
const SIMBOLO_PRIORIDADE = { normal: ' ', alta: '↑', urgente: '‼' };

async function cmdProjeto([sub, ...resto]) {
  const { o, soltos } = opcoes(resto);

  if (!sub || sub === 'lista') {
    const base = carregarBase();
    const lista = projetos.listar(base, { clienteId: valorDe(o.cliente), status: valorDe(o.status) || (o.todos ? null : 'aberto') });
    if (!lista.length) {
      console.log('\n  nenhum projeto aberto. Eles nascem sozinhos quando você confirma o fechamento de uma proposta.\n');
      return;
    }
    for (const p of lista) {
      const a = p.andamento;
      const barra = a.total ? '█'.repeat(Math.round((a.prontas / a.total) * 10)) + '░'.repeat(10 - Math.round((a.prontas / a.total) * 10)) : '──────────';
      console.log(`\n  ${p.id.padEnd(5)} ${p.nome}`);
      console.log(`        ${p.cliente} · ${projetos.ROTEIROS[p.tipo].rotulo}${p.prazo ? ` · prazo ${tempo.curtaComAno(p.prazo)}` : ''}${p.status !== 'aberto' ? ` · ${projetos.STATUS[p.status]}` : ''}`);
      console.log(`        ${barra} ${a.prontas}/${a.total}${a.comCliente ? ` · ${a.comCliente} com o cliente` : ''}${a.atrasadas ? `  ⚠ ${a.atrasadas} atrasada(s)` : ''}${a.atrasado ? '  ⚠ projeto atrasado' : ''}`);
    }
    console.log('\n  detalhes:  projeto ver <id>\n');
    return;
  }

  if (sub === 'novo') {
    const base = carregarBase();
    const cliente = clientes.buscar(base, valorDe(o.cliente));
    const marca = valorDe(o.marca) ? clientes.buscarMarca(base, cliente.id, valorDe(o.marca)).m : clientes.marcaPrincipal(cliente);
    const p = projetos.criar(base, {
      clienteId: cliente.id,
      marcaId: marca ? marca.id : null,
      nome: valorDe(o.nome) || soltos.join(' '),
      tipo: valorDe(o.tipo) || 'outro',
      prazo: valorDe(o.prazo) || null,
      observacao: valorDe(o.obs),
      comRoteiro: !o['sem-roteiro'],
    });
    store.salvar(base);
    console.log(`\n✓ ${p.nome} (${p.id}) — ${p.demandas.length} ${p.demandas.length === 1 ? 'demanda' : 'demandas'}\n`);
    return;
  }

  if (sub === 'da-proposta') {
    const base = carregarBase();
    const p = projetos.daProposta(base, soltos[0], { tipo: valorDe(o.tipo) || null, prazo: valorDe(o.prazo) || null });
    store.salvar(base);
    console.log(`\n✓ ${p.nome} (${p.id}) — ${p.demandas.length} demandas\n`);
    return;
  }

  if (sub === 'ver') {
    const base = carregarBase();
    const p = projetos.buscar(base, soltos[0]);
    const [linha] = projetos.listar(base, { clienteId: p.clienteId }).filter((x) => x.id === p.id);
    const a = linha.andamento;
    console.log(`\n  ${p.nome}  (${p.id}) — ${projetos.STATUS[p.status]}`);
    console.log(`  ${linha.cliente} · ${projetos.ROTEIROS[p.tipo].rotulo}${p.propostaNumero ? ` · proposta ${p.propostaNumero}` : ''}${p.prazo ? ` · prazo ${tempo.curtaComAno(p.prazo)}` : ''}`);
    if (pessoal.rotuloDoPapel(p)) console.log(`  papel: ${pessoal.rotuloDoPapel(p)}`);
    console.log(`  ${a.prontas} de ${a.total} prontas (${a.porcento}%)${a.atrasadas ? `  ⚠ ${a.atrasadas} atrasada(s)` : ''}`);
    if (p.observacao) console.log(`  ${p.observacao}`);
    for (const coluna of projetos.quadro(p)) {
      if (!coluna.demandas.length) continue;
      console.log(`\n  ${coluna.rotulo.toUpperCase()}`);
      for (const d of coluna.demandas) {
        const marcas = [designers.nomeDoResponsavel(d), (d.formatos || []).map((f) => projetos.FORMATOS[f]).join(' + '), d.prazo ? `prazo ${tempo.curtaComAno(d.prazo)}` : '', d.comentarios.length ? `${d.comentarios.length} coment.` : '', d.arquivos.length ? `${d.arquivos.length} arquivo(s)` : ''].filter(Boolean).join(' · ');
        console.log(`  ${SIMBOLO_ETAPA[d.etapa]}${SIMBOLO_PRIORIDADE[d.prioridade]} ${d.id.padEnd(4)} ${d.titulo.padEnd(30)} ${marcas}`);
      }
    }
    const refs = referencias.deProjeto(p);
    if (refs.length) console.log(`\n  REFERÊNCIAS (${refs.length})  projeto referencias ${p.id}`);
    console.log('\n  mover:  projeto mover ' + p.id + ' <demanda> fazendo|revisao|com-cliente|ajustes|pronto\n');
    return;
  }

  if (sub === 'demanda') {
    const d = comBase((base) => projetos.adicionar(base, soltos[0], {
      titulo: soltos.slice(1).join(' ') || valorDe(o.titulo),
      descricao: valorDe(o.descricao),
      textoArte: valorDe(o['texto-arte']),
      responsavel: valorDe(o.responsavel),
      prioridade: valorDe(o.prioridade) || 'normal',
      prazo: valorDe(o.prazo) || null,
      formatos: lista(o.formato),
    }));
    console.log(`\n✓ ${d.titulo} (${d.id})${d.formatos.length ? ` · ${d.formatos.map((f) => projetos.FORMATOS[f]).join(' + ')}` : ''}\n`);
    return;
  }

  if (sub === 'conteudo') {
    const base = carregarBase();
    const projeto = projetos.buscar(base, soltos[0]);
    const arquivo = valorDe(o.arquivo);
    const texto = arquivo ? fs.readFileSync(String(arquivo).replace(/^~/, os.homedir()), 'utf8') : fs.readFileSync(0, 'utf8');
    const peca = require('../core/pauta').umaPeca(texto, { mes: valorDe(o.mes) || tempo.mesAtual() });
    if (!peca) throw new Error('o texto está vazio');

    if (!o.mesmo) {
      console.log(`\n  título:    ${peca.titulo}`);
      console.log(`  prazo:     ${peca.prazo ? tempo.curtaComAno(peca.prazo) : '— (nenhuma data no texto)'}`);
      console.log(`  o que é:   ${peca.formatos.map((f) => projetos.FORMATOS[f]).join(' + ') || '— (não identifiquei)'}`);
      console.log(`  descrição: ${peca.linhas} linhas\n`);
      console.log(`  para cadastrar:  projeto conteudo ${projeto.id} --mesmo${arquivo ? ` --arquivo ${arquivo}` : ''} [--titulo "..."] [--prazo 2026-10-01] [--formato carrossel]\n`);
      return;
    }

    const d = projetos.adicionar(base, projeto.id, {
      titulo: valorDe(o.titulo) || peca.titulo,
      prazo: valorDe(o.prazo) || peca.prazo,
      formatos: lista(o.formato).length ? lista(o.formato) : peca.formatos,
      descricao: peca.descricao,
    });
    store.salvar(base);
    console.log(`\n✓ ${d.titulo} (${d.id})${d.formatos.length ? ` · ${d.formatos.map((f) => projetos.FORMATOS[f]).join(' + ')}` : ''}${d.prazo ? ` · ${tempo.curtaComAno(d.prazo)}` : ''}\n`);
    return;
  }

  if (sub === 'pauta') {
    const base = carregarBase();
    const projeto = projetos.buscar(base, soltos[0]);
    const arquivo = valorDe(o.arquivo);
    const texto = arquivo ? fs.readFileSync(String(arquivo).replace(/^~/, os.homedir()), 'utf8') : fs.readFileSync(0, 'utf8');
    const mes = valorDe(o.mes) || tempo.mesAtual();

    if (!o.mesmo) {
      const lido = require('../core/pauta').interpretar(texto, { mes });
      if (lido.pareceRoteiro) {
        console.log('\n  ⚠ isto parece o CONTEÚDO de uma peça (um roteiro), não uma pauta do mês.');
        console.log('    Nenhuma linha tem data nem começa por um formato, então não dá para saber onde uma peça');
        console.log('    termina e a outra começa. Crie a peça e cole isto na descrição dela:\n');
        console.log(`    projeto demanda ${projeto.id} "Nome da peça" --formato carrossel\n`);
        return;
      }
      console.log(`\n  ${lido.itens.length} ${lido.itens.length === 1 ? 'peça' : 'peças'} em ${projeto.nome}:\n`);
      for (const i of lido.itens) console.log(`  ${(i.prazo ? tempo.curtaComAno(i.prazo) : 'sem data').padEnd(12)} ${(i.formatos.length ? i.formatos.map((f) => projetos.FORMATOS[f]).join(' + ') : '—').padEnd(24)} ${i.titulo}`);
      for (const i of lido.itens.filter((x) => x.descricao)) console.log(`     ↳ ${i.titulo || 'peça'}: ${i.descricao.split('\n').length} linhas de conteúdo`);
      for (const i of lido.ignoradas) console.log(`  ⤬ ignorada: ${i.linha}  (${i.porque})`);
      console.log(`\n  para cadastrar:  projeto pauta ${projeto.id} --mesmo${arquivo ? ` --arquivo ${arquivo}` : ''}\n`);
      return;
    }

    const r = projetos.importarPauta(base, projeto.id, texto, { mes });
    if (r.pareceRoteiro) {
      console.log('\n  ⚠ isto parece o conteúdo de UMA peça, não uma pauta — nada foi cadastrado.\n');
      return;
    }
    store.salvar(base);
    console.log(`\n✓ ${r.criadas.length} ${r.criadas.length === 1 ? 'peça cadastrada' : 'peças cadastradas'}${r.repetidas.length ? ` · ${r.repetidas.length} já estavam lá` : ''}`);
    if (r.semData) console.log(`  ⚠ ${r.semData} sem data — complete em: projeto ver ${projeto.id}`);
    if (r.semFormato) console.log(`  ⚠ ${r.semFormato} sem formato`);
    console.log('');
    return;
  }

  if (sub === 'mover') {
    const d = comBase((base) => projetos.mover(base, soltos[0], soltos[1], soltos[2]));
    console.log(`\n✓ ${d.titulo} · ${projetos.ROTULOS[d.etapa]}\n`);
    return;
  }

  /**
   * `projeto editar pj1 --nome "..."` mexe no PROJETO; com a demanda no meio
   * (`projeto editar pj1 d6 --prazo ...`) continua mexendo na demanda, como sempre foi.
   */
  if (sub === 'editar' && !soltos[1]) {
    const base = carregarBase();
    const campos = {};
    if (valorDe(o.nome) !== undefined) campos.nome = o.nome;
    if (valorDe(o.tipo) !== undefined) campos.tipo = o.tipo;
    if (valorDe(o.prazo) !== undefined) campos.prazo = o.prazo;
    if (valorDe(o.status) !== undefined) campos.status = o.status;
    if (valorDe(o.cliente) !== undefined) campos.clienteId = o.cliente;
    if (valorDe(o.marca) !== undefined) campos.marcaId = o.marca;
    // `--obs` é como o `projeto novo` chama a mesma coisa; os dois valem.
    const obs = valorDe(o.observacao) ?? valorDe(o.obs);
    if (obs !== undefined) campos.observacao = obs;
    if (o.pessoal) campos.pessoal = true;
    if (o['nao-pessoal']) campos.pessoal = false;

    const p = projetos.editar(base, soltos[0], campos);
    const papel = valorDe(o.papel) !== undefined ? pessoal.marcarPapel(base, p.id, String(o.papel)) : null;
    store.salvar(base);
    if (papel) for (const a of papel.avisos) console.log(`  ⚠ ${a}`);
    const [linha] = projetos.listar(base, { status: null }).filter((x) => x.id === p.id);
    console.log(`\n✓ ${p.nome} (${p.id}) — ${linha.cliente} · ${projetos.ROTEIROS[p.tipo].rotulo}${p.prazo ? ` · prazo ${tempo.curtaComAno(p.prazo)}` : ''}${p.status !== 'aberto' ? ` · ${projetos.STATUS[p.status]}` : ''}${linha.pessoal ? ' · pessoal' : ''}${pessoal.rotuloDoPapel(p) ? ` · papel: ${pessoal.rotuloDoPapel(p)}` : ''}\n`);
    return;
  }

  if (sub === 'editar') {
    const campos = {};
    for (const k of ['titulo', 'descricao', 'responsavel', 'prioridade', 'prazo']) if (valorDe(o[k]) !== undefined) campos[k] = o[k];
    if (valorDe(o['texto-arte']) !== undefined) campos.textoArte = o['texto-arte'];
    const d = comBase((base) => projetos.editarDemanda(base, soltos[0], soltos[1], campos));
    console.log(`\n✓ ${d.titulo}${d.prazo ? ` · prazo ${tempo.curtaComAno(d.prazo)}` : ''}${d.responsavel ? ` · ${d.responsavel}` : ''}\n`);
    return;
  }

  // ── delegação (item 7): atribuir, revisar, devolver, custo
  // Desfaz uma importação que veio errada: só some o que não tem nada dentro.
  if (sub === 'limpar') {
    const base = carregarBase();
    const r = projetos.limparVazias(base, soltos[0], { mesmo: Boolean(o.mesmo) });
    if (!r.vazias.length) {
      console.log('\n  nenhuma demanda vazia neste projeto.\n');
      return;
    }
    if (!o.mesmo) {
      console.log(`\n  ${r.vazias.length} demandas sem nada dentro (sem prazo, formato, comentário, arquivo ou versão):\n`);
      for (const d of r.vazias.slice(0, 20)) console.log(`  ${d.id.padEnd(4)} ${d.titulo}`);
      if (r.vazias.length > 20) console.log(`  … e mais ${r.vazias.length - 20}`);
      console.log(`\n  para apagar:  projeto limpar ${soltos[0]} --mesmo\n`);
      return;
    }
    store.salvar(base);
    console.log(`\n✓ ${r.apagadas.length} demandas apagadas\n`);
    return;
  }

  /**
   *   projeto referencia <id> --url <u> [--aproveitar "a paleta"]
   *   projeto referencia <id> --imagem <arquivo> [--aproveitar "..."]
   *   projeto referencia <id> <ref> --aproveitar "..."    |   projeto referencia <id> <ref> --remover
   *   projeto referencia <id> --refazer-print <ref>
   *   projeto referencias <id> [--do-briefing]
   */
  if (sub === 'referencia') {
    const projetoId = soltos[0];
    if (!projetoId) throw new Error('uso: projeto referencia <projeto> --url https://... [--aproveitar "a paleta"]');
    const dir = store.diretorioDados();
    const refazer = valorDe(o['refazer-print']);
    if (refazer) {
      const r = await printDaReferencia(projetoId, refazer, { refazer: true });
      console.log(r.ok ? `\n✓ print novo: ${r.print}\n` : `\n  ✗ sem print: ${r.motivo}\n`);
      if (!r.ok) process.exitCode = 1;
      return;
    }
    if (soltos[1]) {
      if (o.remover) {
        const r = comBase((base) => referencias.remover(base, projetoId, soltos[1], { dir }));
        console.log(`\n✓ referência ${r.id} removida${r.origem === 'briefing' ? ' — e não volta do briefing' : ''}\n`);
        return;
      }
      if (o.aproveitar === undefined) throw new Error(`o que mudar?  projeto referencia ${projetoId} ${soltos[1]} --aproveitar "..." | --remover`);
      const r = comBase((base) => referencias.editar(base, projetoId, soltos[1], { aproveitar: valorDe(o.aproveitar) || '' }));
      console.log(`\n✓ ${r.id}: ${r.aproveitar || '(sem "o que aproveitar")'}\n`);
      return;
    }
    if (valorDe(o.imagem)) {
      const r = comBase((base) => referencias.adicionarImagem(base, projetoId, { caminho: String(o.imagem).replace(/^~/, os.homedir()), aproveitar: valorDe(o.aproveitar), dir }));
      console.log(`\n✓ imagem ${r.nome} (${r.id}) nas referências\n`);
      return;
    }
    if (!valorDe(o.url)) throw new Error('uso: projeto referencia <projeto> --url https://... | --imagem arquivo.png');
    const ref = comBase((base) => referencias.adicionarLink(base, projetoId, { url: valorDe(o.url), aproveitar: valorDe(o.aproveitar) }));
    console.log(`\n✓ ${ref.url} (${ref.id}) nas referências`);
    const r = await printDaReferencia(projetoId, ref.id);
    console.log(r.ok ? `  print: ${r.print}\n` : `  sem print: ${r.motivo}${referencias.redeSocial(ref.url) ? '' : `\n  tente de novo:  projeto referencia ${projetoId} --refazer-print ${ref.id}`}\n`);
    return;
  }

  if (sub === 'briefing') {
    if (!soltos[0]) throw new Error('uso: projeto briefing <id> [--roteiro identidade-visual|social-media|landing-page|site|geral]');
    const b = comBase((base) => briefing.doProjeto(base, projetos.buscar(base, soltos[0]), { roteiro: valorDe(o.roteiro) || null }));
    console.log(`\n✓ briefing ${b.id} de ${b.cliente.nome} · ${b.servicoNome} · ${b.perguntas.length} perguntas · projeto ${b.projetoId}`);
    console.log(`  ver como o cliente vê:  briefing previa ${b.id}`);
    console.log(`  pôr no ar e mandar:  briefing mandar ${b.id} [--abrir]\n`);
    return;
  }

  if (sub === 'briefings') {
    if (!soltos[0]) throw new Error('uso: projeto briefings <id>');
    const base = carregarBase();
    const p = projetos.buscar(base, soltos[0]);
    const lista = briefing.briefingsDoProjeto(base, p);
    if (!lista.length) {
      console.log(`\n  ${p.nome} ainda não tem briefing. Para criar:  projeto briefing ${p.id} [--roteiro ${briefing.roteiroSugerido(p.tipo)}]\n`);
      return;
    }
    console.log(`\n  ${p.nome} — ${lista.length} ${lista.length === 1 ? 'briefing' : 'briefings'}\n`);
    for (const b of lista) {
      const estado = briefing.estadoDe(b);
      console.log(`  ${ESTADO_BRIEFING[estado]} ${b.id.padEnd(4)} ${b.servicoNome.padEnd(18)} ${briefing.ESTADOS[estado]}${b.projetoId === undefined ? '  (pela proposta)' : ''}`);
      const datas = [`criado ${tempo.curtaComAno(String(b.criadoEm).slice(0, 10))}`, b.publicacao && b.publicacao.publicadaEm ? `no ar ${tempo.curtaComAno(String(b.publicacao.publicadaEm).slice(0, 10))}` : '', b.respondidoEm ? `respondido ${tempo.curtaComAno(String(b.respondidoEm).slice(0, 10))}` : ''].filter(Boolean);
      console.log(`${''.padStart(8)}${datas.join(' · ')}`);
      if (b.publicacao && !b.publicacao.retiradaEm) console.log(`${''.padStart(8)}${b.publicacao.url}`);
    }
    console.log(`\n  respostas:  briefing ver <id>     mandar:  briefing mandar <id>     novo:  projeto briefing ${p.id}\n`);
    return;
  }

  if (sub === 'referencias') {
    const projetoId = soltos[0];
    if (o['do-briefing']) {
      const criadas = comBase((base) => referencias.doBriefing(base, projetoId));
      console.log(`\n✓ ${criadas.length} ${criadas.length === 1 ? 'referência nova' : 'referências novas'} do briefing`);
      for (const ref of criadas) await printDaReferencia(projetoId, ref.id);
    }
    const lista = referencias.listar(carregarBase(), projetoId);
    if (!lista.length) {
      console.log(`\n  nenhuma referência. Para pôr:  projeto referencia ${projetoId} --url https://... --aproveitar "a paleta"\n`);
      return;
    }
    console.log('');
    for (const r of lista) {
      const onde = r.tipo === 'imagem' ? `imagem ${r.nome}` : r.url;
      const selo = [r.origem === 'briefing' ? 'do briefing' : '', r.tipo === 'link' ? (r.print ? 'com print' : r.rede ? `sem print (${r.rede})` : 'sem print') : ''].filter(Boolean).join(' · ');
      console.log(`  ${r.id.padEnd(4)} ${onde}${selo ? `  [${selo}]` : ''}`);
      if (r.aproveitar) console.log(`       ↳ ${r.aproveitar}`);
    }
    console.log('');
    return;
  }

  if (sub === 'mandar') {
    const m = comBase((base) => delegacao.mandar(base, soltos[0], soltos[1]));
    console.log(`\n${m.texto}\n`);
    if (!m.link) {
      console.log(`  ⚠ ${m.motivo}\n`);
      return;
    }
    console.log(`  abrir no WhatsApp: ${m.link}\n`);
    if (o.abrir) {
      if (process.platform === 'win32') execFileSync('cmd', ['/c', 'start', '', m.link]);
      else execFileSync('open', [m.link]);
      console.log(`  ✓ WhatsApp de ${m.designer} aberto com a mensagem\n`);
    }
    return;
  }

  if (sub === 'atribuir') {
    const base = carregarBase();
    const alvo = soltos[2] && soltos[2] !== 'eu' ? designers.buscar(base, soltos[2]).id : null;
    const d = projetos.atribuir(base, soltos[0], soltos[1], alvo, { custo: valorDe(o.custo) === undefined ? undefined : servicos.lerValor(valorDe(o.custo)) });
    store.salvar(base);
    console.log(`\n✓ ${d.titulo} → ${d.responsavel || 'você'}${d.custo ? ` · ${real(d.custo)}` : ''}${alvo ? `\n  mandar para ${d.responsavel}:  projeto mandar ${soltos[0]} ${d.id} --abrir` : ''}\n`);
    return;
  }

  if (sub === 'custo') {
    const d = comBase((base) => projetos.definirCusto(base, soltos[0], soltos[1], soltos[2] === undefined ? null : servicos.lerValor(soltos[2])));
    console.log(`\n✓ ${d.titulo} · ${d.custo === null ? 'sem custo' : real(d.custo)}\n`);
    return;
  }

  if (sub === 'aprovar') {
    const d = comBase((base) => projetos.aprovarInterno(base, soltos[0], soltos[1], { nota: soltos.slice(2).join(' ') || valorDe(o.nota) || '' }));
    console.log(`\n✓ ${d.titulo} aprovada na revisão — agora está com o cliente\n`);
    return;
  }

  if (sub === 'devolver') {
    const d = comBase((base) => projetos.devolver(base, soltos[0], soltos[1], { motivo: soltos.slice(2).join(' ') || valorDe(o.motivo), prazo: valorDe(o.prazo) }));
    console.log(`\n✓ ${d.titulo} devolvida para ajuste\n`);
    return;
  }

  // A pasta do projeto: dentro de Identidade Visual (ou Site), no Drive do cliente.
  if (sub === 'calendario') {
    const base = carregarBase();
    const projeto = projetos.buscar(base, soltos[0]);
    const mes = valorDe(o.mes) || tempo.mesSeguinte();
    const quantas = Number(valorDe(o.quantas) || 12);
    const mistura = o.mistura === false || valorDe(o.mistura) === 'nao'
      ? null
      : {
          estatico: Number(valorDe(o.estatico) ?? conteudo.misturaSugerida(quantas).estatico),
          carrossel: Number(valorDe(o.carrossel) ?? conteudo.misturaSugerida(quantas).carrossel),
          storys: Number(valorDe(o.storys) ?? conteudo.misturaSugerida(quantas).storys),
          'capa-reels': Number(valorDe(o.reels) ?? 0),
        };
    const cadencia = valorDe(o.cadencia) || 'tres-semana';

    const plano = conteudo.planoDoMes(base, projeto.id, { mes, quantas, mistura, cadencia });
    console.log(`\n  ${plano.pecas.length} peças em ${tempo.mesCurto(mes)} · ${conteudo.CADENCIAS[cadencia].rotulo}${plano.jaExistem.length ? ` · ${plano.jaExistem.length} dias já ocupados` : ''}\n`);
    for (const pe of plano.pecas) console.log(`  ${tempo.curtaComAno(pe.data)}  ${pe.formatos.map((f) => projetos.FORMATOS[f]).join(' + ') || '—'}`);

    if (o.mesmo) {
      const r = conteudo.criarMes(base, projeto.id, { mes, quantas, mistura, cadencia, comMolde: Boolean(o.molde) });
      store.salvar(base);
      console.log(`\n✓ ${r.criadas.length} peças criadas em ${projeto.nome}\n`);
      return;
    }

    const prompt = conteudo.promptDoMes(base, projeto.id, { mes, pecas: plano.pecas });
    if (o.ver) {
      console.log(`\n${prompt.texto}\n`);
      return;
    }
    if (process.platform === 'darwin') {
      execFileSync('pbcopy', { input: prompt.texto });
      console.log(`\n  ✓ ${prompt.caracteres} caracteres copiados — cole no Claude, e volte com a resposta em:`);
      console.log(`    projeto pauta ${projeto.id} --arquivo resposta.txt --mes ${mes}\n`);
      return;
    }
    console.log(`\n${prompt.texto}\n`);
    return;
  }

  if (sub === 'pasta') {
    const base = carregarBase();
    const r = await acoes.criarPastaDoProjeto(base, soltos[0], { diretorioDados: store.diretorioDados() });
    store.salvar(base);
    console.log(`\n✓ ${r.projeto.nome}\n  ${r.pasta.url}\n`);
    return;
  }

  if (sub === 'margem') {
    const base = carregarBase();
    const m = projetos.margem(base, soltos[0]);
    const p = projetos.buscar(base, soltos[0]);
    console.log(`\n  ${p.nome}\n`);
    console.log(`  vendido      ${real(m.vendido)}`);
    console.log(`  terceiros    ${real(m.custo)}  (${m.delegadas} demandas delegadas)`);
    console.log(`  margem       ${real(m.margem)}${m.porcento === null ? '' : `  (${m.porcento}%)`}\n`);
    return;
  }

  if (sub === 'comentar') {
    const c = comBase((base) => projetos.comentar(base, soltos[0], soltos[1], soltos.slice(2).join(' ') || valorDe(o.texto)));
    console.log(`\n✓ comentário salvo: ${c.texto}\n`);
    return;
  }

  if (sub === 'arquivo') {
    const a = comBase((base) => projetos.anexar(base, soltos[0], soltos[1], { nome: soltos.slice(2).join(' ') || valorDe(o.nome), link: valorDe(o.link) }));
    console.log(`\n✓ ${a.nome}${a.link ? ` — ${a.link}` : ''}\n`);
    return;
  }

  if (sub === 'prazo') {
    const p = comBase((base) => projetos.editar(base, soltos[0], { prazo: soltos[1] || valorDe(o.prazo) }));
    console.log(`\n✓ ${p.nome} · prazo ${p.prazo ? tempo.curtaComAno(p.prazo) : 'sem prazo'}\n`);
    return;
  }

  if (sub === 'finalizar') {
    const base = carregarBase();
    const projeto = projetos.buscar(base, soltos[0]);
    const avisos = acoes.avisosDeFinalizar(base, projeto);
    if (avisos.length && !o.mesmo) {
      console.log(`\n  ⚠ antes de finalizar ${projeto.nome}:\n`);
      for (const a of avisos) console.log(`  - ${a}`);
      console.log('\n  se está tudo certo assim:  projeto finalizar ' + projeto.id + ' --mesmo\n');
      return;
    }
    const arquivos = lista(o.arquivo).map((x) => String(x).replace(/^~/, os.homedir()));
    const r = await acoes.finalizarProjeto(base, projeto.id, { diretorioDados: store.diretorioDados(), marca: MARCA, arquivos });
    acoes.atualizarAReceber(base, store);
    store.salvar(base);

    console.log(`\n✓ ${r.projeto.nome} finalizado`);
    if (r.subidos.length) {
      console.log(`  ${r.subidos.length} ${r.subidos.length === 1 ? 'arquivo' : 'arquivos'} na Entrega Final:`);
      for (const a of r.subidos) console.log(`    ${a.nome}`);
    }
    if (r.entrega.pastaUrl) console.log(`  ${r.entrega.pastaUrl}`);
    console.log(`  pós-venda marcado: ${r.toques.map((x) => `${x.rotulo.toLowerCase()} em ${tempo.curtaComAno(x.quando)}`).join(' · ') || 'já estava marcado'}\n`);
    if (r.mensagem) {
      console.log(`${r.mensagem.texto}\n`);
      if (process.platform === 'darwin') {
        execFileSync('pbcopy', { input: r.mensagem.texto });
        console.log('  ✓ mensagem de entrega copiada');
      }
      if (r.mensagem.whatsapp) console.log(`  abrir no WhatsApp: ${r.mensagem.whatsapp}`);
      console.log('');
    }
    return;
  }

  // Quanto entrou e quanto falta NESTE projeto — controle operacional, não conciliação
  // (item 15 do documento: "sem transformar isso no aplicativo Financeiro").
  if (sub === 'dinheiro') {
    const base = carregarBase();
    const projeto = projetos.buscar(base, soltos[0]);
    const p = projeto.propostaNumero ? propostas.buscar(base, projeto.propostaNumero) : null;
    if (!p) throw new Error(`${projeto.nome} não veio de proposta — não há valor para acompanhar`);
    const r = propostas.recebido(p);
    const m = projetos.margem(base, projeto.id);
    console.log(`\n  ${projeto.nome}  ·  proposta ${p.numero}\n`);
    console.log(`  total       ${real(r.total)}`);
    console.log(`  recebido    ${real(r.somado)}${r.quitado ? '  ✓ quitado' : ''}`);
    console.log(`  pendente    ${real(r.restante)}`);
    if (m.custo) console.log(`  terceiros   ${real(m.custo)}  → margem ${real(m.margem)}${m.porcento === null ? '' : ` (${m.porcento}%)`}`);
    if ((p.pagamentos || []).length) {
      console.log('\n  pagamentos:');
      for (const x of p.pagamentos) console.log(`  ${tempo.curtaComAno(x.em)}  ${String(x.parte).padEnd(12)} ${x.valor === null ? '—' : real(x.valor)}`);
    }
    if (MARCA.pix) console.log(`\n  Pix: ${MARCA.pix.chave} (${MARCA.pix.nome})`);
    console.log('');
    return;
  }

  if (sub === 'concluir' || sub === 'pausar' || sub === 'reabrir') {
    const status = sub === 'concluir' ? 'concluido' : sub === 'pausar' ? 'pausado' : 'aberto';
    const p = comBase((base) => projetos.editar(base, soltos[0], { status }));
    console.log(`\n✓ ${p.nome} · ${projetos.STATUS[p.status]}\n`);
    return;
  }

  if (sub === 'hoje') {
    const base = carregarBase();
    const lista = projetos.paraHoje(base);
    if (!lista.length) {
      console.log('\n  nada com prazo para hoje nem atrasado.\n');
      return;
    }
    console.log('\n  produção de hoje:\n');
    for (const x of lista) console.log(`  ${x.atrasada ? '⚠' : '•'} ${x.projetoId}/${x.demandaId}  ${x.titulo.padEnd(30)} ${x.cliente}  ${x.atrasada ? `venceu ${tempo.curtaComAno(x.prazo)} (há ${x.diasDeAtraso} dias)` : 'entrega hoje'}`);
    console.log('');
    return;
  }

  if (sub === 'demanda-apagar') {
    if (!soltos[0] || !soltos[1]) throw new Error('diga o projeto e a demanda: projeto demanda-apagar <id> <demanda> [--mesmo-assim]');
    const base = carregarBase();
    const d = projetos.apagarDemanda(base, soltos[0], soltos[1], { conferir: true, mesmoAssim: Boolean(o['mesmo-assim']) });
    store.salvar(base);
    console.log(`\n✓ demanda "${d.titulo}" (${d.id}) apagada do projeto ${soltos[0]}\n`);
    return;
  }

  if (sub === 'apagar') {
    const base = carregarBase();
    const x = projetos.apagar(base, soltos[0], { mesmoAssim: Boolean(o['mesmo-assim']) });
    store.salvar(base);
    console.log(`\n✓ projeto "${x.nome}" apagado\n`);
    return;
  }

  throw new Error(`comando desconhecido: projeto ${sub}`);
}

function cmdDesigner([sub, ...resto]) {
  const { o, soltos } = opcoes(resto);

  if (!sub || sub === 'lista') {
    const base = carregarBase();
    const lista = designers.listar(base, { ativos: o.todos ? null : true });
    if (!lista.length) {
      console.log('\n  ninguém na equipe ainda. Cadastre com:  designer novo --nome "João" --valor 150\n');
      return;
    }
    const op = projetos.operacao(base);
    console.log(`\n  minha operação: ${op.demandasAbertas} demandas abertas · ${op.comigo} comigo · ${op.comDesigners} com designers${op.atrasadas ? ` · ⚠ ${op.atrasadas} atrasadas` : ''}\n`);
    for (const d of lista) {
      const c = d.carga;
      console.log(`  ${d.id.padEnd(5)} ${d.nome.padEnd(18)} ${String(c.emAberto).padStart(2)} em aberto${d.capacidade ? `/${d.capacidade}` : ''}${d.lotado ? ' ⚠ lotado' : ''}  ${c.fazendo} fazendo · ${c.emRevisao} em revisão · ${c.concluidas} prontas${c.atrasadas ? `  ⚠ ${c.atrasadas} atrasada(s)` : ''}${c.custoEmAberto ? `  ${real(c.custoEmAberto)} a pagar` : ''}${d.ativo ? '' : '  (inativo)'}`);
    }
    console.log('\n  o que está com alguém:  designer ver <id>\n');
    return;
  }

  if (sub === 'novo') {
    const d = comBase((base) => designers.criar(base, {
      nome: valorDe(o.nome) || soltos.join(' '),
      contato: valorDe(o.contato),
      email: valorDe(o.email),
      especialidades: lista(o.especialidade),
      capacidade: valorDe(o.capacidade) === undefined ? 3 : Number(valorDe(o.capacidade)),
      valorPadrao: valorDe(o.valor) === undefined ? null : servicos.lerValor(valorDe(o.valor)),
      observacao: valorDe(o.obs),
    }));
    console.log(`\n✓ ${d.nome} (${d.id}) na equipe${d.valorPadrao ? ` · ${real(d.valorPadrao)} por demanda` : ''}\n`);
    return;
  }

  if (sub === 'editar') {
    const campos = {};
    for (const k of ['nome', 'contato', 'email', 'observacao']) if (valorDe(o[k]) !== undefined) campos[k] = o[k];
    if (valorDe(o.capacidade) !== undefined) campos.capacidade = Number(valorDe(o.capacidade));
    if (valorDe(o.valor) !== undefined) campos.valorPadrao = servicos.lerValor(valorDe(o.valor));
    if (lista(o.especialidade).length) campos.especialidades = lista(o.especialidade);
    const d = comBase((base) => designers.editar(base, soltos[0], campos));
    console.log(`\n✓ ${d.nome}\n`);
    return;
  }

  if (sub === 'ver') {
    const base = carregarBase();
    const d = designers.buscar(base, soltos[0]);
    const c = designers.carga(base, d.id);
    console.log(`\n  ${d.nome}  (${d.id})${d.ativo ? '' : ' — inativo'}`);
    for (const [k, v] of [['whatsapp', d.contato], ['e-mail', d.email], ['faz', d.especialidades.join(', ')], ['por demanda', d.valorPadrao ? real(d.valorPadrao) : '']]) if (v) console.log(`  ${k}: ${v}`);
    console.log(`  ${c.emAberto} em aberto${d.capacidade ? ` de ${d.capacidade}` : ''} · ${c.concluidas} concluídas${c.atrasadas ? ` · ⚠ ${c.atrasadas} atrasada(s)` : ''}`);
    if (c.custoEmAberto) console.log(`  a pagar: ${real(c.custoEmAberto)} · já pago: ${real(c.custoPago)}`);
    if (d.observacao) console.log(`  ${d.observacao}`);
    if (c.demandas.length) {
      console.log('\n  demandas:');
      for (const x of c.demandas) console.log(`  ${x.etapa === 'pronto' ? '✓' : x.prazo && x.prazo < tempo.hoje() ? '⚠' : '○'} ${x.projetoId}/${x.id}  ${x.titulo.padEnd(28)} ${projetos.ROTULOS[x.etapa].padEnd(16)} ${x.prazo ? tempo.curtaComAno(x.prazo) : ''}${x.custo ? `  ${real(x.custo)}` : ''}`);
    }
    console.log('');
    return;
  }

  if (sub === 'inativar' || sub === 'ativar') {
    const d = comBase((base) => designers.inativar(base, soltos[0], { ativo: sub === 'ativar' }));
    console.log(`\n✓ ${d.nome} ${d.ativo ? 'ativo' : 'inativo'}\n`);
    return;
  }

  if (sub === 'apagar') {
    const d = comBase((base) => designers.apagar(base, soltos[0]));
    console.log(`\n✓ ${d.nome} saiu da equipe\n`);
    return;
  }

  throw new Error(`comando desconhecido: designer ${sub}`);
}

const ESTADO_PECA = { rascunho: '·', aguardando: '◔', aprovado: '✓', alteracao: '⚠' };

/**
 * O caminho: versão com a arte → envio → link → resposta do cliente. Cada peça decide sozinha,
 * e o que volta com alteração já nasce sabendo o que mudar.
 */
async function cmdCalendario([sub, ...resto]) {
  const { o, soltos } = opcoes(resto);
  const calendario = require('../core/calendario');
  const linhaDoPost = (p) => {
    const redes = p.redes.map((r) => `${calendario.REDES[r]}${p.postado[r] ? ' ✓' : ''}`).join(' · ');
    const formatos = p.formatos.map((f) => projetos.FORMATOS[f] || f).join(' + ') || 'sem formato';
    const aviso = p.avisos.length ? `  ⚠ ${p.avisos.map((a) => a.aviso).join('; ')}` : '';
    return `  ${p.id.padEnd(5)} ${p.dia ? `${p.hora}  ` : ''}${p.titulo} — ${formatos} · ${redes}${aviso}`;
  };

  if (!sub || sub.startsWith('--')) {
    const s = calendario.semana(carregarBase(), valorDe(o.dia) || tempo.hoje());
    console.log(`\n  Semana de ${tempo.curtaComAno(s.inicio)} a ${tempo.curtaComAno(s.fim)} — projeto ${s.projetoId}`);
    const NOMES = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
    s.dias.forEach((d, i) => {
      console.log(`\n  ${NOMES[i]} ${tempo.curta(d.dia)}${d.dia === s.hoje ? '  (hoje)' : ''}`);
      for (const p of d.posts) console.log(linhaDoPost(p));
    });
    if (s.atrasados.length) {
      console.log('\n  ATRASADOS');
      for (const p of s.atrasados) console.log(`${linhaDoPost(p)} (${tempo.curtaComAno(p.dia)})`);
    }
    if (s.semData.length) {
      console.log('\n  SEM DATA');
      for (const p of s.semData) console.log(linhaDoPost(p));
    }
    console.log('\n  arrastar:  calendario mover <peça> <AAAA-MM-DD>\n');
    return;
  }

  const artes = require('../core/calendario-artes');
  if (sub === 'posts-pasta') {
    const base = carregarBase();
    const cfg = o.criar ? await artes.criarPasta(base, { diretorioDados: store.diretorioDados() }) : { postsPasta: soltos[0] ? artes.definirPasta(base, soltos[0]) : null, ...(base.config && base.config.calendario) };
    store.salvar(base);
    if (!cfg.postsPasta) throw new Error('crie com --criar, ou cole o link: calendario posts-pasta <link>');
    console.log(`\n  Posts: ${cfg.postsPasta.url}`);
    const instrucao = artes.instrucaoDoEspaco(cfg);
    if (instrucao) console.log(`\n  ${instrucao}`);
    console.log('');
    return;
  }
  if (sub === 'buscar-artes' || sub === 'sugestoes') {
    if (sub === 'buscar-artes') {
      const r = await artes.buscar({ carregar: carregarBase, salvar: (b) => store.salvar(b), diretorioDados: store.diretorioDados() });
      console.log(`\n  ${r.novas.length} novas · ${r.atualizadas.length} atualizadas`);
    }
    const lista = artes.sugestoes(carregarBase());
    if (!lista.length) return console.log('\n  nenhuma arte esperando.\n');
    for (const x of lista) {
      const par = x.demandaId ? `→ ${x.demandaId} (${x.via === 'origem' ? 'pelo id' : 'por data e título'})` : '→ sem par: diga a peça';
      console.log(`\n  ${x.pastaId}\n    ${tempo.curtaComAno(x.data)} · ${x.titulo} · ${x.arquivos.length} ${x.arquivos.length === 1 ? 'arquivo' : 'arquivos'} ${par}`);
    }
    console.log('\n  juntar:  calendario juntar <pasta> [peça]   ·   dispensar:  calendario dispensar <pasta>\n');
    return;
  }
  if (sub === 'juntar') {
    const r = comBase((base) => artes.juntar(base, soltos[0], soltos[1] || null));
    console.log(`\n✓ a arte de ${tempo.curtaComAno(r.sugestao.data)} está na peça ${r.peca.id} — ${r.peca.titulo}\n`);
    return;
  }
  if (sub === 'dispensar') {
    comBase((base) => artes.dispensar(base, soltos[0]));
    console.log('\n✓ dispensada — não volta\n');
    return;
  }

  const id = soltos[0];
  if (!id) throw new Error(`diga a peça: calendario ${sub} <peça> …`);
  const mostrar = (p) => console.log(`\n✓${linhaDoPost(p).slice(1)}${p.dia ? `  · ${tempo.curtaComAno(p.dia)}` : '  · sem data'}\n`);

  if (sub === 'mover') {
    const dia = !soltos[1] || soltos[1] === '-' ? null : soltos[1];
    return mostrar(comBase((base) => calendario.moverPara(base, id, dia)));
  }
  if (sub === 'hora') return mostrar(comBase((base) => calendario.definirHora(base, id, soltos[1])));
  if (sub === 'redes') return mostrar(comBase((base) => calendario.definirRedes(base, id, String(soltos[1] || '').split(','))));
  if (sub === 'legenda') {
    const arquivo = valorDe(o.arquivo);
    const texto = arquivo ? fs.readFileSync(String(arquivo).replace(/^~/, os.homedir()), 'utf8') : soltos.slice(2).join(' ');
    return mostrar(comBase((base) => calendario.escreverLegenda(base, id, soltos[1], texto)));
  }
  if (sub === 'kit') {
    const k = calendario.kit(carregarBase(), id, soltos[1]);
    if (!k.legenda) throw new Error(`a peça ${id} ainda não tem legenda para ${calendario.REDES[k.rede]}`);
    console.log(`\n${k.legenda}\n`);
    if (process.platform === 'darwin') {
      execFileSync('pbcopy', { input: k.legenda });
      console.log('  ✓ legenda copiada\n');
    }
    return;
  }
  if (sub === 'postado') return mostrar(comBase((base) => calendario.marcarPostado(base, id, soltos[1], { desfazer: Boolean(o.desfazer) })));

  throw new Error(`comando desconhecido: calendario ${sub}`);
}

async function cmdAngeloia([sub, ...resto]) {
  const { soltos } = opcoes(resto);
  const angeloia = require('../core/angeloia');

  if (!sub || sub === 'lista') {
    const lista = angeloia.espacos(carregarBase());
    if (!lista.length) {
      console.log(`\n  nenhuma marca no gerador de artes. Ligue com:  angeloia espaco <cliente> <marca> <${Object.keys(angeloia.ESPACOS).join('|')}>\n`);
      return;
    }
    for (const e of lista) console.log(`\n  ${e.slug.padEnd(14)} ${e.nome} (${e.clienteId}${e.marcaId ? ` ${e.marcaId}` : ''})\n  ${''.padEnd(14)} ${e.pasta ? e.pasta.url : 'pasta ainda não criada — rode: angeloia publicar'}`);
    console.log('\n  o link vai no gerador de artes, em "Editar espaços" → "Link da pasta das demandas"\n');
    return;
  }

  if (sub === 'espaco') {
    if (!soltos[0] || !soltos[1]) throw new Error('diga o cliente e a marca: angeloia espaco <cliente> <marca|-> <slug|->');
    const marcaId = soltos[1] === '-' ? null : soltos[1];
    const slug = !soltos[2] || soltos[2] === '-' ? null : soltos[2];
    const r = comBase((base) => angeloia.definirEspaco(base, soltos[0], marcaId, slug));
    console.log(r.slug ? `\n✓ ${r.nome} publica no espaço ${r.slug}. Agora:  angeloia publicar\n` : `\n✓ ${r.nome} saiu do gerador de artes (a próxima publicação tira as peças de lá)\n`);
    return;
  }

  if (sub === 'ver') {
    const base = carregarBase();
    const projeto = projetos.buscar(base, soltos[0]);
    const { demanda } = projetos.buscarDemanda(base, soltos[0], soltos[1]);
    const j = angeloia.montar(base, projeto, demanda);
    if (!j) throw new Error(angeloia.espacoDoProjeto(base, projeto) ? `"${demanda.titulo}" não tem formato de post (estático, carrossel, capa de Reels ou storys)` : `a marca de "${projeto.nome}" não está em nenhum espaço do gerador de artes`);
    console.log(JSON.stringify(j, null, 2));
    return;
  }

  if (sub === 'publicar') {
    const base = carregarBase();
    const r = await angeloia.publicar(base, { diretorioDados: store.diretorioDados() });
    store.salvar(base);
    if (r.pulado) throw new Error(r.pulado);
    console.log(`\n  ${r.gravados.length} gravadas · ${r.iguais} iguais · ${r.tirados.length} tiradas`);
    for (const [slug, url] of Object.entries(r.pastas)) console.log(`  ${slug}: ${url}`);
    for (const e of r.erros) console.log(`  ⚠ ${e}`);
    console.log('');
    return;
  }

  throw new Error(`comando desconhecido: angeloia ${sub}`);
}

async function cmdAprovacao([sub, ...resto]) {
  const { o, soltos } = opcoes(resto);

  if (!sub || sub === 'lista') {
    const base = carregarBase();
    const lista = aprovacao.listar(base, { projetoId: valorDe(o.projeto) });
    if (!lista.length) {
      console.log('\n  nenhum envio ainda. Suba a arte com:  aprovacao versao <projeto> <demanda> --imagem arte.png\n');
      return;
    }
    for (const e of lista) {
      console.log(`\n  ${e.id.padEnd(5)} ${e.titulo}`);
      console.log(`        ${e.projeto} · ${e.pecas.length} ${e.pecas.length === 1 ? 'peça' : 'peças'}${e.noAr ? ` · no ar: ${e.publicacao.url}` : ' · ainda não enviado'}`);
      console.log(`        ✓ ${e.aprovadas} aprovadas · ⚠ ${e.pedindoAlteracao} com alteração · ◔ ${e.aguardando} esperando`);
    }
    const media = aprovacao.esperaMedia(base);
    if (media) console.log(`\n  o cliente costuma responder em ${media.texto} (${media.rodadas} ${media.rodadas === 1 ? 'rodada' : 'rodadas'})`);
    console.log('');
    return;
  }

  // A arte entra no site (mesmo lugar do portfólio) e vira a versão seguinte da peça.
  // Um carrossel é UMA peça com vários cards: repita --imagem na ordem dos cards.
  if (sub === 'versao') {
    const base = carregarBase();
    const { demanda } = projetos.buscarDemanda(base, soltos[0], soltos[1]);
    const proxima = aprovacao.versoes(demanda).length + 1;
    const origens = o.imagem === undefined ? [] : [].concat(o.imagem).map(String);
    const artes = origens.map((origem, i) => importarImagem(origem, aprovacao.caminhoDaArte(soltos[0], soltos[1], proxima, i + 1)));
    const v = aprovacao.novaVersao(base, soltos[0], soltos[1], { imagens: artes, link: valorDe(o.link), descricao: valorDe(o.descricao) });
    if (artes.length) base.sitePendente = true;
    store.salvar(base);
    console.log(`\n✓ ${demanda.titulo} · V${v.numero}${artes.length ? ` · ${artes.length} ${artes.length === 1 ? 'arte' : 'artes'}` : ''}`);
    console.log('  vai para o Drive quando o cliente aprovar.\n');
    if (artes.length) console.log('  a arte vai ao ar junto do link:  aprovacao publicar <id>\n');
    return;
  }

  // Mexer nas artes de uma versão que ainda é rascunho: acrescentar, tirar, trocar a ordem.
  if (sub === 'arte') {
    const base = carregarBase();
    const numero = o.versao ? Number(valorDe(o.versao)) : null;
    const v = aprovacao.versaoDe(base, soltos[0], soltos[1], numero);

    if (o.tirar) {
      const { versao, fora } = aprovacao.removerArte(base, soltos[0], soltos[1], v.numero, Number(valorDe(o.tirar)));
      store.salvar(base);
      console.log(`\n✓ fora: ${fora} · sobraram ${versao.imagens.length}\n`);
      return;
    }
    if (o.mover) {
      const atual = aprovacao.moverArte(base, soltos[0], soltos[1], v.numero, Number(valorDe(o.mover)), Number(valorDe(o.para)));
      store.salvar(base);
      console.log(`\n  a ordem agora:\n${atual.imagens.map((a, i) => `  ${i + 1}. ${a}`).join('\n')}\n`);
      return;
    }

    const origens = o.imagem === undefined ? [] : [].concat(o.imagem).map(String);
    if (!origens.length) {
      console.log(`\n  V${v.numero} · ${v.imagens.length} artes:\n${v.imagens.map((a, i) => `  ${i + 1}. ${a}`).join('\n') || '  (nenhuma)'}\n`);
      console.log(`  acrescentar:  aprovacao arte ${soltos[0]} ${soltos[1]} --imagem card-2.png`);
      console.log(`  trocar ordem: aprovacao arte ${soltos[0]} ${soltos[1]} --mover 3 --para 1\n`);
      return;
    }
    for (const origem of origens) {
      const arquivo = importarImagem(origem, aprovacao.caminhoDaArte(soltos[0], soltos[1], v.numero, v.imagens.length + 1));
      aprovacao.adicionarArte(base, soltos[0], soltos[1], v.numero, { imagem: arquivo });
    }
    base.sitePendente = true;
    store.salvar(base);
    console.log(`\n✓ V${v.numero} com ${v.imagens.length} artes\n`);
    return;
  }

  if (sub === 'nova') {
    const base = carregarBase();
    const e = aprovacao.preparar(base, soltos[0], { demandaIds: lista(o.peca).length ? lista(o.peca) : null, titulo: valorDe(o.titulo), recado: valorDe(o.recado) });
    store.salvar(base);
    console.log(`\n✓ envio ${e.id} com ${e.pecas.length} ${e.pecas.length === 1 ? 'peça' : 'peças'}: ${e.pecas.map((p) => `${p.titulo} V${p.versao}`).join(', ')}`);
    console.log(`  agora:  aprovacao publicar ${e.id}\n`);
    return;
  }

  if (sub === 'publicar') {
    const base = carregarBase();
    const r = await acoes.publicarAprovacao(base, soltos[0], { nuvem, marca: MARCA });
    store.salvar(base);
    console.log(`\n✓ no ar: ${r.pub.url}\n`);
    for (const x of r.retidas || []) console.log(`  ⚠ ${x.titulo}: ${x.motivo} — confira a descrição`);
    if (r.retidas && r.retidas.length) console.log('');
    if (r.mensagem) {
      console.log(`${r.mensagem.texto}\n`);
      if (process.platform === 'darwin') {
        execFileSync('pbcopy', { input: r.mensagem.texto });
        console.log('  ✓ mensagem copiada');
      }
      if (r.mensagem.whatsapp) console.log(`  abrir no WhatsApp: ${r.mensagem.whatsapp}`);
    }
    console.log('\n  quando ele responder:  aprovacao sincronizar\n');
    return;
  }

  if (sub === 'ver') {
    const base = carregarBase();
    const e = aprovacao.listar(base).find((x) => x.id === soltos[0]);
    if (!e) throw new Error(`envio "${soltos[0]}" não encontrado`);
    console.log(`\n  ${e.titulo}  (${e.id})`);
    console.log(`  ${e.projeto}${e.noAr ? `\n  ${e.publicacao.url}` : ''}\n`);
    for (const p of e.pecas) {
      const espera = p.espera ? ` · ${p.espera.respondido ? `respondeu em ${p.espera.texto}` : `esperando há ${p.espera.texto}`}` : '';
      console.log(`  ${ESTADO_PECA[p.estado]} ${p.titulo.padEnd(28)} V${p.versao}  ${aprovacao.ESTADOS[p.estado]}${espera}`);
    }
    console.log('');
    return;
  }

  if (sub === 'sincronizar') {
    const base = carregarBase();
    const r = await acoes.sincronizarAprovacoes(base, { nuvem, diretorioDados: store.diretorioDados() });
    store.salvar(base);
    if (!r.respondidos.length) {
      console.log(`\n  ${r.conferidos} ${r.conferidos === 1 ? 'envio conferido' : 'envios conferidos'} — nenhuma resposta nova.\n`);
      return;
    }
    for (const { envio, aplicadas } of r.respondidos) {
      console.log(`\n  ${envio.titulo}:`);
      for (const a of aplicadas) {
        console.log(`  ${a.estado === 'aprovado' ? '✓' : '⚠'} ${a.titulo} V${a.versao}${a.comentario ? ` — "${a.comentario}"` : ''}`);
        if (a.drive && a.drive.url) console.log(`      → Aprovado no Drive: ${a.drive.url}`);
        if (a.drive && a.drive.erro) console.log(`      ⚠ não foi para o Drive: ${a.drive.erro}\n        tente de novo:  aprovacao drive ${envio.projetoId} ${a.demandaId}`);
        if (a.drive && a.drive.mensagem) console.log(`\n${a.drive.mensagem.texto.replace(/^/gm, '      ')}\n      abrir no WhatsApp: ${a.drive.mensagem.whatsapp}`);
      }
    }
    console.log('');
    return;
  }

  if (sub === 'drive') {
    const base = carregarBase();
    if (!soltos.length) {
      const faltam = [];
      for (const p of base.projetos || []) {
        for (const d of p.demandas || []) {
          const v = aprovacao.versoes(d).find((x) => x.estado === 'aprovado');
          if (v && !(v.drive && v.drive.pastaUrl)) faltam.push(`  ${p.id} ${d.id}   ${p.nome} — ${d.titulo}${v.driveErro ? `  (⚠ ${v.driveErro.texto})` : ''}`);
        }
      }
      console.log(faltam.length ? `\n  Aprovadas fora do Drive:\n${faltam.join('\n')}\n\n  mandar:  aprovacao drive <projeto> <peça>\n` : '\n  Toda peça aprovada já está no Drive.\n');
      return;
    }
    const r = await acoes.arquivarAprovadaDeNovo(base, soltos[0], soltos[1], { diretorioDados: store.diretorioDados() });
    store.salvar(base);
    console.log(`\n  ✓ no Drive: ${r.url}\n`);
    if (r.mensagem) {
      console.log(r.mensagem.texto.replace(/^/gm, '  '));
      if (process.platform === 'darwin') {
        execFileSync('pbcopy', { input: r.mensagem.texto });
        console.log('\n  ✓ mensagem copiada');
      }
      console.log(`  abrir no WhatsApp: ${r.mensagem.whatsapp}\n`);
    }
    return;
  }

  if (sub === 'apagar') {
    const base = carregarBase();
    aprovacao.apagar(base, soltos[0]);
    store.salvar(base);
    console.log(`\n✓ envio ${soltos[0]} apagado\n`);
    return;
  }

  throw new Error(`comando desconhecido: aprovacao ${sub}`);
}

/**
 * Junta o que as outras telas já sabem. O que está em dia não aparece: painel cheio de zeros
 * é painel que ninguém lê.
 */
function cmdPainel() {
  const base = carregarBase();
  const r = painel.resumo(base);
  const linhas = painel.linhas(base);
  const marcaDe = { 1: '⚠', 2: '•', 3: '·' };

  console.log(`\n  MINHA OPERAÇÃO · ${tempo.curtaComAno(r.hoje)}\n`);
  console.log(`  vendas       ${r.vendas.abertas} ${r.vendas.abertas === 1 ? 'proposta aberta' : 'propostas abertas'} · ${[r.vendas.naMesa.unico ? real(r.vendas.naMesa.unico) : '', r.vendas.naMesa.mensal ? `${real(r.vendas.naMesa.mensal)}/mês` : ''].filter(Boolean).join(' + ') || real(0)} na mesa${r.vendas.conversao === null ? '' : ` · ${r.vendas.conversao}% de conversão`}`);
  console.log(`  produção     ${r.projetos.ativos} ${r.projetos.ativos === 1 ? 'projeto' : 'projetos'} · ${r.projetos.demandasAbertas} demandas abertas`);
  console.log(`  equipe       ${r.delegacao.comigo} comigo · ${r.delegacao.comDesigners} com designers${r.delegacao.aPagar ? ` · ${real(r.delegacao.aPagar)} a pagar` : ''}`);
  console.log(`  dinheiro     ${real(r.dinheiro.aReceberDeProjetos)} a receber de projetos${r.dinheiro.recorrenteAtivo ? ` · ${real(r.dinheiro.recorrenteAtivo)}/mês recorrente` : ''}`);
  console.log(`  pós-venda    ${r.posVenda.emPosVenda} ${r.posVenda.emPosVenda === 1 ? 'cliente' : 'clientes'} · ${r.posVenda.recorrentes} ${r.posVenda.recorrentes === 1 ? 'recorrente' : 'recorrentes'}`);

  if (!linhas.length) {
    console.log('\n  ✓ nada pedindo ação agora.\n');
    return;
  }
  console.log('\n  pedindo ação:\n');
  for (const l of linhas) console.log(`  ${marcaDe[l.urgencia]} ${String(l.valor).padStart(3)} ${l.rotulo.padEnd(34)} ${l.grupo}`);
  console.log('\n  o que fazer hoje, com as mensagens:  proposta pendencias\n');
}

function cmdApresentacao([sub, ...resto]) {
  const { o, soltos } = opcoes(resto);

  if (!sub || sub === 'lista') {
    const base = carregarBase();
    const lista = apresentacao.listar(base);
    if (!lista.length) {
      console.log('\n  nenhuma apresentação ainda. Comece com:  apresentacao nova <projeto>\n');
      return;
    }
    for (const a of lista) {
      console.log(`\n  ${a.id.padEnd(6)} ${a.titulo}`);
      console.log(`         ${a.prontos} de ${a.total} slides prontos${a.temPosts ? ' · com posts' : ''}`);
      for (const falta of a.falta) console.log(`         ⤬ ${falta.titulo}: falta ${falta.o}${falta.opcional ? ' (opcional)' : ''}`);
    }
    console.log('\n  detalhes:  apresentacao ver <id>\n');
    return;
  }

  if (sub === 'nova') {
    const a = comBase((base) => apresentacao.criar(base, soltos[0], { mesmoSemBriefing: Boolean(o['sem-briefing']) }));
    console.log(`\n✓ ${a.titulo} (${a.id})${a.perfil && a.perfil.respondido ? ' — o briefing já preencheu o que a cliente contou' : ''}\n`);
    return;
  }

  if (sub === 'ver') {
    const base = carregarBase();
    const a = apresentacao.buscar(base, soltos[0]);
    const e = apresentacao.estado(base, a.id);
    console.log(`\n  ${a.titulo}  (${a.id})`);
    console.log(`  ${e.prontos} de ${e.total} slides prontos\n`);
    for (const s of apresentacao.montar(base, a.id)) {
      console.log(`  ${s.pronto ? '✓' : '○'} ${s.titulo.padEnd(28)} ${s.falta.length ? `falta ${s.falta.join(' e ')}` : `${s.artes.length ? `${s.artes.length} arte(s)` : 'ok'}`}`);
    }
    if (a.paleta.length) console.log(`\n  paleta: ${a.paleta.map((c) => `${c.nome} ${c.hex}`).join(' · ')}`);
    if (a.tipografia.display) console.log(`  fontes: ${a.tipografia.display} (títulos) · ${a.tipografia.texto} (texto)`);
    console.log('');
    return;
  }

  // As cores vêm como "#F97C05|Laranja|marca", repetindo --cor.
  if (sub === 'paleta') {
    const cores = lista(o.cor).map((c) => {
      const [hex, nome, uso] = String(c).split('|');
      return { hex, nome, uso };
    });
    const a = comBase((base) => apresentacao.definirPaleta(base, soltos[0], cores));
    console.log(`\n✓ ${a.paleta.length} cores · principal: ${apresentacao.corPrincipal(a.paleta).nome}\n`);
    return;
  }

  if (sub === 'fontes') {
    const a = comBase((base) => apresentacao.definirTipografia(base, soltos[0], {
      display: valorDe(o.titulos),
      texto: valorDe(o.texto),
      notasDisplay: valorDe(o['nota-titulos']),
      notasTexto: valorDe(o['nota-texto']),
    }));
    console.log(`\n✓ ${a.tipografia.display} nos títulos · ${a.tipografia.texto} no texto\n`);
    return;
  }

  if (sub === 'conceito') {
    const texto = soltos.slice(1).join(' ') || valorDe(o.texto) || fs.readFileSync(0, 'utf8');
    const a = comBase((base) => apresentacao.definirConceito(base, soltos[0], texto));
    console.log(`\n✓ conceito guardado (${a.conceito.length} caracteres)\n`);
    return;
  }

  // A arte entra no site (mesmo lugar do portfólio) e fica presa ao slide.
  if (sub === 'arte' || sub === 'post') {
    const base = carregarBase();
    const a = apresentacao.buscar(base, soltos[0]);
    const slide = sub === 'post' ? 'posts' : soltos[1];
    const origem = valorDe(o.imagem) || soltos[sub === 'post' ? 1 : 2];
    const quantas = sub === 'post' ? a.posts.length : (a.artes[slide] || []).length;
    const arquivo = importarImagem(origem, aprovacao.caminhoDoSlide(a.id, slide, quantas + 1));
    if (sub === 'post') apresentacao.adicionarPost(base, a.id, { arquivo, legenda: valorDe(o.legenda) });
    else apresentacao.adicionarArte(base, a.id, slide, { arquivo, legenda: valorDe(o.legenda) });
    base.sitePendente = true;
    store.salvar(base);
    console.log(`\n✓ ${arquivo} → ${sub === 'post' ? 'A marca nas redes' : slide}\n`);
    return;
  }

  if (sub === 'tirar' || sub === 'voltar') {
    const fora = comBase((base) => apresentacao.alternarSlide(base, soltos[0], soltos[1], { dentro: sub === 'voltar' }));
    console.log(`\n✓ slides fora do deck: ${fora.join(', ') || 'nenhum'}\n`);
    return;
  }

  if (sub === 'gerar') {
    const base = carregarBase();
    const r = acoes.gerarApresentacao(base, soltos[0], { dir: path.join(store.diretorioDados(), 'apresentacoes'), marca: MARCA });
    console.log(`\n✓ ${r.destino}`);
    if (r.estado.falta.length) {
      console.log(`\n  ainda falta:`);
      for (const f of r.estado.falta) console.log(`  ⤬ ${f.titulo}: ${f.o}`);
    }
    console.log('\n  abra no navegador e imprima em PDF (ou use o botão na tela do app).\n');
    if (process.platform === 'darwin') execFileSync('open', [r.destino]);
    return;
  }

  if (sub === 'apagar') {
    const base = carregarBase();
    const a = apresentacao.apagar(base, soltos[0]);
    store.salvar(base);
    console.log(`\n✓ apresentação "${a.nome || a.id}" apagada\n`);
    return;
  }

  throw new Error(`comando desconhecido: apresentacao ${sub}`);
}

/**
 * Registra sem inventar proposta nem fingir aceite: o projeto abre, o dinheiro entra na conta
 * e o pós-venda fica marcado, como se tivesse passado pelo caminho normal.
 */
function cmdVenda(resto) {
  const { o, soltos } = opcoes(resto);
  const base = carregarBase();

  const marcados = o.servico === undefined ? [] : [].concat(o.servico).map((id) => ({ id: String(id) }));
  const pacotes = o.pacote === undefined ? [] : [].concat(o.pacote).map((id) => ({ id: String(id) }));
  if (!marcados.length && !pacotes.length) {
    console.log('\n  o que foi vendido? use --servico <id> (veja em: servico lista)\n');
    console.log('  ex.:  venda --cliente "Davi Exemplo" --empresa "Bistrô" --servico completa --valor 900 --pago sinal');
    console.log('        venda --cliente c2 --servico social-media --mensal 900 --pecas 12\n');
    return;
  }

  const quem = valorDe(o.cliente) || soltos[0] || '';
  const existente = /^c\d+$/.test(quem) ? clientes.buscar(base, quem) : null;

  const r = acoes.registrarVenda(base, {
    clienteId: existente ? existente.id : null,
    projetoId: valorDe(o.projeto) || null,
    cliente: existente ? existente.nome : quem,
    empresa: valorDe(o.empresa) || '',
    contato: valorDe(o.contato) || '',
    marcados,
    pacotes,
    valor: o.valor === undefined ? null : valorDe(o.valor),
    prazoDias: o.prazo === undefined ? null : Number(valorDe(o.prazo)),
    observacao: valorDe(o.observacao) || '',
    mensal: o.mensal === undefined ? null : valorDe(o.mensal),
    pecasPorMes: o.pecas === undefined ? null : Number(valorDe(o.pecas)),
    diaVencimento: o.dia === undefined ? 5 : Number(valorDe(o.dia)),
    pago: valorDe(o.pago) || null,
  });
  acoes.atualizarAReceber(base, store);
  store.salvar(base);

  console.log(`\n✓ venda registrada — ${r.p.cliente.nome}${r.p.cliente.empresa ? ` · ${r.p.cliente.empresa}` : ''}`);
  console.log(`  ${r.escolha.opcao} · R$ ${r.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}${(r.p.pagamentos || []).length ? ` · ${r.p.pagamentos[0].parte} recebido` : ' · nada recebido ainda'}`);
  if (r.contrato) console.log(`  contrato mensal: R$ ${r.contrato.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}, todo dia ${r.contrato.diaCobranca}`);
  console.log(`  projeto ${r.projeto.id} aberto com ${r.projeto.demandas.length} demandas`);
  console.log(`\n  mandar o briefing:  proposta pagamento ${r.p.numero} --parte sinal   (se ainda não registrou)`);
  console.log(`  ver o projeto:      projeto ver ${r.projeto.id}\n`);
}

function cmdAssistente(resto) {
  const base = carregarBase();
  const pergunta = resto.join(' ').trim();

  const mostrar = (r) => {
    console.log(`\n  ${r.titulo}\n`);
    if (!r.linhas.length) console.log(`  ${r.vazio}\n`);
    else {
      for (const l of r.linhas) console.log(`  · ${l.texto}`);
      console.log('');
    }
  };

  if (!pergunta) {
    console.log('\n  pergunte com as suas palavras. O que eu sei responder:\n');
    for (const p of assistente.lista()) console.log(`  ${p.id.padEnd(16)} ${p.rotulo}`);
    console.log('\n  ex.:  assistente "quem precisa de mim hoje"\n');
    return;
  }

  const porId = assistente.lista().find((p) => p.id === pergunta);
  const r = porId ? assistente.porId(base, pergunta) : assistente.responder(base, pergunta);
  if (!r.entendeu) {
    console.log('\n  não sei responder isso ainda. Sei estas:\n');
    for (const p of r.sugestoes) console.log(`  ${p.id.padEnd(16)} ${p.rotulo}`);
    console.log('');
    return;
  }
  mostrar(r);
}

function cmdMeu() {
  const base = carregarBase();
  const lista = pessoal.meus(base, {});
  const placar = pessoal.placar(base, {});
  if (!lista.length) {
    console.log('\n  nenhum projeto seu. Cadastre-se como cliente com --pessoal e os projetos nascem marcados.\n');
    return;
  }
  console.log(`\n  ${placar.frase}\n`);
  for (const p of lista) {
    console.log(`  ${p.nome.padEnd(28)} ${String(p.abertas + ' abertas').padEnd(12)} ${p.atrasadas ? `${p.atrasadas} atrasadas · ` : ''}${p.semPrazo ? `${p.semPrazo} sem data · ` : ''}parado há ${p.parado} ${p.parado === 1 ? 'dia' : 'dias'}`);
  }
  console.log('');
}

function cmdDocumento([sub, ...resto]) {
  const { o, soltos } = opcoes(resto);

  if (!sub || sub === 'lista') {
    console.log('\n  documentos que o app monta a partir do que já está na base:\n');
    for (const [id, def] of Object.entries(documentos.TIPOS)) {
      console.log(`  ${id.padEnd(12)} ${def.rotulo}${def.interno ? '  (uso interno)' : ''}`);
    }
    console.log('\n  uso:  documento entrega pj1   ·   documento relatorio pj1 --mes 2026-10');
    console.log('  tirar da ficha do projeto:  documento apagar pj1 0   (0 = o primeiro da lista)\n');
    return;
  }

  const base = carregarBase();
  const projetoId = soltos[0];
  if (!projetoId) throw new Error(`de qual projeto?  documento ${sub} pj1`);

  if (sub === 'apagar') {
    const doc = acoes.apagarDocumento(base, projetoId, Number(soltos[1] ?? 0));
    store.salvar(base);
    console.log(`\n✓ "${doc.titulo}" saiu da lista do projeto (o arquivo continua em ${doc.arquivo})\n`);
    return;
  }

  const r = acoes.gerarDocumento(base, sub, projetoId, {
    dir: path.join(store.diretorioDados(), 'documentos'),
    marca: MARCA,
    mes: valorDe(o.mes) || undefined,
    indice: o.pagamento ? Number(valorDe(o.pagamento)) : undefined,
  });

  if (o.ver) {
    for (const b of r.doc.blocos) {
      console.log(`\n  ${b.titulo.toUpperCase()}`);
      if (b.itens) for (const i of b.itens) console.log(`    · ${i}`);
      else console.log(`    ${b.texto}`);
    }
    console.log('');
    return;
  }

  acoes.registrarDocumento(base, projetoId, { tipo: sub, titulo: r.doc.titulo, arquivo: r.destino });
  store.salvar(base);
  console.log(`\n✓ ${r.doc.titulo} — ${r.destino}`);
  if (process.platform === 'darwin') {
    execFileSync('open', [r.destino]);
    console.log('  abri no navegador: para virar PDF, imprima (⌘P) e salve como PDF\n');
  } else {
    console.log('');
  }
}

function cmdPerguntar([sub, ...resto]) {
  const { o, soltos } = opcoes(resto);

  if (!sub || sub === 'lista') {
    console.log('\n  perguntas prontas:\n');
    for (const [id, def] of Object.entries(perguntas.ASSUNTOS)) {
      console.log(`  ${id.padEnd(20)} ${def.rotulo}`);
      console.log(`  ${''.padEnd(20)} precisa de: ${def.precisa === 'operacao' ? 'nada, é sobre a operação' : `um ${def.precisa}`}\n`);
    }
    console.log('  uso:  perguntar briefing-falta --cliente c2\n');
    return;
  }

  const base = carregarBase();
  const r = perguntas.montar(base, sub, {
    clienteId: valorDe(o.cliente) || null,
    projetoId: valorDe(o.projeto) || soltos[0] || null,
    pergunta: valorDe(o.pergunta) || null,
  });

  if (o.ver) {
    console.log(`\n${r.texto}\n`);
    return;
  }
  if (process.platform === 'darwin') {
    execFileSync('pbcopy', { input: r.texto });
    console.log(`\n✓ ${r.rotulo} — ${r.caracteres} caracteres copiados.`);
    console.log('  cole no Claude (aqui mesmo, no terminal) e mande.\n');
    return;
  }
  console.log(`\n${r.texto}\n`);
}

/**
 * O que é DELE: como trabalha, o que cobra, o que já decidiu que não faz mais. Entra sozinha
 * no contexto das perguntas, no momento em que faz sentido.
 */
function cmdMemoria([sub, ...resto]) {
  const { o, soltos } = opcoes(resto);

  if (!sub || sub === 'lista') {
    const base = carregarBase();
    const lista = memoria.listar(base, { assunto: valorDe(o.assunto) });
    if (!lista.length) {
      console.log('\n  a memória está vazia. Veja o que dá para guardar:  memoria sugestoes\n');
      return;
    }
    let assunto = null;
    for (const m of lista) {
      if (m.assunto !== assunto) {
        assunto = m.assunto;
        console.log(`\n  ${memoria.ASSUNTOS[assunto].toUpperCase()}`);
      }
      console.log(`  ${m.id.padEnd(7)} ${m.titulo}`);
      console.log(`  ${''.padEnd(7)} ${m.conteudo}`);
      console.log(`  ${''.padEnd(7)} aparece em: ${m.quando.join(', ')}`);
    }
    console.log('');
    return;
  }

  if (sub === 'guardar') {
    const m = comBase((base) => memoria.guardar(base, {
      assunto: valorDe(o.assunto),
      titulo: valorDe(o.titulo) || soltos[0],
      conteudo: valorDe(o.conteudo) || soltos.slice(1).join(' '),
      quando: lista(o.quando).length ? lista(o.quando) : ['sempre'],
    }));
    console.log(`\n✓ ${m.titulo} (${m.id}) · ${memoria.ASSUNTOS[m.assunto]}\n`);
    return;
  }

  if (sub === 'sugestoes') {
    const base = carregarBase();
    const ideias = memoria.sugestoes(base);
    if (!ideias.length) {
      console.log('\n  nada novo a sugerir — o que o app sabe já está na memória.\n');
      return;
    }
    if (o.guardar) {
      const guardadas = comBase((b) => ideias.map((i) => memoria.guardar(b, i)));
      console.log(`\n✓ ${guardadas.length} lembranças guardadas: ${guardadas.map((m) => m.titulo).join(' · ')}\n`);
      return;
    }
    console.log('\n  o app já sabe estas coisas; guarde as que estiverem certas:\n');
    for (const i of ideias) {
      const resumo = i.conteudo.length > 160 ? `${i.conteudo.slice(0, 160)}…` : i.conteudo;
      console.log(`  [${i.assunto}] ${i.titulo}`);
      console.log(`     ${resumo.split('\n').join('\n     ')}\n`);
    }
    console.log('  para guardar todas:  memoria sugestoes --guardar\n');
    return;
  }

  if (sub === 'esquecer') {
    const m = comBase((base) => memoria.esquecer(base, soltos[0]));
    console.log(`\n✓ esqueci: ${m.titulo}\n`);
    return;
  }

  throw new Error(`comando desconhecido: memoria ${sub}`);
}

function tirarPrint(pedido) {
  retratos.pedidoDe(pedido); // lança aqui, antes de abrir o Electron
  // Só nos testes: um PNG no lugar da janela, passando pelo MESMO `retratos.obter` do app.
  if (process.env.DESIGN_PRINT_DE_TESTE) return printDeTeste(pedido, process.env.DESIGN_PRINT_DE_TESTE);
  const electron = path.join(RAIZ_APP, 'node_modules', '.bin', 'electron');
  if (!fs.existsSync(electron)) throw new Error('o print precisa do Electron do app — rode npm install');
  const ambiente = { ...process.env, DESIGN_RETRATO_PEDIDO: JSON.stringify(pedido) };
  delete ambiente.ELECTRON_RUN_AS_NODE;
  const { spawnSync } = require('node:child_process');
  const r = spawnSync(electron, ['.'], { cwd: RAIZ_APP, encoding: 'utf8', timeout: 180000, env: ambiente });
  const bloco = String(r.stdout || '').split('===RETRATO===')[1];
  if (!bloco) throw new Error(`o Electron não devolveu o print${r.error ? ` (${r.error.message})` : ''}\n${String(r.stderr || '').split('\n').slice(-8).join('\n')}`);
  const saida = JSON.parse(bloco.split('===FIM===')[0].trim());
  if (!saida.ok) throw new Error(saida.erro);
  return saida.dados;
}

/** O `tirarPrint` dos testes: sem Electron, o registro e o arquivo saem iguais aos do app. */
function printDeTeste(pedido, png) {
  const pasta = path.join(store.diretorioDados(), retratos.PASTA);
  const falso = async ({ nome }) => {
    if (png === 'falha') return { pagina: null, falhas: [{ item: 'pagina', erro: 'o site não respondeu (teste)' }] };
    fs.mkdirSync(pasta, { recursive: true });
    fs.copyFileSync(png, path.join(pasta, nome));
    return { pagina: nome, falhas: [] };
  };
  return retratos.obter({ pedido, pasta, retratar: falso, agora: tempo.agora, refazer: Boolean(pedido.refazer) });
}

function printDaReferencia(projetoId, refId, { refazer = false } = {}) {
  return referencias.tirarPrint({
    lerBase: carregarBase,
    gravar: async (fn) => comBase(fn),
    projetoId,
    refId,
    dir: store.diretorioDados(),
    obterPrint: tirarPrint,
    refazer,
  });
}

async function cmdLogo([sub, ...args]) {
  const { o, soltos } = opcoes(args);
  const dir = store.diretorioDados();
  if (sub === 'importar') {
    const arquivo = soltos[0] || valorDe(o.arquivo);
    if (!arquivo) throw new Error('uso: logo importar <arquivo.svg>');
    const de = path.resolve(String(arquivo));
    if (!fs.existsSync(de) || !fs.statSync(de).isFile()) throw new Error(`não achei o arquivo ${arquivo}`);
    logo.conferirTamanho(fs.statSync(de).size);
    const r = logo.importar({ dir, texto: fs.readFileSync(de, 'utf8'), nome: path.basename(de) });
    console.log(`\n✓ logo ${r.novo ? 'guardada' : 'já estava guardada'}: ${r.nome} (${r.id})`);
    for (const a of r.avisos) console.log(`  ⚠ ${a}`);
    console.log(`  anime com: logo exportar --logo ${r.id} --loop pulso --formato prores\n`);
    return r;
  }
  if (sub === 'lista') {
    const todas = logo.listar(dir);
    if (!todas.length) console.log('\n  nenhuma logo ainda — logo importar <arquivo.svg>');
    for (const l of todas) console.log(`\n  ${l.id}  ${l.nome}  ·  importada ${l.importadaEm}${l.avisos.length ? `  ·  ${l.avisos.length} aviso(s)` : ''}`);
    console.log(`\n  loops: ${loops.LOOPS.map((l) => `${l.id} (${l.nome})`).join(', ')}\n  formatos:\n${Object.entries(videoLogo.FORMATOS).map(([id, f]) => `    ${id.padEnd(7)} ${f.nome} — ${f.uso}`).join('\n')}\n`);
    return todas;
  }
  if (sub === 'loops') {
    console.log(`\n  ${loops.LOOPS.length} loops:`);
    for (const l of loops.LOOPS) console.log(`    ${l.id.padEnd(10)} ${l.nome} — ${l.resumo}${l.porPeca ? '  ·  peça por peça (melhor com a logo em camadas)' : ''}`);
    console.log('\n  exporte com: logo exportar --loop <id> --formato prores|mp4|webm|gif\n');
    return loops.LOOPS;
  }
  if (sub === 'exportar') {
    const loop = valorDe(o.loop);
    const formato = valorDe(o.formato);
    if (!loop || !formato) throw new Error(`uso: logo exportar --loop ${loops.IDS.join('|')} --formato prores|mp4|webm|gif [--logo <id>] [--saida arquivo] [--sobrescrever]  (logo loops mostra o que cada um faz)`);
    loops.conferirLoop(loop);
    videoLogo.nomeSugerido('x', loop, formato); // formato errado para aqui
    require('../core/ffmpeg').exigir(); // sem ffmpeg, para antes de anunciar os quadros
    const l = logo.buscar(dir, valorDe(o.logo));
    const nome = videoLogo.nomeSugerido(l.nome, loop, formato);
    const saida = videoLogo.destinoLivre(valorDe(o.saida) ? String(o.saida) : path.join(pastaDeDownloads(), nome), { sobrescrever: Boolean(o.sobrescrever) });
    console.log(`\n  desenhando os quadros de ${l.nome} · ${loop} · ${videoLogo.FORMATOS[formato].nome}…`);
    const r = await videoLogo.exportar({ svg: l.svg, loop, formato, saida, rasterizar: rasterizarDaCli });
    console.log(`✓ ${r.arquivo.replace(os.homedir(), '~')} · ${r.largura}×${r.altura} · ${r.fps} fps · ${r.quadros} quadros · ${Math.round(r.bytes / 1024)} KB\n`);
    return r;
  }
  console.log('\n  logo importar <arquivo.svg> | logo lista | logo loops | logo exportar --loop <loop> --formato prores|mp4|webm|gif [--logo <id>] [--saida arquivo] [--sobrescrever]\n');
  return undefined;
}

function pastaDeDownloads() {
  const d = path.join(os.homedir(), 'Downloads');
  return fs.existsSync(d) ? d : process.cwd();
}

/**
 * Quem desenha os quadros na CLI: o Electron do app sem janela (`DESIGN_LOGO_PEDIDO`), o mesmo
 * esquema do `tirarPrint`. Só nos testes (`DESIGN_QUADROS_DE_TESTE`), PNGs com alfa gerados em
 * Node, para o ffmpeg de verdade rodar sem abrir o Electron.
 */
async function rasterizarDaCli(pedido) {
  if (process.env.DESIGN_QUADROS_DE_TESTE) {
    const png = require('../core/png-simples');
    if (process.env.DESIGN_QUADROS_DE_TESTE === 'falha') throw new Error('o desenho dos quadros falhou (teste)');
    if (process.env.DESIGN_QUADROS_DE_TESTE === 'sem-mensagem') throw { type: 'error' }; // eslint-disable-line no-throw-literal
    for (let i = 0; i < pedido.total; i++) fs.writeFileSync(path.join(pedido.pasta, videoLogo.nomeDoQuadro(i, 'png')), png.quadradoTransparente(pedido.largura, pedido.altura, i / pedido.total));
    return;
  }
  const c = videoLogo.electronDaCli({ raiz: RAIZ_APP });
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'design-perfil-logo-'));
  const ambiente = { ...process.env, DESIGN_LOGO_PEDIDO: JSON.stringify(pedido), DESIGN_LOGO_PERFIL: perfil };
  delete ambiente.ELECTRON_RUN_AS_NODE;
  const { spawnSync } = require('node:child_process');
  let r;
  try {
    r = spawnSync(c.binario, c.args, { cwd: c.cwd, encoding: 'utf8', timeout: 10 * 60 * 1000, env: ambiente });
  } finally {
    fs.rmSync(perfil, { recursive: true, force: true });
  }
  const bloco = String(r.stdout || '').split('===QUADROS===')[1];
  if (!bloco) throw new Error(`o Electron não desenhou os quadros${r.error ? ` (${r.error.message})` : ''}\n${String(r.stderr || '').split('\n').slice(-8).join('\n')}`);
  const saida = JSON.parse(bloco.split('===FIM===')[0].trim());
  if (!saida.ok) throw new Error(saida.erro || 'o Electron falhou ao desenhar os quadros, sem dizer o motivo');
}

/**
 * Mostra a mensagem e o código copia e cola; com --abrir, abre o WhatsApp com a mensagem (o
 * código vai na segunda, pelo app — ou copie daqui).
 */
function cmdPix(args) {
  const { o } = opcoes(args);
  const numero = valorDe(o.proposta);
  const clienteId = valorDe(o.cliente);
  if (!numero && !clienteId) {
    console.log('\n  pix --proposta <número> --v <valor> [--ref "sinal de 50%"] [--abrir]\n  pix --cliente <id> --v <valor>\n');
    return;
  }
  const c = pix.cobranca(carregarBase(), { numero, clienteId, valor: valorDe(o.v), referente: valorDe(o.ref) });
  console.log(`\n${c.texto}\n\n  copia e cola:\n  ${c.codigo}\n`);
  if (!c.link) {
    console.log(`  ⚠ ${c.motivo}\n`);
    return;
  }
  console.log(`  abrir no WhatsApp: ${c.link}\n  o código, na segunda: ${c.linkCodigo}\n`);
  if (o.abrir) {
    if (process.platform === 'win32') execFileSync('cmd', ['/c', 'start', '', c.link]);
    else execFileSync('open', [c.link]);
    console.log('  ✓ WhatsApp aberto com a mensagem\n');
  }
}

/**
 *   sync estado | sync ligar [--chave <k>] | sync agora | sync chave | sync token | sync desligar
 */
async function cmdSync([sub = 'estado', ...resto]) {
  const sincronia = require('../core/sincronia');
  const { o } = opcoes(resto);
  if (sub === 'estado') {
    const c = sincronia.configuracao();
    console.log(`\n  sincronia ${c.ligada ? 'ligada' : 'desligada'} · ${c.servidor}${c.ultima ? ` · última ${c.ultima}` : ''}${c.erro ? `\n  ✗ ${c.erro}` : ''}\n`);
    return;
  }
  if (sub === 'ligar') {
    const chave = valorDe(o.chave) || sincronia.chaveAtual() || sincronia.novaChave();
    sincronia.configurar({ chave, servidor: valorDe(o.servidor) });
    console.log(`\n✓ sincronia ligada. Segredo do Worker (SYNC_TOKEN): ${sincronia.tokenDeAcesso(chave)}\n  chave para o outro computador: sync chave\n`);
    return;
  }
  if (sub === 'chave') { console.log(sincronia.chaveAtual() || '(desligada)'); return; }
  if (sub === 'token') { const c = sincronia.chaveAtual(); console.log(c ? sincronia.tokenDeAcesso(c) : '(desligada)'); return; }
  if (sub === 'desligar') { sincronia.desligar(); console.log('\n✓ sincronia desligada neste computador\n'); return; }
  if (sub === 'agora') {
    const r = await sincronia.sincronizar({ site: path.join(RAIZ_APP, 'site') });
    console.log(`\n✓ ${JSON.stringify(r)}\n`);
    return;
  }
  throw new Error(`comando desconhecido: sync ${sub}`);
}

function main(argv) {
  if (argv[0] === 'sync') return cmdSync(argv.slice(1));
  const [cmd, ...resto] = argv;
  if (cmd === 'servico') return cmdServico(resto);
  if (cmd === 'proposta') return cmdProposta(resto);
  if (cmd === 'portfolio') return cmdPortfolio(resto);
  if (cmd === 'perfil') return cmdPerfil(resto);
  if (cmd === 'cliente') return cmdCliente(resto);
  if (cmd === 'modelo') return cmdModelo(resto);
  if (cmd === 'painel' || !cmd) return cmdPainel();
  if (cmd === 'contatos') return cmdContatos();
  if (cmd === 'toque') return cmdToque(resto);
  if (cmd === 'contrato') return cmdContrato(resto);
  if (cmd === 'projeto') return cmdProjeto(resto);
  if (cmd === 'designer') return cmdDesigner(resto);
  if (cmd === 'aprovacao') return cmdAprovacao(resto);
  if (cmd === 'angeloia') return cmdAngeloia(resto);
  if (cmd === 'calendario') return cmdCalendario(resto);
  if (cmd === 'apresentacao') return cmdApresentacao(resto);
  if (cmd === 'venda') return cmdVenda(resto);
  if (cmd === 'assistente') return cmdAssistente(resto);
  if (cmd === 'meu' || cmd === 'meus') return cmdMeu();
  if (cmd === 'documento') return cmdDocumento(resto);
  if (cmd === 'perguntar') return cmdPerguntar(resto);
  if (cmd === 'memoria') return cmdMemoria(resto);
  if (cmd === 'site') return cmdSite(resto);
  if (cmd === 'briefing') return cmdBriefing(resto);
  if (cmd === 'reuniao') return cmdReuniao(resto);
  if (cmd === 'google') return cmdGoogle(resto);
  if (cmd === 'pix') return cmdPix(resto);
  if (cmd === 'logo') return cmdLogo(resto);
  console.log(AJUDA);
  return undefined;
}

if (require.main === module) {
  Promise.resolve()
    .then(() => main(process.argv.slice(2)))
    .catch((erro) => {
      const texto = (erro && erro.message) || (erro && typeof erro !== 'object' && String(erro)) || 'falhou sem dizer o motivo (erro sem mensagem)';
      console.error(`\n✗ ${texto}\n`);
      process.exitCode = 1;
    });
}

module.exports = { main, marcadoDoTexto, extraDoTexto };
