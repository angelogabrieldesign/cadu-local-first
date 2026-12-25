'use strict';

/**
 * As narrativas da proposta — o texto que não muda de cliente para cliente.
 *
 * O portfólio não mora aqui: é dado da base (ver `portfolio.js`). O "Quem sou eu?" vem da marca.
 *
 * `**trecho**` vira negrito; a página escapa o texto antes.
 */

const MODELOS = {
  geral: {
    servico: null,
  },
  'identidade-visual': {
    servico: {
      titulo: 'Identidade Visual',
      texto: [
        'Uma boa identidade é uma expressão visual e verbal de uma marca.',
        'Você pode vê-la, tocá-la e senti-la. Através de um processo único e objetivo, vamos entender a essência da sua empresa e transformá-la em algo profissional e memorável.',
        'O Design desempenha um papel fundamental na criação e construção de marcas. Ele diferencia e incorpora os elementos intangíveis — emoção, contexto e essência — criando um laço profundo com o consumidor.',
      ],
      porque: {
        titulo: 'Por que ter uma identidade visual?',
        texto: [
          'Nos dias atuais toda empresa é considerada como pessoa, e isso a torna única. Além disso, sua marca irá trazer confiança para o público-alvo, além de facilitar a identificação da sua empresa em todos os sentidos, como cartões de visita, sacolas, embalagens, redes sociais, envelopes etc.',
          'Abaixo listo alguns motivos pelos quais você deve investir em um designer gráfico focado em identidade visual.',
        ],
        motivos: [
          { titulo: '1 Agrega Valor', texto: 'Empresas que desenvolvem um design único tendem a conseguir se diferenciar dos concorrentes, aumentando o valor percebido pelos seus clientes.' },
          { titulo: '2 Visibilidade', texto: 'Marcas com design malfeito são claramente ignoradas pelos clientes, fazendo com que o investimento em marketing seja maior.' },
          { titulo: '3 Conversão', texto: 'Um bom design traz resultado e praticidade na hora da compra, fazendo com que a conversão se torne mais gratificante.' },
        ],
      },
      etapas: {
        titulo: 'O projeto de criação de uma identidade visual é dividido em 6 grandes etapas:',
        lista: ['Briefing e pesquisa', 'Análises e estratégias', 'Rascunhos e testes', 'Construção', 'Apresentação', 'Entrega final'],
      },
    },
  },
};

function modelo(nome) {
  return MODELOS[nome] || MODELOS.geral;
}

module.exports = { MODELOS, modelo };
