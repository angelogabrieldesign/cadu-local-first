'use strict';

const tempo = require('./tempo');
const { paraCliente } = require('./bloco-risco');
const clientes = require('./clientes');
const propostas = require('./propostas');
const projetos = require('./projetos');
const briefing = require('./briefing');
const reunioes = require('./reunioes');
const contratos = require('./contratos');
const designers = require('./designers');
const aprovacao = require('./aprovacao');
const memoria = require('./memoria');
const funil = require('./funil');

const ASSUNTOS = {
  'briefing-falta': {
    rotulo: 'O que ainda falta neste briefing',
    precisa: 'cliente',
    momento: 'briefing',
    pergunta:
      'Analise o briefing acima e me diga, em lista curta: o que ficou faltando ou respondido de forma vaga, e qual pergunta eu deveria fazer para destravar cada ponto. Se estiver completo o bastante para começar, diga isso.',
  },
  'briefing-estrutura': {
    rotulo: 'A estrutura da identidade, a partir do briefing',
    precisa: 'cliente',
    momento: 'briefing',
    pergunta:
      'Com base no briefing acima, sugira a direção da identidade visual: conceito em uma frase, caminho de logo (o que explorar e o que evitar), paleta com justificativa e dupla de fontes. Aponte o que na resposta da cliente sustenta cada escolha.',
  },
  entregaveis: {
    rotulo: 'A lista de entregáveis deste projeto',
    precisa: 'projeto',
    momento: 'producao',
    pergunta:
      'Com base no que foi vendido e no briefing, liste os entregáveis deste projeto — o que eu preciso produzir, na ordem de produção. Marque o que já está no projeto e o que está faltando.',
  },
  oportunidades: {
    rotulo: 'Oportunidades com este cliente',
    precisa: 'cliente',
    momento: 'pos-venda',
    pergunta:
      'Olhando o histórico deste cliente, identifique oportunidades de novos serviços: o que ele já comprou, o que costuma faltar depois disso, e como eu abriria essa conversa sem parecer que estou empurrando venda.',
  },
  'pauta-mes': {
    rotulo: 'Ideias de pauta para o mês',
    precisa: 'projeto',
    momento: 'producao',
    pergunta:
      'O calendário acima tem as datas e os formatos, mas não os assuntos. Sugira um assunto para cada peça, na ordem das datas, coerente com a marca e com o que o cliente vende. Assuntos curtos, do jeito que entram numa pauta — não escreva a legenda ainda.',
  },
  legendas: {
    rotulo: 'Escrever as legendas destas peças',
    precisa: 'projeto',
    momento: 'producao',
    pergunta:
      'Escreva a legenda de cada peça acima, no tom da marca: primeira linha que segura o dedo, o miolo curto, e uma chamada no fim. Nada de "arrasta pro lado" nem hashtag genérica — use o que a marca vende de verdade.',
  },
  carga: {
    rotulo: 'Como está a minha carga',
    precisa: 'operacao',
    momento: 'producao',
    pergunta:
      'Olhe a minha operação acima e responda: onde está o gargalo agora, o que está atrasado e por quê, e o que eu deveria fazer primeiro hoje. Seja específico — cite as demandas e os clientes.',
  },
  apresentacao: {
    rotulo: 'Transformar o briefing em apresentação',
    precisa: 'cliente',
    momento: 'producao',
    pergunta:
      'Escreva a carta de abertura da apresentação de identidade visual desta marca (um parágrafo, no meu tom: direto, sem jargão de agência), e o texto do slide de conceito. Use o que a cliente contou no briefing.',
  },
};

const texto = (t) => String(t ?? '').trim();

/** Um bloco de texto, só quando tem conteúdo — evita títulos órfãos no contexto. */
function bloco(titulo, conteudo) {
  const c = texto(Array.isArray(conteudo) ? conteudo.filter(Boolean).join('\n') : conteudo);
  return c ? `\n## ${titulo}\n${c}` : '';
}

/** O cliente: quem é, o que comprou, o que respondeu, o que foi conversado. */
function doCliente(base, clienteId, { comReunioes = true } = {}) {
  const c = clientes.buscar(base, clienteId);
  const minhas = propostas.garantir(base).filter((p) => p.clienteId === clienteId);
  const b = briefing.garantir(base).find((x) => x.clienteId === clienteId && x.respondidoEm)
    || briefing.garantir(base).find((x) => x.clienteId === clienteId);

  const partes = [`# ${c.nome}${c.empresa ? ` · ${c.empresa}` : ''}`];
  partes.push(
    bloco('Quem é', [
      c.cidade ? `Cidade: ${c.cidade}` : '',
      c.instagram ? `Instagram: ${c.instagram}` : '',
      (c.marcas || []).length > 1 ? `Marcas dele: ${c.marcas.map((m) => m.nome).join(', ')}` : '',
      `Etapa: ${clientes.ROTULOS[c.etapa]}`,
      c.notas && c.notas.length ? `Notas: ${c.notas.map((n) => n.texto).join(' · ')}` : '',
    ]),
  );

  partes.push(
    bloco(
      'O que já foi vendido',
      minhas.map((p) => {
        const r = propostas.recebido(p);
        return `${p.numero} (${propostas.ESTADOS[propostas.estadoDe(p)]}): ${p.escolha ? p.escolha.opcao : p.opcoes.map((o) => o.nome).join(' ou ')}${p.escolha && p.escolha.unico ? ` — ${propostas.real(p.escolha.unico)}` : ''}${r.quitado ? ' · pago' : r.restante ? ` · falta ${propostas.real(r.restante)}` : ''}`;
      }),
    ),
  );

  const mensais = contratos.listar(base, { clienteId });
  partes.push(bloco('Contrato mensal', mensais.map((ct) => `${ct.servico}: ${propostas.real(ct.valor)}/mês desde ${tempo.curtaComAno(ct.inicio)} (${contratos.STATUS[ct.status]})`)));

  if (b && b.respostas) {
    const respostas = b.perguntas
      .map((p) => {
        const v = b.respostas[p.id];
        if (v === undefined || v === null || (Array.isArray(v) && !v.length) || !texto(String(v))) return '';
        const valor = Array.isArray(v) ? v.join(', ') : typeof v === 'object' ? Object.entries(v).map(([k, n]) => `${k} ${n}/5`).join(' · ') : String(v);
        return `**${p.titulo}**\n${valor}`;
      })
      .filter(Boolean);
    partes.push(bloco(`Briefing — ${b.servicoNome}${b.respondidoEm ? '' : ' (ainda não enviado/respondido por completo)'}`, respostas));
    const faltando = briefing.faltando(b);
    if (faltando.length) partes.push(bloco('Perguntas do briefing sem resposta', faltando.map((p) => `- ${p.titulo}`)));
  }

  if (comReunioes) {
    const conversas = reunioes.listar(base, { clienteId });
    partes.push(
      bloco(
        'Reuniões',
        conversas.map((r) => `### ${r.titulo} — ${tempo.curtaComAno(r.quando)}\n${r.anotacao ? `${r.anotacao}\n` : ''}${r.transcricao ? `${r.transcricao.slice(0, 4000)}${r.transcricao.length > 4000 ? '\n[…cortado]' : ''}` : ''}`),
      ),
    );
  }
  return partes.filter(Boolean).join('\n');
}

/** O projeto: o que foi vendido, em que pé está cada peça, o que o cliente já respondeu. */
function doProjeto(base, projetoId) {
  const [p] = projetos.listar(base, {}).filter((x) => x.id === projetoId);
  if (!p) throw new Error(`projeto "${projetoId}" não encontrado`);
  const real = projetos.buscar(base, projetoId);
  const partes = [`# ${p.nome}`, `Cliente: ${p.cliente} · ${projetos.ROTEIROS[p.tipo].rotulo}${p.prazo ? ` · prazo ${tempo.curtaComAno(p.prazo)}` : ''}`];

  partes.push(
    bloco(
      'As demandas',
      p.demandas.map((d) => {
        const marcas = [
          projetos.ROTULOS[d.etapa],
          designers.nomeDoResponsavel(d),
          (d.formatos || []).map((f) => projetos.FORMATOS[f]).join(' + '),
          d.prazo ? `prazo ${tempo.curtaComAno(d.prazo)}` : '',
          (d.versoes || []).length ? `V${d.versoes.length}` : '',
        ].filter(Boolean);
        const desc = paraCliente(d.descricao, { risco: d.risco, ...aprovacao.protecaoDoRisco(base, real, d) }).descricao;
        return `- **${d.titulo}** (${marcas.join(' · ')})${desc ? `\n  ${desc.split('\n').slice(0, 3).join(' ')}` : ''}${(d.comentarios || []).length ? `\n  Comentários: ${d.comentarios.map((c) => `${c.quem}: ${c.texto}`).join(' | ')}` : ''}`;
      }),
    ),
  );

  const envios = aprovacao.listar(base, { projetoId });
  partes.push(bloco('O que já foi ao cliente', envios.map((e) => `${e.pecas.length} peças em ${tempo.curtaComAno(String(e.criadoEm).slice(0, 10))}: ✓${e.aprovadas} aprovadas · ⚠${e.pedindoAlteracao} com alteração · ◔${e.aguardando} esperando`)));

  if (p.propostaNumero) {
    const proposta = propostas.garantir(base).find((x) => x.numero === p.propostaNumero);
    if (proposta) partes.push(bloco('O que foi vendido', `${proposta.numero}: ${proposta.escolha ? proposta.escolha.opcao : proposta.opcoes.map((o) => o.nome).join(' ou ')}${proposta.observacao ? `\nObservação da proposta: ${proposta.observacao}` : ''}`));
  }
  for (const b of briefing.briefingsDoProjeto(base, projetos.buscar(base, projetoId)).filter((x) => x.respondidoEm)) {
    partes.push(bloco(`Briefing de ${b.servicoNome} (resumo)`, b.perguntas.slice(0, 8).map((q) => (b.respostas[q.id] ? `**${q.titulo}**: ${Array.isArray(b.respostas[q.id]) ? b.respostas[q.id].join(', ') : b.respostas[q.id]}` : '')).filter(Boolean)));
  }
  return partes.filter(Boolean).join('\n');
}

/** A operação inteira — para a pergunta de carga. */
function daOperacao(base, { hoje = tempo.hoje() } = {}) {
  const op = projetos.operacao(base, { hoje });
  const atrasadas = projetos.demandas(base, { atrasadas: true, hoje });
  const equipe = designers.listar(base, { ativos: true, hoje });
  const pendencias = funil.pendencias(base, { hoje });

  return [
    `# Minha operação em ${tempo.curtaComAno(hoje)}`,
    bloco('Números', [
      `Projetos ativos: ${op.projetosAtivos}`,
      `Demandas abertas: ${op.demandasAbertas} (${op.comigo} comigo, ${op.comDesigners} com designers)`,
      `Para entregar hoje: ${op.paraHoje} · Atrasadas: ${op.atrasadas}`,
      `Em revisão interna: ${op.emRevisao} · Esperando o cliente: ${op.aguardandoCliente}`,
    ]),
    bloco('O que está atrasado', atrasadas.map((d) => `- ${d.titulo} (${d.projeto} · ${d.cliente}) — venceu ${tempo.curtaComAno(d.prazo)}, há ${d.diasDeAtraso} dias, com ${d.quemFaz}`)),
    bloco('A equipe', equipe.map((d) => `- ${d.nome}: ${d.carga.emAberto} em aberto${d.capacidade ? ` de ${d.capacidade}` : ''}, ${d.carga.atrasadas} atrasadas`)),
    bloco('Pendências comerciais', pendencias.map((x) => `- ${[x.numero, x.cliente].filter(Boolean).join(' · ')}: ${x.texto}`)),
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Monta a pergunta pronta para colar no Claude.
 */
function montar(base, assunto, { clienteId = null, projetoId = null, hoje = tempo.hoje(), pergunta = null } = {}) {
  const def = ASSUNTOS[assunto];
  if (!def) throw new Error(`não conheço o assunto "${assunto}" (use ${Object.keys(ASSUNTOS).join(', ')})`);

  let contexto = '';
  if (def.precisa === 'cliente') {
    if (!clienteId) throw new Error('esta pergunta é sobre um cliente — diga qual');
    contexto = doCliente(base, clienteId);
  } else if (def.precisa === 'projeto') {
    if (!projetoId) throw new Error('esta pergunta é sobre um projeto — diga qual');
    contexto = doProjeto(base, projetoId);
  } else {
    contexto = daOperacao(base, { hoje });
  }

  const comoTrabalho = memoria.emTexto(base, def.momento);
  const texto_ = [contexto, comoTrabalho, `\n---\n\n${texto(pergunta) || def.pergunta}`].filter(Boolean).join('\n');
  return { assunto, rotulo: def.rotulo, texto: texto_, caracteres: texto_.length };
}

/** As perguntas que fazem sentido para o que está na tela. */
function disponiveis({ temCliente = false, temProjeto = false } = {}) {
  return Object.entries(ASSUNTOS)
    .filter(([, def]) => (def.precisa === 'cliente' ? temCliente : def.precisa === 'projeto' ? temProjeto : true))
    .map(([id, def]) => ({ id, rotulo: def.rotulo, precisa: def.precisa }));
}

module.exports = { ASSUNTOS, montar, disponiveis, doCliente, doProjeto, daOperacao };
