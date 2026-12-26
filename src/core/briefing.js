'use strict';

const tempo = require('./tempo');
const clientes = require('./clientes');

/**
 * As perguntas são POR SERVIÇO, porque briefing genérico devolve resposta genérica: o que
 * decide uma identidade visual (o que diferencia, onde a marca vai aparecer, o que não pode)
 * não é o que decide um site.
 */

/** Tipos de pergunta que a página sabe desenhar. */
const TIPOS = ['curta', 'longa', 'escolha', 'varias', 'escala', 'links'];

/**
 * As perguntas de identidade visual.
 */
const IDENTIDADE_VISUAL = [
  // ── quem responde ────────────────────────────────────────────────────────
  { id: 'responde', secao: 'Quem responde', titulo: 'Quem está respondendo, e qual é a sua função na empresa?', tipo: 'curta', obrigatoria: true, dica: 'Se a empresa é sua, é só o nome.' },
  { id: 'email', secao: 'Quem responde', titulo: 'E-mail para eu enviar os arquivos', tipo: 'curta', obrigatoria: true },

  // ── a marca ──────────────────────────────────────────────────────────────
  { id: 'marca', secao: 'A marca', titulo: 'Nome da marca, exatamente como deve aparecer na logo', tipo: 'curta', obrigatoria: true, dica: 'Com acento, maiúsculas e tudo como você quer ver escrito.' },
  { id: 'significado', secao: 'A marca', titulo: 'Por que esse nome? O que ele significa para você?', tipo: 'longa', obrigatoria: true, dica: 'Essa história costuma virar conceito. Conte com detalhe.' },
  { id: 'oque', secao: 'A marca', titulo: 'O que a marca faz, em uma frase?', tipo: 'longa', obrigatoria: true, dica: 'Imagine explicando para alguém que nunca ouviu falar.' },
  { id: 'produtos', secao: 'A marca', titulo: 'O que você vende? Fale de todos, destacando os principais', tipo: 'longa', obrigatoria: true },
  { id: 'slogan', secao: 'A marca', titulo: 'Tem slogan ou frase que já usa?', tipo: 'curta', obrigatoria: false },
  { id: 'valores', secao: 'A marca', titulo: 'Missão, visão e valores — se já existirem', tipo: 'longa', obrigatoria: false, dica: 'Se nunca escreveu, pode pular. Não é obrigatório para começar.' },
  { id: 'tempo', secao: 'A marca', titulo: 'Há quanto tempo a empresa existe?', tipo: 'escolha', obrigatoria: false, opcoes: ['Ainda vai abrir', 'Menos de 1 ano', '1 a 2 anos', '3 a 5 anos', 'Mais de 5 anos'] },
  { id: 'porte', secao: 'A marca', titulo: 'Como você classifica a empresa hoje?', tipo: 'escolha', obrigatoria: false, opcoes: ['MEI', 'Autônomo', 'Micro empresa', 'Pequena empresa', 'Média empresa', 'Grande empresa', 'Startup', 'Loja virtual'] },
  { id: 'canais', secao: 'A marca', titulo: 'Site e redes sociais da marca', tipo: 'links', obrigatoria: false, dica: 'Cole o @ e o site. É de lá que eu vejo o que já existe hoje.' },

  // ── o público ────────────────────────────────────────────────────────────
  { id: 'quem', secao: 'O público', titulo: 'Quem compra de você? Descreva como se fosse uma pessoa', tipo: 'longa', obrigatoria: true, dica: 'Idade, onde mora, o que faz, o que procura quando te chama.' },
  { id: 'poder', secao: 'O público', titulo: 'Quanto essas pessoas costumam gastar com o que você vende?', tipo: 'curta', obrigatoria: false, dica: 'Uma faixa aproximada já ajuda.' },
  { id: 'fala_com', secao: 'O público', titulo: 'A marca fala mais com quem?', tipo: 'escolha', obrigatoria: false, opcoes: ['Todo mundo', 'Mais mulheres', 'Mais homens', 'Um público bem específico'] },

  // ── personalidade ────────────────────────────────────────────────────────
  {
    id: 'personalidade',
    secao: 'Se a marca fosse uma pessoa',
    titulo: 'Como ela seria? Marque quantas quiser',
    tipo: 'varias',
    obrigatoria: true,
    opcoes: [
      'Acolhedora', 'Alegre', 'Artística', 'Confiável', 'Criativa', 'Delicada', 'Discreta',
      'Divertida', 'Elegante', 'Energética', 'Exclusiva', 'Forte', 'Inovadora', 'Jovem',
      'Leve', 'Luxuosa', 'Moderna', 'Natural', 'Ousada', 'Profissional', 'Rústica', 'Séria',
      'Simples', 'Sofisticada', 'Técnica', 'Tradicional', 'Tranquila', 'Urbana',
    ],
    dica: 'Não pense demais: marque o que soar como você.',
  },
  { id: 'palavras', secao: 'Se a marca fosse uma pessoa', titulo: 'Dessas, quais 3 são as mais fortes?', tipo: 'curta', obrigatoria: true },
  {
    id: 'tom',
    secao: 'Se a marca fosse uma pessoa',
    titulo: 'Onde ela fica nestas réguas?',
    tipo: 'escala',
    obrigatoria: false,
    escalas: [
      { id: 'classico', esquerda: 'Clássica', direita: 'Moderna' },
      { id: 'seria', esquerda: 'Séria', direita: 'Descontraída' },
      { id: 'simples', esquerda: 'Simples', direita: 'Sofisticada' },
      { id: 'delicada', esquerda: 'Delicada', direita: 'Forte' },
    ],
  },
  { id: 'diferente', secao: 'Se a marca fosse uma pessoa', titulo: 'O que te diferencia de quem faz parecido?', tipo: 'longa', obrigatoria: true, dica: 'O motivo de escolherem você, e não o concorrente da esquina.' },

  // ── o projeto ────────────────────────────────────────────────────────────
  { id: 'concorrentes', secao: 'O projeto', titulo: 'Cite até 6 concorrentes, com link ou @', tipo: 'links', obrigatoria: true, dica: 'Podem ser daqui ou de fora. Um por linha.' },
  { id: 'admira', secao: 'O projeto', titulo: 'Marcas que você admira, de qualquer ramo', tipo: 'links', obrigatoria: false, dica: 'Diga em uma linha o que te agrada em cada uma.' },
  { id: 'ideia', secao: 'O projeto', titulo: 'Você já tem alguma ideia para a logo?', tipo: 'longa', obrigatoria: false, dica: 'Pode ser um símbolo, uma letra, uma cena. Se não tiver, tudo bem — é o meu trabalho.' },
  { id: 'cores_sim', secao: 'O projeto', titulo: 'Tem cores que você quer ver na marca?', tipo: 'curta', obrigatoria: false },
  { id: 'cores_nao', secao: 'O projeto', titulo: 'E cores que NÃO podem entrar?', tipo: 'curta', obrigatoria: false },
  { id: 'nao_quer', secao: 'O projeto', titulo: 'Tem algum elemento que você NÃO quer na marca?', tipo: 'longa', obrigatoria: true, dica: 'Vale ser direto. Saber o que evitar poupa rodadas.' },
  {
    id: 'aplicacoes',
    secao: 'O projeto',
    titulo: 'Onde essa marca vai aparecer?',
    tipo: 'varias',
    obrigatoria: true,
    opcoes: [
      'Cartão de visita', 'Cartão digital', 'Uniforme', 'Crachá', 'Papelaria (envelope, pasta, timbrado)',
      'Assinatura de e-mail', 'Site ou landing page', 'Redes sociais (capa, destaques, ícones)',
      'Posts de redes sociais', 'Calendário', 'Receituário', 'Fachada ou placa', 'Embalagem ou rótulo', 'Veículo',
    ],
    dica: 'Marque tudo que você já sabe que vai precisar.',
  },
  { id: 'logo_antiga', secao: 'O projeto', titulo: 'Já tem uma logo? Por que quer mudar?', tipo: 'longa', obrigatoria: false, dica: 'Se puder, mande o arquivo dela no link abaixo.' },
  { id: 'material', secao: 'O projeto', titulo: 'Link da pasta com o que você já tem', tipo: 'links', obrigatoria: false, dica: 'Logo atual, fotos, manual antigo. Drive, Dropbox ou WeTransfer.' },
  { id: 'prazo_tipo', secao: 'O projeto', titulo: 'Tem pressa?', tipo: 'escolha', obrigatoria: false, opcoes: ['Sem pressa', 'Até um mês', 'Até dois meses', 'É urgente'] },
  { id: 'data', secao: 'O projeto', titulo: 'Alguma data importante chegando?', tipo: 'curta', obrigatoria: false, dica: 'Inauguração, feira, lançamento.' },
  { id: 'final', secao: 'O projeto', titulo: 'Fique à vontade para falar mais sobre a empresa', tipo: 'longa', obrigatoria: false },
];

/**
 * Não se pergunta senha de rede social em formulário: a pergunta é **quem publica**. Acesso,
 * quando for o caso, se combina fora daqui.
 */
const SOCIAL_MEDIA = [
  { id: 'responde', secao: 'Quem responde', titulo: 'Quem está respondendo, e qual é a sua função na empresa?', tipo: 'curta', obrigatoria: true },
  { id: 'email', secao: 'Quem responde', titulo: 'E-mail para contato', tipo: 'curta', obrigatoria: true },
  { id: 'aprova', secao: 'Quem responde', titulo: 'Quem aprova as artes, e em quanto tempo costuma responder?', tipo: 'curta', obrigatoria: true, dica: 'Uma pessoa só decide mais rápido que um grupo.' },

  { id: 'perfis', secao: 'As redes', titulo: 'Quais redes vamos cuidar, e qual é o @ de cada uma?', tipo: 'longa', obrigatoria: true },
  { id: 'publica', secao: 'As redes', titulo: 'Quem publica: você ou eu?', tipo: 'escolha', obrigatoria: true, opcoes: ['Eu publico (você me manda as artes)', 'Você publica pela minha conta', 'Ainda vamos decidir'], dica: 'Senha não se manda por formulário — se eu for publicar, a gente combina o acesso depois, por um caminho seguro.' },
  { id: 'historico', secao: 'As redes', titulo: 'O que já funcionou e o que não funcionou nas suas redes?', tipo: 'longa', obrigatoria: false },

  { id: 'objetivo', secao: 'O que se quer', titulo: 'O que você espera do conteúdo?', tipo: 'escolha', obrigatoria: true, opcoes: ['Vender mais', 'Ser lembrado na cidade', 'Virar referência no assunto', 'Explicar o que a empresa faz', 'Atrair currículo ou parceria'] },
  { id: 'vende', secao: 'O que se quer', titulo: 'O que a empresa vende, em detalhe — e o que você mais quer vender agora?', tipo: 'longa', obrigatoria: true },
  { id: 'publico', secao: 'O que se quer', titulo: 'Com quem a marca fala?', tipo: 'longa', obrigatoria: true, dica: 'Quem compra, de onde é, o que essa pessoa procura.' },
  { id: 'diferencial', secao: 'O que se quer', titulo: 'Por que comprar de você, e não do concorrente ao lado?', tipo: 'longa', obrigatoria: true },

  { id: 'tom', secao: 'Como falar', titulo: 'Como a marca conversa?', tipo: 'escolha', obrigatoria: true, opcoes: ['Próxima e informal', 'Simpática, mas correta', 'Séria e técnica', 'Divertida e debochada'] },
  { id: 'proibido', secao: 'Como falar', titulo: 'O que NÃO pode aparecer?', tipo: 'longa', obrigatoria: false, dica: 'Assunto, palavra, promessa que você não pode cumprir, concorrente, política, preço.' },
  { id: 'referencias', secao: 'Como falar', titulo: 'Perfis que você gosta (e por quê)', tipo: 'links', obrigatoria: false },

  { id: 'fotos', secao: 'O material', titulo: 'De onde vêm as fotos?', tipo: 'escolha', obrigatoria: true, opcoes: ['Você me manda as suas', 'A gente marca uma produção', 'Banco de imagens', 'Ainda não sei'] },
  { id: 'material', secao: 'O material', titulo: 'Link da pasta com logo, fotos e vídeos', tipo: 'links', obrigatoria: false },
  { id: 'datas', secao: 'O material', titulo: 'Datas e campanhas dos próximos meses', tipo: 'longa', obrigatoria: false, dica: 'Aniversário da loja, feriado que move o seu negócio, lançamento, promoção.' },
  { id: 'final', secao: 'O material', titulo: 'Mais alguma coisa que eu precise saber?', tipo: 'longa', obrigatoria: false },
];

/**
 * Uma página de captação se escreve com cinco coisas: o que se oferece, para quem, qual ação a
 * pessoa deve tomar, o que sustenta a promessa e o que ela vai objetar. O resto é layout.
 *
 * O **domínio** é pergunta de briefing, e não detalhe de entrega: sem domínio no nome do
 * cliente a página não vai ao ar, e descobrir isso no dia da publicação atrasa o projeto
 * inteiro.
 */
const LANDING_PAGE = [
  { id: 'responde', secao: 'Quem responde', titulo: 'Quem está respondendo, e qual é a sua função na empresa?', tipo: 'curta', obrigatoria: true },
  { id: 'email', secao: 'Quem responde', titulo: 'E-mail para contato', tipo: 'curta', obrigatoria: true },

  { id: 'objetivo', secao: 'A página', titulo: 'O que a pessoa deve fazer nessa página?', tipo: 'escolha', obrigatoria: true, opcoes: ['Falar com você (WhatsApp ou formulário)', 'Comprar ou contratar', 'Se inscrever num evento', 'Baixar um material'] },
  { id: 'oferta', secao: 'A página', titulo: 'O que está sendo oferecido, exatamente?', tipo: 'longa', obrigatoria: true, dica: 'O que a pessoa recebe, o que está incluído, o que não está.' },
  { id: 'publico', secao: 'A página', titulo: 'Para quem é essa página?', tipo: 'longa', obrigatoria: true },
  { id: 'problema', secao: 'A página', titulo: 'Que problema essa oferta resolve, do jeito que o cliente descreveria?', tipo: 'longa', obrigatoria: true },
  { id: 'diferencial', secao: 'A página', titulo: 'Por que com você, e não com outro?', tipo: 'longa', obrigatoria: true },
  { id: 'prova', secao: 'A página', titulo: 'O que prova que funciona?', tipo: 'longa', obrigatoria: false, dica: 'Números, tempo de mercado, clientes conhecidos, depoimento, antes e depois.' },
  { id: 'objecoes', secao: 'A página', titulo: 'O que as pessoas costumam perguntar antes de fechar?', tipo: 'longa', obrigatoria: false },
  { id: 'preco', secao: 'A página', titulo: 'O preço entra na página?', tipo: 'escolha', obrigatoria: true, opcoes: ['Sim, com valor e condição', 'Sim, mas só "a partir de"', 'Não, a pessoa pede orçamento'] },

  { id: 'contato', secao: 'O contato', titulo: 'Qual WhatsApp recebe os contatos?', tipo: 'curta', obrigatoria: true },
  { id: 'resposta', secao: 'O contato', titulo: 'Quem responde, e em quanto tempo?', tipo: 'curta', obrigatoria: true, dica: 'Isso vira a frase de agradecimento depois que a pessoa envia.' },
  { id: 'campos', secao: 'O contato', titulo: 'O que você precisa saber de quem preencher?', tipo: 'varias', obrigatoria: true, opcoes: ['Nome', 'WhatsApp', 'E-mail', 'Empresa', 'Mensagem'], dica: 'Quanto menos campos, mais gente termina.' },

  { id: 'dominio', secao: 'Onde vai ficar', titulo: 'Já tem domínio? Qual?', tipo: 'curta', obrigatoria: true, dica: 'Ex.: suaempresa.com.br. Se ainda não tem, escreva "não tenho" — a gente resolve isso antes de publicar.' },
  { id: 'hospedagem', secao: 'Onde vai ficar', titulo: 'Onde o domínio está registrado, e quem tem o acesso?', tipo: 'curta', obrigatoria: false, dica: 'Registro.br, GoDaddy, Hostinger. Senha não — só quem tem.' },

  { id: 'referencias', secao: 'O material', titulo: 'Páginas que você gosta (e o que gosta nelas)', tipo: 'links', obrigatoria: false },
  { id: 'material', secao: 'O material', titulo: 'Link da pasta com logo, fotos e textos que você já tem', tipo: 'links', obrigatoria: false },
  { id: 'prazo', secao: 'O material', titulo: 'Tem data de lançamento?', tipo: 'curta', obrigatoria: false },
];

/**
 * Um site é uma landing com mais páginas, e o briefing acompanha: o que a landing pergunta
 * sobre a oferta, aqui se pergunta sobre a empresa — e mais duas coisas que só existem em site:
 * **quais páginas** e **onde ela é encontrada** (endereço, horário, mapa).
 */
const SITE = [
  { id: 'responde', secao: 'Quem responde', titulo: 'Quem está respondendo, e qual é a sua função na empresa?', tipo: 'curta', obrigatoria: true },
  { id: 'email', secao: 'Quem responde', titulo: 'E-mail para contato', tipo: 'curta', obrigatoria: true },

  { id: 'faz', secao: 'A empresa', titulo: 'O que a empresa faz, em detalhe?', tipo: 'longa', obrigatoria: true },
  { id: 'publico', secao: 'A empresa', titulo: 'Quem procura vocês?', tipo: 'longa', obrigatoria: true },
  { id: 'diferencial', secao: 'A empresa', titulo: 'Por que com vocês, e não com outro?', tipo: 'longa', obrigatoria: true },
  { id: 'historia', secao: 'A empresa', titulo: 'Como a empresa começou, e onde está hoje?', tipo: 'longa', obrigatoria: false, dica: 'Vira a página "Sobre" — conte como você contaria para um cliente novo.' },
  { id: 'servicos', secao: 'A empresa', titulo: 'Liste os serviços ou produtos que devem aparecer no site', tipo: 'longa', obrigatoria: true, dica: 'Um por linha, com uma frase do que a pessoa recebe.' },
  { id: 'prova', secao: 'A empresa', titulo: 'O que prova que funciona?', tipo: 'longa', obrigatoria: false, dica: 'Tempo de mercado, clientes, números, depoimentos.' },

  { id: 'objetivo', secao: 'O site', titulo: 'O que a pessoa deve fazer no site?', tipo: 'escolha', obrigatoria: true, opcoes: ['Falar com vocês (WhatsApp ou formulário)', 'Conhecer os serviços e pedir orçamento', 'Comprar ou agendar', 'Só encontrar informação e endereço'] },
  { id: 'paginas', secao: 'O site', titulo: 'Quais páginas o site precisa ter?', tipo: 'varias', obrigatoria: true, opcoes: ['Início', 'Sobre', 'Serviços', 'Contato'], dica: 'Começar com as que você tem conteúdo para encher. Página vazia envelhece rápido.' },
  { id: 'contato', secao: 'O site', titulo: 'Qual WhatsApp recebe os contatos?', tipo: 'curta', obrigatoria: true },
  { id: 'resposta', secao: 'O site', titulo: 'Quem responde, e em quanto tempo?', tipo: 'curta', obrigatoria: true },
  { id: 'endereco', secao: 'O site', titulo: 'Endereço e horário de atendimento', tipo: 'longa', obrigatoria: false, dica: 'Se atende só on-line, escreva isso.' },

  { id: 'dominio', secao: 'Onde vai ficar', titulo: 'Já tem domínio? Qual?', tipo: 'curta', obrigatoria: true, dica: 'Ex.: suaempresa.com.br. Se ainda não tem, escreva "não tenho" — a gente resolve antes de publicar.' },
  { id: 'hospedagem', secao: 'Onde vai ficar', titulo: 'Onde o domínio está registrado, e quem tem o acesso?', tipo: 'curta', obrigatoria: false, dica: 'Registro.br, GoDaddy, Hostinger. Senha não — só quem tem.' },
  { id: 'antigo', secao: 'Onde vai ficar', titulo: 'Já existe um site? O que você quer manter e o que quer mudar?', tipo: 'longa', obrigatoria: false },

  { id: 'referencias', secao: 'O material', titulo: 'Sites que você gosta (e o que gosta neles)', tipo: 'links', obrigatoria: false },
  { id: 'material', secao: 'O material', titulo: 'Link da pasta com logo, fotos e textos que você já tem', tipo: 'links', obrigatoria: false },
  { id: 'prazo', secao: 'O material', titulo: 'Tem data para o site estar no ar?', tipo: 'curta', obrigatoria: false },
];

/** Perguntas comuns, para serviço que ainda não tem roteiro próprio. */
const GERAL = [
  { id: 'objetivo', titulo: 'O que você precisa resolver com este projeto?', tipo: 'longa', obrigatoria: true },
  { id: 'quem', titulo: 'Para quem é?', tipo: 'longa', obrigatoria: true },
  { id: 'referencias', titulo: 'Referências que você gosta', tipo: 'links', obrigatoria: false },
  { id: 'material', titulo: 'Link do material que você já tem', tipo: 'links', obrigatoria: false },
  { id: 'prazo', titulo: 'Tem alguma data importante chegando?', tipo: 'curta', obrigatoria: false },
];

const ROTEIROS = {
  'identidade-visual': { nome: 'Identidade visual', perguntas: IDENTIDADE_VISUAL },
  'social-media': { nome: 'Social media', perguntas: SOCIAL_MEDIA },
  'landing-page': { nome: 'Landing page', perguntas: LANDING_PAGE },
  site: { nome: 'Site', perguntas: SITE },
  geral: { nome: 'Projeto', perguntas: GERAL },
};

/** O roteiro de um serviço. Serviço sem roteiro próprio cai no geral, nunca em erro. */
function roteiro(modelo) {
  return ROTEIROS[modelo] || ROTEIROS.geral;
}

function garantir(base) {
  if (!Array.isArray(base.briefings)) base.briefings = [];
  return base.briefings;
}

function buscar(base, id) {
  const b = garantir(base).find((x) => x.id === id);
  if (!b) throw new Error(`briefing "${id}" não encontrado — veja com: briefing lista`);
  return b;
}

function proximoId(base) {
  const nums = garantir(base).map((b) => Number(String(b.id).replace(/^b/, ''))).filter(Number.isFinite);
  return `b${nums.length ? Math.max(...nums) + 1 : 1}`;
}

/**
 * Cria o briefing de uma proposta aprovada.
 */
/** O roteiro do serviço que o cliente escolheu na proposta. */
function modeloDaVenda(p) {
  const opcoes = Array.isArray(p.opcoes) ? p.opcoes : [];
  const escolhida = p.escolha ? opcoes.find((o) => o.nome === p.escolha.opcao) : opcoes[0];
  return (escolhida && escolhida.modelos && escolhida.modelos[0]) || 'geral';
}

/**
 * O briefing "da venda", se já existe — sem criar nada.
 */
function briefingDaVenda(base, p) {
  const modelo = modeloDaVenda(p);
  const daVenda = briefingsDaBase(base).filter((b) => b.propostaNumero === p.numero);
  return daVenda.find((b) => b.servico === modelo) || daVenda.find((b) => b.origem !== 'projeto') || null;
}

function daProposta(base, p, { em = tempo.hoje() } = {}) {
  if (p.status !== 'aprovada') throw new Error(`a proposta ${p.numero} não está aprovada — confirme o fechamento antes de mandar o briefing`);
  const existente = briefingDaVenda(base, p);
  if (existente) return existente;

  const opcoes = Array.isArray(p.opcoes) ? p.opcoes : [];
  const escolhida = p.escolha ? opcoes.find((o) => o.nome === p.escolha.opcao) : opcoes[0];
  const modelo = modeloDaVenda(p);
  const r = roteiro(modelo);

  const b = {
    id: proximoId(base),
    clienteId: p.clienteId || null,
    propostaNumero: p.numero,
    cliente: { nome: p.cliente.nome, empresa: p.cliente.empresa },
    servico: modelo,
    servicoNome: (escolhida && escolhida.nome) || r.nome,
    // As perguntas ficam COPIADAS no briefing: mudar o roteiro amanhã não pode alterar o que
    // foi perguntado a quem já respondeu — mesma regra da proposta com os preços.
    perguntas: JSON.parse(JSON.stringify(r.perguntas)),
    respostas: null,
    criadoEm: tempo.exigirData(em),
    publicacao: null,
    respondidoEm: null,
  };
  const projeto = projetoUnicoDaProposta(base, p.numero);
  if (projeto) b.projetoId = projeto.id;
  garantir(base).push(b);
  return b;
}

const temVinculo = (b) => b.projetoId !== undefined;

const projetosDaBase = (base) => (Array.isArray(base.projetos) ? base.projetos : []);
// leitura sem efeito: `garantir` criaria a lista numa base que ainda não tem briefing nenhum
const briefingsDaBase = (base) => (Array.isArray(base.briefings) ? base.briefings : []);

/** O projeto da proposta, se for UM só. Dois (um concluído e um novo, por ex.) é ambíguo: nenhum. */
function projetoUnicoDaProposta(base, numero) {
  if (!numero) return null;
  const deles = projetosDaBase(base).filter((x) => x.propostaNumero === numero);
  return deles.length === 1 ? deles[0] : null;
}

function briefingsDoProjeto(base, projeto) {
  if (!projeto) return [];
  return briefingsDaBase(base).filter((b) =>
    b.projetoId === projeto.id || (!temVinculo(b) && Boolean(projeto.propostaNumero) && b.propostaNumero === projeto.propostaNumero));
}

/** O caminho de volta: os projetos de um briefing (mais de um só no caso ambíguo, sem o campo). */
function projetosDoBriefing(base, b) {
  return projetosDaBase(base).filter((p) => briefingsDoProjeto(base, p).includes(b));
}

function projetoDoAviso(base, respondidos) {
  for (const r of respondidos || []) {
    const b = briefingsDaBase(base).find((x) => x.id === (r && r.id));
    const [p] = b ? projetosDoBriefing(base, b) : [];
    if (p) return { id: p.id, nome: p.nome };
  }
  return null;
}

/** Tipo do projeto → roteiro do briefing sugerido. O que não tem roteiro próprio cai no geral. */
const ROTEIRO_DO_TIPO = { identidade: 'identidade-visual', social: 'social-media', site: 'site', material: 'geral', thumbnail: 'geral', outro: 'geral' };
const roteiroSugerido = (tipo) => ROTEIRO_DO_TIPO[tipo] || 'geral';

function doProjeto(base, projeto, { roteiro: modelo = null, em = tempo.hoje() } = {}) {
  if (!projeto) throw new Error('projeto não encontrado');
  const id = modelo || roteiroSugerido(projeto.tipo);
  if (!ROTEIROS[id]) throw new Error(`roteiro inválido: "${id}" (use ${Object.keys(ROTEIROS).join(', ')})`);
  const r = ROTEIROS[id];
  const c = (Array.isArray(base.clientes) ? base.clientes : []).find((x) => x.id === projeto.clienteId) || null;
  const m = c && projeto.marcaId ? (c.marcas || []).find((x) => x.id === projeto.marcaId) : null;
  const b = {
    id: proximoId(base),
    clienteId: projeto.clienteId || null,
    marcaId: projeto.marcaId || null,
    propostaNumero: projeto.propostaNumero || null,
    projetoId: projeto.id,
    origem: 'projeto',
    cliente: { nome: c ? c.nome : projeto.nome, empresa: (m && m.nome) || (c && c.empresa) || '' },
    servico: id,
    servicoNome: r.nome,
    perguntas: JSON.parse(JSON.stringify(r.perguntas)),
    respostas: null,
    criadoEm: tempo.exigirData(em),
    publicacao: null,
    respondidoEm: null,
  };
  garantir(base).push(b);
  return b;
}

function ligar(base, id, projeto) {
  const b = buscar(base, id);
  if (!projeto) throw new Error('projeto não encontrado');
  if (b.clienteId && projeto.clienteId && b.clienteId !== projeto.clienteId) {
    throw new Error(`o briefing ${b.id} é de ${b.cliente.nome}, e o projeto "${projeto.nome}" é de outro cliente`);
  }
  vincular(b, projeto.id);
  return b;
}

function vincular(b, projetoId) {
  b.projetoId = projetoId;
  delete b.projetoApagado;
  return b;
}

function soltarDoProjetoApagado(base, projetoId) {
  const soltos = [];
  for (const b of briefingsDaBase(base)) {
    if (b.projetoId !== projetoId) continue;
    delete b.projetoId;
    b.projetoApagado = projetoId;
    soltos.push(b);
  }
  return soltos;
}

/** Desliga: `null`, e não apagar o campo — senão a ponte pela proposta o ligaria de volta. */
function desligar(base, id) {
  const b = buscar(base, id);
  b.projetoId = null;
  delete b.projetoApagado;
  return b;
}

/**
 * Os briefings antigos que dá para ligar sem dúvida: sem o campo, e com a proposta batendo com
 * exatamente UM projeto. Ambíguo ou nenhum fica como está — a ponte pela proposta segue valendo
 * e a ficha oferece ligar à mão.
 */
function vinculosPendentes(base) {
  const saida = [];
  for (const b of briefingsDaBase(base)) {
    if (temVinculo(b) || !b.propostaNumero) continue;
    const projeto = projetoUnicoDaProposta(base, b.propostaNumero);
    if (projeto) saida.push({ b, projeto });
  }
  return saida;
}

function ligarPelaProposta(base) {
  const ligados = [];
  for (const { b, projeto } of vinculosPendentes(base)) {
    vincular(b, projeto.id);
    ligados.push({ briefingId: b.id, projetoId: projeto.id });
  }
  return ligados;
}

/** Os tipos da régua do briefing (`agenda.js`). Sem `require`: o agenda não precisa do briefing. */
const TOQUES_DO_BRIEFING = ['briefing-d1', 'briefing-d3', 'briefing-d7', 'briefing-recebido'];

/** A chave da régua de um briefing: a proposta (para o contato e o prazo) e o próprio briefing. */
const reguaDe = (b) => ({ propostaNumero: b.propostaNumero || null, referencia: `briefing:${b.id}` });

function toquesParaMigrar(base) {
  const toques = Array.isArray(base.toques) ? base.toques : [];
  const props = Array.isArray(base.propostas) ? base.propostas : [];
  const saida = [];
  for (const t of toques) {
    if (t.estado !== 'pendente' || !TOQUES_DO_BRIEFING.includes(t.tipo) || !t.propostaNumero || t.referencia) continue;
    const p = props.find((x) => x.numero === t.propostaNumero);
    const b = p ? briefingDaVenda(base, p) : null;
    if (b) saida.push({ t, b });
  }
  return saida;
}

/**
 * A régua antiga passa para o briefing atual da venda, sem duplicar: se o briefing já tem o mesmo
 * lembrete pendente, o antigo é cancelado (com a nota), e não copiado.
 */
function migrarRegua(base) {
  const toques = Array.isArray(base.toques) ? base.toques : [];
  const feitos = [];
  for (const { t, b } of toquesParaMigrar(base)) {
    const ref = reguaDe(b).referencia;
    const jaTem = toques.some((o) => o !== t && o.estado === 'pendente' && o.tipo === t.tipo && o.referencia === ref);
    if (jaTem) {
      t.estado = 'cancelado';
      t.nota = `virou o lembrete do briefing ${b.id}`;
    } else t.referencia = ref;
    feitos.push({ toque: t.id, briefingId: b.id, cancelado: jaTem });
  }
  return feitos;
}

function payload(b, { marca }) {
  return {
    id: b.id,
    cliente: b.cliente.nome,
    empresa: b.cliente.empresa || '',
    servico: b.servicoNome,
    perguntas: b.perguntas,
    marca: { nome: marca.nome, instagram: marca.instagram, whatsapp: marca.whatsapp },
  };
}

/**
 * Guarda as respostas que vieram do site.
 */
function registrarRespostas(base, id, respostas, { em = tempo.agora() } = {}) {
  const b = buscar(base, id);
  const validas = {};
  for (const p of b.perguntas) {
    const v = respostas[p.id];
    if (v === undefined || v === null) continue;
    if (p.tipo === 'varias') validas[p.id] = [].concat(v).map(String).filter((x) => p.opcoes.includes(x));
    else if (p.tipo === 'escala') {
      const escalas = {};
      for (const e of p.escalas || []) {
        const n = Number((v || {})[e.id]);
        if (Number.isFinite(n) && n >= 1 && n <= 5) escalas[e.id] = n;
      }
      if (Object.keys(escalas).length) validas[p.id] = escalas;
    } else validas[p.id] = String(v).slice(0, 4000);
  }
  b.respostas = validas;
  b.respondidoEm = em;
  if (b.clienteId) {
    try {
      clientes.anotar(base, b.clienteId, `Briefing de ${b.servicoNome} respondido.`, em);
    } catch {
      // cliente apagado não impede guardar a resposta
    }
  }
  return b;
}

/** O que ainda falta responder — só as obrigatórias. */
function faltando(b) {
  const r = b.respostas || {};
  return b.perguntas
    .filter((p) => p.obrigatoria)
    .filter((p) => {
      const v = r[p.id];
      if (v === undefined || v === null) return true;
      if (Array.isArray(v)) return v.length === 0;
      return !String(v).trim();
    })
    .map((p) => p.titulo);
}

/** Resposta vazia conta como "não respondeu": '' , [], {} ou só espaço. */
function vazia(v) {
  if (v === undefined || v === null) return true;
  if (Array.isArray(v)) return v.length === 0;
  if (typeof v === 'object') return Object.keys(v).length === 0;
  return !String(v).trim();
}

function respostasParaTela(b) {
  const r = (b && b.respostas) || {};
  const secoes = [];
  const naoRespondeu = [];
  for (const p of (b && b.perguntas) || []) {
    const v = r[p.id];
    if (vazia(v)) {
      naoRespondeu.push(p.titulo);
      continue;
    }
    const titulo = p.secao || 'Respostas';
    let secao = secoes.find((x) => x.titulo === titulo);
    if (!secao) secoes.push((secao = { titulo, itens: [] }));
    let valor;
    if (p.tipo === 'varias') valor = [].concat(v).map(String);
    else if (p.tipo === 'escolha') valor = [String(v)];
    else if (p.tipo === 'escala') {
      valor = (p.escalas || [])
        .filter((e) => Number.isFinite(Number(v[e.id])))
        .map((e) => ({ id: e.id, esquerda: e.esquerda, direita: e.direita, valor: Number(v[e.id]) }));
    } else valor = typeof v === 'object' ? JSON.stringify(v) : String(v);
    secao.itens.push({ id: p.id, titulo: p.titulo, tipo: p.tipo === 'varias' ? 'escolha' : p.tipo, valor });
  }
  return { secoes, naoRespondeu, texto: textoDasRespostas(b, secoes, naoRespondeu) };
}

function textoDasRespostas(b, secoes, naoRespondeu) {
  const quem = b.cliente ? [b.cliente.nome, b.cliente.empresa].filter(Boolean).join(' — ') : '';
  const linhas = [`Briefing de ${b.servicoNome || 'projeto'}${quem ? ` — ${quem}` : ''}`];
  for (const s of secoes) {
    linhas.push('', s.titulo.toUpperCase());
    for (const it of s.itens) {
      let resposta;
      if (it.tipo === 'escolha') resposta = it.valor.join(', ');
      else if (it.tipo === 'escala') resposta = it.valor.map((e) => `${e.esquerda} ↔ ${e.direita}: ${e.valor} de 5`).join('\n');
      else resposta = it.valor;
      linhas.push('', it.titulo, resposta);
    }
  }
  if (naoRespondeu.length) linhas.push('', `Não respondeu: ${naoRespondeu.join('; ')}`);
  return `${linhas.join('\n')}\n`;
}

const ESTADOS = { rascunho: 'Rascunho', enviado: 'Enviado, esperando resposta', respondido: 'Respondido', incompleto: 'Respondido em parte' };

function estadoDe(b) {
  // Resposta manda mais que publicação: briefing respondido é respondido, mesmo que o link
  // já tenha sido tirado do ar depois.
  if (b.respondidoEm) return faltando(b).length ? 'incompleto' : 'respondido';
  if (!b.publicacao || b.publicacao.retiradaEm) return 'rascunho';
  return 'enviado';
}

function listar(base) {
  return garantir(base).map((b) => ({ ...b, estado: estadoDe(b), faltando: faltando(b) })).reverse();
}

/**
 * Briefing no ar não se apaga: o cliente pode estar respondendo neste minuto. Tire do ar antes.
 */
function apagar(base, id) {
  const b = buscar(base, id);
  if (b.publicacao && !b.publicacao.retiradaEm) throw new Error(`o briefing de ${b.cliente?.nome || b.id} está no ar — retire do ar antes de apagar`);
  base.briefings = garantir(base).filter((x) => x !== b);
  return b;
}

module.exports = {
  TIPOS,
  apagar,
  ROTEIROS,
  ESTADOS,
  ROTEIRO_DO_TIPO,
  roteiro,
  roteiroSugerido,
  garantir,
  buscar,
  daProposta,
  doProjeto,
  briefingsDoProjeto,
  projetosDoBriefing,
  projetoDoAviso,
  projetoUnicoDaProposta,
  briefingDaVenda,
  vincular,
  modeloDaVenda,
  soltarDoProjetoApagado,
  TOQUES_DO_BRIEFING,
  reguaDe,
  toquesParaMigrar,
  migrarRegua,
  ligar,
  desligar,
  vinculosPendentes,
  ligarPelaProposta,
  respostasParaTela,
  payload,
  registrarRespostas,
  faltando,
  estadoDe,
  listar,
};
