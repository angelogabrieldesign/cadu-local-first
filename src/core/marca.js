'use strict';

/**
 * A marca de quem usa o app: um lugar só para nome, contato, Pix, contrato e textos.
 *
 * O repositório vem vazio. Os seus dados ficam em `marca.local.json`, na raiz do projeto, que o
 * git ignora (modelo em `marca.exemplo.json`). Assim uma atualização do código nunca mistura com
 * a sua identidade, e o seu documento e a sua chave Pix nunca entram num commit.
 *
 * É um arquivo do projeto, e não da pasta de dados, porque o Worker da Cloudflare monta as mesmas
 * páginas e recebe a marca junto do código no `wrangler deploy`.
 */
const VAZIA = {
  nome: '',
  /** Como você assina na conversa: "Aqui é a Ana". */
  primeiroNome: '',
  profissao: 'designer',
  cidade: '',
  instagram: '',
  instagramUrl: '',
  /** `{ rede, url }`: instagram, youtube, tiktok, behance, pinterest, linkedin, site. `{ rede: 'whatsapp' }` usa o número abaixo. */
  redes: [],
  /** Sem ele a proposta não mostra o botão de aceite, e o app se recusa a publicar. */
  whatsapp: '',
  /** Imagens dentro de `site/`: `img/foto-perfil.png`, `img/assinatura.svg`. Vazio, a página sai sem elas. */
  foto: '',
  assinatura: '',
  contrato: { nome: '', documento: '', endereco: '', foro: '' },
  /** `{ chave, tipo, nome, cidade }`. O padrão do Pix limita o nome a 25 letras e a cidade a 15. */
  pix: null,
  /** O endereço do seu Worker na Cloudflare, sem barra no fim. */
  urlBase: '',
  /** Os parágrafos da tela "Quem sou eu?" da proposta. Vazio, a tela não aparece. */
  quemSou: [],
  fechoQuemSou: '',
  pagamento: {
    meios: ['Transferência Pix', 'Boleto bancário', 'Transferência TED'],
    formato: 'O pagamento é feito 50% antes do início do projeto e 50% após a entrega do mesmo.',
    sinal: 'O projeto só terá início com algum **sinal de pagamento**.',
    prioridade: '',
    /** Uma frase para o contrato sobre desconto à vista ou acréscimo no cartão. */
    condicoesDoContrato: '',
    notaPreco: ['50% antes e 50% depois, via Pix ou boleto bancário'],
  },
  /** O que fala com outros programas: desligado até você ligar. */
  recursos: { geradorDeArtes: false },
  /** Espaços do Biel, o gerador de artes: `{ "slug-do-espaco": "Nome que aparece" }`. */
  espacos: {},
  /** Domínios de e-mail (empresa, cliente) em que o app nunca deve publicar por engano. */
  contasBloqueadas: [],
};

function ler() {
  // só no computador, e só para os testes: uma marca de mentira no lugar da sua
  const outra = typeof process !== 'undefined' && process.env && process.env.DESIGN_MARCA;
  if (outra) return JSON.parse(require('node:fs').readFileSync(outra, 'utf8'));
  try {
    return require('../../marca.local.json');
  } catch (erro) {
    // arquivo com vírgula sobrando não pode virar "marca vazia" em silêncio
    if (erro instanceof SyntaxError) throw new Error(`marca.local.json está com erro de escrita: ${erro.message}`);
    return {};
  }
}

const objeto = (v) => v && typeof v === 'object' && !Array.isArray(v);
const junta = (a, b) => ({ ...a, ...(objeto(b) ? b : {}) });
function montar(sua) {
  sua = objeto(sua) ? sua : {};
  const pagamento = junta(VAZIA.pagamento, sua.pagamento);
  return {
    ...VAZIA,
    ...sua,
    contrato: junta(VAZIA.contrato, sua.contrato),
    // Campos opcionais nulos não podem impedir a primeira abertura do app.
    redes: Array.isArray(sua.redes) ? sua.redes : VAZIA.redes,
    quemSou: Array.isArray(sua.quemSou) ? sua.quemSou : VAZIA.quemSou,
    pagamento: {
      ...pagamento,
      meios: Array.isArray(pagamento.meios) ? pagamento.meios : VAZIA.pagamento.meios,
      notaPreco: Array.isArray(pagamento.notaPreco) ? pagamento.notaPreco : VAZIA.pagamento.notaPreco,
    },
    recursos: junta(VAZIA.recursos, sua.recursos),
    espacos: objeto(sua.espacos) ? sua.espacos : VAZIA.espacos,
    contasBloqueadas: Array.isArray(sua.contasBloqueadas) ? sua.contasBloqueadas : VAZIA.contasBloqueadas,
    // sem chave não há Pix: a cobrança e a página somem com ele em vez de sair em branco
    pix: objeto(sua.pix) && String(sua.pix.chave || '').trim() ? sua.pix : null,
  };
}

const MARCA = montar(ler());

/** Quem assina os registros internos (responsável da tarefa, autor do comentário). */
const EU = MARCA.primeiroNome || 'Eu';

module.exports = { MARCA, EU, VAZIA, montar };
