'use strict';

/**
 * A cara do app muda; o que ele faz, não. Esta é a lista de canais que a janela chamava antes de a
 * cara nova entrar (26/12/2026). Uma tela refeita que esqueça uma função deixa de chamar o canal dela,
 * e é aqui que aparece. Tirar ou pôr um canal de propósito pede uma linha em `SAIRAM` ou `ENTRARAM`,
 * com o motivo.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const APP = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'render', 'app.js'), 'utf8');

const ANTES = [
  'abrirArquivo', 'abrirLink', 'angeloiaEspaco', 'angeloiaEstado', 'angeloiaPublicar', 'apresentacaoApagar',
  'apresentacaoArte', 'apresentacaoConceito', 'apresentacaoFontes', 'apresentacaoNova', 'apresentacaoPaleta',
  'apresentacaoPdf', 'apresentacaoSlide', 'apresentacaoVer', 'apresentacoes', 'aprovacaoApagar', 'aprovacaoArte',
  'aprovacaoArteMover', 'aprovacaoArteRemover', 'aprovacaoDrive', 'aprovacaoMensagemDrive', 'aprovacaoNova',
  'aprovacaoPublicar', 'aprovacaoSincronizar', 'aprovacaoVersao', 'assistente', 'atualizacaoSozinha',
  'briefingApagar', 'briefingDesligar', 'briefingLigar', 'briefingMandar', 'briefingPublicar', 'briefingRoteiro',
  'briefingSincronizar', 'briefings', 'calendario', 'calendarioArtes', 'calendarioBuscarArtes',
  'calendarioCriarPosts', 'calendarioDispensar', 'calendarioHora', 'calendarioJuntar', 'calendarioLegenda',
  'calendarioMover', 'calendarioPost', 'calendarioPostado', 'calendarioPrompt', 'calendarioVer', 'clienteApagar',
  'clienteArquivar', 'clienteContato', 'clienteEditar', 'clienteMarcaArquivar', 'clienteMarcaNova',
  'clienteMover', 'clienteNota', 'clienteNovo', 'clientes', 'cobrarSaldo', 'configuracoes', 'confirmar',
  'contrato', 'contratoApagar', 'contratoDaProposta', 'contratoEntrega', 'contratoEstado', 'contratoNovo',
  'contratoPago', 'contratoRenovar', 'contratos', 'copiar', 'designerInativar', 'designerNovo',
  'documentoApagar', 'documentoGerar', 'documentos', 'driveArquivos', 'drivePastas', 'driveSubir', 'endereco',
  'entreAgora', 'entreCopiarChave', 'entreEstado', 'entreLigar', 'googleConectar', 'googleEstado', 'inicio',
  'modeloSalvar', 'opcoesDeProposta', 'pagamento', 'pautaImportar', 'pautaLer', 'pautaUmaPeca', 'perguntaMontar',
  'perguntasPara', 'pixEnviar', 'pixPrevia', 'pixSugestao', 'portfolio', 'portfolioApagar', 'portfolioAtivo',
  'portfolioBehance', 'portfolioDesvincular', 'portfolioImportar', 'portfolioLerLink', 'portfolioMover',
  'portfolioNovo', 'portfolioSite', 'portfolioSitePrint', 'portfolioVincular', 'previa', 'projetoApagar',
  'projetoAprovarInterno', 'projetoArquivo', 'projetoAtribuir', 'projetoAvisos', 'projetoBriefingNovo',
  'projetoComentar', 'projetoDaProposta', 'projetoDemanda', 'projetoDevolver', 'projetoEditar',
  'projetoEditarDemanda', 'projetoFinalizar', 'projetoInstagramCriar', 'projetoLimpar', 'projetoMandarDesigner',
  'projetoMover', 'projetoNovo', 'projetoPasta', 'projetoReferenciaAbrir', 'projetoReferenciaEditar',
  'projetoReferenciaImagem', 'projetoReferenciaLink', 'projetoReferenciaPrint', 'projetoReferenciaRemover',
  'projetos', 'propostaApagar', 'propostaNova', 'propostas', 'publicar', 'publicarSite', 'recusar', 'renovar',
  'retirar', 'reuniaoApagar', 'reuniaoContexto', 'reuniaoNova', 'reunioes', 'servicoEditar', 'servicoNovo',
  'servicoRemover', 'servicos', 'sincronizar', 'toqueAdiar', 'toqueFeito', 'toqueNovo', 'vendaRegistrar',
];

/** canal → por que a janela não o chama mais. */
const SAIRAM = {
  angeloiaEspaco: 'o gerador de artes agora se chama Biel: virou bielEspaco',
  angeloiaEstado: 'o gerador de artes agora se chama Biel: virou bielEstado',
  angeloiaPublicar: 'o gerador de artes agora se chama Biel: virou bielPublicar',
};
/** canal → por que a janela passou a chamá-lo. */
const ENTRARAM = {
  bielEspaco: 'o angeloiaEspaco com o nome novo',
  bielEstado: 'o angeloiaEstado com o nome novo',
  bielPublicar: 'o angeloiaPublicar com o nome novo',
  projetoDinheiro: 'a gaveta "Dinheiro do projeto": o canal existia e nenhuma tela o mostrava',
};

function chamados(fonte) {
  const semComentario = fonte.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  return [...new Set([...semComentario.matchAll(/chamar\(\s*'(\w+)'/g), ...semComentario.matchAll(/botaoApagar\([^\n]*?'(\w+Apagar)'/g)].map((m) => m[1]))].sort();
}

test('a janela chama os mesmos canais de antes da cara nova: nenhuma função ficou sem botão', () => {
  assert.equal(ANTES.length, 158);
  const agora = chamados(APP);
  assert.deepEqual(ANTES.filter((c) => !agora.includes(c) && !SAIRAM[c]), [], 'função que perdeu o caminho na tela');
  assert.deepEqual(agora.filter((c) => !ANTES.includes(c) && !ENTRARAM[c]), [], 'canal novo sem justificativa');
  assert.deepEqual(Object.keys(SAIRAM).filter((c) => agora.includes(c) || !ANTES.includes(c)), [], 'justificativa vencida');
  assert.deepEqual(Object.keys(ENTRARAM).filter((c) => !agora.includes(c) || ANTES.includes(c)), [], 'justificativa vencida');
});

test('a guarda pega um canal que some e não se engana com comentário', () => {
  const semPix = APP.replace(/chamar\('pixEnviar'/g, "nada('pixEnviar'");
  assert.notEqual(semPix, APP);
  assert.ok(!chamados(semPix).includes('pixEnviar'));
  assert.ok(!chamados(`/* chamar('pixEnviar') */\n  // chamar('pixEnviar')`).length);
});
