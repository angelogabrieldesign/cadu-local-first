'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { app, BrowserWindow, ipcMain, dialog, shell, clipboard, nativeTheme, Notification } = require('electron');

if (process.platform === 'win32' && app.isPackaged && !process.env.DESIGN_RAIZ_PROJETO) {
  process.env.DESIGN_RAIZ_PROJETO = path.join(app.getPath('appData'), 'design-local-first');
}

const store = require('../core/store/base');

const quedas = require('../core/quedas');
const COMPUTADOR = os.hostname();
if (!process.env.DESIGN_RETRATO_PEDIDO && !process.env.DESIGN_LOGO_PEDIDO) {
  const dirDados = store.diretorioDados();
  const semVideo = process.argv.includes('--sem-aceleracao') || quedas.semAceleracao(dirDados);
  if (semVideo) app.disableHardwareAcceleration();
  quedas.anotar(dirDados, COMPUTADOR, `abrindo (Electron ${process.versions.electron}, código em ${__dirname}${semVideo ? ', SEM aceleração de vídeo' : ''})`);
  app.on('child-process-gone', (_e, d) => quedas.registrarProcesso(dirDados, COMPUTADOR, d));
  app.on('render-process-gone', (_e, _wc, d) => quedas.anotar(dirDados, COMPUTADOR, 'a janela caiu', { motivo: d && d.reason, codigo: d && d.exitCode }));
  process.on('uncaughtException', (erro) => {
    console.error(erro);
    quedas.anotar(dirDados, COMPUTADOR, 'erro não pego', { erro: String((erro && erro.stack) || erro).slice(0, 2000) });
  });
  process.on('unhandledRejection', (erro) => quedas.anotar(dirDados, COMPUTADOR, 'promessa sem tratamento', { erro: String((erro && erro.stack) || erro).slice(0, 2000) }));
}
const tempo = require('../core/tempo');
const propostas = require('../core/propostas');
const servicos = require('../core/servicos');
const portfolio = require('../core/portfolio');
const clientes = require('../core/clientes');
const funil = require('../core/funil');
const modelosProposta = require('../core/modelos-proposta');
const pagina = require('../core/pagina');
const acoes = require('../core/acoes');
const briefing = require('../core/briefing');
const reunioes = require('../core/reunioes');
const followup = require('../core/followup');
const referencias = require('../core/referencias');
const delegacao = require('../core/delegacao');
const pix = require('../core/pix');
const agenda = require('../core/agenda');
const contratos = require('../core/contratos');
const projetos = require('../core/projetos');
const designers = require('../core/designers');
const aprovacao = require('../core/aprovacao');
const drive = require('../core/drive');
const apresentacao = require('../core/apresentacao');
const perguntas = require('../core/perguntas');
const conteudo = require('../core/conteudo');
const documentos = require('../core/documentos');
const assistente = require('../core/assistente');
const pessoal = require('../core/pessoal');
const google = require('../core/google');
const painel = require('../core/painel');
const importar = require('../core/importar');
const imagens = require('../core/imagens');
const previa = require('../core/previa');
const nuvemModulo = require('../core/nuvem');
const { MARCA, EU } = require('../core/marca');

const NOME_DO_APP = 'App de Design';
const retratos = require('../core/retratos');
const logo = require('../core/logo');
const loops = require('../core/loops');
const videoLogo = require('../core/video-logo');
const angeloia = require('../core/angeloia');
const { umaPorVez } = require('../core/uma-por-vez');
// só a chave "Atualizar sozinho"; o atualizar em si roda na thread (versoes-trabalho.js)
const versoes = require('../core/versoes');
const calendario = require('../core/calendario');
const calendarioArtes = require('../core/calendario-artes');

/**
 * Onde mora o PROJETO (site/, wrangler). Rodando do repositório, é a pasta de cima. No app
 * empacotado, o empacotador grava o caminho no package.json: as imagens novas do portfólio e
 * o wrangler continuam na pasta do projeto, não dentro do aplicativo.
 */
function raizDoProjeto() {
  const aqui = path.join(__dirname, '..', '..');
  if (process.env.DESIGN_RAIZ_PROJETO) return semearSite(aqui, process.env.DESIGN_RAIZ_PROJETO);
  if (!app.isPackaged) return aqui;
  try {
    const gravada = require(path.join(aqui, 'package.json')).raizProjeto;
    if (gravada && fs.existsSync(path.join(gravada, 'site'))) return gravada;
  } catch {
    // sem caminho gravado: usa a cópia de site/ que veio no pacote, só para mostrar
  }
  return aqui;
}

function semearSite(pacote, raiz) {
  const copiar = (de, para) => {
    for (const n of fs.readdirSync(de)) {
      if (n.startsWith('.')) continue;
      const a = path.join(de, n);
      const b = path.join(para, n);
      if (fs.statSync(a).isDirectory()) copiar(a, b);
      else if (!fs.existsSync(b)) {
        fs.mkdirSync(para, { recursive: true });
        fs.copyFileSync(a, b);
      }
    }
  };
  try {
    copiar(path.join(pacote, 'site'), path.join(raiz, 'site'));
  } catch (erro) {
    console.error('[site] não consegui semear o site/ do pacote:', erro.message);
  }
  return raiz;
}

/** O cliente OAuth: o do google.json deste computador, ou o que chegou do Mac (google-cliente.json). */
function clienteGoogle() {
  const g = google.ler(store.diretorioDados());
  if (g && g.clientId && g.clientSecret) return { clientId: g.clientId, clientSecret: g.clientSecret };
  try {
    const c = JSON.parse(fs.readFileSync(path.join(store.diretorioDados(), 'google-cliente.json'), 'utf8'));
    return c.clientId && c.clientSecret ? { clientId: c.clientId, clientSecret: c.clientSecret } : null;
  } catch {
    return null;
  }
}

const RAIZ = raizDoProjeto();
if (process.platform !== 'darwin') imagens.usarConversor(imagens.converterComElectron(require('electron').nativeImage));
const nuvem = nuvemModulo.criar({ rodar: nuvemModulo.rodarAutomatico(RAIZ, { pastaDoSite: path.join(RAIZ, 'site') }), marca: MARCA });

let janela = null;
let enderecoLocal = null;

// ── a base ─────────────────────────────────────────────────────────────────

const abrir = () => acoes.abrirBase(store, { raiz: RAIZ });

function briefingsNaFicha(base, p) {
  const deles = briefing.briefingsDoProjeto(base, p);
  const linha = (b) => ({
    id: b.id,
    servico: b.servico,
    servicoNome: b.servicoNome,
    cliente: b.cliente,
    propostaNumero: b.propostaNumero || null,
    perguntas: b.perguntas,
    respostas: b.respostas,
    faltando: briefing.faltando(b),
    estado: briefing.estadoDe(b),
    rotuloEstado: briefing.ESTADOS[briefing.estadoDe(b)],
    criadoEm: b.criadoEm,
    publicadaEm: b.publicacao && b.publicacao.publicadaEm ? b.publicacao.publicadaEm : null,
    respondidoEm: b.respondidoEm || null,
    link: b.publicacao && !b.publicacao.retiradaEm ? b.publicacao.url : null,
    pelaProposta: b.projetoId === undefined,
    ambiguo: b.projetoId === undefined && briefing.projetosDoBriefing(base, b).length > 1,
    respostasTela: b.respostas ? briefing.respostasParaTela(b) : null,
  });
  return {
    briefings: deles.map(linha),
    briefingSugerido: briefing.roteiroSugerido(p.tipo),
    briefingsParaLigar: briefing.garantir(base)
      .filter((b) => !deles.includes(b) && p.clienteId && b.clienteId === p.clienteId)
      .map((b) => ({ id: b.id, servicoNome: b.servicoNome, estado: briefing.estadoDe(b), rotuloEstado: briefing.ESTADOS[briefing.estadoDe(b)], projetoId: b.projetoId || null })),
  };
}

/**
 * Tudo que GRAVA passa em fila, um de cada vez.
 *
 * Sincronizar leva até um minuto esperando a Cloudflare. Sem fila, um contato registrado
 * nesse meio-tempo seria gravado e, em seguida, apagado pela base velha que a sincronização
 * tinha aberto antes. Leitura não entra na fila: não grava nada.
 */
let fila = Promise.resolve();
let aoGravarBase = () => {};
function gravando(fn) {
  const vez = fila.then(async () => {
    const base = abrir();
    const r = await fn(base);
    store.salvar(base);
    aoGravarBase();
    return r;
  });
  fila = vez.catch(() => {});
  return vez;
}

const entre = require('../core/sincronia');
let entreRodando = false;
let entreDeNovo = false;
let entreEspera = null;
const naFila = (fn) => {
  const vez = fila.then(fn);
  fila = vez.catch(() => {});
  return vez;
};
function agendarEntreComputadores() {
  if (entreRodando) return;
  clearTimeout(entreEspera);
  entreEspera = setTimeout(() => void cicloEntreComputadores(), 4000);
}
async function cicloEntreComputadores() {
  if (!entre.configuracao().ligada) return { ligada: false };
  if (entreRodando) { entreDeNovo = true; return { ocupada: true }; }
  entreRodando = true;
  let r;
  try {
    r = await entre.sincronizar({ emFila: naFila, site: path.join(RAIZ, 'site'), aoAplicar: () => { if (janela && !janela.isDestroyed()) janela.webContents.send('recarregar'); } });
  } catch (erro) {
    r = { erro: erro.message };
  } finally {
    entreRodando = false;
  }
  if (r && (r.imagensBaixadas || r.baixados) && janela && !janela.isDestroyed()) janela.webContents.send('recarregar');
  if (entreDeNovo) { entreDeNovo = false; setTimeout(() => void cicloEntreComputadores(), 500); }
  return r;
}
setInterval(() => void cicloEntreComputadores(), 60 * 1000);
/**
 * A rodada só grava a base quando criou a pasta de um espaço (o link fica guardado); essa
 * gravação chama outra rodada, que já não tem o que fazer — e para aí.
 */
let relogioAngeloIA = null;
let ultimoErroAngeloIA = '';
let ultimaAngeloIA = null;
function agendarAngeloIA() {
  clearTimeout(relogioAngeloIA);
  relogioAngeloIA = setTimeout(() => void publicarNoAngeloIA(), 4000);
}
const publicarNoAngeloIA = umaPorVez(async () => {
  try {
    const base = abrir();
    if (!angeloia.desejados(base).size && !(base.config && base.config.angeloia)) return null;
    const antes = JSON.stringify((base.config && base.config.angeloia && base.config.angeloia.pastas) || {});
    const r = await angeloia.publicar(base, { diretorioDados: store.diretorioDados() });
    const pastas = (base.config && base.config.angeloia && base.config.angeloia.pastas) || {};
    if (JSON.stringify(pastas) !== antes) {
      await gravando((b) => {
        if (!b.config) b.config = {};
        b.config.angeloia = { ...(b.config.angeloia || {}), pastas: { ...((b.config.angeloia || {}).pastas || {}), ...pastas } };
      });
    }
    ultimaAngeloIA = { ...r, em: tempo.agora() };
    // Erro aparece uma vez, não a cada gravação.
    const erro = r.erros.join('; ');
    if (erro && erro !== ultimoErroAngeloIA) avisarNaJanela(`AngeloIA: não consegui publicar as peças — ${erro}`, 'erro');
    ultimoErroAngeloIA = erro;
    return r;
  } catch (erro) {
    console.error('[angeloia]', erro.message);
    return null;
  }
});

aoGravarBase = () => {
  agendarEntreComputadores();
  agendarAngeloIA();
};

const urlImagem = (rel) => (rel ? `${enderecoLocal}/${rel}` : null);

function projetoParaTela(x) {
  return { ...x, capa: urlImagem(x.imagens[0]), links: x.links || [] };
}

function resumoDaProposta(p, hoje, base) {
  const noAr = Boolean(p.publicacao && !p.publicacao.retiradaEm) && p.validaAte >= hoje;
  return {
    numero: p.numero,
    tipo: p.tipo,
    cliente: p.cliente,
    clienteId: p.clienteId,
    estado: propostas.estadoDe(p, hoje),
    enviadaEm: p.enviadaEm,
    validaAte: p.validaAte,
    diasRestantes: tempo.diasEntre(hoje, p.validaAte),
    prazoTexto: propostas.prazoTexto(tempo.diasEntre(hoje, p.validaAte)),
    noAr,
    link: noAr ? p.publicacao.url : null,
    faixa: propostas.faixa(p),
    opcoes: p.opcoes.map((o) => ({ nome: o.nome, valor: o.valor, precoTabela: o.precoTabela, recorrencia: o.recorrencia, prazoDias: o.prazoDias, provisorio: Boolean(o.provisorio) })),
    adicionais: p.adicionais.map((a) => ({ nome: a.nome, valor: a.valor, por: a.por || null, subopcoes: a.subopcoes || null })),
    portfolio: (p.portfolio || []).map((x) => x.nome),
    ocultar: p.ocultar || [],
    contratoMinimoMeses: p.contratoMinimoMeses || null,
    visitas: (p.acompanhamento && p.acompanhamento.visitas) || null,
    aceites: (p.acompanhamento && p.acompanhamento.aceites) || [],
    sincronizadoEm: (p.acompanhamento && p.acompanhamento.sincronizadoEm) || null,
    escolha: p.escolha || null,
    recebido: propostas.recebido(p),
    motivo: p.motivoRecusa || null,
    followup: base ? followup.paraProposta(base, p, { marca: MARCA, hoje }) : null,
    impedimentos: acoes.impedimentosDePublicar(p, { marca: MARCA, raiz: RAIZ, mesmoProvisorio: true }),
  };
}

// ── canais ─────────────────────────────────────────────────────────────────

const nomeDoCliente = (base, id) => {
  const c = (base.clientes || []).find((x) => x.id === id);
  return c ? [c.nome, c.empresa].filter(Boolean).join(' · ') : '';
};

function recentesDoTrabalho(base, hoje) {
  const nome = (clienteId) => (base.clientes || []).find((c) => c.id === clienteId)?.nome || '';
  const osProjetos = projetos.listar(base, { status: 'aberto', hoje }).map((p) => ({
    tipo: 'projeto',
    id: p.id,
    nome: p.nome,
    cliente: p.cliente || nome(p.clienteId),
    em: p.atualizadoEm || p.criadoEm,
    prazo: p.prazo || null,
    pessoal: Boolean(p.pessoal),
    prontas: p.demandas.filter((d) => d.etapa === 'pronto').length,
    total: p.demandas.length,
    atrasadas: p.demandas.filter((d) => d.prazo && d.prazo < hoje && d.etapa !== 'pronto').length,
  }));

  const progresso = (x) => (x.total ? x.prontas / x.total : 0);
  return osProjetos
    .sort((a, b) => {
      if (a.prazo && b.prazo) return a.prazo.localeCompare(b.prazo);
      if (a.prazo) return -1;
      if (b.prazo) return 1;
      return progresso(b) - progresso(a);
    })
    .slice(0, 6);
}

const canais = {
  endereco: () => enderecoLocal,

  entreEstado: () => ({ ...entre.configuracao(), plataforma: process.platform }),
  entreAgora: async () => {
    const r = await cicloEntreComputadores();
    if (r && r.erro) throw new Error(r.erro);
    return { ...entre.configuracao(), ...r };
  },
  entreLigar: async ({ chave }) => {
    entre.configurar({ chave });
    const r = await cicloEntreComputadores();
    if (r && r.erro) throw new Error(r.erro);
    return entre.configuracao();
  },
  entreCopiarChave: () => {
    const c = entre.chaveAtual();
    if (!c) throw new Error('a sincronia não está ligada neste computador');
    clipboard.writeText(c);
    return true;
  },
  // O Google pela tela (no PC não há CLI): o cliente OAuth vem da sincronia; o login é daqui.
  googleEstado: () => {
    const g = google.ler(store.diretorioDados());
    return { conectado: Boolean(g && g.refreshToken), temCliente: Boolean(clienteGoogle()) };
  },
  googleConectar: async () => {
    const c = clienteGoogle();
    if (!c) throw new Error('falta o seu cliente OAuth do Google — veja o passo "Google" do GUIA-DA-IA.md');
    await google.conectar({ diretorioDados: store.diretorioDados(), ...c, abrirNavegador: (url) => shell.openExternal(url) });
    return true;
  },

  configuracoes: () => ({
    marca: { nome: MARCA.nome, primeiroNome: MARCA.primeiroNome, instagram: MARCA.instagram, instagramUrl: MARCA.instagramUrl, recursos: MARCA.recursos, eu: EU },
    dados: { pasta: store.diretorioDados(), base: path.join(store.diretorioDados(), 'base.json'), raiz: RAIZ },
    publicacao: { urlBase: MARCA.urlBase, conta: 'a que está logada no wrangler', kv: 'PROPOSTAS' },
    servidorLocal: enderecoLocal,
    versao: require('../core/lancamento').numeroDoPacote(require('../../package.json').version),
  }),

  atualizacaoSozinha({ ligar } = {}) {
    if (typeof ligar === 'boolean') versoes.definirAtualizaSozinho(ligar);
    return { ligada: versoes.atualizaSozinho(), mostrar: process.platform === 'win32' || !!process.env.DESIGN_MOSTRAR_ATUALIZACAO };
  },

  projetos: ({ status } = {}) => {
    const base = abrir();
    const hoje = tempo.hoje();
    return {
      lista: projetos.listar(base, { status: status === undefined ? 'aberto' : status, hoje }).map((p) => ({
        ...p,
        ...briefingsNaFicha(base, p),
      })),
      instagram: (() => {
        const existe = Boolean(pessoal.projetoFixo(base, 'instagram').projeto);
        return { existe, podeCriar: !existe && (base.clientes || []).some((c) => c && c.pessoal && !c.arquivado) };
      })(),
      roteirosDeBriefing: Object.entries(briefing.ROTEIROS).map(([id, r]) => ({ id, nome: r.nome })),
      etapas: projetos.ETAPAS,
      rotulos: projetos.ROTULOS,
      prioridades: projetos.PRIORIDADES,
      tipos: Object.entries(projetos.ROTEIROS).map(([id, r]) => ({ id, rotulo: r.rotulo, demandas: r.demandas.length })),
      status: projetos.STATUS,
      quantos: { aberto: projetos.listar(base, { status: 'aberto' }).length, pausado: projetos.listar(base, { status: 'pausado' }).length, concluido: projetos.listar(base, { status: 'concluido' }).length },
      clientes: clientes.listar(base).map((c) => ({ id: c.id, nome: c.nome, empresa: c.empresa, marcas: c.marcas || [] })),
      // Delegação (item 7): a operação inteira, a equipe e as demandas de todos os projetos.
      operacao: projetos.operacao(base, { hoje }),
      equipe: designers.listar(base, { hoje }),
      todasDemandas: projetos.demandas(base, { hoje }),
      margens: projetos.listar(base, { status: 'aberto', hoje }).map((p) => ({ id: p.id, ...projetos.margem(base, p.id) })),
      // Aprovação (item 8): os envios e quanto o cliente costuma demorar para responder.
      envios: aprovacao.listar(base),
      esperaMedia: aprovacao.esperaMedia(base),
      // Propostas fechadas que ainda não têm projeto: o caminho de recuperar o que veio antes
      // desta tela existir.
      propostasSemProjeto: propostas.garantir(base)
        .filter((p) => p.status === 'aprovada' && !projetos.garantir(base).some((x) => x.propostaNumero === p.numero))
        .map((p) => ({ numero: p.numero, cliente: [p.cliente.nome, p.cliente.empresa].filter(Boolean).join(' · ') })),
    };
  },
  projetoNovo: (dados) => gravando((base) => projetos.criar(base, dados).id),
  projetoDaProposta: ({ numero }) => gravando((base) => projetos.daProposta(base, numero).id),
  projetoEditar: ({ id, campos }) => gravando((base) => projetos.editar(base, id, campos).nome),
  projetoDemanda: ({ id, ...dados }) => gravando((base) => projetos.adicionar(base, id, dados).titulo),
  /**
   * O calendário do mês (item 16) — o app distribui datas e formatos e escreve o prompt.
   */
  calendarioVer: ({ id, mes, quantas, mistura, cadencia }) => {
    const plano = conteudo.planoDoMes(abrir(), id, { mes, quantas, mistura, cadencia });
    return {
      pecas: plano.pecas,
      jaExistem: plano.jaExistem.map((d) => ({ prazo: d.prazo, titulo: d.titulo })),
      cadencias: conteudo.CADENCIAS,
      sugerida: conteudo.misturaSugerida(quantas || 12),
    };
  },
  calendarioPrompt: ({ id, mes, quantas, mistura, cadencia }) => {
    const base = abrir();
    const plano = conteudo.planoDoMes(base, id, { mes, quantas, mistura, cadencia });
    const prompt = conteudo.promptDoMes(base, id, { mes, pecas: plano.pecas });
    clipboard.writeText(prompt.texto);
    return { texto: prompt.texto, caracteres: prompt.caracteres, pecas: plano.pecas.length };
  },

  pautaLer: ({ texto, mes }) => require('../core/pauta').interpretar(texto, { mes: mes || tempo.mesAtual() }),
  pautaUmaPeca: ({ texto, mes }) => require('../core/pauta').umaPeca(texto, { mes: mes || tempo.mesAtual() }),
  pautaImportar: ({ id, itens }) => gravando((base) => projetos.importarItens(base, id, itens)),
  projetoLimpar: ({ id, mesmo }) => gravando((base) => projetos.limparVazias(base, id, { mesmo })),
  formatos: () => projetos.FORMATOS,
  projetoMover: ({ id, demandaId, etapa }) => gravando((base) => projetos.mover(base, id, demandaId, etapa).titulo),
  projetoEditarDemanda: ({ id, demandaId, campos }) => gravando((base) => projetos.editarDemanda(base, id, demandaId, campos).titulo),
  projetoApagarDemanda: ({ id, demandaId, mesmoAssim }) => gravando((base) => {
    try {
      return projetos.apagarDemanda(base, id, demandaId, { conferir: true, mesmoAssim: mesmoAssim === true }).titulo;
    } catch (erro) {
      throw new Error(String((erro && erro.message) || 'não consegui apagar')
        .replace('; para apagar assim mesmo: --mesmo-assim', ' — ou apague mesmo assim')
        .replace(' (aprovacao lista)', ', na lista de envios do projeto'));
    }
  }),
  projetoComentar: ({ id, demandaId, texto }) => gravando((base) => projetos.comentar(base, id, demandaId, texto).texto),
  drivePastas: ({ clienteId, marcaId }) =>
    gravando(async (base) => {
      const r = await acoes.criarPastasDoCliente(base, clienteId, { diretorioDados: store.diretorioDados(), marcaId });
      return { url: r.pastas.url, areas: r.pastas.areas };
    }),
  driveOnde: () => drive.CAMINHOS,
  async driveSubir({ clienteId, marcaId, onde, mes, dentro }) {
    const r = await dialog.showOpenDialog(janela, { title: 'Mandar para o Drive', properties: ['openFile'] });
    if (r.canceled) return undefined;
    return gravando(async (base) => {
      const enviado = await acoes.subirParaODrive(base, clienteId, r.filePaths[0], { diretorioDados: store.diretorioDados(), onde, marcaId, mes, dentro });
      return { nome: enviado.enviado.name, url: enviado.enviado.webViewLink };
    });
  },
  projetoAvisos: ({ id }) => {
    const base = abrir();
    return acoes.avisosDeFinalizar(base, projetos.buscar(base, id));
  },
  async projetoFinalizar({ id, comArquivos }) {
    let arquivos = [];
    if (comArquivos) {
      const r = await dialog.showOpenDialog(janela, { title: 'Arquivos finais da entrega', properties: ['openFile', 'multiSelections'] });
      if (r.canceled) return undefined;
      arquivos = r.filePaths;
    }
    return gravando(async (base) => {
      const r = await acoes.finalizarProjeto(base, id, { diretorioDados: store.diretorioDados(), marca: MARCA, arquivos });
      acoes.atualizarAReceber(base, store);
      return { nome: r.projeto.nome, pastaUrl: r.entrega.pastaUrl, subidos: r.subidos.length, mensagem: r.mensagem, toques: r.toques.length };
    });
  },
  projetoDinheiro: ({ id }) => {
    const base = abrir();
    const projeto = projetos.buscar(base, id);
    const p = projeto.propostaNumero ? propostas.garantir(base).find((x) => x.numero === projeto.propostaNumero) : null;
    if (!p) return null;
    return { proposta: p.numero, recebido: propostas.recebido(p), pagamentos: p.pagamentos || [], margem: projetos.margem(base, id), pix: MARCA.pix || null };
  },

  projetoPasta: ({ id }) =>
    gravando(async (base) => {
      const r = await acoes.criarPastaDoProjeto(base, id, { diretorioDados: store.diretorioDados() });
      return r.pasta.url;
    }),

  perguntasPara: ({ clienteId, projetoId }) => perguntas.disponiveis({ temCliente: Boolean(clienteId), temProjeto: Boolean(projetoId) }),
  perguntaMontar: ({ assunto, clienteId, projetoId }) => {
    const base = abrir();
    const r = perguntas.montar(base, assunto, { clienteId, projetoId });
    clipboard.writeText(r.texto);
    return { rotulo: r.rotulo, caracteres: r.caracteres };
  },

  propostaApagar: ({ numero, mesmoAssim = false }) => gravando((base) => propostas.apagar(base, numero, { mesmoAssim }).numero),
  projetoApagar: ({ id, mesmoAssim = false }) => gravando((base) => projetos.apagar(base, id, { mesmoAssim }).nome),
  contratoApagar: ({ id, mesmoAssim = false }) => gravando((base) => contratos.apagar(base, id, { mesmoAssim }).id),
  portfolioApagar: ({ id, mesmoAssim = false }) => gravando((base) => portfolio.apagar(base, id, { mesmoAssim }).nome),
  briefingApagar: ({ id }) => gravando((base) => briefing.apagar(base, id).id),
  aprovacaoApagar: ({ id }) => gravando((base) => aprovacao.apagar(base, id).id),
  apresentacaoApagar: ({ id }) => gravando((base) => apresentacao.apagar(base, id).nome || id),
  reuniaoApagar: ({ id }) => gravando((base) => reunioes.apagar(base, id).id),
  documentoApagar: ({ projetoId, arquivo, posicao }) => gravando((base) => acoes.apagarDocumento(base, projetoId, arquivo === undefined ? posicao : arquivo).titulo),

  documentos: () => {
    const base = abrir();
    const lista = projetos.listar(base, { status: null });
    return {
      tipos: documentos.TIPOS,
      clientes: clientes.listar(base).map((c) => {
        const dele = lista.filter((p) => p.clienteId === c.id);
        return {
          id: c.id,
          nome: c.nome,
          empresa: c.empresa || '',
          marcaId: (clientes.marcaPrincipal(c) || {}).id || null,
          projetos: dele.map((p) => ({ id: p.id, nome: p.nome, status: p.status })),
          documentos: dele.flatMap((p) => (p.documentos || []).map((d) => ({ ...d, projetoId: p.id, projeto: p.nome }))).sort((a, b) => String(b.em).localeCompare(String(a.em))),
        };
      }),
    };
  },
  async documentoGerar({ projetoId, tipo, mes }) {
    const base = abrir();
    const r = acoes.gerarDocumento(base, tipo, projetoId, {
      dir: path.join(store.diretorioDados(), 'documentos'),
      marca: MARCA,
      mes: mes || undefined,
    });

    const oculta = new BrowserWindow({ show: false, width: 900, height: 1200, webPreferences: { offscreen: true } });
    let destino = r.destino;
    try {
      await oculta.loadFile(r.destino);
      await new Promise((resolve) => setTimeout(resolve, 500));
      // A4 de verdade: o @page do documento manda no tamanho.
      const pdf = await oculta.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true, margins: { marginType: 'none' } });
      destino = r.destino.replace(/\.html$/, '.pdf');
      fs.writeFileSync(destino, pdf, { mode: 0o600 });
    } finally {
      oculta.destroy();
    }

    let noDrive = null;
    if (!r.doc.interno && google.podeEscrever(store.diretorioDados())) {
      try {
        const projeto = projetos.buscar(base, projetoId);
        const pastas = await acoes.pastasDe(base, projeto.clienteId, { diretorioDados: store.diretorioDados(), marcaId: projeto.marcaId });
        const pasta = await drive.pastaPara(store.diretorioDados(), pastas, 'documentos', {});
        const enviado = await drive.enviarArquivo(store.diretorioDados(), destino, { pastaId: pasta.id });
        noDrive = enviado.webViewLink;
      } catch (erro) {
        console.error('documento gerado, mas não subiu para o Drive:', erro.message);
      }
    }

    await gravando((b) => acoes.registrarDocumento(b, projetoId, { tipo, titulo: r.doc.titulo, arquivo: destino, drive: noDrive }));
    shell.showItemInFolder(destino);
    return { titulo: r.doc.titulo, arquivo: destino, drive: noDrive, interno: r.doc.interno };
  },
  /** O que está nas pastas do cliente no Drive — só leitura, sob demanda. */
  driveArquivos: ({ clienteId, marcaId }) =>
    acoes.arquivosDoCliente(abrir(), clienteId, { diretorioDados: store.diretorioDados(), marcaId, onde: ['documentos', 'contrato', 'site', 'identidade'] }),

  /** O assistente operacional (item 20): pergunta em português, resposta com a operação. */
  assistente: ({ texto, id }) => {
    const base = abrir();
    if (id) return assistente.porId(base, id);
    return texto && texto.trim() ? assistente.responder(base, texto) : { entendeu: false, sugestoes: assistente.lista() };
  },
  meu: () => {
    const base = abrir();
    return { placar: pessoal.placar(base, {}), projetos: pessoal.meus(base, {}) };
  },

  vendaRegistrar: (dados) =>
    gravando((base) => {
      const r = acoes.registrarVenda(base, dados);
      acoes.atualizarAReceber(base, store);
      return { numero: r.p.numero, cliente: r.p.cliente.nome, valor: r.valor, projetoId: r.projeto.id, demandas: r.projeto.demandas.length, contrato: r.contrato ? r.contrato.valor : null };
    }),

  apresentacoes() {
    const base = abrir();
    return {
      lista: apresentacao.listar(base),
      slides: apresentacao.SLIDES,
      projetos: projetos.listar(base, { status: 'aberto' }).filter((p) => p.tipo === 'identidade').map((p) => ({ id: p.id, nome: p.nome, cliente: p.cliente })),
    };
  },
  apresentacaoNova: ({ projetoId, mesmoSemBriefing }) => gravando((base) => apresentacao.criar(base, projetoId, { mesmoSemBriefing }).id),
  apresentacaoPaleta: ({ id, cores }) => gravando((base) => apresentacao.definirPaleta(base, id, cores).paleta),
  apresentacaoFontes: ({ id, ...fontes }) => gravando((base) => apresentacao.definirTipografia(base, id, fontes).tipografia),
  apresentacaoConceito: ({ id, texto }) => gravando((base) => apresentacao.definirConceito(base, id, texto).conceito),
  apresentacaoSlide: ({ id, slideId, dentro }) => gravando((base) => apresentacao.alternarSlide(base, id, slideId, { dentro })),

  async apresentacaoArte({ id, slideId, legenda }) {
    const origem = await escolherImagem();
    if (!origem) return undefined;
    return gravando((base) => {
      const a = apresentacao.buscar(base, id);
      const quantas = slideId === 'posts' ? a.posts.length : (a.artes[slideId] || []).length;
      const arquivo = imagens.importar(origem, aprovacao.caminhoDoSlide(id, slideId, quantas + 1), { raiz: RAIZ });
      if (slideId === 'posts') apresentacao.adicionarPost(base, id, { arquivo, legenda });
      else apresentacao.adicionarArte(base, id, slideId, { arquivo, legenda });
      base.sitePendente = true;
      return arquivo;
    });
  },

  /**
   * Abre o deck numa janela, com o botão de salvar em PDF.
   *
   * É a janela que imprime: `printToPDF` entrega a página exatamente como ela é, em 1920×1080
   * por slide. A CLI não tem janela, e por isso lá o deck sai em HTML para o navegador.
   */
  apresentacaoVer({ id }) {
    const base = abrir();
    const r = acoes.gerarApresentacao(base, id, { dir: path.join(store.diretorioDados(), 'apresentacoes'), marca: MARCA, raiz: RAIZ });
    const w = new BrowserWindow({
      width: 1280,
      height: 800,
      title: `Apresentação · ${apresentacao.buscar(base, id).titulo}`,
      backgroundColor: '#e9e9ec',
      webPreferences: { contextIsolation: true, nodeIntegration: false },
    });
    w.loadFile(r.destino);
    return { destino: r.destino, falta: r.estado.falta };
  },

  /**
   * O PDF do deck, na pasta do cliente no Drive quando ela existe.
   */
  async apresentacaoPdf({ id }) {
    const base = abrir();
    const a = apresentacao.buscar(base, id);
    const r = acoes.gerarApresentacao(base, id, { dir: path.join(store.diretorioDados(), 'apresentacoes'), marca: MARCA, raiz: RAIZ });

    const oculta = new BrowserWindow({ show: false, width: 1920, height: 1080, webPreferences: { offscreen: true } });
    try {
      await oculta.loadFile(r.destino);
      // As fontes e as imagens precisam estar desenhadas antes de imprimir.
      await new Promise((resolve) => setTimeout(resolve, 1200));
      const pdf = await oculta.webContents.printToPDF({
        printBackground: true,
        preferCSSPageSize: true,
        margins: { marginType: 'none' },
      });
      const destino = r.destino.replace(/\.html$/, '.pdf');
      fs.writeFileSync(destino, pdf, { mode: 0o600 });

      // Vai para a pasta do cliente quando o Drive está ligado — é lá que o cliente recebe.
      let noDrive = null;
      if (google.podeEscrever(store.diretorioDados())) {
        try {
          const projeto = projetos.buscar(base, a.projetoId);
          const pastas = await acoes.pastasDe(base, projeto.clienteId, { diretorioDados: store.diretorioDados(), marcaId: projeto.marcaId });
          const pasta = await drive.pastaPara(store.diretorioDados(), pastas, 'identidade', { dentro: projeto.nome });
          const enviado = await drive.enviarArquivo(store.diretorioDados(), destino, { pastaId: pasta.id });
          noDrive = enviado.webViewLink;
          gravando((b) => {
            apresentacao.buscar(b, id).pdf = { arquivo: destino, drive: noDrive, em: tempo.agora() };
          });
        } catch (erro) {
          noDrive = null;
        }
      }
      return { destino, drive: noDrive, falta: r.estado.falta.length };
    } finally {
      oculta.destroy();
    }
  },

  async aprovacaoVersao({ projetoId, demandaId, descricao, link }) {
    const origens = link ? [] : await escolherImagens();
    if (!origens.length && !link) return undefined;
    return gravando(async (base) => {
      const { demanda } = projetos.buscarDemanda(base, projetoId, demandaId);
      const proxima = aprovacao.versoes(demanda).length + 1;
      const artes = origens.map((origem, i) => imagens.importar(origem, aprovacao.caminhoDaArte(projetoId, demandaId, proxima, i + 1), { raiz: RAIZ }));
      const v = aprovacao.novaVersao(base, projetoId, demandaId, { imagens: artes, link, descricao });
      // A arte só chega ao cliente quando o site sobe — quem publica é o envio.
      if (artes.length) base.sitePendente = true;
      return { versao: v.numero, artes: artes.length };
    });
  },
  /** Mais artes na versão que ainda é rascunho — o carrossel se monta card a card. */
  async aprovacaoArte({ projetoId, demandaId, numero }) {
    const origens = await escolherImagens();
    if (!origens.length) return undefined;
    return gravando((base) => {
      const v = aprovacao.versaoDe(base, projetoId, demandaId, numero ?? null);
      for (const origem of origens) {
        const arquivo = imagens.importar(origem, aprovacao.caminhoDaArte(projetoId, demandaId, v.numero, v.imagens.length + 1), { raiz: RAIZ });
        aprovacao.adicionarArte(base, projetoId, demandaId, v.numero, { imagem: arquivo });
      }
      base.sitePendente = true;
      return { versao: v.numero, artes: v.imagens.length };
    });
  },
  aprovacaoArteMover: ({ projetoId, demandaId, numero, posicao, para }) =>
    gravando((base) => aprovacao.moverArte(base, projetoId, demandaId, numero, posicao, para).imagens.length),
  aprovacaoArteRemover: ({ projetoId, demandaId, numero, posicao }) =>
    gravando((base) => aprovacao.removerArte(base, projetoId, demandaId, numero, posicao).versao.imagens.length),
  aprovacaoNova: ({ projetoId, demandaIds, recado }) => gravando((base) => aprovacao.preparar(base, projetoId, { demandaIds, recado }).id),
  aprovacaoPublicar: ({ id }) =>
    gravando(async (base) => {
      const r = await acoes.publicarAprovacao(base, id, { nuvem, marca: MARCA });
      return { ...r.pub, mensagem: r.mensagem, retidas: r.retidas };
    }),
  aprovacaoSincronizar: () =>
    gravando(async (base) => {
      const r = await acoes.sincronizarAprovacoes(base, { nuvem, diretorioDados: store.diretorioDados(), raiz: RAIZ });
      return r.respondidos.flatMap((x) => x.aplicadas);
    }),
  aprovacaoDrive: ({ projetoId, demandaId }) =>
    gravando((base) => acoes.arquivarAprovadaDeNovo(base, projetoId, demandaId, { diretorioDados: store.diretorioDados(), raiz: RAIZ })),
  aprovacaoMensagemDrive: ({ projetoId, demandaId }) => acoes.mensagemDoDrive(abrir(), projetoId, demandaId),

  projetoReferenciaLink: async ({ id, url, aproveitar }) => {
    const ref = await gravando((base) => referencias.adicionarLink(base, id, { url, aproveitar }));
    const print = await printDaReferencia(id, ref.id);
    return { id: ref.id, print: print.ok, motivo: print.ok ? null : print.motivo };
  },
  projetoReferenciaImagem: async ({ id, aproveitar }) => {
    const caminho = await escolherImagem({ titulo: 'Imagem de referência', formatos: ['png', 'jpg', 'jpeg', 'webp'] });
    if (!caminho) return null;
    return gravando((base) => referencias.adicionarImagem(base, id, { caminho, aproveitar, dir: store.diretorioDados() }).id);
  },
  projetoReferenciaEditar: ({ id, refId, aproveitar }) => gravando((base) => referencias.editar(base, id, refId, { aproveitar }).id),
  projetoReferenciaRemover: ({ id, refId }) => gravando((base) => referencias.remover(base, id, refId, { dir: store.diretorioDados() }).id),
  projetoReferenciaPrint: async ({ id, refId }) => {
    const r = await printDaReferencia(id, refId, { refazer: true });
    if (!r.ok) throw new Error(`sem print desta vez — ${r.motivo}`);
    return true;
  },
  // O endereço sai da BASE, não da janela: é assim que um link http da referência abre sem
  // afrouxar o `abrirLink`, que continua só https.
  projetoReferenciaAbrir: ({ id, refId }) => {
    const ref = referencias.buscar(projetos.buscar(abrir(), id), refId);
    if (ref.tipo === 'imagem') {
      if (!referencias.naPasta(store.diretorioDados(), ref.arquivo)) throw new Error('essa imagem não está na pasta de referências do app');
      if (!fs.existsSync(ref.arquivo)) throw new Error('a imagem não está neste computador ainda — espere a sincronia');
      return shell.openPath(ref.arquivo);
    }
    return shell.openExternal(referencias.urlSegura(ref.url));
  },
  projetoMandarDesigner: ({ id, demandaId }) => gravando((base) => delegacao.mandar(base, id, demandaId)),

  logos: () => ({ lista: logo.listar(store.diretorioDados()), loops: loops.LOOPS, padrao: loops.PADRAO, formatos: videoLogo.FORMATOS }),
  /**
   * Arrastado na janela, o SVG chega como TEXTO (`file.text()` na janela): não precisa do caminho
   * do arquivo, que o Electron novo não entrega mais pelo `File.path`. Sem texto, abre o diálogo.
   */
  logoImportar: async ({ texto, nome } = {}) => {
    let t = texto;
    let n = nome;
    if (typeof t !== 'string') {
      const r = await dialog.showOpenDialog(janela, { title: 'Logo em SVG', properties: ['openFile'], filters: [{ name: 'SVG', extensions: ['svg'] }] });
      if (r.canceled || !r.filePaths[0]) return null;
      t = fs.readFileSync(r.filePaths[0], 'utf8');
      n = path.basename(r.filePaths[0]);
    }
    return logo.importar({ dir: store.diretorioDados(), texto: t, nome: n });
  },
  logoQuadros: ({ id, loop }) => loops.previa(loop, { svg: logo.buscar(store.diretorioDados(), id).svg }),
  logoExportar: async ({ id, loop, formato }) => {
    const l = logo.buscar(store.diretorioDados(), id);
    const r = await dialog.showSaveDialog(janela, {
      title: `Salvar ${videoLogo.FORMATOS[formato] ? videoLogo.FORMATOS[formato].nome : 'vídeo'}`,
      defaultPath: path.join(app.getPath('downloads'), videoLogo.nomeSugerido(l.nome, loop, formato)),
      filters: [{ name: videoLogo.FORMATOS[formato].nome, extensions: [videoLogo.FORMATOS[formato].ext] }],
    });
    if (r.canceled || !r.filePath) return null;
    const vez = filaDeVideos.then(() => videoLogo.exportar({ svg: l.svg, loop, formato, saida: r.filePath, rasterizar: rasterizarLogo }));
    filaDeVideos = vez.catch(() => {});
    const feito = await vez;
    shell.showItemInFolder(feito.arquivo);
    return feito;
  },
  projetoAtribuir: ({ id, demandaId, designerId, custo }) => gravando((base) => projetos.atribuir(base, id, demandaId, designerId || null, { custo }).responsavel),
  projetoAprovarInterno: ({ id, demandaId, nota }) => gravando((base) => projetos.aprovarInterno(base, id, demandaId, { nota }).titulo),
  projetoDevolver: ({ id, demandaId, motivo, prazo }) => gravando((base) => projetos.devolver(base, id, demandaId, { motivo, prazo }).titulo),
  designerNovo: (dados) => gravando((base) => designers.criar(base, dados).nome),
  designerEditar: ({ id, campos }) => gravando((base) => designers.editar(base, id, campos).nome),
  designerInativar: ({ id, ativo }) => gravando((base) => designers.inativar(base, id, { ativo }).nome),
  projetoArquivo: ({ id, demandaId, nome, link }) => gravando((base) => projetos.anexar(base, id, demandaId, { nome, link }).nome),

  contratos: () => {
    const base = abrir();
    const hoje = tempo.hoje();
    return {
      lista: contratos.listar(base, { hoje }).map((c) => ({ ...c, ciclos: contratos.ciclos(c, { hoje }) })),
      receita: contratos.receita(base, { hoje }),
      status: contratos.STATUS,
      clientes: clientes.listar(base).map((c) => ({ id: c.id, nome: c.nome, empresa: c.empresa, marcas: c.marcas || [] })),
      propostasMensais: propostas.garantir(base)
        .filter((p) => p.status === 'aprovada' && p.escolha && p.escolha.mensal > 0 && !contratos.garantir(base).some((c) => c.propostaNumero === p.numero && c.status !== 'encerrado'))
        .map((p) => ({ numero: p.numero, cliente: [p.cliente.nome, p.cliente.empresa].filter(Boolean).join(' · '), valor: p.escolha.mensal })),
    };
  },
  contratoNovo: (dados) => gravando((base) => contratos.criar(base, dados).id),
  contratoDaProposta: ({ numero, diaCobranca, inicio, entregasPorCiclo }) => gravando((base) => contratos.daProposta(base, numero, { diaCobranca, inicio, entregasPorCiclo }).id),
  contratoPago: ({ id, mes, valor }) => gravando((base) => contratos.registrarPagamento(base, id, { mes, valor }).servico),
  contratoEntrega: ({ id, titulo, tipo, em, link }) => gravando((base) => contratos.registrarEntrega(base, id, { titulo, tipo, em, link }).titulo),
  contratoRenovar: ({ id, meses }) => gravando((base) => contratos.renovar(base, id, { meses }).meses),
  contratoEstado: ({ id, acao, motivo }) => {
    if (!['pausar', 'retomar', 'encerrar'].includes(acao)) throw new Error(`ação inválida: ${acao}`);
    return gravando((base) => contratos[acao](base, id, { motivo }).status);
  },

  clienteMarcaNova: ({ id, nome, instagram }) => gravando((base) => clientes.garantirMarca(base, id, nome, { instagram }).nome),
  clienteMarcaEditar: ({ id, marcaId, campos }) => gravando((base) => clientes.marcaEditar(base, id, marcaId, campos).nome),
  calendario: ({ dia } = {}) => calendario.semana(abrir(), dia || tempo.hoje()),
  calendarioMover: ({ id, dia }) => gravando((base) => calendario.moverPara(base, id, dia || null)),
  calendarioHora: ({ id, hora }) => gravando((base) => calendario.definirHora(base, id, hora)),
  calendarioLegenda: ({ id, rede, texto }) => gravando((base) => calendario.escreverLegenda(base, id, rede, texto)),
  calendarioPostado: ({ id, rede, desfazer }) => gravando((base) => calendario.marcarPostado(base, id, rede, { desfazer: Boolean(desfazer) })),
  calendarioPost: ({ id }) => calendario.post(abrir(), id),
  calendarioArtes: () => {
    const base = abrir();
    const cfg = (base.config && base.config.calendario) || {};
    return { sugestoes: calendarioArtes.sugestoes(base), posts: cfg.postsPasta || null, espaco: cfg.pastaDoEspaco || null, instrucao: calendarioArtes.instrucaoDoEspaco(cfg) };
  },
  calendarioBuscarArtes: async () => {
    const leitura = await calendarioArtes.ler(abrir(), { diretorioDados: store.diretorioDados() });
    return gravando((base) => calendarioArtes.receber(base, leitura));
  },
  calendarioJuntar: ({ pastaId, demandaId }) => gravando((base) => calendarioArtes.juntar(base, pastaId, demandaId || null).peca.id),
  calendarioDispensar: ({ pastaId }) => gravando((base) => calendarioArtes.dispensar(base, pastaId)),
  calendarioCriarPosts: () => gravando((base) => calendarioArtes.criarPasta(base, { diretorioDados: store.diretorioDados() }).then((cfg) => calendarioArtes.instrucaoDoEspaco(cfg))),
  angeloiaEspaco: ({ clienteId, marcaId, slug }) => gravando((base) => angeloia.definirEspaco(base, clienteId, marcaId || null, slug || null)),
  angeloiaEstado: () => ({ espacos: angeloia.espacos(abrir()), ultima: ultimaAngeloIA, nomes: angeloia.ESPACOS }),
  angeloiaPublicar: async () => {
    const r = await publicarNoAngeloIA();
    if (r && r.pulado) throw new Error(r.pulado);
    return r;
  },
  clienteMarcaArquivar: ({ id, marcaId, ativo }) => gravando((base) => clientes.marcaArquivar(base, id, marcaId, { ativo }).nome),

  toqueFeito: ({ id, nota }) => gravando((base) => agenda.marcarFeito(base, id, { nota }).rotulo),
  toqueAdiar: ({ id, dias, para }) => gravando((base) => agenda.adiar(base, id, { dias, para }).quando),
  toqueNovo: ({ clienteId, tipo, data }) =>
    gravando((base) => {
      const [novo] = agenda.agendar(base, { clienteId, tipos: [tipo], motivo: 'marcado à mão' });
      if (!novo) throw new Error('já existe um toque desse tipo esperando para este cliente');
      if (data) novo.quando = tempo.exigirData(data);
      return novo;
    }),
  toqueCancelar: ({ id }) =>
    gravando((base) => {
      return agenda.cancelarToque(base, id).rotulo;
    }),

  inicio() {
    const base = abrir();
    const hoje = tempo.hoje();
    return {
      hoje,
      marca: { nome: MARCA.nome, instagram: MARCA.instagram },
      pendencias: funil.pendencias(base, { hoje, marca: MARCA }),
      numeros: funil.numeros(base, { hoje }),
      // O painel da operação (item 12): os números clicáveis que abrem a tela certa.
      painel: painel.resumo(base, { hoje }),
      linhasDoPainel: painel.linhas(base, { hoje }),
      proximosToques: agenda.proximos(base, { hoje, dias: 14 }).map((x) => ({ ...x, cliente: nomeDoCliente(base, x.clienteId) })),
      prospeccao: clientes.prospeccao(base, { hoje }),
      meu: { placar: pessoal.placar(base, { hoje }), projetos: pessoal.meus(base, { hoje }) },
      sitePendente: Boolean(base.sitePendente),
      recentes: recentesDoTrabalho(base, hoje),
    };
  },

  propostas() {
    const base = abrir();
    const hoje = tempo.hoje();
    return propostas.listar(base, { hoje }).map((p) => resumoDaProposta(p, hoje, base));
  },

  opcoesDeProposta() {
    const base = abrir();
    return {
      servicos: servicos.listar(base),
      categorias: servicos.categorias(base),
      modelos: modelosProposta.garantir(base).map((m) => ({ id: m.id, nome: m.nome || m.id, params: m.params })),
      portfolio: portfolio.listar(base).map(projetoParaTela),
      secoes: propostas.SECOES,
      clientes: [...clientes.listar(base), ...clientes.listar(base, { arquivados: true })].map((c) => ({
        id: c.id,
        nome: c.arquivado ? `${c.nome} (arquivado)` : c.nome,
        empresa: c.empresa,
        contato: c.contato,
        arquivado: Boolean(c.arquivado),
        marcas: (c.marcas || []).filter((m) => m.ativo !== false).map((m) => ({ id: m.id, nome: m.nome })),
        projetos: projetos
          .listar(base, { clienteId: c.id, status: 'aberto' })
          .filter((p) => !p.propostaNumero)
          .map((p) => ({ id: p.id, nome: p.nome })),
      })),
      validadePadrao: propostas.VALIDADE_PADRAO_DIAS,
    };
  },

  propostaNova: (params) => gravando((base) => resumoDaProposta(acoes.criarProposta(base, params), tempo.hoje())),

  async publicar({ numero, mesmoProvisorio }) {
    return gravando(async (base) => (await acoes.publicar(base, numero, { nuvem, marca: MARCA, raiz: RAIZ, mesmoProvisorio })).pub);
  },
  retirar: ({ numero }) => gravando(async (base) => (await acoes.retirar(base, numero, { nuvem })).retirada),
  renovar: ({ numero, dias }) => gravando(async (base) => (await acoes.renovar(base, numero, { nuvem, dias })).noAr),
  sincronizar: async () => {
    const propostas_ = await gravando(async (base) => (await acoes.sincronizar(base, undefined, { nuvem })).length);
    await rodarSincronia();
    return propostas_;
  },
  confirmar: ({ numero, fechouPorFora }) =>
    gravando((base) => {
      const r = acoes.confirmar(base, numero, { fechouPorFora });
      acoes.atualizarAReceber(base, store);
      return r.escolha;
    }),
  recusar: ({ numero, motivo }) => gravando(async (base) => (await acoes.recusar(base, numero, { nuvem, motivo })).retirada),

  // "Recebi o pagamento": registra, põe o briefing no ar e devolve a mensagem pronta.
  pagamento: ({ numero, parte, valor }) =>
    gravando(async (base) => {
      const r = await acoes.registrarPagamento(base, numero, { nuvem, marca: MARCA, parte, valor });
      // O app de finanças lê este bilhete para sugerir a projeção do mês.
      acoes.atualizarAReceber(base, store);
      return { url: r.pub.url, mensagem: r.mensagem, recebido: r.recebido };
    }),

  cobrarSaldo: ({ numero }) => acoes.cobrarSaldo(abrir(), numero, { marca: MARCA }),

  pixSugestao: ({ numero, clienteId }) => pix.sugestao(abrir(), { numero, clienteId }),
  pixPrevia: (dados) => pix.cobranca(abrir(), dados),
  pixEnviar({ parte, ...dados }) {
    const c = pix.cobranca(abrir(), dados);
    const url = parte === 'codigo' ? c.linkCodigo : c.link;
    if (!url) throw new Error(c.motivo);
    if (!url.startsWith('https://wa.me/')) throw new Error('link de WhatsApp inesperado');
    shell.openExternal(url);
    return c;
  },

  modeloSalvar: ({ numero, nome }) => gravando((base) => modelosProposta.salvar(base, nome, modelosProposta.deProposta(propostas.buscar(base, numero)))),

  async contrato({ numero, opcao }) {
    const destino = acoes.gerarContrato(abrir(), numero, { opcao, dir: path.join(store.diretorioDados(), 'contratos'), marca: MARCA });
    await shell.openPath(destino);
    return destino;
  },

  previa({ numero }) {
    propostas.buscar(abrir(), numero);
    const w = new BrowserWindow({ width: 1180, height: 820, title: `Prévia · ${numero}`, backgroundColor: '#202123', webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } });
    w.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https:\/\//.test(url)) shell.openExternal(url);
      return { action: 'deny' };
    });
    w.webContents.on('will-navigate', (e, url) => {
      if (url.startsWith(enderecoLocal)) return;
      e.preventDefault();
      if (/^https:\/\//.test(url)) shell.openExternal(url);
    });
    w.loadURL(`${enderecoLocal}/proposta/${encodeURIComponent(numero)}`);
    return true;
  },

  // Só https: a janela não abre arquivo nem esquema estranho no sistema por aqui.
  abrirLink({ url }) {
    if (!/^https:\/\//.test(String(url))) throw new Error('link inválido');
    return shell.openExternal(url);
  },
  /**
   * Abre um arquivo que o app gerou aqui no computador.
   *
   * Separado de `abrirLink` porque aquele só aceita https — e o documento que não subiu para o
   * Drive (o resumo interno, ou qualquer um com o Drive desligado) mora no disco. Só abre o que
   * está dentro da pasta de dados do app: caminho de fora não é documento nosso.
   */
  abrirArquivo({ caminho }) {
    const alvo = path.resolve(String(caminho || '').replace(/^file:\/\//, ''));
    const permitido = path.resolve(store.diretorioDados());
    if (!alvo.startsWith(permitido + path.sep)) throw new Error('esse arquivo não é do app');
    if (!fs.existsSync(alvo)) throw new Error('o arquivo não está mais aí — gere de novo');
    return shell.openPath(alvo);
  },
  copiar({ texto }) {
    clipboard.writeText(String(texto));
    return true;
  },

  // clientes
  clientes(filtros = {}) {
    const base = abrir();
    const propostasPorMarca = (id) =>
      propostas.garantir(base).filter((p) => p.clienteId === id && p.marcaId).reduce((conta, p) => ({ ...conta, [p.marcaId]: [...(conta[p.marcaId] || []), p.numero] }), {});
    const lista = clientes.listar(base, filtros).map((c) => ({ ...c, propostasPorMarca: propostasPorMarca(c.id), projetos: projetos.listar(base, { clienteId: c.id }), contratos: contratos.listar(base, { clienteId: c.id }), faseDoTrabalho: funil.faseDoCliente(base, c.id), toques: agenda.listar(base, { clienteId: c.id, estado: 'pendente' }).sort((x, y) => x.quando.localeCompare(y.quando)) }));
    return {
      lista,
      // Os totais são de TUDO, não do que o filtro deixou passar: filtrar não pode fazer
      // parecer que o funil encolheu.
      totais: clientes.listar(base).reduce((conta, c) => ({ ...conta, [c.etapa]: (conta[c.etapa] || 0) + 1 }), {}),
      arquivados: clientes.listar(base, { arquivados: true }).length,
      etapas: clientes.ETAPAS,
      rotulos: clientes.ROTULOS,
      canais: clientes.CANAIS,
      prospeccao: clientes.prospeccao(base),
      meta: clientes.META_CONTATOS_DIA,
    };
  },
  clienteMover: ({ id, etapa }) => gravando((base) => clientes.mover(base, id, etapa).etapa),
  clienteArquivar: ({ id, arquivado }) => gravando((base) => clientes.arquivar(base, id, { arquivado }).arquivado),
  clienteApagar: ({ id }) => gravando((base) => clientes.apagar(base, id).nome),

  reunioes: ({ clienteId }) => {
    const base = abrir();
    return reunioes.listar(base, { clienteId }).map((r) => ({ ...r, falas: r.transcricao ? r.transcricao.split('\n').length : 0 }));
  },
  reuniaoNova: (dados) => gravando((base) => reunioes.registrar(base, dados)),
  reuniaoContexto: ({ clienteId }) => {
    const base = abrir();
    const b = briefing.garantir(base).filter((x) => x.clienteId === clienteId && x.respostas).pop() || null;
    return reunioes.contexto(base, clienteId, { briefing: b });
  },

  clienteNovo: (dados) => gravando((base) => clientes.criar(base, dados)),
  clienteEditar: ({ id, campos }) => gravando((base) => clientes.editar(base, id, campos)),
  clienteContato: ({ id, canal, nota }) => gravando((base) => clientes.registrarContato(base, id, { canal, nota })),
  clienteNota: ({ id, nota }) => gravando((base) => clientes.anotar(base, id, nota)),

  // portfólio
  portfolio() {
    const base = abrir();
    return { lista: portfolio.listar(base, { todos: true }).map(projetoParaTela), sitePendente: Boolean(base.sitePendente), behance: (MARCA.redes.find((r) => r.rede === 'behance') || {}).url };
  },
  async portfolioBehance() {
    const itens = await importar.listarPerfilBehance((MARCA.redes.find((r) => r.rede === 'behance') || {}).url);
    const base = abrir();
    return itens.map((x) => {
      const dono = portfolio.daChave(base, x.chave);
      return { ...x, dono: dono ? { id: dono.id, nome: dono.nome } : null };
    });
  },
  portfolioLerLink: ({ url }) => importar.lerLink(url),
  async portfolioImportar({ lido, nome, escolherArquivo }) {
    const arquivo = escolherArquivo ? await escolherImagem() : null;
    if (escolherArquivo && !arquivo) return null;
    return gravando(async (base) => projetoParaTela(await importar.projetoDoLink(base, { lido, nome, arquivo, raiz: RAIZ })));
  },
  async portfolioNovo({ nome }) {
    const arquivo = await escolherImagem();
    if (!arquivo) return null;
    return gravando((base) => {
      const id = portfolio.idDe(nome || '');
      if (!id) throw new Error('dê um nome ao projeto');
      if (portfolio.listar(base, { todos: true }).some((x) => x.id === id)) throw new Error(`já existe um projeto com o id "${id}"`);
      const src = imagens.importar(arquivo, `img/portfolio/${id}`, { raiz: RAIZ });
      return projetoParaTela(portfolio.criar(base, { id, nome, tipo: 'imagem', imagens: [src] }));
    });
  },
  portfolioSite: ({ nome, url }) => gravando((base) => projetoParaTela(acoes.novoSiteNoPortfolio(base, { nome, url }))),
  portfolioSitePrint: ({ id, refazer = false }) => printDoSite(id, { refazer }),
  portfolioVincular: ({ id, url }) =>
    gravando((base) => {
      const tipo = importar.tipoDeLink(url);
      if (!tipo || tipo === 'behance-perfil') throw new Error('cole o link de um projeto do Behance ou de um post do Instagram');
      return projetoParaTela(portfolio.vincular(base, id, { url: importar.linkLimpo(url), chave: importar.chaveDoLink(url) }));
    }),
  portfolioDesvincular: ({ id, chave }) => gravando((base) => projetoParaTela(portfolio.desvincular(base, id, chave))),
  portfolioAtivo: ({ id, ativo }) => gravando((base) => (ativo ? portfolio.reativar(base, id) : portfolio.desativar(base, id)).ativo),
  portfolioMover: ({ id, posicao }) => gravando((base) => portfolio.mover(base, id, posicao).map((x) => x.id)),
  publicarSite: () => gravando((base) => acoes.publicarSite(base, { nuvem })),

  // briefings
  briefings() {
    const base = abrir();
    return {
      lista: briefing.listar(base).map((b) => ({
        ...b,
        link: b.publicacao && !b.publicacao.retiradaEm ? b.publicacao.url : null,
        respostasTela: b.respostas ? briefing.respostasParaTela(b) : null,
        projetos: briefing.projetosDoBriefing(base, briefing.buscar(base, b.id)).map((p) => ({ id: p.id, nome: p.nome })),
      })),
      estados: briefing.ESTADOS,
      roteiros: Object.entries(briefing.ROTEIROS).map(([id, r]) => ({
        id,
        nome: r.nome,
        perguntas: r.perguntas.length,
        obrigatorias: r.perguntas.filter((p) => p.obrigatoria).length,
        secoes: [...new Set(r.perguntas.map((p) => p.secao).filter(Boolean))],
      })),
      semBriefing: propostas
        .listar(base)
        .filter((p) => p.status === 'aprovada' && !briefing.briefingDaVenda(base, p))
        .map((p) => ({ numero: p.numero, cliente: p.cliente.nome })),
    };
  },
  briefingRoteiro: ({ id }) => briefing.roteiro(id),
  briefingPublicar: ({ id, numero }) => gravando(async (base) => (await acoes.publicarBriefing(base, id || numero, { nuvem, marca: MARCA })).pub),
  projetoBriefingNovo: ({ id, roteiro }) => gravando((base) => {
    const b = briefing.doProjeto(base, projetos.buscar(base, id), { roteiro: roteiro || null });
    return { id: b.id, servicoNome: b.servicoNome };
  }),
  briefingMandar: ({ id }) =>
    gravando(async (base) => {
      const m = await acoes.mandarBriefing(base, id, { nuvem, marca: MARCA });
      return { url: m.pub.url, texto: m.texto, whatsapp: m.whatsapp, cliente: m.b.cliente.nome };
    }),
  briefingLigar: ({ id, projetoId }) => gravando((base) => briefing.ligar(base, id, projetos.buscar(base, projetoId)).projetoId),
  briefingDesligar: ({ id }) => gravando((base) => void briefing.desligar(base, id)),
  briefingSincronizar: async () => {
    const n = await gravando(async (base) => (await acoes.sincronizarBriefings(base, { nuvem })).respondidos.length);
    void printsPendentes();
    return n;
  },
  projetoInstagramCriar: () => gravando((base) => {
    const f = pessoal.projetoFixo(base, 'instagram', { criar: true });
    return { id: f.projeto.id, criado: f.criado, avisos: f.avisos };
  }),

  // serviços
  servicos() {
    const base = abrir();
    return { lista: servicos.listar(base), categorias: servicos.categorias(base) };
  },
  servicoNovo: (campos) => gravando((base) => servicos.criar(base, campos)),
  servicoEditar: ({ id, campos }) => gravando((base) => servicos.editar(base, id, campos)),
  servicoRemover: ({ id }) => gravando((base) => servicos.desativar(base, id)),
};

async function escolherImagem({ titulo = 'Imagem do projeto', formatos = ['png', 'jpg', 'jpeg', 'webp', 'heic'] } = {}) {
  const r = await dialog.showOpenDialog(janela, { title: titulo, properties: ['openFile'], filters: [{ name: 'Imagem', extensions: formatos }] });
  return r.canceled ? null : r.filePaths[0];
}

/**
 * Várias imagens de uma vez, na ordem do nome do arquivo.
 */
async function escolherImagens() {
  const r = await dialog.showOpenDialog(janela, {
    title: 'Artes da peça (pode escolher várias)',
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Imagem', extensions: ['png', 'jpg', 'jpeg', 'webp', 'heic'] }],
  });
  if (r.canceled || !r.filePaths.length) return [];
  return r.filePaths.slice().sort((a, b) => path.basename(a).localeCompare(path.basename(b), 'pt-BR', { numeric: true }));
}

for (const [nome, fn] of Object.entries(canais)) {
  ipcMain.handle(nome, async (_e, dados) => {
    try {
      return { ok: true, dados: await fn(dados || {}) };
    } catch (erro) {
      return { ok: false, erro: (erro && erro.message) || (typeof erro === 'string' && erro) || 'falhou sem dizer o motivo (erro sem mensagem)' };
    }
  });
}

function retratar({ url, nome }) {
  const pasta = path.join(store.diretorioDados(), retratos.PASTA);
  return retratos.retratar({
    url,
    nome,
    criarJanela: (opcoes) => new BrowserWindow(opcoes),
    gravar: (arquivo, png) => fs.writeFileSync(path.join(pasta, arquivo), png, { mode: 0o600 }),
  });
}

function printDaReferencia(projetoId, refId, { refazer = false } = {}) {
  return referencias.tirarPrint({ lerBase: abrir, gravar: gravando, projetoId, refId, dir: store.diretorioDados(), obterPrint: retratarPagina, refazer });
}

/** Os links que chegaram do briefing sem print: um de cada vez, sem segurar a sincronia. */
async function printsPendentes() {
  try {
    for (const { projetoId, refId } of referencias.semPrint(abrir())) {
      const r = await printDaReferencia(projetoId, refId);
      if (!r.ok) console.error('[referência]', projetoId, refId, r.motivo);
    }
  } catch (erro) {
    // roda solto (`void`): uma rejeição aqui derrubaria o processo em vez de só não ter print
    console.error('[referência] prints pendentes:', erro.message);
  }
}

let filaDeVideos = Promise.resolve();
function rasterizarLogo(pedido) {
  return videoLogo.rasterizarNoChromium({ ...pedido, criarJanela: (opcoes) => new BrowserWindow(opcoes) });
}

/** Um retrato de cada vez: dois ao mesmo tempo gravariam o `index.json` um por cima do outro. */
let filaDeRetratos = Promise.resolve();
function retratarPagina(pedido) {
  const vez = filaDeRetratos.then(() =>
    retratos.obter({
      pedido,
      pasta: path.join(store.diretorioDados(), retratos.PASTA),
      retratar,
      agora: tempo.agora,
      refazer: Boolean(pedido.refazer),
    }),
  );
  filaDeRetratos = vez.catch(() => {});
  return vez;
}

/**
 * O print de um item `site` do Portfólio, levado para `site/`. A captura (até 15 s) fica FORA
 * da fila de gravação; só ligar o print ao item entra nela.
 */
async function printDoSite(id, { refazer = false } = {}) {
  const item = portfolio.buscar(abrir(), id);
  const r = await retratarPagina({ id: item.id, url: item.url, refazer });
  if (!r.pagina) throw new Error(`sem print desta vez — ${(r.falhas[0] && r.falhas[0].erro) || 'o site não abriu'}`);
  return gravando((base) => projetoParaTela(acoes.usarPrintDoSite(base, id, r.pagina, { raiz: RAIZ })));
}

// ── janela ─────────────────────────────────────────────────────────────────

function iniciarServidor() {
  const servidor = previa.criar({
    raiz: RAIZ,
    paginaDe(caminho) {
      const m = caminho.match(/^\/proposta\/([^/]+)$/);
      if (m) return { corpo: pagina.html(propostas.buscar(abrir(), m[1]), { hoje: tempo.hoje(), raiz: '/' }) };
      // O relevo da proposta, para a tela usar o MESMO desenho sem copiar a conta.
      if (caminho === '/_app/topo.js') return { tipo: 'text/javascript; charset=utf-8', corpo: `${pagina.TOPO_NUCLEO}\nwindow.TOPO = TOPO;` };
      const ref = caminho.match(/^\/_referencia\/([A-Za-z0-9_-]+\.(png|jpg|webp))$/);
      if (ref) {
        const arquivo = path.join(store.diretorioDados(), referencias.PASTA, ref[1]);
        if (!fs.existsSync(arquivo)) throw new Error('referência não encontrada');
        return { tipo: { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' }[ref[2]], corpo: fs.readFileSync(arquivo) };
      }
      return null;
    },
  });
  return new Promise((resolve) => servidor.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${servidor.address().port}`)));
}

/**
 * "Quando o cliente manda alteração no link de aprovação, eu tenho que sincronizar toda vez, e
 * posso acabar esquecendo." Tem razão: resposta de cliente que só chega quando alguém aperta um
 * botão é resposta que atrasa um dia.
 *
 * Agora o app olha sozinho: ao abrir, e a cada 10 minutos enquanto estiver aberto. Só quando há
 * o que olhar — envio no ar sem resposta, briefing publicado sem resposta, proposta enviada —,
 * porque cada rodada acorda o wrangler e leva segundos.
 */
const CADA = 10 * 60 * 1000;
let relogioDaSincronia = null;
let sincronizando = false;

function temOQueSincronizar(base) {
  const envios = (base.aprovacoes || []).some((e) => e.publicacao && !e.publicacao.retiradaEm && !e.respondidoEm);
  const briefings = (base.briefings || []).some((b) => b.publicacao && !b.publicacao.retiradaEm && !b.respondidoEm);
  const propostas_ = (base.propostas || []).some((p) => p.publicacao && !p.publicacao.retiradaEm && p.status === 'enviada');
  return envios || briefings || propostas_;
}

function avisarNaJanela(texto, tipo = 'ok', projeto = null, briefingId = null) {
  if (janela && !janela.isDestroyed()) janela.webContents.send('aviso', projeto ? { texto, tipo, projetoId: projeto.id, briefingId } : { texto, tipo });
}

function abrirProjetoNaJanela(projetoId, briefingId = null) {
  if (!janela || janela.isDestroyed()) return;
  if (janela.isMinimized()) janela.restore();
  janela.show();
  janela.focus();
  janela.webContents.send('abrirProjeto', { projetoId, briefingId });
}

async function rodarSincronia({ aoAbrir = false } = {}) {
  if (sincronizando) return;
  const base = abrir();
  if (!temOQueSincronizar(base)) return;
  sincronizando = true;
  let projetoDoAviso = null;
  try {
    const novidades = [];
    const aprovadas = await gravando(async (b) => {
      const r = await acoes.sincronizarAprovacoes(b, { nuvem, diretorioDados: store.diretorioDados(), raiz: RAIZ });
      return r.respondidos.flatMap((x) => x.aplicadas);
    });
    if (aprovadas.length) {
      const sim = aprovadas.filter((a) => a.estado === 'aprovado').length;
      const nao = aprovadas.length - sim;
      novidades.push(`${sim ? `${sim} ${sim === 1 ? 'peça aprovada' : 'peças aprovadas'}` : ''}${sim && nao ? ' · ' : ''}${nao ? `${nao} com alteração pedida` : ''}`);
    }
    const foraDoDrive = aprovadas.filter((a) => a.drive && a.drive.erro);
    if (foraDoDrive.length) avisarNaJanela(`Não foi para o Drive: ${foraDoDrive.map((a) => `${a.titulo} — ${a.drive.erro}`).join('; ')}. Abra a peça e use "Mandar para o Drive".`, 'erro');
    else if (aprovadas.some((a) => a.drive && a.drive.url)) novidades.push('no Drive (a mensagem com o link está na peça)');

    const { respondidos, referencias: novasRefs } = await gravando((b) => acoes.sincronizarBriefings(b, { nuvem }));
    if (respondidos.length) novidades.push(`${respondidos.length} ${respondidos.length === 1 ? 'briefing respondido' : 'briefings respondidos'}`);
    if (respondidos.length) projetoDoAviso = briefing.projetoDoAviso(abrir(), respondidos);
    if (novasRefs.length) void printsPendentes();

    await gravando((b) => acoes.sincronizar(b, undefined, { nuvem }));

    const cfgDoCalendario = abrir().config && abrir().config.calendario;
    if (cfgDoCalendario && cfgDoCalendario.postsPasta) {
      try {
        const leitura = await calendarioArtes.ler(abrir(), { diretorioDados: store.diretorioDados() });
        const r = await gravando((b) => calendarioArtes.receber(b, leitura));
        if (r.novas.length) novidades.push(`${r.novas.length} ${r.novas.length === 1 ? 'arte nova' : 'artes novas'} do AngeloIA no Calendário`);
      } catch (erro) {
        console.error('[calendario] artes do AngeloIA:', erro.message);
      }
    }

    if (novidades.length) {
      const texto = novidades.join(' · ');
      avisarNaJanela(`Chegou: ${texto}`, 'ok', projetoDoAviso);
      if (Notification.isSupported()) {
        const n = new Notification({ title: NOME_DO_APP, body: projetoDoAviso ? `${texto} — ${projetoDoAviso.nome}` : texto, silent: false });
        if (projetoDoAviso && typeof n.on === 'function') n.on('click', () => abrirProjetoNaJanela(projetoDoAviso.id));
        n.show();
      }
      if (janela && !janela.isDestroyed()) janela.webContents.send('recarregar');
    }
  } catch (erro) {
    if (!aoAbrir) avisarNaJanela(`Não consegui sincronizar: ${erro.message}`, 'erro');
  } finally {
    sincronizando = false;
  }
}

function ligarSincroniaAutomatica() {
  clearInterval(relogioDaSincronia);
  // Um respiro antes da primeira: a janela abre primeiro, o wrangler depois.
  setTimeout(() => rodarSincronia({ aoAbrir: true }), 4000);
  agendarAngeloIA();
  relogioDaSincronia = setInterval(() => rodarSincronia(), CADA);
}

function criarJanela() {
  nativeTheme.themeSource = 'light';
  janela = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 1040,
    minHeight: 680,
    title: NOME_DO_APP,
    titleBarStyle: 'hiddenInset',
    backgroundColor: '#202123',
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  janela.loadFile(path.join(__dirname, 'render', 'index.html'));
  janela.once('ready-to-show', () => { if (!process.env.DESIGN_SEM_JANELA) janela.show(); });
  janela.on('unresponsive', () => quedas.anotar(store.diretorioDados(), COMPUTADOR, 'a janela parou de responder'));
  janela.on('responsive', () => quedas.anotar(store.diretorioDados(), COMPUTADOR, 'a janela voltou a responder'));

  // Link de fora abre no navegador, nunca dentro do app.
  janela.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  /**
   * DESIGN_RETRATO=<arquivo.png>: tira um retrato da janela e fecha. É como se confere que a
   * tela DESENHA — "abriu sem erro" uma tela em branco também abre. DESIGN_RETRATO_TELA escolhe
   * a aba; DESIGN_RETRATO_JS roda um trecho antes (abrir um formulário, por exemplo).
   */
  if (process.env.DESIGN_RETRATO) {
    janela.webContents.on('console-message', (_e, nivel, msg) => {
      if (nivel >= 2) process.stdout.write(`[janela] ${msg}\n`);
    });
    janela.webContents.once('did-finish-load', async () => {
      const espera = (ms) => new Promise((r) => setTimeout(r, ms));
      await espera(1200);
      if (process.env.DESIGN_RETRATO_TELA) await janela.webContents.executeJavaScript(`document.querySelector('[data-tela=${JSON.stringify(process.env.DESIGN_RETRATO_TELA)}]').click()`);
      await espera(1500);
      if (process.env.DESIGN_RETRATO_JS) {
        const r = await janela.webContents.executeJavaScript(process.env.DESIGN_RETRATO_JS);
        if (r !== undefined) fs.writeSync(1, `\n===JS===\n${r}\n===FIM===\n`);
        await espera(1500);
      }
      const img = await janela.webContents.capturePage();
      fs.writeFileSync(process.env.DESIGN_RETRATO, img.toPNG());
      app.quit();
    });
  }
}

app.setName(NOME_DO_APP);

const PEDIDO_DE_RETRATO = process.env.DESIGN_RETRATO_PEDIDO;
if (PEDIDO_DE_RETRATO) app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'design-retrato-')));

const PEDIDO_DE_LOGO = process.env.DESIGN_LOGO_PEDIDO;
// o perfil vem da CLI, que o apaga depois que este processo sai
if (PEDIDO_DE_LOGO) app.setPath('userData', process.env.DESIGN_LOGO_PERFIL || fs.mkdtempSync(path.join(os.tmpdir(), 'design-perfil-logo-')));

/**
 * O PC busca a versão nova ao abrir e a cada 3 horas (`core/versoes.js`); no Mac não, porque é lá
 * que as versões nascem. A nova vale na próxima abertura — o aviso diz isso.
 */
const { emOutraThread } = require('../core/versoes-trabalho');
function buscarAtualizacao() {
  if (process.platform !== 'win32' || !app.isPackaged) return;
  emOutraThread('atualizar', [path.join(__dirname, '..', '..')])
    .then((meta) => { if (meta) avisarNaJanela(`Versão nova do app baixada (${meta.versao}) — vale quando você fechar e abrir de novo.`); })
    .catch((erro) => console.error('[versão]', erro.message));
}
setInterval(buscarAtualizacao, 3 * 60 * 60 * 1000);

const ID_NO_WINDOWS = 'app.design-local-first';
// sem isto o Windows agrupa a janela sob o ícone genérico do Electron na barra de tarefas
if (process.platform === 'win32') app.setAppUserModelId(ID_NO_WINDOWS);

function criarAtalhosNoWindows() {
  if (process.platform !== 'win32' || !app.isPackaged) return;
  const marca = path.join(store.diretorioDados(), 'atalhos-criados');
  if (fs.existsSync(marca)) return;
  const ico = path.join(process.resourcesPath, 'app', 'assets', 'icone.ico');
  const opcoes = { target: process.execPath, icon: fs.existsSync(ico) ? ico : process.execPath, iconIndex: 0, appUserModelId: ID_NO_WINDOWS, description: NOME_DO_APP };
  for (const lugar of [
    path.join(app.getPath('desktop'), `${NOME_DO_APP}.lnk`),
    path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', `${NOME_DO_APP}.lnk`),
  ]) {
    try {
      shell.writeShortcutLink(lugar, 'create', opcoes);
    } catch (erro) {
      console.error('[atalho]', erro.message);
    }
  }
  fs.mkdirSync(path.dirname(marca), { recursive: true });
  fs.writeFileSync(marca, new Date().toISOString());
}

app.whenReady().then(async () => {
  if (PEDIDO_DE_LOGO) {
    if (app.dock) app.dock.hide();
    let saida;
    try {
      await rasterizarLogo(JSON.parse(PEDIDO_DE_LOGO));
      saida = { ok: true };
    } catch (erro) {
      saida = { ok: false, erro: videoLogo.mensagemDe(erro) };
    }
    process.stdout.write(`\n===QUADROS===\n${JSON.stringify(saida)}\n===FIM===\n`);
    app.exit(0);
    return;
  }
  enderecoLocal = await iniciarServidor();
  if (PEDIDO_DE_RETRATO) {
    let saida;
    try {
      saida = { ok: true, dados: await retratarPagina(JSON.parse(PEDIDO_DE_RETRATO)) };
    } catch (erro) {
      saida = { ok: false, erro: erro.message };
    }
    process.stdout.write(`\n===RETRATO===\n${JSON.stringify(saida)}\n===FIM===\n`);
    try { fs.rmSync(app.getPath('userData'), { recursive: true, force: true }); } catch { /* o sistema limpa o tmp */ }
    app.exit(0);
    return;
  }
  if (process.platform === 'darwin' && app.dock) {
    const icone = path.join(__dirname, '..', '..', 'assets', 'icone.png');
    if (fs.existsSync(icone)) app.dock.setIcon(icone);
  }
  criarJanela();
  ligarSincroniaAutomatica();
  setTimeout(() => void cicloEntreComputadores(), 3000);
  setTimeout(buscarAtualizacao, 8000);
  criarAtalhosNoWindows();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) criarJanela();
  });
});

app.on('window-all-closed', () => app.quit());
