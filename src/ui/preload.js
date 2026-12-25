'use strict';

const { contextBridge, ipcRenderer } = require('electron');

/**
 * A ponte entre a janela e o núcleo.
 *
 * `contextIsolation` ligado: a página não tem Node, arquivo nem núcleo — só o que está
 * listado aqui. A base tem nome, contato e valor de cliente; ela não pode ficar a um
 * `require` de distância de qualquer código que caia na janela. A lista é explícita de
 * propósito: um `invoke` genérico seria mais curto e abriria a porta inteira.
 */
const canais = [
  'endereco', 'inicio',
  'toqueFeito', 'toqueAdiar', 'toqueNovo', 'toqueCancelar',
  'projetos', 'projetoNovo', 'projetoDaProposta', 'projetoEditar', 'projetoDemanda', 'projetoMover', 'projetoEditarDemanda', 'projetoApagarDemanda', 'projetoComentar', 'projetoArquivo', 'calendarioVer', 'calendarioPrompt', 'pautaLer', 'pautaUmaPeca', 'pautaImportar', 'projetoLimpar', 'formatos', 'projetoAtribuir', 'projetoAprovarInterno', 'projetoDevolver',
  'projetoReferenciaLink', 'projetoReferenciaImagem', 'projetoReferenciaEditar', 'projetoReferenciaRemover', 'projetoReferenciaPrint', 'projetoReferenciaAbrir', 'projetoMandarDesigner',
  'designerNovo', 'designerEditar', 'designerInativar',
  'aprovacaoVersao', 'aprovacaoArte', 'aprovacaoArteMover', 'aprovacaoArteRemover', 'aprovacaoNova', 'aprovacaoPublicar', 'aprovacaoSincronizar', 'aprovacaoDrive', 'aprovacaoMensagemDrive', 'angeloiaEspaco', 'angeloiaEstado', 'angeloiaPublicar', 'calendario', 'calendarioMover', 'calendarioHora', 'calendarioLegenda', 'calendarioPostado', 'calendarioPost', 'calendarioArtes', 'calendarioBuscarArtes', 'calendarioJuntar', 'calendarioDispensar', 'calendarioCriarPosts',
  'vendaRegistrar', 'documentos', 'documentoGerar', 'driveArquivos', 'assistente', 'meu', 'configuracoes',
  'propostaApagar', 'projetoApagar', 'contratoApagar', 'portfolioApagar', 'briefingApagar', 'aprovacaoApagar', 'apresentacaoApagar', 'reuniaoApagar', 'documentoApagar',
  'perguntasPara', 'perguntaMontar',
  'apresentacoes', 'apresentacaoNova', 'apresentacaoPaleta', 'apresentacaoFontes', 'apresentacaoConceito',
  'apresentacaoArte', 'apresentacaoSlide', 'apresentacaoVer', 'apresentacaoPdf',
  'drivePastas', 'driveSubir', 'driveOnde', 'projetoPasta', 'projetoAvisos', 'projetoFinalizar', 'projetoDinheiro',
  'contratos', 'contratoNovo', 'contratoDaProposta', 'contratoPago', 'contratoEntrega', 'contratoRenovar', 'contratoEstado',
  'clienteMarcaNova', 'clienteMarcaEditar', 'clienteMarcaArquivar',
  'propostas', 'opcoesDeProposta', 'propostaNova', 'publicar', 'retirar', 'renovar', 'sincronizar', 'confirmar', 'recusar', 'contrato', 'previa', 'modeloSalvar',
  'pagamento', 'cobrarSaldo', 'pixSugestao', 'pixPrevia', 'pixEnviar', 'abrirLink', 'abrirArquivo', 'atualizacaoSozinha', 'copiar',
  'clientes', 'clienteMover', 'clienteArquivar', 'clienteApagar', 'reunioes', 'reuniaoNova', 'reuniaoContexto', 'clienteNovo', 'clienteEditar', 'clienteContato', 'clienteNota',
  'portfolio', 'portfolioBehance', 'portfolioLerLink', 'portfolioImportar', 'portfolioNovo', 'portfolioSite', 'portfolioSitePrint', 'portfolioVincular', 'portfolioDesvincular', 'portfolioAtivo', 'portfolioMover', 'publicarSite',
  'briefings', 'briefingRoteiro', 'briefingPublicar', 'briefingSincronizar',
  'projetoBriefingNovo', 'briefingMandar', 'briefingLigar', 'briefingDesligar',
  'projetoInstagramCriar',
  'servicos', 'servicoNovo', 'servicoEditar', 'servicoRemover',
  'entreEstado', 'entreAgora', 'entreLigar', 'entreCopiarChave', 'googleEstado', 'googleConectar',
  'logos', 'logoImportar', 'logoQuadros', 'logoExportar',
];

const api = {};
for (const c of canais) api[c] = (dados) => ipcRenderer.invoke(c, dados);

/**
 * É de mão única e com nomes fixos — a janela escuta, não manda. A sincronização automática
 * usa isto para dizer "chegou resposta do cliente" e para pedir que a tela se redesenhe.
 */
api.aoAvisar = (fn) => ipcRenderer.on('aviso', (_e, dados) => fn(dados));
api.aoPedirRecarga = (fn) => ipcRenderer.on('recarregar', () => fn());
api.aoAbrirProjeto = (fn) => ipcRenderer.on('abrirProjeto', (_e, dados) => fn(dados));

contextBridge.exposeInMainWorld('design', api);
