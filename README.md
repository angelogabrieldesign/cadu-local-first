# Cadu, o app de design local-first

Propostas, clientes, briefings e projetos de quem trabalha com design, num app que roda **só no
seu computador**. Você monta a proposta, o cliente escolhe e aceita por um link, responde o
briefing, e o projeto entra na fila com prazo.

Não tem conta, assinatura nem servidor do autor. Os dados são um arquivo seu.

> **Configure com a sua IA.** Este repositório foi feito para ser adaptado por uma inteligência
> artificial (Claude Code, Codex, Cursor…). Abra a pasta nela e diga: **"leia o GUIA-DA-IA.md e
> me ajude a configurar o app com a minha marca"**.

---

## O que o app faz

- **Propostas:** a completa, em várias telas, e a direta, em uma página. O cliente marca as
  opções, vê o total e aceita pelo WhatsApp. Preço e validade ficam gravados na proposta.
- **Clientes:** cadastro com várias marcas por pessoa, histórico, reuniões e follow-up.
- **Briefings:** roteiros prontos de identidade visual, social media, landing page e site.
- **Projetos:** tarefas por etapa, responsável, prazo, referências, custo e margem.
- **Aprovação de arte:** o cliente aprova ou pede ajuste peça por peça.
- **Pix, contratos, mensalidades e documentos:** cobrança pronta para mandar, contrato em HTML
  para imprimir e o que está previsto entrar por mês.
- **Calendário de posts, portfólio e apresentação de identidade.**

Para animar uma logo, use o [Gorro](https://angelogabrieldesigner.com.br/animador-de-logo/): é grátis e funciona no
navegador. O menu do app leva até ele, em **Animar no Gorro**.

### Onde fica cada coisa

| Menu | O que tem |
|---|---|
| **Hoje** | quem pede resposta, as tarefas do dia e as atrasadas |
| **Projetos** | projetos, tarefas e equipe. Dentro de cada projeto: cliente, briefing, referências, arquivos e histórico |
| **Calendário** | a semana de posts e as artes prontas |
| **Propostas** e **Clientes** | as listas e a ficha de cada um |
| **Operação** | sete abas: Resumo, Mensais, Portfólio, Apresentações, Briefings, Documentos e Serviços |
| **Ajustes** | Sua marca, Dados e backup, Contas ligadas e O app |

**Buscar em tudo** (⌘K ou Ctrl+K) acha projeto, cliente, proposta, tela e botão.

## O que vem desligado

| Recurso | O que pede de você |
|---|---|
| Pôr propostas, briefings e aprovações no ar | uma conta na Cloudflare |
| Pastas do cliente e transcrição de reunião | o seu cliente OAuth do Google |
| Mesma base em dois computadores | o seu Worker, com D1 e R2 |
| Mandar os posts para o gerador de artes e receber a arte pronta | o [Biel](https://github.com/angelogabrieldesign/biel-gerador-de-artes), um app à parte, e o Google Drive |

Como configurar cada um está no [GUIA-DA-IA.md](GUIA-DA-IA.md). Sem nenhum deles, o resto do
app funciona no computador.

## Requisitos

- [Node.js](https://nodejs.org) 22.12 ou mais novo
- macOS ou Windows (o pacote para Windows é gerado num Mac; pelo terminal do Windows, imagem só em PNG ou
  JPG)

## Começar

```bash
npm install
npm test
npm run dev
```

Na primeira vez, o `npm run dev` baixa o Electron (algumas centenas de MB), então precisa de internet e demora
um pouco. Depois disso, o app abre sem ela.

O app abre vazio: sem cliente, sem serviço e sem preço. Para pôr a sua marca:

```bash
cp marca.exemplo.json marca.local.json
```

No Windows, `copy marca.exemplo.json marca.local.json`. Preencha, feche e abra o app. Esse arquivo
fica fora do git. Em **Ajustes**, a aba **Sua marca** mostra o que está preenchido e o que falta; ela só mostra, não edita.

## Onde ficam os seus dados

| Sistema | Pasta |
|---|---|
| macOS | `~/Library/Application Support/design-local-first/` |
| Windows | `%APPDATA%\design-local-first\` |
| Linux | `~/.local/share/design-local-first/` |

A base é um `base.json`, com 10 cópias automáticas em `backups/`. **Dado de cliente nunca fica nesta
pasta do código e nunca vai para o git:** o `.gitignore`, o hook de `pre-commit` e o teste
`test/protecao-dados.test.js` cuidam disso. As imagens que você põe no portfólio e nas aprovações
ficam em `site/`, também ignoradas pelo git.

Não coloque a pasta de dados no Drive, Dropbox, iCloud ou OneDrive: eles podem corromper o arquivo
enquanto ele é gravado.

## Instalar como aplicativo

```bash
npm run empacotar            # macOS
npm run empacotar:windows    # gera o zip do Windows, num Mac
```

No Mac, procure por **Cadu** no Launchpad. Se você já tinha o **App de Design** (o nome antigo), ele é trocado
pelo Cadu, com os mesmos dados.

O pacote leva a sua `marca.local.json` e, no Mac, as imagens de `site/`, inclusive artes de clientes. Não
distribua o seu.

## Limites

- É para uma pessoa ou um estúdio pequeno: não tem login nem permissão por usuário.
- O sinal de 50% está escrito em vários textos do app. Outra divisão pede mudança no código.
- O contrato e a política de privacidade são modelos. Confira com um profissional.
- O fuso é o de `America/Bahia` (UTC−3), o mesmo de Brasília. Para outro, mude `src/core/tempo.js`.
- O autor não envia atualização. No Windows, com a sincronia ligada, o app recebe a versão que você
  publicar com `npm run publicar:versao`.

## Estrutura

```
src/core/   o núcleo, sem interface
src/cli/    os comandos (npm run cli -- ajuda)
src/ui/     a janela (Electron)
worker/     o site das propostas, na Cloudflare
site/       fontes e imagens das páginas
test/       testes, com dados inventados
```

## Licenças

O código é de **uso pessoal**: pode usar e adaptar no seu negócio, não pode vender, redistribuir nem
publicar. Veja [LICENSE](LICENSE).

| Material de terceiros | Licença |
|---|---|
| Fonte Montserrat (`site/fontes/`) | SIL Open Font License 1.1, em `site/fontes/Montserrat-OFL.txt` |
| Fonte Figtree (`src/ui/render/fontes/`) | SIL Open Font License 1.1, em `src/ui/render/fontes/Figtree-OFL.txt` |
| Electron e Wrangler, baixados pelo `npm install` | as de cada projeto |
| Ícones das redes (Simple Icons) | CC0 |
| Ícone de globo (Lucide) | ISC, em `site/fontes/Lucide-ISC.txt` |

---

Desenvolvido por [Ângelo Gabriel Designer](https://www.instagram.com/angelogabrieldesigner/)
