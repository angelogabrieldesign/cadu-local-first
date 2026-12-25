'use strict';

const { EU } = require('./marca');
const tempo = require('./tempo');
const projetos = require('./projetos');

/**
 * Então a régua do que é pessoal é **mais curta**, não mais frouxa:
 *
 * O contador de entregas próprias do mês existe porque cobrança sozinha cansa e vira ruído
 * ignorado. Ver "3 entregas para mim este mês" é o que faz a quarta acontecer.
 */

const DIAS_PARADO = 7;

const ehPessoal = (p) => Boolean(p.pessoal);

/** Quando esse projeto se mexeu pela última vez — histórico do projeto ou das demandas. */
function ultimoMovimento(p) {
  const marcas = [
    ...(p.historico || []).map((h) => h.em),
    ...p.demandas.flatMap((d) => (d.historico || []).map((h) => h.em)),
  ].filter(Boolean);
  return marcas.length ? marcas.sort().pop() : p.criadoEm;
}

function meus(base, { hoje = tempo.hoje() } = {}) {
  return projetos
    .listar(base, { hoje })
    .filter(ehPessoal)
    .map((p) => {
      const abertas = p.demandas.filter((d) => d.etapa !== 'pronto');
      const parado = tempo.diasEntre(String(ultimoMovimento(p)).slice(0, 10), hoje);
      return {
        id: p.id,
        nome: p.nome,
        status: p.status,
        parado,
        atrasadas: abertas.filter((d) => d.prazo && d.prazo < hoje).length,
        semPrazo: abertas.filter((d) => !d.prazo).length,
        abertas: abertas.length,
        prontasNoMes: p.demandas.filter((d) => d.prontoEm && d.prontoEm.startsWith(hoje.slice(0, 7))).length,
      };
    });
}

function cobranca(base, { hoje = tempo.hoje() } = {}) {
  const lista = meus(base, { hoje }).filter((p) => p.status === 'aberto');
  const atrasadas = lista.reduce((n, p) => n + p.atrasadas, 0);
  const parados = lista.filter((p) => p.parado >= DIAS_PARADO);
  const semPrazo = lista.reduce((n, p) => n + p.semPrazo, 0);

  return [
    { grupo: 'É seu', rotulo: atrasadas === 1 ? 'coisa sua atrasada' : 'coisas suas atrasadas', valor: atrasadas, urgencia: 1, destino: 'projetos', filtro: { atrasadas: true } },
    { grupo: 'É seu', rotulo: parados.length === 1 ? `seu projeto parado há ${parados[0] ? parados[0].parado : 0} dias` : 'seus projetos parados', valor: parados.length, urgencia: 1, destino: 'projetos' },
    { grupo: 'É seu', rotulo: semPrazo === 1 ? 'coisa sua sem data marcada' : 'coisas suas sem data marcada', valor: semPrazo, urgencia: 2, destino: 'projetos' },
  ].filter((x) => x.valor > 0);
}

/**
 * `entregas` conta demanda pronta no mês corrente em projeto pessoal. `desde` diz há quantos
 * dias nada seu anda — é a frase que dói e funciona.
 */
function placar(base, { hoje = tempo.hoje() } = {}) {
  const lista = meus(base, { hoje });
  if (!lista.length) return null;
  const abertos = lista.filter((p) => p.status === 'aberto');
  const entregas = lista.reduce((n, p) => n + p.prontasNoMes, 0);
  const parado = abertos.length ? Math.min(...abertos.map((p) => p.parado)) : null;

  return {
    projetos: abertos.length,
    entregas,
    parado,
    frase: entregas
      ? `${entregas} ${entregas === 1 ? 'entrega sua' : 'entregas suas'} este mês — continue.`
      : abertos.length
        ? 'Nenhuma entrega sua este mês. Escolha uma e marque a data.'
        : 'Nenhum projeto seu em aberto.',
  };
}

const PAPEIS = {
  instagram: { rotulo: 'Instagram', nome: 'Instagram', tipo: 'social' },
};
const CADASTRO_EU = `cliente novo --nome "${EU}" --pessoal`;

const conta = (p) => p.status !== 'concluido';
const maisAntigo = (a, b) => String(a.criadoEm || '').localeCompare(String(b.criadoEm || '')) || Number(String(a.id).replace(/^\D+/, '')) - Number(String(b.id).replace(/^\D+/, ''));

function exigirPapel(papel) {
  if (!Object.hasOwn(PAPEIS, papel)) throw new Error(`"${papel}" não é um papel — papéis: ${Object.keys(PAPEIS).join(' · ')}`);
  return PAPEIS[papel];
}

const doEu = (base, p) => (Array.isArray(base.clientes) ? base.clientes : []).some((c) => c && c.id === p.clienteId && c.pessoal);

function comPapel(base, papel) {
  return projetos.garantir(base).filter((p) => p.papel === papel && conta(p) && doEu(base, p)).sort(maisAntigo);
}

const idDoFixo = (base, papel) => {
  for (;;) {
    const id = `pj-${papel}-${require('node:crypto').randomBytes(3).toString('hex')}`;
    if (!projetos.garantir(base).some((p) => p.id === id)) return id;
  }
};

function projetoFixo(base, papel, { criar = false, em = tempo.agora() } = {}) {
  const def = exigirPapel(papel);
  const avisos = [];
  const achados = comPapel(base, papel);
  if (achados.length) {
    if (achados.length > 1) avisos.push(`há ${achados.length} projetos ${def.rotulo} (${achados.map((p) => p.id).join(', ')}): usei o mais antigo, ${achados[0].id} — arquive (conclua) os outros`);
    return { projeto: achados[0], criado: false, avisos };
  }
  if (!criar) return { projeto: null, criado: false, avisos };
  const eus = (Array.isArray(base.clientes) ? base.clientes : []).filter((c) => c && c.pessoal && !c.arquivado)
    .sort((a, b) => String(a.criadoEm || '').localeCompare(String(b.criadoEm || '')) || Number(String(a.id).replace(/^\D+/, '')) - Number(String(b.id).replace(/^\D+/, '')));
  if (!eus.length) {
    const e = new Error(`não há cadastro "é você" para o projeto ${def.rotulo} nascer — cadastre-se uma vez com: ${CADASTRO_EU}`);
    e.codigo = 'sem-eu';
    throw e;
  }
  const eu = eus[0];
  if (eus.length > 1) avisos.push(`há ${eus.length} cadastros "é você": usei o mais antigo, ${eu.nome} (${eu.id})`);
  const projeto = projetos.criar(base, { clienteId: eu.id, nome: def.nome, tipo: def.tipo, pessoal: true, comRoteiro: false, em });
  projeto.id = idDoFixo(base, papel);
  projeto.papel = papel;
  projeto.historico.push({ texto: `criado para o seu ${def.rotulo}`, em });
  avisos.push(`criei o projeto ${def.rotulo} (${projeto.id}) no seu cadastro "é você" (${eu.nome})`);
  return { projeto, criado: true, avisos };
}

function marcarPapel(base, projetoId, papel, { em = tempo.agora() } = {}) {
  const projeto = projetos.buscar(base, projetoId);
  const avisos = [];
  if (papel === 'nenhum' || papel === '' || papel === null) {
    if (projeto.papel) {
      projeto.historico.push({ texto: `deixou de ser o projeto ${PAPEIS[projeto.papel] ? PAPEIS[projeto.papel].rotulo : projeto.papel}`, em });
      delete projeto.papel;
    }
    return { projeto, avisos };
  }
  const def = exigirPapel(papel);
  if (!doEu(base, projeto)) throw new Error(`"${projeto.nome}" é projeto de cliente — o papel ${def.rotulo} só vale em projeto do seu cadastro "é você"`);
  if (!conta(projeto)) throw new Error(`"${projeto.nome}" está concluído — reabra antes de marcar o papel`);
  for (const outro of comPapel(base, papel)) {
    if (outro === projeto) continue;
    delete outro.papel;
    outro.historico.push({ texto: `deixou de ser o projeto ${def.rotulo} (passou para ${projeto.id})`, em });
    avisos.push(`o papel ${def.rotulo} saiu de "${outro.nome}" (${outro.id})`);
  }
  if (projeto.papel !== papel) projeto.historico.push({ texto: `passou a ser o projeto ${def.rotulo}`, em });
  projeto.papel = papel;
  return { projeto, avisos };
}

/** "papel: Instagram" para a CLI e a tela; vazio sem papel. */
const rotuloDoPapel = (p) => (p && p.papel && PAPEIS[p.papel] ? PAPEIS[p.papel].rotulo : '');

module.exports = { DIAS_PARADO, PAPEIS, CADASTRO_EU, doEu, meus, cobranca, placar, ultimoMovimento, projetoFixo, marcarPapel, comPapel, rotuloDoPapel };
