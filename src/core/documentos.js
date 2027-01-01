'use strict';

const tempo = require('./tempo');
const projetos = require('./projetos');
const clientes = require('./clientes');
const propostas = require('./propostas');
const servicos = require('./servicos');
const aprovacao = require('./aprovacao');
const contratos = require('./contratos');

/**
 * Um relatório com valor digitado à mão diverge do que foi cobrado no dia em que alguém
 * confere. Aqui tudo sai de onde já mora: o que foi vendido vem da proposta, o que foi feito
 * vem das demandas, o que o cliente respondeu vem da aprovação, o que entrou vem dos
 * recebimentos.
 */

const TIPOS = {
  entrega: { rotulo: 'Documento de entrega', precisa: 'projeto', interno: false },
  relatorio: { rotulo: 'Relatório do mês', precisa: 'projeto', interno: false },
  recibo: { rotulo: 'Recibo de pagamento', precisa: 'projeto', interno: false },
  resumo: { rotulo: 'Resumo do projeto', precisa: 'projeto', interno: true },
};

const real = (v) => `R$ ${Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function dadosDoProjeto(base, projetoId) {
  const projeto = projetos.buscar(base, projetoId);
  const cliente = clientes.buscar(base, projeto.clienteId);
  const marca = projeto.marcaId ? clientes.acharMarca(cliente, projeto.marcaId) : clientes.marcaPrincipal(cliente);
  const proposta = projeto.propostaNumero ? propostas.garantir(base).find((p) => p.numero === projeto.propostaNumero) : null;
  return { projeto, cliente, marca, proposta, para: marca ? marca.nome : cliente.empresa || cliente.nome };
}

/** As peças aprovadas, com a versão que o cliente aprovou. */
function aprovadas(projeto) {
  return projeto.demandas
    .map((d) => {
      const v = aprovacao.versoes(d).filter((x) => x.estado === 'aprovado').pop();
      return v ? { titulo: d.titulo, versao: v.numero, em: v.respondidoEm, arquivos: d.arquivos || [] } : null;
    })
    .filter(Boolean);
}

/**
 * O documento de entrega.
 *
 * Diz o que o cliente recebeu e, principalmente, **onde está** — a pergunta que volta seis
 * meses depois por WhatsApp é sempre "você tem o arquivo da minha logo?".
 */
function entrega(base, projetoId, { hoje = tempo.hoje() } = {}) {
  const { projeto, cliente, para, proposta } = dadosDoProjeto(base, projetoId);
  const pecas = aprovadas(projeto);
  const arquivos = projeto.demandas.flatMap((d) => (d.arquivos || []).map((a) => ({ ...a, peca: d.titulo })));

  return {
    titulo: 'Documento de entrega',
    subtitulo: projeto.nome,
    para,
    blocos: [
      { titulo: 'O que foi contratado', texto: proposta ? `${proposta.numero} · ${proposta.escolha ? proposta.escolha.opcao : proposta.opcoes.map((o) => o.nome).join(' ou ')}` : projeto.nome },
      { titulo: 'O que foi entregue', itens: pecas.length ? pecas.map((p) => `${p.titulo} (versão ${p.versao}, aprovada em ${tempo.curtaComAno(String(p.em).slice(0, 10))})`) : ['—'] },
      arquivos.length ? { titulo: 'Onde estão os arquivos', itens: arquivos.map((a) => `${a.nome}${a.link ? ` — ${a.link}` : ''}`) } : null,
      projeto.drive && projeto.drive.url ? { titulo: 'Pasta do projeto', texto: projeto.drive.url } : null,
      {
        titulo: 'O que você pode fazer com estes arquivos',
        itens: [
          'Usar a marca e as peças em qualquer aplicação do seu negócio, on-line e impressa, sem limite de tempo.',
          'Pedir os arquivos abertos quando precisar de um ajuste com outro profissional.',
          'O projeto pode ser exibido no portfólio do designer, salvo combinação em contrário.',
        ],
      },
      { titulo: 'Entregue em', texto: tempo.curtaComAno(projeto.finalizadoEm ? String(projeto.finalizadoEm).slice(0, 10) : hoje) },
    ].filter(Boolean),
    rodape: `${cliente.nome}${cliente.email ? ` · ${cliente.email}` : ''}`,
  };
}

/**
 * O relatório do mês — o documento que sustenta a renovação.
 */
function relatorio(base, projetoId, { mes = tempo.mesAtual(), hoje = tempo.hoje() } = {}) {
  const { projeto, para } = dadosDoProjeto(base, projetoId);
  const doMes = projeto.demandas.filter((d) => String(d.prazo || '').startsWith(mes));
  const prontas = doMes.filter((d) => d.etapa === 'pronto');
  const comAprovacao = doMes.filter((d) => aprovacao.versoes(d).some((v) => v.estado === 'aprovado'));
  const deprimeira = comAprovacao.filter((d) => aprovacao.versoes(d).length === 1);
  // esperaMedia filtra por CLIENTE (não por projeto) e devolve objeto: sem o `.texto` saía
  // "[object Object]" no papel, e sem o clienteId a média era a de todos os clientes juntos.
  const espera = aprovacao.esperaMedia(base, { clienteId: projeto.clienteId });

  return {
    titulo: `Relatório de ${tempo.mesCurto(mes)}`,
    subtitulo: projeto.nome,
    para,
    blocos: [
      {
        titulo: 'O mês em números',
        itens: [
          `Peças planejadas: ${doMes.length}`,
          `Peças prontas: ${prontas.length}`,
          `Aprovadas pelo cliente: ${comAprovacao.length}`,
          `Aprovadas na primeira versão: ${deprimeira.length}`,
          espera ? `Tempo médio de resposta do cliente: ${espera.texto} (${espera.rodadas} ${espera.rodadas === 1 ? 'rodada' : 'rodadas'})` : 'Tempo médio de resposta: ainda sem envios respondidos',
        ],
      },
      { titulo: 'O que foi publicado', itens: prontas.length ? prontas.map((d) => `${d.prazo ? `${tempo.curta(d.prazo)} — ` : ''}${d.titulo}`) : ['Nenhuma peça concluída neste mês.'] },
      doMes.length - prontas.length > 0
        ? { titulo: 'O que ficou para o mês seguinte', itens: doMes.filter((d) => d.etapa !== 'pronto').map((d) => `${d.titulo} (${projetos.ROTULOS[d.etapa]})`) }
        : null,
      { titulo: 'Fechado em', texto: tempo.curtaComAno(hoje) },
    ].filter(Boolean),
  };
}

/**
 * De quanto foi um pagamento. O valor registrado manda. Quando ele marcou "recebi" sem escrever quanto,
 * só vale o que sai da conta: o restante é o que os outros não cobriram. O sinal sem valor sempre pede o
 * valor (decisão dele, 31/12/2026: antes valia a metade do fechado). É um comprovante, e vai para o cliente.
 */
function valorDoPagamento(proposta, conta, pago, dito = null) {
  const escrito = dito === null || String(dito).trim() === '' ? null : servicos.lerValor(dito);
  if (escrito === 0) throw new Error('o valor recebido precisa ser maior que zero');
  if (pago.valor) {
    if (escrito !== null && escrito !== pago.valor) throw new Error(`este pagamento está registrado com ${real(pago.valor)}: o recibo sai com esse valor`);
    return pago.valor;
  }
  if (escrito) return escrito;
  const outros = conta.pagamentos.filter((x) => x !== pago && x.parte !== 'mensalidade');
  const soma = outros.reduce((s, x) => s + (x.valor || 0), 0);
  const mensal = proposta.escolha ? proposta.escolha.mensal : proposta.opcoes.length === 1 && proposta.opcoes[0].recorrencia === 'mensal' ? proposta.opcoes[0].valor : 0;
  const total = conta.totalCerto ? conta.total : 0;
  let valor = 0;
  if (pago.parte === 'mensalidade') valor = mensal || 0;
  else if (pago.parte !== 'sinal' && outros.every((x) => x.valor)) valor = total - soma;
  valor = Math.round(valor * 100) / 100;
  if (valor > 0) return valor;
  throw new Error('este pagamento foi registrado sem o valor, e o app não sabe de quanto foi. Escreva o valor recebido antes de gerar o recibo (na linha de comando, --valor 500)');
}

/** O recibo de um pagamento que já entrou. */
function recibo(base, projetoId, { indice = null, valor: dito = null, hoje = tempo.hoje() } = {}) {
  const { projeto, cliente, para, proposta } = dadosDoProjeto(base, projetoId);
  const pagamentos = (proposta && proposta.pagamentos) || [];
  if (!pagamentos.length) throw new Error('não há pagamento registrado nesta proposta — registre o recebimento antes de emitir o recibo');
  const i = indice === null ? pagamentos.length - 1 : Number(indice) - 1;
  const p = pagamentos[i];
  if (!p) throw new Error(`essa proposta tem ${pagamentos.length} pagamentos — diga um número entre 1 e ${pagamentos.length}`);

  const PARTES = { avista: 'pagamento à vista', final: 'saldo final', mensalidade: 'mensalidade' };
  const valor = valorDoPagamento(proposta, propostas.recebido(proposta), p, dito);
  // A situação conta com o valor deste recibo, inclusive quando ele foi escrito agora.
  const conta = propostas.recebido({ ...proposta, pagamentos: pagamentos.map((x) => (x === p ? { ...x, valor } : x)) });

  // "50%" só quando o sinal foi mesmo a metade: com o valor escrito por ele, pode não ser.
  const metade = conta.totalCerto && Math.round(valor * 100) * 2 === Math.round(conta.total * 100);
  PARTES.sinal = metade ? 'sinal (50%)' : 'sinal';

  // Com o total ou um pagamento incerto, o recibo prova só o que entrou e não diz quanto falta.
  // "Restante" abaixo do que faltava pode ser desconto ou parcela: o app não sabe, e o recibo se cala.
  const veioMenos = conta.sabeOResto && conta.abatido < conta.total;
  const pagouTudo = conta.quitadoCerto && !veioMenos;
  const situacao = !conta.total ? null : pagouTudo ? 'Quitado.' : conta.sabeOResto && !conta.quitado ? `Ainda em aberto: ${real(conta.restante)} de ${real(conta.total)}.` : null;

  return {
    titulo: 'Recibo',
    subtitulo: projeto.nome,
    para,
    blocos: [
      { titulo: 'Recebi de', texto: `${cliente.nome}${cliente.empresa ? ` — ${cliente.empresa}` : ''}` },
      { titulo: 'A quantia de', texto: `${real(valor)} — ${PARTES[p.parte] || p.parte || 'pagamento'}` },
      { titulo: 'Referente a', texto: `${projeto.nome}${proposta ? ` · proposta ${proposta.numero}` : ''}` },
      { titulo: 'Recebido em', texto: tempo.curtaComAno(String(p.em || hoje).slice(0, 10)) },
      situacao ? { titulo: 'Situação', texto: situacao } : null,
    ].filter(Boolean),
    rodape: 'Este recibo é emitido em uma via, para o pagador.',
  };
}

function resumo(base, projetoId, { hoje = tempo.hoje() } = {}) {
  const { projeto, cliente, para, proposta } = dadosDoProjeto(base, projetoId);
  const dinheiro = projetos.margem(base, projetoId);
  const atrasadas = projeto.demandas.filter((d) => d.prazo && d.prazo < hoje && d.etapa !== 'pronto');
  const prontas = projeto.demandas.filter((d) => d.etapa === 'pronto');
  const contrato = contratos.garantir(base).find((c) => c.clienteId === projeto.clienteId && c.status === 'ativo');

  return {
    titulo: 'Resumo do projeto',
    subtitulo: `${projeto.nome} — uso interno`,
    para,
    interno: true,
    blocos: [
      { titulo: 'Cliente', texto: `${cliente.nome}${cliente.empresa ? ` · ${cliente.empresa}` : ''}${contrato ? ` · contrato mensal de ${real(contrato.valor)}` : ''}` },
      {
        titulo: 'Dinheiro',
        itens: [
          `Vendido: ${real(dinheiro.vendido)}`,
          `Custo com designers: ${real(dinheiro.custo)}${dinheiro.delegadas ? ` (${dinheiro.delegadas} demandas delegadas)` : ''}`,
          `Margem: ${real(dinheiro.margem)}${dinheiro.porcento === null ? '' : ` (${dinheiro.porcento}%)`}`,
        ],
      },
      {
        titulo: 'Andamento',
        itens: [
          `Demandas: ${projeto.demandas.length} · prontas ${prontas.length}`,
          `Atrasadas: ${atrasadas.length}`,
          projeto.prazo ? `Prazo do projeto: ${tempo.curtaComAno(projeto.prazo)}` : 'Sem prazo definido',
          proposta ? `Proposta ${proposta.numero} · ${proposta.status}` : 'Sem proposta ligada',
        ],
      },
      atrasadas.length ? { titulo: 'O que está atrasado', itens: atrasadas.map((d) => `${d.titulo} — venceu ${tempo.curtaComAno(d.prazo)}`) } : null,
      { titulo: 'Gerado em', texto: tempo.curtaComAno(hoje) },
    ].filter(Boolean),
  };
}

const MONTADORES = { entrega, relatorio, recibo, resumo };

/** Monta um documento pelo tipo. Devolve dados prontos para virar página, nunca HTML. */
function montar(base, tipo, projetoId, opcoes = {}) {
  const def = TIPOS[tipo];
  if (!def) throw new Error(`não conheço o documento "${tipo}" (use ${Object.keys(TIPOS).join(', ')})`);
  const doc = MONTADORES[tipo](base, projetoId, opcoes);
  return { tipo, interno: Boolean(def.interno), ...doc };
}

/** O nome do arquivo, sem acento nem espaço: é nome de arquivo, não título. */
function nomeDoArquivo(doc, { hoje = tempo.hoje() } = {}) {
  const limpo = (t) =>
    String(t || '')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase();
  return `${limpo(doc.titulo)}-${limpo(doc.subtitulo)}-${hoje}`.slice(0, 90);
}

module.exports = { TIPOS, montar, nomeDoArquivo, entrega, relatorio, recibo, resumo };
