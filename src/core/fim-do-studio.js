'use strict';

const fs = require('node:fs');
const path = require('node:path');
const portfolio = require('./portfolio');
const retratos = require('./retratos');

/**
 * Rodar duas vezes não duplica: sem nenhuma das listas, não faz nada; e site que já está no
 * portfólio com o mesmo endereço não entra de novo (o outro computador pode ter migrado antes e
 * mandado o item pela sincronia) — só ganha o print daqui, se chegou sem nenhum.
 */

/** As chaves da base que eram só do Studio. A sincronia também ignora estas (sincronia.js). */
const COLECOES = ['landings', 'sites', 'blocos', 'estante', 'vitrine', 'motor'];

const precisa = (base) => COLECOES.some((k) => Object.prototype.hasOwnProperty.call(base, k));

/** O id do item novo: o da vitrine, se o portfólio não o usa; senão `-2`, `-3`… */
function idLivre(base, raiz) {
  const usados = new Set(portfolio.listar(base, { todos: true }).map((x) => x.id));
  let id = raiz;
  for (let n = 2; usados.has(id); n += 1) id = `${raiz}-${n}`;
  return id;
}

function printDe(v, id, { pastaRetratos, raiz }) {
  if (!raiz) return [];
  const destino = (ext) => `img/portfolio/${id}${ext}`;
  for (const ext of ['.png', '.jpg', '.jpeg', '.webp']) {
    if (fs.existsSync(path.join(raiz, 'site', destino(ext)))) return [destino(ext)];
  }
  if (!pastaRetratos) return [];
  const manual = typeof v.imagemManual === 'string' && /^vitrine-[a-z0-9-]+-manual\.(?:png|jpe?g|webp)$/.test(v.imagemManual) ? v.imagemManual : null;
  let automatico = null;
  try {
    automatico = retratos.nomeArquivo(v.id);
  } catch {
    automatico = null;
  }
  for (const nome of [manual, automatico].filter(Boolean)) {
    const origem = path.join(pastaRetratos, nome);
    if (!fs.existsSync(origem)) continue;
    const rel = destino(path.extname(nome).toLowerCase());
    fs.mkdirSync(path.dirname(path.join(raiz, 'site', rel)), { recursive: true });
    fs.copyFileSync(origem, path.join(raiz, 'site', rel));
    return [rel];
  }
  return [];
}

/**
 * A migração. Devolve `null` quando não havia nada do Studio, ou `{ portfolio: [ids], falhas }`.
 *
 * Um item da vitrine que não passa (endereço que não é https, por exemplo) não trava a abertura
 * do app: vai para `falhas`, e o original fica no backup forçado.
 */
function migrar(base, { pastaRetratos = null, raiz = null } = {}) {
  if (!precisa(base)) return null;
  const novos = [];
  const falhas = [];
  for (const v of Array.isArray(base.vitrine) ? base.vitrine : []) {
    try {
      if (!v || typeof v !== 'object') continue;
      const existente = portfolio.doEndereco(base, v.url);
      if (existente) {
        if (!existente.imagens || !existente.imagens.length) {
          const imagens = printDe(v, existente.id, { pastaRetratos, raiz });
          if (imagens.length) portfolio.trocarPrint(base, existente.id, imagens[0]);
        }
        continue;
      }
      const url = portfolio.urlDeSite(v.url);
      const id = idLivre(base, portfolio.idDe(v.id || v.nome));
      if (!id) throw new Error('sem id');
      const imagens = printDe(v, id, { pastaRetratos, raiz });
      portfolio.criar(base, { id, nome: v.nome, tipo: 'site', url, imagens });
      portfolio.desativar(base, id);
      novos.push(id);
    } catch (erro) {
      falhas.push({ id: v && v.id, erro: erro.message });
    }
  }
  for (const k of COLECOES) delete base[k];
  return { portfolio: novos, falhas };
}

module.exports = { COLECOES, precisa, migrar };
