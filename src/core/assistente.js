'use strict';

const tempo = require('./tempo');
const projetos = require('./projetos');
const clientes = require('./clientes');
const designers = require('./designers');
const aprovacao = require('./aprovacao');
const funil = require('./funil');
const painel = require('./painel');
const agenda = require('./agenda');
const contratos = require('./contratos');
const propostas = require('./propostas');
const pessoal = require('./pessoal');

/**
 * O plano pede um braço direito que responda perguntas com os **dados reais da operação**, e
 * escreve as perguntas quase palavra por palavra: quem precisa da minha atenção hoje, quais
 * clientes estão sem resposta, quais projetos estão atrasados, quais designers estão
 * sobrecarregados, quanto tenho para receber, o que posso delegar, o que está parado esperando
 * aprovação, onde há oportunidade de vender de novo.
 *
 * Cada resposta devolve linhas com `destino`: clicar leva à tela que resolve, do mesmo jeito
 * que o painel. Resposta que não leva a lugar nenhum é enfeite.
 */

const semAcento = (t) =>
  String(t || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

const linha = (texto, destino = null, filtro = null) => ({ texto, destino, filtro });

const PERGUNTAS = [
  {
    id: 'atencao-hoje',
    rotulo: 'Quem precisa da minha atenção hoje?',
    chaves: ['atencao', 'hoje', 'quem precisa', 'agora', 'urgente', 'prioridade'],
    responder(base, { hoje }) {
      const pendencias = funil.pendencias(base, { hoje });
      const atrasadas = projetos.demandas(base, { atrasadas: true, hoje });
      const meus = pessoal.cobranca(base, { hoje });
      const linhas = [
        ...meus.map((m) => linha(`${m.valor} ${m.rotulo} — é seu, e ninguém vai cobrar por você`, m.destino, m.filtro)),
        ...atrasadas.slice(0, 6).map((d) => linha(`${d.titulo} (${d.projeto}) — venceu ${tempo.curtaComAno(d.prazo)}`, 'projetos', { atrasadas: true })),
        ...pendencias.slice(0, 8).map((p) => linha(`${p.cliente || p.numero || ''} — ${p.texto}`.replace(/^ — /, ''), 'inicio')),
      ];
      return { titulo: `Para hoje, ${tempo.curtaComAno(hoje)}`, linhas, vazio: 'Nada pedindo atenção agora. Aproveite para adiantar algo seu.' };
    },
  },
  {
    id: 'sem-resposta',
    rotulo: 'Quais clientes estão sem responder?',
    chaves: ['sem resposta', 'nao responderam', 'nao respondeu', 'sumiu', 'sumiram', 'esperando cliente', 'silencio'],
    responder(base, { hoje }) {
      const linhas = [];
      for (const p of propostas.garantir(base)) {
        if (p.status !== 'enviada' || !p.enviadaEm) continue;
        const dias = tempo.diasEntre(String(p.enviadaEm).slice(0, 10), hoje);
        if (dias >= funil.DIAS_SEM_RESPOSTA) linhas.push(linha(`${p.cliente.nome} — proposta ${p.numero} há ${dias} dias sem resposta`, 'propostas'));
      }
      for (const e of aprovacao.listar(base)) {
        if (!e.publicacao || !e.aguardando) continue;
        const dias = tempo.diasEntre(String(e.publicacao.publicadaEm).slice(0, 10), hoje);
        if (dias >= 2) linhas.push(linha(`${e.cliente || e.titulo} — ${e.aguardando} peças esperando aprovação há ${dias} dias`, 'projetos', { etapa: 'com-cliente' }));
      }
      for (const b of (base.briefings || []).filter((x) => x.publicacao && !x.respondidoEm)) {
        const dias = tempo.diasEntre(String(b.publicacao.publicadaEm).slice(0, 10), hoje);
        if (dias >= 2) linhas.push(linha(`${b.cliente.nome} — briefing enviado há ${dias} dias, sem resposta`, 'briefing'));
      }
      return { titulo: 'Esperando resposta do cliente', linhas, vazio: 'Ninguém está te devendo resposta.' };
    },
  },
  {
    id: 'atrasados',
    rotulo: 'O que está atrasado?',
    chaves: ['atrasado', 'atrasados', 'atrasada', 'atraso', 'venceu', 'passou do prazo'],
    responder(base, { hoje }) {
      const atrasadas = projetos.demandas(base, { atrasadas: true, hoje });
      return {
        titulo: `${atrasadas.length} ${atrasadas.length === 1 ? 'demanda atrasada' : 'demandas atrasadas'}`,
        linhas: atrasadas.map((d) => linha(`${d.titulo} · ${d.projeto} — venceu ${tempo.curtaComAno(d.prazo)}${d.quemFaz ? ` · ${d.quemFaz}` : ''}`, 'projetos', { atrasadas: true })),
        vazio: 'Nada atrasado. É raro — olhe de novo amanhã.',
      };
    },
  },
  {
    id: 'equipe',
    rotulo: 'Quais designers estão sobrecarregados?',
    chaves: ['designer', 'designers', 'equipe', 'sobrecarregado', 'sobrecarga', 'quem esta cheio', 'time'],
    responder(base, { hoje }) {
      const equipe = designers.listar(base, { ativos: true, hoje });
      return {
        titulo: 'A equipe agora',
        linhas: equipe.map((d) => linha(`${d.nome} — ${d.carga.emAberto} em aberto${d.carga.atrasadas ? `, ${d.carga.atrasadas} atrasadas` : ''}${d.lotado ? ' · lotado' : ''}`, 'equipe')),
        vazio: 'Nenhum designer ativo — está tudo com você.',
      };
    },
  },
  {
    id: 'delegar',
    rotulo: 'O que eu posso delegar?',
    chaves: ['delegar', 'passar para', 'repassar', 'tirar do meu prato', 'quem pode fazer'],
    responder(base, { hoje }) {
      const minhas = projetos.demandas(base, { hoje }).filter((d) => !d.designerId && d.etapa !== 'pronto');
      const livres = designers.listar(base, { ativos: true, hoje }).filter((d) => !d.lotado);
      const linhas = minhas.slice(0, 12).map((d) => linha(`${d.titulo} · ${d.projeto}${d.prazo ? ` — ${tempo.curtaComAno(d.prazo)}` : ''}`, 'projetos'));
      if (livres.length) linhas.push(linha(`Com espaço agora: ${livres.map((x) => x.nome).join(', ')}`, 'equipe'));
      return { titulo: `${minhas.length} ${minhas.length === 1 ? 'demanda sua' : 'demandas suas'} que dariam para passar`, linhas, vazio: 'Nada para delegar: ou está tudo distribuído, ou está tudo pronto.' };
    },
  },
  {
    id: 'aprovacao',
    rotulo: 'O que está parado esperando aprovação?',
    chaves: ['aprovacao', 'aprovar', 'esperando aprovacao', 'com o cliente', 'parado'],
    responder(base, { hoje }) {
      const envios = aprovacao.listar(base).filter((e) => e.aguardando > 0);
      return {
        titulo: 'Esperando o cliente aprovar',
        linhas: envios.map((e) => {
          const dias = e.publicacao ? tempo.diasEntre(String(e.publicacao.publicadaEm).slice(0, 10), hoje) : null;
          return linha(`${e.titulo} — ${e.aguardando} peças${dias !== null ? ` há ${dias} dias` : ''}`, 'projetos', { etapa: 'com-cliente' });
        }),
        vazio: 'Nada esperando aprovação.',
      };
    },
  },
  {
    id: 'receber',
    rotulo: 'Quanto tenho para receber?',
    chaves: ['receber', 'dinheiro', 'entrar', 'pagamento', 'faturamento', 'quanto tenho'],
    responder(base, { hoje }) {
      const d = painel.resumo(base, { hoje }).dinheiro;
      const real = (v) => `R$ ${Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;
      const atrasados = contratos.listar(base, { hoje }).filter((c) => c.atrasados > 0);
      const linhas = [
        linha(`A receber de projetos fechados: ${real(d.aReceberDeProjetos)}`, 'propostas'),
        linha(`Recorrente por mês: ${real(d.recorrenteAtivo)}`, 'mensais'),
        linha(`Previsto este mês: ${real(d.previstoNoMes)} · recebido ${real(d.recebidoNoMes)}`, 'mensais'),
        ...atrasados.map((c) => linha(`${c.cliente} — ${c.atrasados} ${c.atrasados === 1 ? 'mensalidade atrasada' : 'mensalidades atrasadas'}`, 'mensais')),
      ];
      return { titulo: 'O que tem para entrar', linhas, vazio: 'Nada previsto.' };
    },
  },
  {
    id: 'reativar',
    rotulo: 'Quais clientes sumiram há meses?',
    chaves: ['reativar', 'meses sem', 'antigos', 'sumidos', 'nao contrata', 'ha muito tempo'],
    responder(base, { hoje }) {
      const lista = clientes.listar(base).filter((c) => ['cliente', 'projeto', 'pos-venda', 'reativacao'].includes(c.etapa));
      const linhas = lista
        .map((c) => {
          const ultimo = (c.contatos || []).map((x) => x.em).sort().pop() || c.criadoEm;
          return { c, dias: tempo.diasEntre(String(ultimo).slice(0, 10), hoje) };
        })
        .filter((x) => x.dias >= 90)
        .sort((a, b) => b.dias - a.dias)
        .map((x) => linha(`${x.c.nome} — ${Math.floor(x.dias / 30)} meses sem contato`, 'clientes'));
      return { titulo: 'Clientes para reativar', linhas, vazio: 'Ninguém parado há mais de três meses.' };
    },
  },
  {
    id: 'oportunidades',
    rotulo: 'Onde há oportunidade de vender de novo?',
    chaves: ['oportunidade', 'vender de novo', 'upsell', 'outro servico', 'mais servico'],
    responder(base, { hoje }) {
      const toques = agenda.listar(base, { estado: 'pendente' }).filter((t) => t.tipo === 'oportunidade' || t.tipo === 'reativar');
      const semRecorrencia = clientes
        .listar(base)
        .filter((c) => ['cliente', 'projeto', 'pos-venda'].includes(c.etapa) && !contratos.listar(base, { clienteId: c.id }).some((x) => x.status === 'ativo'));
      const linhas = [
        ...toques.map((t) => linha(`${t.cliente || t.clienteId} — ${t.motivo || 'oportunidade marcada'}`, 'inicio')),
        ...semRecorrencia.slice(0, 8).map((c) => linha(`${c.nome} — fechou projeto e não tem mensal: dá para propor social media`, 'clientes')),
      ];
      return { titulo: 'Onde há conversa para ter', linhas, vazio: 'Nenhuma oportunidade marcada.' };
    },
  },
  {
    id: 'meu',
    rotulo: 'E o que é meu?',
    chaves: ['meu', 'minha', 'pessoal', 'eu mesmo', 'para mim', 'minhas coisas'],
    responder(base, { hoje }) {
      const meus = pessoal.meus(base, { hoje }).filter((p) => p.status === 'aberto');
      const placar = pessoal.placar(base, { hoje });
      const linhas = meus.map((p) =>
        linha(
          `${p.nome} — ${p.abertas} abertas${p.atrasadas ? `, ${p.atrasadas} atrasadas` : ''}${p.semPrazo ? `, ${p.semPrazo} sem data` : ''} · parado há ${p.parado} ${p.parado === 1 ? 'dia' : 'dias'}`,
          'projetos',
        ),
      );
      if (placar) linhas.push(linha(placar.frase, 'projetos'));
      return { titulo: 'O que é seu', linhas, vazio: 'Você não tem nenhum projeto marcado como seu. Cadastre-se como cliente e marque "sou eu".' };
    },
  },
];

function pontuar(pergunta, texto) {
  const t = semAcento(texto);
  let pontos = 0;
  for (const chave of pergunta.chaves) {
    const c = semAcento(chave);
    if (t.includes(c)) pontos += c.includes(' ') ? 3 : 1;
  }
  return pontos;
}

function responder(base, texto, { hoje = tempo.hoje() } = {}) {
  const candidatas = PERGUNTAS.map((p) => ({ p, pontos: pontuar(p, texto) })).sort((a, b) => b.pontos - a.pontos);
  const melhor = candidatas[0];
  if (!melhor || melhor.pontos === 0) {
    return { entendeu: false, sugestoes: PERGUNTAS.map((p) => ({ id: p.id, rotulo: p.rotulo })) };
  }
  const r = melhor.p.responder(base, { hoje });
  return { entendeu: true, id: melhor.p.id, rotulo: melhor.p.rotulo, ...r };
}

/** Responde uma pergunta pelo id — é o que os botões prontos usam. */
function porId(base, id, { hoje = tempo.hoje() } = {}) {
  const p = PERGUNTAS.find((x) => x.id === id);
  if (!p) throw new Error(`não conheço a pergunta "${id}" (use ${PERGUNTAS.map((x) => x.id).join(', ')})`);
  return { entendeu: true, id: p.id, rotulo: p.rotulo, ...p.responder(base, { hoje }) };
}

const lista = () => PERGUNTAS.map((p) => ({ id: p.id, rotulo: p.rotulo }));

module.exports = { PERGUNTAS, responder, porId, lista };
