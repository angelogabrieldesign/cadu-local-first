# Instruções para a IA

Este é o **Cadu**, um app de design local-first: propostas, clientes, briefings e projetos, só no computador
de quem usa. Antes de qualquer coisa, leia o **[GUIA-DA-IA.md](GUIA-DA-IA.md)** inteiro e siga-o.

O resumo das regras, que valem sempre:

- Dado de cliente, `marca.local.json` e `wrangler.jsonc` **nunca** entram no git.
- O código é de **uso pessoal** (veja `LICENSE`): não publique, não redistribua.
- Nada é publicado, enviado ou conectado sem a pessoa pedir.
- Rode `npm test` antes e depois de mexer no código. Exemplo de teste é sempre inventado.
- CLI antes da tela; toda data passa por `src/core/tempo.js`; teste por mutação.
- Pergunte à pessoa o que só ela sabe. Não invente preço, prazo nem documento.
