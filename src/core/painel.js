'use strict';

const tempo = require('./tempo');
const propostas = require('./propostas');
const projetos = require('./projetos');
const designers = require('./designers');
const contratos = require('./contratos');
const clientes = require('./clientes');
const agenda = require('./agenda');
const aprovacao = require('./aprovacao');
const funil = require('./funil');
const pessoal = require('./pessoal');

/**
 *   > "O que está acontecendo na minha operação agora?"
 */

const r2 = (n) => Math.round(n * 100) / 100;

function resumo(base, { hoje = tempo.hoje() } = {}) {
  const numeros = funil.numeros(base, { hoje });
  const op = projetos.operacao(base, { hoje });
  const equipe = designers.listar(base, { ativos: true, hoje });
  const receita = contratos.receita(base, { hoje });
  const pendencias = funil.pendencias(base, { hoje });
  const pendentes = agenda.pendentes(base, { hoje });
  const envios = aprovacao.listar(base);
  const todosClientes = clientes.listar(base);

  const aReceberDosProjetos = propostas
    .garantir(base)
    .filter((p) => p.status === 'aprovada')
    .reduce((s, p) => s + propostas.recebido(p).restante, 0);

  return {
    hoje,

    /** O que está na mesa e o que fechou. */
    vendas: {
      abertas: numeros.ativas,
      naMesa: numeros.naMesa,
      enviadas: numeros.enviadas,
      abertasPeloCliente: numeros.abertasPeloCliente,
      aguardandoAceite: pendencias.filter((x) => x.tipo === 'aceite').length,
      followupsPendentes: pendentes.filter((t) => t.tipo.startsWith('proposta-')).length,
      clientesNovos: todosClientes.filter((c) => c.etapa === 'novo' || c.etapa === 'contato').length,
      conversao: numeros.conversao,
      destino: 'propostas',
    },

    /** O trabalho em andamento. */
    projetos: {
      ativos: op.projetosAtivos,
      demandasAbertas: op.demandasAbertas,
      paraHoje: op.paraHoje,
      atrasadas: op.atrasadas,
      emRevisao: op.emRevisao,
      aguardandoCliente: op.aguardandoCliente,
      enviosNoAr: envios.filter((e) => e.noAr && e.aguardando > 0).length,
      destino: 'projetos',
    },

    /** Quem está com o quê. */
    delegacao: {
      comigo: op.comigo,
      comDesigners: op.comDesigners,
      designersAtivos: equipe.length,
      lotados: equipe.filter((d) => d.lotado).length,
      atrasadasComEles: equipe.reduce((s, d) => s + d.carga.atrasadas, 0),
      aPagar: r2(equipe.reduce((s, d) => s + d.carga.custoEmAberto, 0)),
      destino: 'equipe',
    },

    dinheiro: {
      aReceberDeProjetos: r2(aReceberDosProjetos),
      recorrenteAtivo: receita.ativo,
      previstoNoMes: receita.previstoNoMes,
      recebidoNoMes: receita.recebidoNoMes,
      mensalidadesEmAtraso: receita.emAtraso,
      contratosAtrasados: receita.atrasados,
      destino: 'mensais',
    },

    /** O que a base já comprada pede. */
    posVenda: {
      depoimentos: pendentes.filter((t) => t.tipo === 'depoimento').length,
      oportunidades: pendentes.filter((t) => t.tipo === 'oportunidade').length,
      paraReativar: pendentes.filter((t) => t.tipo === 'reativar').length,
      recorrentes: todosClientes.filter((c) => c.recorrente).length,
      emPosVenda: todosClientes.filter((c) => c.etapa === 'pos-venda').length,
      destino: 'clientes',
    },

    /** A soma do que pede ação hoje — é o número que abre o app. */
    hojeTem: pendencias.length,
  };
}

/**
 * As linhas em ordem de urgência, prontas para a tela e para a CLI.
 *
 * Zero não vira linha: um painel cheio de zeros é um painel que ninguém lê. O que está em dia
 * simplesmente não aparece.
 */
function linhas(base, { hoje = tempo.hoje() } = {}) {
  const r = resumo(base, { hoje });
  const tudo = [
    { grupo: 'Produção', rotulo: r.projetos.atrasadas === 1 ? 'demanda atrasada' : 'demandas atrasadas', valor: r.projetos.atrasadas, urgencia: 1, destino: 'projetos', filtro: { atrasadas: true } },
    { grupo: 'Vendas', rotulo: r.vendas.aguardandoAceite === 1 ? 'aceite esperando confirmação' : 'aceites esperando confirmação', valor: r.vendas.aguardandoAceite, urgencia: 1, destino: 'propostas' },
    { grupo: 'Dinheiro', rotulo: r.dinheiro.contratosAtrasados === 1 ? 'mensalidade em atraso' : 'mensalidades em atraso', valor: r.dinheiro.contratosAtrasados, urgencia: 1, destino: 'mensais' },
    { grupo: 'Produção', rotulo: 'para entregar hoje', valor: r.projetos.paraHoje, urgencia: 2, destino: 'projetos', filtro: { hoje: true } },
    { grupo: 'Vendas', rotulo: r.vendas.followupsPendentes === 1 ? 'follow-up marcado' : 'follow-ups marcados', valor: r.vendas.followupsPendentes, urgencia: 2, destino: 'inicio' },
    { grupo: 'Produção', rotulo: 'esperando o cliente aprovar', valor: r.projetos.aguardandoCliente, urgencia: 3, destino: 'projetos', filtro: { etapa: 'com-cliente' } },
    { grupo: 'Produção', rotulo: 'em revisão interna', valor: r.projetos.emRevisao, urgencia: 2, destino: 'projetos', filtro: { etapa: 'revisao' } },
    { grupo: 'Equipe', rotulo: r.delegacao.atrasadasComEles === 1 ? 'atrasada com designer' : 'atrasadas com designers', valor: r.delegacao.atrasadasComEles, urgencia: 1, destino: 'equipe' },
    { grupo: 'Equipe', rotulo: r.delegacao.lotados === 1 ? 'designer lotado' : 'designers lotados', valor: r.delegacao.lotados, urgencia: 3, destino: 'equipe' },
    { grupo: 'Pós-venda', rotulo: r.posVenda.depoimentos === 1 ? 'depoimento para pedir' : 'depoimentos para pedir', valor: r.posVenda.depoimentos, urgencia: 2, destino: 'inicio' },
    { grupo: 'Pós-venda', rotulo: r.posVenda.oportunidades === 1 ? 'oportunidade para chamar' : 'oportunidades para chamar', valor: r.posVenda.oportunidades, urgencia: 3, destino: 'inicio' },
    { grupo: 'Pós-venda', rotulo: r.posVenda.paraReativar === 1 ? 'cliente para reativar' : 'clientes para reativar', valor: r.posVenda.paraReativar, urgencia: 3, destino: 'inicio' },
  ];
  tudo.push(...pessoal.cobranca(base, { hoje }));
  return tudo.filter((x) => x.valor > 0).sort((a, b) => a.urgencia - b.urgencia || b.valor - a.valor);
}

module.exports = { resumo, linhas };
