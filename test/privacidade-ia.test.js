'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { privacidade } = require('../src/core/pagina-publica');

test('a política de privacidade conta que dados do cliente podem ir para a IA', () => {
  const html = privacidade({ nome: 'Estúdio Exemplo', whatsapp: '' });
  assert.match(html, /Uso de inteligência artificial/);
  assert.match(html, /Claude, um assistente da Anthropic/);
  assert.match(html, /recebe o texto que eu colar nele/);
  assert.match(html, /transcrições das nossas reuniões/);
});
