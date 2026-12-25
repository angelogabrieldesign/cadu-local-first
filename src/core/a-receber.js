'use strict';

const fs = require('node:fs');
const path = require('node:path');

const tempo = require('./tempo');
const propostas = require('./propostas');
const contratos = require('./contratos');

/**
 * Os três apps não se conversam, e o extrato bancário é o consolidador — é o que evita
 * contar a mesma entrada duas vezes. Nada aqui contraria isso, porque o que atravessa é
 * **previsão**, não dinheiro recebido:
 *
 * Um arquivo, um sentido: daqui para lá. O app de design não abre a base de finanças, e o de
 * finanças não abre esta — eles só compartilham um bilhete.
 */

/** Onde o bilhete é deixado. Fora do repositório, junto da base. */
function caminho(diretorioDados) {
  return path.join(diretorioDados, 'a-receber.json');
}

const mesDe = (data) => String(data).slice(0, 7);
const r2 = (n) => Math.round(n * 100) / 100;

/**
 * Tudo que está previsto entrar, por mês.
 *
 * Projeto fechado com pagamento único: o que falta do valor combinado. Se nada entrou ainda,
 * a previsão é o sinal (metade) neste mês e o restante no mês seguinte — que é o combinado da
 * proposta (50% antes, 50% na entrega), e não um palpite.
 */
function previsoes(base, { hoje = tempo.hoje(), mesesAFrente = 3 } = {}) {
  const itens = [];
  const mesAtual = mesDe(hoje);
  const somarMeses = (mes, n) => {
    const [a, m] = mes.split('-').map(Number);
    const d = new Date(Date.UTC(a, m - 1 + n, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  };

  for (const p of propostas.garantir(base)) {
    if (p.status !== 'aprovada') continue;
    const recebido = propostas.recebido(p);
    const cliente = [p.cliente.nome, p.cliente.empresa].filter(Boolean).join(' · ');

    const mensal = p.escolha ? p.escolha.mensal : 0;
    const temContrato = contratos.garantir(base).some((c) => c.propostaNumero === p.numero && c.status !== 'encerrado');
    if (mensal > 0 && !temContrato) {
      const meses = p.contratoMinimoMeses || mesesAFrente;
      for (let i = 0; i < Math.min(meses, mesesAFrente); i++) {
        itens.push({ mes: somarMeses(mesAtual, i), valor: r2(mensal), cliente, numero: p.numero, parte: 'mensalidade' });
      }
    }

    if (recebido.total <= 0 || recebido.quitado) continue;

    if (!recebido.comecou) {
      // Ninguém pagou ainda: o combinado é metade agora, metade na entrega.
      const metade = r2(recebido.total / 2);
      itens.push({ mes: mesAtual, valor: metade, cliente, numero: p.numero, parte: 'sinal' });
      itens.push({ mes: somarMeses(mesAtual, 1), valor: r2(recebido.total - metade), cliente, numero: p.numero, parte: 'saldo' });
    } else {
      itens.push({ mes: mesAtual, valor: recebido.restante, cliente, numero: p.numero, parte: 'saldo' });
    }
  }

  const clientesBase = Array.isArray(base.clientes) ? base.clientes : [];
  for (const c of contratos.garantir(base)) {
    if (c.status === 'encerrado') continue;
    const dono = clientesBase.find((x) => x.id === c.clienteId);
    const nome = dono ? [dono.nome, dono.empresa].filter(Boolean).join(' · ') : c.clienteId;
    for (const ciclo of contratos.ciclos(c, { hoje, mesesAFrente })) {
      if (ciclo.pago || ciclo.mes < mesAtual) continue;
      itens.push({ mes: ciclo.mes, valor: ciclo.valor, cliente: nome, numero: c.propostaNumero, parte: 'mensalidade' });
    }
  }

  const meses = {};
  for (const i of itens) {
    if (!meses[i.mes]) meses[i.mes] = { total: 0, itens: [] };
    meses[i.mes].total = r2(meses[i.mes].total + i.valor);
    meses[i.mes].itens.push(i);
  }
  return { gerado: tempo.agora(), hoje, meses };
}

/**
 * Grava o bilhete para o app de finanças ler.
 *
 * Só nome de cliente, valor e mês — nada de proposta inteira, contato ou histórico: o outro
 * app não precisa, e dado que não precisa viajar não viaja.
 */
function escrever(base, { diretorioDados, hoje = tempo.hoje() }) {
  const dados = previsoes(base, { hoje });
  const arquivo = caminho(diretorioDados);
  fs.writeFileSync(arquivo, `${JSON.stringify(dados, null, 2)}\n`, { mode: 0o600 });
  return { arquivo, ...dados };
}

module.exports = { caminho, previsoes, escrever };
