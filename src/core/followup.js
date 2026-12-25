'use strict';

const tempo = require('./tempo');
const propostas = require('./propostas');

/** Dias sem resposta até virar pendência — funil.js usa o mesmo. */
const DIAS_SEM_RESPOSTA = 2;

const primeiroNome = (nome) => String(nome || '').trim().split(/\s+/)[0] || '';

function sinalDe(p, escolha) {
  const unico = escolha ? escolha.unico : 0;
  return unico > 0 ? Math.round(unico * 50) / 100 : 0;
}

/**
 * O texto para uma pendência.
 *
 * `tipo`: aceite | briefing | briefing-enviar | briefing-cobrar | briefing-recebido | saldo | entrega | vence |
 * abriu | nunca-abriu | venceu, mais os três da régua de pós-venda (`agenda.js`):
 * depoimento | oportunidade | reativar — e `mensalidade`, do contrato mensal.
 */
function mensagem(p, tipo, { marca, hoje = tempo.hoje() }) {
  const nome = primeiroNome(p.cliente.nome);
  const oi = nome ? `Oi, ${nome}! Tudo bem?` : 'Oi! Tudo bem?';
  const noAr = Boolean(p.publicacao && !p.publicacao.retiradaEm) && p.validaAte >= hoje;
  const link = noAr ? `\n\n${p.publicacao.url}` : '';
  const dias = tempo.diasEntre(hoje, p.validaAte);
  const para = p.cliente.empresa ? `a ${p.cliente.empresa}` : 'você';

  if (tipo === 'aceite') {
    const ultimo = ((p.acompanhamento && p.acompanhamento.aceites) || []).slice(-1)[0];
    const sinal = sinalDe(p, ultimo);
    const pix = sinal && marca.pix ? `\n\nO próximo passo é o sinal de 50% (${propostas.real(sinal)}) pelo Pix ${marca.pix.chave}. Assim que cair, o seu projeto entra na fila.` : '\n\nJá te chamo para combinarmos os próximos passos.';
    return `${oi} Recebi a sua confirmação${ultimo ? ` da ${ultimo.opcao}` : ''}. Obrigado pela confiança!${pix}`;
  }
  if (tipo === 'briefing') {
    // Vai logo depois do pagamento do sinal: é o momento em que o cliente está mais disposto a
    // escrever sobre a própria marca, e o briefing é o que destrava o começo.
    const link = p.briefingUrl ? `\n\n${p.briefingUrl}` : '';
    return `${oi} Confirmei o pagamento aqui, obrigado! Já estou com o seu projeto na fila.\n\nPara eu começar do jeito certo, preciso que você responda o briefing — são perguntas sobre a marca, o público e o que você gosta (e o que não gosta). Leva uns 15 minutos e pode responder aos poucos, que ele vai salvando.${link}`;
  }
  if (tipo === 'briefing-enviar') {
    const link = p.briefingUrl ? `\n\n${p.briefingUrl}` : '';
    const doQue = p.servicoNome ? ` de ${String(p.servicoNome).toLowerCase()}` : '';
    return `${oi} Para eu começar o seu projeto${doQue} do jeito certo, preciso que você responda o briefing — são perguntas sobre a marca, o público e o que você gosta (e o que não gosta). Leva uns 15 minutos e pode responder aos poucos, que ele vai salvando.${link}`;
  }
  if (tipo === 'aprovacao') {
    const link = p.aprovacaoUrl ? `\n\n${p.aprovacaoUrl}` : '';
    const quantas = p.quantasPecas || 0;
    const oQue = quantas > 1 ? `as ${quantas} primeiras peças` : 'a primeira versão';
    return `${oi} Terminei ${oQue} e já dá para você ver.${link}\n\nÉ só abrir o link e, em cada peça, tocar em aprovar ou me dizer o que mudar. Pode olhar com calma — o que não estiver do seu gosto eu refaço.`;
  }
  if (tipo === 'briefing-cobrar') {
    const link = p.briefingUrl ? `\n\n${p.briefingUrl}` : '';
    const dias = p.diasNoBriefing || 0;
    const quanto = dias <= 1 ? 'ontem' : `há ${dias} dias`;
    return `${oi} Te mandei o briefing ${quanto} e ele ainda está esperando você.${link}\n\nÉ ele que faz o projeto sair com a sua cara — sem ele eu não começo, para não fazer no meu gosto em vez do seu. Se bater alguma dúvida em alguma pergunta, me chama que eu te explico.`;
  }
  if (tipo === 'briefing-recebido') {
    // Quando o briefing volta: agradece, diz que COMEÇOU e crava o prazo. É o momento em que
    // o cliente mais quer saber "e agora, quando fica pronto?".
    const prazo = p.prazoDias ? `\n\nA partir de hoje são ${p.prazoDias} dias úteis de desenvolvimento${p.entregaPrevista ? `, então a primeira apresentação fica para ${tempo.curtaComAno(p.entregaPrevista)}` : ''}.` : '';
    return `${oi} Recebi o seu briefing, obrigado por ter escrito com calma — tem coisa boa ali.${prazo}\n\nJá comecei. Qualquer dúvida que aparecer no meio do caminho eu te chamo, e quando a primeira versão estiver de pé eu te mando para você olhar.`;
  }
  if (tipo === 'saldo') {
    // Depois que o material foi aprovado: é a hora em que o cliente está satisfeito, e é por
    // isso que a cobrança do restante vai aqui, e não antes da entrega.
    const falta = p.saldo || 0;
    const pix = marca.pix ? `\n\nPix: ${marca.pix.chave} (${marca.pix.nome})` : '';
    return `${oi} Que bom que você aprovou! Fechamos com ${propostas.real(falta)} restantes${pix}\n\nAssim que o pagamento cair, eu subo todos os arquivos finais para a sua pasta e te mando o link.`;
  }
  if (tipo === 'entrega') {
    const link = p.pastaUrl ? `\n\n${p.pastaUrl}` : '';
    return `${oi} Recebi o pagamento e os arquivos finais estão prontos.${link}\n\nQualquer coisa que precisar depois, é só me chamar por aqui.`;
  }
  if (tipo === 'mensalidade') {
    // Cobrança de cliente mensal é conversa de rotina, não cobrança de inadimplente: o tom é
    // o de quem avisa, e o que está entregue no mês entra junto porque é o que justifica.
    const m = p.mensalidade || {};
    const pix = marca.pix ? `\n\nPix: ${marca.pix.chave} (${marca.pix.nome})` : '';
    const feito = m.entregasPorCiclo && m.entregues ? `\n\nNeste mês já saíram ${m.entregues} de ${m.entregasPorCiclo} peças.` : '';
    return `${oi} Passando para avisar da mensalidade de ${m.mesTexto || 'este mês'}${m.servico ? ` — ${m.servico}` : ''}: ${propostas.real(m.valor || 0)}.${feito}${pix}\n\nQualquer coisa, é só me chamar por aqui.`;
  }
  if (tipo === 'depoimento') {
    // Uma semana depois da entrega: o trabalho ainda está fresco e o cliente ainda está
    // entusiasmado. Depois disso, a resposta cai — e depoimento e indicação são o que traz
    // cliente novo sem procurar gente nova.
    return `${oi} Uma semana desde a entrega — como está sendo usar a identidade nova?\n\nSe você gostou do resultado, me ajuda muito com duas coisas: um depoimento curto (pode ser em áudio mesmo, do jeito que você falaria) e, se conhecer alguém que precisa de marca, me indicar. É assim que o meu trabalho anda.`;
  }
  if (tipo === 'oportunidade') {
    // Um mês e meio depois: o cliente já usou o material e já sabe o que faltou. É quando a
    // conversa sobre o próximo pedaço nasce do uso, e não de vontade de vender.
    return `${oi} Faz um tempo que entreguei ${para === 'você' ? 'o seu projeto' : `o projeto d${para.startsWith('a ') ? '' : 'e '}${para}`} e fiquei curioso: está funcionando bem no dia a dia?\n\nSe estiver faltando alguma peça — papelaria, artes para as redes, um ajuste para alguma aplicação nova —, me fala que eu vejo como encaixar.`;
  }
  if (tipo === 'reativar') {
    return `${oi} Faz um tempo que a gente não conversa. Como andam as coisas por aí?\n\nEstou com agenda para este mês e lembrei de você — se tiver algo na cabeça para a marca, me conta que eu te digo se dá para fazer agora.`;
  }
  if (tipo === 'vence') {
    const quando = dias === 0 ? 'fica no ar só até hoje' : 'fica no ar só até amanhã';
    return `${oi} Passando para lembrar que a proposta que te enviei ${quando}. Ficou alguma dúvida sobre as opções? Se quiser, te explico por aqui.${link}`;
  }
  if (tipo === 'abriu') {
    return `${oi} Vi que você deu uma olhada na proposta. Ficou alguma dúvida sobre as opções ou os valores? Posso te ajudar a escolher a que faz mais sentido para ${para}.${link}`;
  }
  if (tipo === 'nunca-abriu') {
    return `${oi} Te enviei a proposta há alguns dias — conseguiu abrir? Segue o link de novo, é só tocar e escolher a opção:${link}`;
  }
  if (tipo === 'venceu') {
    return `${oi} A proposta que te enviei saiu do ar. Se ainda fizer sentido para ${para}, consigo renovar as mesmas condições — quer que eu te mande de novo?`;
  }
  throw new Error(`tipo de follow-up desconhecido: "${tipo}"`);
}

function tipoAgora(p, hoje = tempo.hoje()) {
  const estado = propostas.estadoDe(p, hoje);
  const ac = p.acompanhamento || {};
  if (estado !== 'aberta' && estado !== 'vencida') return null;
  if ((ac.aceites || []).length) return 'aceite';
  if (!p.publicacao) return null;
  if (estado === 'vencida') return 'venceu';
  if (p.publicacao.retiradaEm) return null;
  if (tempo.diasEntre(hoje, p.validaAte) <= 1) return 'vence';
  if (ac.visitas && ac.visitas.total > 0) return 'abriu';
  if (ac.sincronizadoEm && p.publicacao.publicadaEm && tempo.diasEntre(p.publicacao.publicadaEm.slice(0, 10), hoje) >= DIAS_SEM_RESPOSTA) return 'nunca-abriu';
  return null;
}

/**
 * O número no formato do wa.me (55 + DDD + número), ou `null` se não dá para confiar nele.
 */
function numeroWhatsApp(contato) {
  const texto = String(contato || '');
  if (/@/.test(texto)) return null;
  let d = texto.replace(/\D/g, '');
  while (d.length > 13 && d.startsWith('5555')) d = d.slice(2);
  if ((d.length === 12 || d.length === 13) && d.startsWith('55')) return d;
  // Com "+" na frente o DDI já foi escrito: 11 dígitos aí é "+55" com número faltando, não um
  // número de DDD 55 sem DDI.
  if (!texto.trim().startsWith('+') && (d.length === 10 || d.length === 11)) return `55${d}`;
  return null;
}

function linkWhatsApp(contato, texto) {
  const numero = numeroWhatsApp(contato);
  if (!numero) return null;
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
}

function contatoDe(base, p) {
  const c = (base.clientes || []).find((x) => x.id === p.clienteId);
  return (c && c.contato) || p.cliente.contato || '';
}

/** Tudo que a tela e a CLI precisam para um follow-up: tipo, texto, número e link. */
function paraProposta(base, p, { marca, hoje = tempo.hoje(), tipo = tipoAgora(p, hoje) } = {}) {
  if (!tipo) return null;
  const texto = mensagem(p, tipo, { marca, hoje });
  const contato = contatoDe(base, p);
  return { tipo, texto, numero: numeroWhatsApp(contato), whatsapp: linkWhatsApp(contato, texto) };
}

module.exports = { DIAS_SEM_RESPOSTA, numeroWhatsApp, primeiroNome, mensagem, tipoAgora, linkWhatsApp, contatoDe, paraProposta };
