'use strict';

const tempo = require('./tempo');
const projetos = require('./projetos');
const perguntas = require('./perguntas');

/**
 * O plano desenha o caminho: **Cliente → Identidade → Brand Memory → Conteúdo**, com posts,
 * carrosséis, legendas, roteiros, anúncios e calendários, "tudo respeitando as informações já
 * cadastradas sobre a marca".
 *
 * Duas coisas diferentes, e misturar as duas é o erro que faria isto virar enfeite:
 */

/**
 * Como a marca costuma publicar.
 *
 * Os dias são os da semana (0 = domingo). O padrão é segunda, quarta e sexta — a cadência mais
 * comum de feed, e a que sobra quando ninguém decidiu nada.
 */
const CADENCIAS = {
  'tres-semana': { rotulo: '3x por semana (seg, qua, sex)', dias: [1, 3, 5] },
  'duas-semana': { rotulo: '2x por semana (ter, qui)', dias: [2, 4] },
  diario: { rotulo: 'Todo dia útil', dias: [1, 2, 3, 4, 5] },
  'dias-uteis-alternados': { rotulo: 'Dia sim, dia não (úteis)', dias: [1, 3, 5, 2, 4] },
  todos: { rotulo: 'Qualquer dia, incluindo fim de semana', dias: [0, 1, 2, 3, 4, 5, 6] },
};

const MOLDES = {
  carrossel: [
    'Capa — a frase que faz parar de rolar',
    'Card 2 — o problema, do jeito que o cliente sente',
    'Card 3 — por que acontece',
    'Card 4 — o que fazer (1)',
    'Card 5 — o que fazer (2)',
    'Card 6 — o que fazer (3)',
    'Card 7 — chamada: o que ele faz agora',
    'Legenda — contexto + chamada, com as hashtags no fim',
  ],
  estatico: ['A frase da arte', 'Apoio (uma linha)', 'Legenda — contexto + chamada', 'Hashtags'],
  'capa-reels': ['A frase da capa', 'O gancho dos 3 primeiros segundos', 'Roteiro da fala', 'Legenda + hashtags'],
  storys: ['Tela 1 — abre com pergunta ou bastidor', 'Tela 2 — desenvolve', 'Tela 3 — enquete ou caixinha', 'Tela 4 — chamada com link ou arraste'],
};

const diasDoMes = (mes) => {
  const [ano, m] = mes.split('-').map(Number);
  return new Date(Date.UTC(ano, m, 0)).getUTCDate();
};

/**
 * As datas em que as peças do mês vão ao ar.
 *
 * Primeiro pega os dias em que a marca publica; se sobram candidatos, **espalha** em vez de
 * usar os primeiros — doze peças nos doze primeiros dias deixa o mês com um começo cheio e um
 * fim vazio, que é exatamente o que o cliente percebe. Se faltam candidatos, completa com os
 * outros dias úteis, e só então com fim de semana.
 */
function datasDoMes(mes, quantas, { cadencia = 'tres-semana', pular = [] } = {}) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(mes))) throw new Error(`mês inválido: "${mes}". Use AAAA-MM, com o mês entre 01 e 12.`);
  const regra = CADENCIAS[cadencia];
  if (!regra) throw new Error(`cadência inválida: "${cadencia}" (use ${Object.keys(CADENCIAS).join(', ')})`);
  const total = Math.max(0, Number(quantas) || 0);
  if (!total) return [];

  const [ano, m] = mes.split('-').map(Number);
  const evitar = new Set(pular);
  const candidatos = { preferidos: [], uteis: [], resto: [] };
  for (let dia = 1; dia <= diasDoMes(mes); dia += 1) {
    const data = `${mes}-${String(dia).padStart(2, '0')}`;
    if (evitar.has(data)) continue;
    const semana = new Date(Date.UTC(ano, m - 1, dia)).getUTCDay();
    if (regra.dias.includes(semana)) candidatos.preferidos.push(data);
    else if (semana >= 1 && semana <= 5) candidatos.uteis.push(data);
    else candidatos.resto.push(data);
  }

  if (candidatos.preferidos.length >= total) {
    // Espalha: pega o k-ésimo de uma distribuição uniforme sobre os dias disponíveis.
    const passo = candidatos.preferidos.length / total;
    return Array.from({ length: total }, (_, i) => candidatos.preferidos[Math.floor(i * passo)]);
  }
  return [...candidatos.preferidos, ...candidatos.uteis, ...candidatos.resto].slice(0, total).sort();
}

/**
 * O rodízio de formatos.
 */
function rodizio(mistura) {
  const restante = Object.entries(mistura)
    .filter(([, n]) => Number(n) > 0)
    .map(([formato, n]) => ({ formato, faltam: Number(n), total: Number(n) }));
  if (!restante.length) return [];

  const total = restante.reduce((s, x) => s + x.faltam, 0);
  const saida = [];
  for (let i = 0; i < total; i += 1) {
    // O próximo é o que está mais "atrasado" em relação à sua proporção — é o que espalha o
    // que é raro (2 carrosséis em 12) em vez de deixar tudo para o fim.
    restante.sort((a, b) => b.faltam / b.total - a.faltam / a.total || b.faltam - a.faltam);
    const escolhido = restante[0];
    saida.push(escolhido.formato);
    escolhido.faltam -= 1;
    if (!escolhido.faltam) restante.splice(restante.indexOf(escolhido), 1);
  }
  return saida;
}

/**
 * O calendário do mês: data + formato para cada peça.
 */
function calendario(mes, { quantas = 12, mistura = null, cadencia = 'tres-semana', pular = [] } = {}) {
  const formatos = mistura ? rodizio(mistura) : [];
  const total = mistura ? formatos.length : quantas;
  const datas = datasDoMes(mes, total, { cadencia, pular });
  return datas.map((data, i) => ({
    data,
    formatos: formatos[i] ? [formatos[i]] : [],
    titulo: `${data.slice(8, 10)}/${data.slice(5, 7)}/${data.slice(0, 4)}`,
  }));
}

/**
 * A mistura que o contrato sugere.
 */
function misturaSugerida(quantas) {
  const total = Math.max(1, Number(quantas) || 12);
  // Os dois `Math.max(1, …)` somados passavam do total em meses pequenos: pedir 1 peça devolvia
  // 2. A sugestão nunca pode entregar mais do que se pediu.
  const carrossel = Math.min(Math.max(1, Math.round(total / 6)), Math.max(0, total - 1));
  const storys = Math.min(Math.max(1, Math.round(total / 6)), Math.max(0, total - carrossel - 1));
  return { estatico: Math.max(0, total - carrossel - storys), carrossel, storys };
}

/** O molde de um formato, pronto para virar a descrição da peça. */
function molde(formato) {
  const linhas = MOLDES[formato];
  if (!linhas) return '';
  return linhas.map((l) => `${l}:`).join('\n\n');
}

/**
 * Cria as peças do mês no projeto, a partir do calendário.
 *
 * Não repete o que já existe: se a peça do dia 3 já está lá, ela fica como está. Rodar de novo
 * depois de acrescentar duas peças à mão não pode duplicar o mês do cliente.
 *
 * A descrição nasce **vazia** (`comMolde` desligado por padrão). O esqueleto do formato é útil
 * para quem escreve à mão, mas doze descrições iguais no quadro — e dentro do prompt — são
 * ruído: o molde entra no texto que vai para o Claude, em `promptDoMes`, uma vez por formato.
 */
function criarMes(base, projetoId, { mes, quantas = 12, mistura = null, cadencia = 'tres-semana', comMolde = false, em = tempo.agora() } = {}) {
  const { projeto, pecas, jaExistem } = planoDoMes(base, projetoId, { mes, quantas, mistura, cadencia });

  const criadas = [];
  for (const p of pecas) {
    const d = projetos.adicionar(base, projetoId, {
      titulo: p.titulo,
      prazo: p.data,
      formatos: p.formatos,
      descricao: comMolde && p.formatos[0] ? molde(p.formatos[0]) : '',
      em,
    });
    criadas.push(d);
  }
  if (criadas.length) projeto.historico.push({ texto: `calendário de ${tempo.mesCurto(mes)}: ${criadas.length} peças`, em });
  return { criadas, jaExistiam: jaExistem.length };
}

/** O título que o calendário dá à peça é a data — enquanto for isso, ela está sem assunto. */
const SEM_ASSUNTO = /^\d{2}\/\d{2}\/\d{4}$/;
const semAssunto = (d) => SEM_ASSUNTO.test(String(d.titulo || '').trim());

/** As peças do projeto que caem nesse mês, na ordem em que vão ao ar. */
function pecasDoMes(projeto, mes) {
  return projeto.demandas
    .filter((d) => String(d.prazo || '').startsWith(mes))
    .sort((a, b) => a.prazo.localeCompare(b.prazo));
}

/**
 * O mês planejado, sem gravar nada.
 *
 * Considera o que já está no projeto: dia ocupado não recebe peça nova. É a mesma conta que
 * `criarMes` faz — por isso as duas passam por aqui, e a prévia na tela nunca mostra um mês
 * diferente do que seria criado.
 */
function planoDoMes(base, projetoId, { mes, quantas = 12, mistura = null, cadencia = 'tres-semana' } = {}) {
  const projeto = projetos.buscar(base, projetoId);
  const jaExistem = pecasDoMes(projeto, mes);
  const pecas = calendario(mes, { quantas, mistura, cadencia, pular: jaExistem.map((d) => d.prazo) });
  return { projeto, pecas, jaExistem };
}

const RESPOSTA = [
  'Responda no formato abaixo — uma peça por bloco, uma linha em branco entre os blocos. É',
  'assim que eu colo a sua resposta de volta no meu app, então não mude a forma:',
  '',
  '02/10 - Estático - o assunto em poucas palavras',
  'A frase da arte: ...',
  'Apoio: ...',
  'Legenda: ...',
  '',
  '05/10 - Carrossel - o assunto em poucas palavras',
  'Capa: ...',
  'Card 2: ...',
  '(os cards seguintes, na estrutura acima)',
  'Legenda: ...',
  '',
  'Não invente datas nem troque os formatos: eles já estão definidos acima.',
].join('\n');

function promptDoMes(base, projetoId, { mes, pecas = null } = {}) {
  const projeto = projetos.buscar(base, projetoId);
  const existentes = pecasDoMes(projeto, mes);
  const planejadas = (pecas || []).map((p) => ({ prazo: p.data, titulo: p.titulo, formatos: p.formatos }));
  const todas = [...existentes, ...planejadas].sort((a, b) => String(a.prazo).localeCompare(String(b.prazo)));
  if (!todas.length) throw new Error(`nenhuma peça em ${tempo.mesCurto(mes)} — monte o calendário primeiro`);

  const linhas = todas.map((d) => {
    const forma = (d.formatos || []).map((f) => projetos.FORMATOS[f]).filter(Boolean).join(' + ') || 'formato a definir';
    return `- ${tempo.curta(d.prazo)} — ${forma}${semAssunto(d) ? '' : `: ${d.titulo}`}`;
  });

  const usados = [...new Set(todas.flatMap((d) => d.formatos || []))].filter((f) => MOLDES[f]);
  const esqueleto = usados.map((f) => `**${projetos.FORMATOS[f]}**\n${MOLDES[f].map((l) => `- ${l}`).join('\n')}`);

  const faltam = todas.filter(semAssunto);
  const pedido = faltam.length === todas.length
    ? 'As datas e os formatos acima estão definidos; os assuntos, não. Escreva cada peça: um assunto curto e o texto dela na estrutura do formato, coerente com a marca e com o que o cliente vende.'
    : `${faltam.length} das ${todas.length} peças ainda estão sem assunto — são as que aparecem só com a data e o formato. Escreva só essas, na estrutura do formato, sem repetir o tema das que já estão definidas.`;

  const calendario_ = [
    `## O calendário de ${tempo.mesCurto(mes)}`,
    '',
    ...linhas,
    esqueleto.length ? `\n### Como eu monto cada formato\n\n${esqueleto.join('\n\n')}` : '',
  ].filter(Boolean).join('\n');

  return perguntas.montar(base, 'pauta-mes', { projetoId, pergunta: `${calendario_}\n\n${pedido}\n\n${RESPOSTA}` });
}

module.exports = { CADENCIAS, MOLDES, datasDoMes, rodizio, calendario, misturaSugerida, molde, criarMes, pecasDoMes, planoDoMes, promptDoMes };
