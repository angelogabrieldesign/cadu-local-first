'use strict';

const APP = 'design-local-first';

const GRUPOS = [
  ['feat', 'Novidades'],
  ['fix', 'Correções'],
  ['perf', 'Mais rápido'],
];

const COMO_ATUALIZAR = [
  '## Como atualizar o PC',
  `1. Feche o ${APP}.`,
  '2. Baixe o zip abaixo e substitua a pasta do app pela de dentro dele (os dados ficam no AppData, nada se perde).',
  `3. Abra o ${APP}.exe.`,
].join('\n');

/** `commits`: [{ hash, assunto }] desde a release anterior, do mais novo ao mais velho. */
function notas(commits) {
  const partes = [];
  for (const [tipo, titulo] of GRUPOS) {
    const itens = commits
      .map((c) => ({ c, m: new RegExp(`^${tipo}(?:\\([^)]*\\))?!?:\\s*(.+)$`).exec(c.assunto) }))
      .filter((x) => x.m)
      .map(({ c, m }) => `- ${m[1]} (${c.hash})`);
    if (itens.length) partes.push(`## ${titulo}\n${itens.join('\n')}`);
  }
  if (!partes.length) partes.push('Ajustes internos, sem mudança que apareça na tela.');
  return `${partes.join('\n\n')}\n\n${COMO_ATUALIZAR}\n`;
}

const lerNumero = (t) => { const m = /(\d+)\.(\d+)\s*$/.exec(String(t)); return m ? [Number(m[1]), Number(m[2])] : null; };
const maior = (a, b) => a[0] - b[0] || a[1] - b[1];
function proximoNumero(titulos = [], pedido = null) {
  const ultimo = titulos.filter((t) => /versão/.test(t)).map(lerNumero).filter(Boolean).sort(maior).pop() || null;
  if (pedido) {
    const n = /^\d+\.\d+$/.test(pedido) ? lerNumero(pedido) : null;
    if (!n) throw new Error(`"${pedido}" não é um número de versão (ex.: 2.0)`);
    if (ultimo && maior(n, ultimo) <= 0) throw new Error(`a versão ${pedido} tem que ser maior que a última (${ultimo.join('.')})`);
    return pedido;
  }
  return ultimo ? `${ultimo[0]}.${ultimo[1] + 1}` : '1.0';
}
const versaoDoPacote = (numero) => `${numero}.0`;
const numeroDoPacote = (versao) => String(versao).split('.').slice(0, 2).join('.');
const titulo = (numero) => `${APP} versão ${numero}`;
const tagDoNumero = (numero) => `v${numero}`;
const nomeDoZip = (numero) => `${APP}-Windows-${numero}.zip`;

// Montado em pedaços: escrito por inteiro, o próprio padrão (e o teste) apareceria no `git log -p` como segredo.
const SEGREDOS = new RegExp([
  'APP' + '_USR-', 'TEST-[0-9]{6,}', 'sk' + '-[A-Za-z0-9_-]{20,}', 'sk' + '_live_', 'AKIA[0-9A-Z]{16}', 'gh' + 'p_[A-Za-z0-9]', 'github' + '_pat_',
  'AIza[0-9A-Za-z_-]{35}', 'BEGIN [A-Z ]*PRIVATE' + ' KEY', 'GOC' + 'SPX-', 'mongodb(\\+srv)?://[^ ]+:[^ ]+@', 'postgres(ql)?://[^ ]+:[^ ]+@',
].join('|'));
/** Quantas linhas do texto têm cara de segredo (a mesma conta do `grep -c` da seção 5). */
const segredosNoTexto = (texto) => String(texto).split('\n').filter((l) => SEGREDOS.test(l)).length;

module.exports = { APP, notas, proximoNumero, versaoDoPacote, numeroDoPacote, titulo, tagDoNumero, nomeDoZip, segredosNoTexto };
