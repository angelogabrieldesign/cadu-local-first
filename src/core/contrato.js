'use strict';

const { MARCA } = require('./marca');
const pagina = require('./pagina');

/**
 * O que é JURÍDICO é modelo simples e vem marcado para revisão: obrigações de envio de
 * material, alterações, direitos de uso, cancelamento. Ninguém aqui é advogado, e contrato
 * errado custa mais que contrato nenhum.
 *
 * Documento e endereço das partes saem em branco quando não estão no app — nada é
 * inventado. Sai HTML em A4, para imprimir ou salvar em PDF e assinar.
 */

const LINHA = '____________________________________';

const real = (n) => `R$ ${Number(n || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function dados(p, { marca = MARCA, indiceOpcao = null, hoje } = {}) {
  if (!hoje) throw new Error('contrato precisa de "hoje"');
  if (p.status !== 'aprovada') throw new Error(`a proposta ${p.numero} não está aprovada — confirme o aceite antes de gerar o contrato`);

  let opcao;
  if (p.escolha && p.escolha.opcao) opcao = p.opcoes.find((o) => o.nome === p.escolha.opcao);
  else if (indiceOpcao !== null && indiceOpcao !== undefined) opcao = p.opcoes[Number(indiceOpcao)];
  else if (p.opcoes.length === 1) opcao = p.opcoes[0];
  if (!opcao) throw new Error(`a proposta ${p.numero} tem ${p.opcoes.length} opções e não registrou a escolha — diga qual com --opcao (1 a ${p.opcoes.length})`);

  const mensal = opcao.recorrencia === 'mensal';
  const adicionais = p.escolha ? (p.adicionais || []).filter((a) => a.valor !== null && (p.escolha.adicionais || []).includes(a.nome)) : [];
  const valorUnico = p.escolha ? p.escolha.unico : mensal ? 0 : opcao.valor;
  const valorMensal = p.escolha ? p.escolha.mensal : mensal ? opcao.valor : 0;
  const c = marca.contrato || {};

  return {
    numero: p.numero,
    data: hoje,
    contratante: { nome: p.cliente.nome, empresa: p.cliente.empresa, documento: '', endereco: '' },
    contratado: { nome: c.nome || marca.nome, documento: c.documento || '', endereco: c.endereco || '', contato: marca.whatsapp },
    objeto: { nome: opcao.nome, resumo: opcao.resumo, blocos: opcao.blocos, adicionais: adicionais.map((a) => ({ nome: a.nome, valor: a.valor })) },
    prazoDias: opcao.prazoDias,
    mensal,
    valorUnico,
    valorMensal,
    sinal: Math.round(valorUnico * 50) / 100,
    contratoMinimoMeses: p.contratoMinimoMeses || null,
    aConsultar: p.escolha ? p.escolha.pedidos || [] : [],
    meios: marca.pagamento.meios,
    pix: marca.pix ? marca.pix.chave : null,
    condicoes: marca.pagamento.condicoesDoContrato || '',
    foro: c.foro || '',
    observacao: p.observacao || '',
  };
}

const esc = pagina.esc;
const campo = (v) => (v ? esc(v) : LINHA);

function html(d) {
  const itens = d.objeto.blocos
    .map((b) => `<p><strong>${esc(b.titulo)}</strong></p><ul>${b.itens.map((i) => `<li>${pagina.fmt(i)}</li>`).join('')}</ul>`)
    .join('');
  const extras = d.objeto.adicionais.length ? `<p>Também fazem parte deste contrato: ${d.objeto.adicionais.map((a) => `${esc(a.nome)} (${real(a.valor)})`).join(', ')}.</p>` : '';
  const consultar = d.aConsultar.length ? `<p>Os itens pedidos para orçamento — ${d.aConsultar.map(esc).join('; ')} — <strong>não fazem parte deste contrato</strong> e serão orçados à parte.</p>` : '';

  const pagamento = [];
  if (!d.valorUnico && !d.valorMensal) {
    pagamento.push(`<p>Valor de <strong>R$ ${LINHA.slice(0, 12)}</strong>, combinado entre as partes, pago 50% como sinal, antes do início, e 50% na entrega. O projeto só começa depois do sinal.</p>`);
  }
  if (d.valorUnico) {
    pagamento.push(`<p>Valor total de <strong>${real(d.valorUnico)}</strong>, pago 50% (<strong>${real(d.sinal)}</strong>) como sinal, antes do início, e 50% na entrega. O projeto só começa depois do sinal.</p>`);
  }
  if (d.valorMensal) {
    pagamento.push(`<p>Mensalidade de <strong>${real(d.valorMensal)}</strong>, com vencimento todo dia ${LINHA.slice(0, 6)} de cada mês${d.contratoMinimoMeses ? `, e <strong>contrato mínimo de ${d.contratoMinimoMeses} ${d.contratoMinimoMeses === 1 ? 'mês' : 'meses'}</strong>` : ''}.</p>`);
  }
  pagamento.push(`<p>Formas de pagamento: ${d.meios.map(esc).join(', ')}${d.pix ? ` (chave Pix: ${esc(d.pix)})` : ''}.${d.condicoes ? ` ${esc(d.condicoes)}` : ''}</p>`);

  const prazo = d.mensal
    ? `<p>Início dos serviços em até <strong>${d.prazoDias} ${d.prazoDias === 1 ? 'dia útil' : 'dias úteis'}</strong> após a assinatura${d.contratoMinimoMeses ? `, com vigência mínima de ${d.contratoMinimoMeses} ${d.contratoMinimoMeses === 1 ? 'mês' : 'meses'}` : ''}.</p>`
    : d.prazoDias
      ? `<p>Entrega em até <strong>${d.prazoDias} ${d.prazoDias === 1 ? 'dia útil' : 'dias úteis'}</strong> contados do pagamento do sinal e do recebimento dos materiais e informações necessários.</p>`
      :
        '<p>Entrega conforme o cronograma combinado no início do projeto, contado do pagamento do sinal e do recebimento dos materiais e informações necessários.</p>';

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>Contrato ${esc(d.numero)} — ${esc(d.contratante.nome)}</title>
<style>
  body { margin: 0; background: #f2f2f2; font: 15px/1.6 Georgia, "Times New Roman", serif; color: #111; }
  .folha { max-width: 210mm; margin: 24px auto; background: #fff; padding: 22mm 20mm; box-shadow: 0 2px 12px rgba(0,0,0,.08); }
  h1 { font: 700 20px/1.3 -apple-system, "Helvetica Neue", Arial, sans-serif; text-align: center; margin: 0 0 4px; }
  .sub { text-align: center; color: #555; margin: 0 0 24px; font-size: 13px; }
  h2 { font: 700 14px/1.3 -apple-system, "Helvetica Neue", Arial, sans-serif; text-transform: uppercase; letter-spacing: .04em; margin: 22px 0 6px; }
  .revisar { font: 12px/1.4 -apple-system, Arial, sans-serif; background: #fff4cc; border-left: 4px solid #e0a800; padding: 8px 12px; margin: 0 0 20px; }
  .revisar-clausula { font: 11px -apple-system, Arial, sans-serif; color: #946c00; margin-left: 6px; }
  ul { margin: 4px 0 8px; }
  .assinaturas { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 56px; text-align: center; font-size: 13px; }
  .assinaturas div { border-top: 1px solid #111; padding-top: 6px; }
  @page { size: A4; margin: 0; }
  @media print { body { background: #fff; } .folha { margin: 0; box-shadow: none; } .revisar, .revisar-clausula { display: none; } }
</style>
</head>
<body>
<div class="folha">
  <p class="revisar">Modelo simples gerado pelo app a partir da proposta ${esc(d.numero)}. Preencha os campos em branco e <strong>revise as cláusulas marcadas com um contador ou advogado</strong> antes de usar. (Este aviso não sai na impressão.)</p>
  <h1>Contrato de Prestação de Serviços</h1>
  <p class="sub">Referente à proposta nº ${esc(d.numero)}</p>

  <h2>1. Partes</h2>
  <p><strong>Contratante:</strong> ${esc(d.contratante.nome)}${d.contratante.empresa ? `, representando ${esc(d.contratante.empresa)}` : ''}, CPF/CNPJ ${campo(d.contratante.documento)}, endereço ${campo(d.contratante.endereco)}.</p>
  <p><strong>Contratado:</strong> ${campo(d.contratado.nome)}, CPF/CNPJ ${campo(d.contratado.documento)}, endereço ${campo(d.contratado.endereco)}, WhatsApp ${campo(d.contratado.contato)}.</p>

  <h2>2. Objeto</h2>
  <p>Prestação do serviço <strong>${esc(d.objeto.nome)}</strong>${d.objeto.resumo ? ` — ${pagina.fmt(d.objeto.resumo)}` : ''}, que inclui:</p>
  ${itens}
  ${extras}
  ${consultar}

  <h2>3. Prazo</h2>
  ${prazo}

  <h2>4. Valor e pagamento</h2>
  ${pagamento.join('\n  ')}
  ${d.observacao ? `<p>${pagina.fmt(d.observacao)}</p>` : ''}

  <h2>5. Materiais e informações <span class="revisar-clausula">revisar</span></h2>
  <p>O contratante fornece os materiais, acessos e informações necessários. Atraso no envio prorroga os prazos pelo mesmo período.</p>

  <h2>6. Alterações <span class="revisar-clausula">revisar</span></h2>
  <p>Ajustes dentro do escopo descrito no item 2 estão incluídos. Pedidos que mudem o escopo serão orçados à parte, antes de serem feitos.</p>

  <h2>7. Direitos de uso <span class="revisar-clausula">revisar</span></h2>
  <p>Após o pagamento integral, o contratante recebe o direito de uso das artes finais entregues. O contratado pode exibir o trabalho em seu portfólio, salvo pedido por escrito do contratante.</p>

  <h2>8. Cancelamento <span class="revisar-clausula">revisar</span></h2>
  <p>Qualquer parte pode cancelar por escrito. Os valores referentes ao trabalho já realizado até o cancelamento são devidos${d.contratoMinimoMeses ? `, respeitado o contrato mínimo de ${d.contratoMinimoMeses} ${d.contratoMinimoMeses === 1 ? 'mês' : 'meses'}` : ''}.</p>

  <h2>9. Foro</h2>
  <p>Fica eleito o foro de ${esc(d.foro)} para resolver questões deste contrato.</p>

  <p style="margin-top:28px">${esc(d.foro.split('/')[0])}, ${pagina.porExtenso(d.data)}.</p>

  <div class="assinaturas">
    <div>${esc(d.contratante.nome)}<br>Contratante</div>
    <div>${esc(d.contratado.nome)}<br>Contratado</div>
  </div>
</div>
</body>
</html>
`;
}

module.exports = { LINHA, dados, html };
