# Guia para a IA: configurar o Cadu para quem vai usar

Você é a IA (Claude Code, Codex, Cursor…) de uma pessoa que clonou este repositório para organizar o
**próprio** trabalho de design. O app vem cru: nenhuma marca, cliente ou preço. Seu trabalho é
deixá-lo funcionando com o que é dela, conversando com ela.

Fale na língua dela, em frases curtas. Explique o que vai fazer antes de fazer. Não invente preço,
prazo nem documento: o que só ela sabe, pergunte.

---

## 0. Regras que você nunca quebra

1. **Dado de cliente nunca entra no git.** Nem `base.json`, nem print, nem "só para testar". A marca
   dela também não: `marca.local.json` e `wrangler.jsonc` são ignorados de propósito.
2. **Não publique este código.** A licença é de uso pessoal (veja `LICENSE`). Se ela quiser guardar a
   versão dela no GitHub, o repositório tem de ser **privado**.
3. **Nada vai para a internet sem ela pedir.** Publicar proposta, conectar o Google e ligar a
   sincronia são decisões dela, na conta dela.
4. **Senha, token e segredo ela digita.** Você diz onde, e não pede para colar na conversa.
5. **Rode `npm test` antes e depois de mexer em código.** Os testes usam pasta temporária e uma marca
   inventada.

## 1. Preparar

```bash
node --version          # 22.12 ou mais novo
npm install
npm test
npm run dev             # abre vazio
npm run cli -- ajuda    # tudo que a janela faz, por comando
```

## 2. Entrevista (pergunte, não suponha)

1. Nome do estúdio, como ela assina na conversa, profissão e cidade.
2. WhatsApp que recebe o aceite. Instagram e outras redes.
3. Para o contrato: nome completo, CPF ou CNPJ, foro.
4. Pix: chave, tipo, nome e cidade como estão no banco.
5. O que ela vende, por quanto e em quantos dias úteis.
6. Como recebe: meios, desconto à vista, acréscimo no cartão.
7. Dois ou três parágrafos sobre ela, para a tela "Quem sou eu?".

## 3. A marca

Copie `marca.exemplo.json` para `marca.local.json` e preencha com as respostas.

| Campo | Para quê |
|---|---|
| `nome`, `primeiroNome`, `profissao`, `cidade` | páginas, saudação e mensagens |
| `whatsapp` | botão de aceite. Sem ele, sem `nome` ou sem `urlBase`, o app se recusa a publicar |
| `redes` | ícones no fim da proposta. `"oculta": true` esconde |
| `contrato`, `pix` | contrato e cobrança. No Pix, nome até 25 letras e cidade até 15, sem acento |
| `foto`, `assinatura` | caminhos dentro de `site/`, por exemplo `img/foto-perfil.png` |
| `quemSou`, `fechoQuemSou` | a tela "Quem sou eu?". Lista vazia tira a tela |
| `pagamento` | os textos de pagamento. `condicoesDoContrato` entra no contrato |
| `urlBase` | endereço do Worker dela (passo 6) |
| `recursos` | `geradorDeArtes`, desligado de fábrica: liga o Cadu ao Biel, o gerador de artes, que é um app à parte (passo 9) |
| `espacos` | só com o Biel ligado: os espaços dele, `{ "slug-do-espaco": "Nome que aparece" }` |
| `contasBloqueadas` | domínios de e-mail em que nada pode ser publicado por engano |

A foto entra com `npm run cli -- perfil foto caminho/da/foto.png` e depois
`"foto": "img/foto-perfil.png"`. Feche e abra o app para a marca valer. Confira em **Ajustes**, na aba **Sua marca**: o que
falta aparece como "Em branco". Ali só se confere; a edição é neste arquivo.

## 4. Serviços e portfólio

```bash
npm run cli -- servico novo --nome "Landing page" --preco 1800 --prazo 15 --inclui "Layout|Versão para celular"
npm run cli -- servico lista
npm run cli -- portfolio novo --nome "Projeto" --imagem caminho/arte.jpg
```

Na janela, os dois ficam em **Operação**, nas abas **Serviços** e **Portfólio**.

Só entra no portfólio trabalho que ela pode mostrar. Pergunte.

O calendário de posts usa um cadastro dela mesma, marcado como "é você":

```bash
npm run cli -- cliente novo --nome "Nome dela" --pessoal
npm run cli -- projeto novo --cliente <id> --nome "Instagram" --tipo social --pessoal
npm run cli -- projeto editar <id do projeto> --papel instagram
```

Na janela é mais curto: o Calendário vazio oferece o cadastro e o botão "Criar meu Instagram".

## 5. A primeira proposta

```bash
npm run cli -- proposta nova --cliente "Cliente de teste" --servico landing-page
npm run cli -- proposta lista
npm run cli -- proposta ver <número>
```

Mostre a prévia para ela aprovar antes de publicar qualquer coisa. Depois apague o teste:
`npm run cli -- proposta apagar <número>`.

## 6. Pôr propostas no ar (opcional, Cloudflare)

```bash
npx wrangler login
npx wrangler whoami
npx wrangler kv namespace create PROPOSTAS
```

1. Copie `wrangler.example.jsonc` para `wrangler.jsonc` e troque o que está entre `<>`.
2. Sem sincronia, apague a linha `r2_buckets`, e a `d1_databases` se não quiser o freio descrito abaixo.
3. `npx wrangler deploy`, e ponha o endereço que ele devolver em `urlBase`.
4. `npx wrangler deploy` de novo, para o Worker receber a marca com o endereço.
5. Publique uma proposta de teste, abra o link no celular dela e confira o botão de aceite.

O Worker recebe a `marca.local.json` junto do código. Mudou a marca, faça o deploy outra vez.
A página `/privacidade` cita Cloudflare, Google, WhatsApp e o Claude ("Perguntar ao Claude" copia dados do cliente para a
pessoa colar na IA). Se ela usar outra IA, ou nenhuma, ajuste o texto em `src/core/pagina-publica.js`.
O que vai para a Cloudflare: a proposta, o briefing ou a arte publicada, a resposta do cliente e a contagem
de aberturas. Com o D1 ligado, também um código gerado do endereço de internet de quem envia resposta, apagado
na primeira resposta que chegar depois de um dia, para frear envios repetidos.

Sem o D1 **não há esse freio**. Quem quiser só ele mantém a linha `d1_databases` e apaga a do R2. Com o D1,
ela roda `npx wrangler secret put FREIO_SEGREDO` e cola um texto longo e aleatório: sem isso, o código do
endereço usa um sal público.

## 7. Google (opcional)

Serve para criar as pastas do cliente no Drive e trazer a transcrição do Meet. O app não traz cliente
OAuth: ela cria o próprio.

1. Em console.cloud.google.com, crie um projeto e ative a **Google Drive API**.
2. Na tela de consentimento, escolha "Externo", ponha o e-mail dela como usuário de teste.
   Em modo Teste o Google pede para reconectar a cada 7 dias; publicar o app na tela de consentimento evita
   isso.
3. Em Credenciais, crie **ID do cliente OAuth → App para computador**.
4. Ela roda, no terminal dela: `npm run cli -- google conectar --id <ID>`. O segredo é pedido em seguida, sem aparecer na tela.

O token fica só na pasta de dados. Depois do primeiro acesso, ela reconecta em **Ajustes**, na aba **Contas ligadas**.

## 8. Dois computadores (opcional)

Precisa do passo 6 com D1 e R2 (os comandos estão no `wrangler.example.jsonc`).

**Estes comandos mostram segredos: ela roda no terminal dela, fora desta conversa.**

1. No primeiro computador: `npm run cli -- sync ligar`. Ele mostra o segredo do Worker.
2. `npx wrangler secret put SYNC_TOKEN`, e cola o segredo.
3. `npm run cli -- sync chave` mostra a chave, que ela cola no segundo computador, em **Ajustes**, na aba **Contas ligadas**.

A base vai cifrada: o servidor não lê. Quem perde a chave perde a cópia do servidor, não a do
computador.

## 9. Biel, o gerador de artes (opcional)

O [Biel](https://github.com/angelogabrieldesign/biel-gerador-de-artes) monta a arte dos posts. Ligado, o Cadu
manda para ele os posts dos projetos de social media, e a arte pronta volta para o Calendário.

A ligação **só funciona pelo Google Drive** (passo 7). Os dois apps precisam ver as mesmas pastas: use a mesma
conta do Google nos dois, ou compartilhe a pasta com a conta do Biel.

**Para os posts irem:**

1. Em `marca.local.json`, ligue o recurso e dê um nome ao espaço (letras minúsculas, números e hífen):
   `"recursos": { "geradorDeArtes": true }` e `"espacos": { "minha-marca": "Minha marca" }`. Feche e abra o app.
2. Em **Clientes**, abra a ficha e, em Marcas, escolha o **Espaço no Biel**. Projeto com marca usa o espaço da
   marca. Projeto sem marca, como o que o botão "Criar meu Instagram" cria, usa o espaço do cliente.
3. Aperte **Copiar o link da pasta**.
4. No Biel, abra **Editar espaços** e cole o link no campo da **pasta das demandas**
   (o nome do campo muda um pouco conforme a versão do Biel).

Vai o post que tem formato marcado: estático, carrossel, capa de Reels ou storys. Depois disso o Cadu publica
sozinho ao salvar.

**Para a arte voltar ao Calendário:**

1. No **Calendário**, abra **Artes prontas** e crie a pasta "Posts". Ela precisa existir: o Biel não cria.
2. Aperte **Copiar o link da pasta**. Este link é outro: é o da pasta "2. Criativos", onde a "Posts" mora.
3. No Biel, em **Editar espaços**, cole em **Link da pasta do Drive**.

A arte só volta de um espaço próprio do Biel, com pasta do Drive. Do espaço Principal, não.

Pelo terminal: `npm run cli -- biel` mostra os espaços ligados e o link de cada pasta.

## 10. Se você for mudar o código

- **CLI antes da tela.** `src/core` resolve; a janela só desenha.
- **Toda data passa por `src/core/tempo.js`.** `new Date().toISOString()` é UTC, e à noite no Brasil a
  data vira a de amanhã.
- **A proposta copia tudo para dentro dela.** Mudar a tabela não muda o que o cliente já recebeu.
- **Teste por mutação.** Quebre a linha que o teste protege, veja reprovar e desfaça.
- **Funciona no Mac e no Windows.** Nada que só exista em um deles.
- **Sem dependência nova** além de Electron e Wrangler, a não ser que ela aceite.

## 11. Problemas comuns

| Sintoma | Causa provável |
|---|---|
| "Comece pela sua marca" não sai da tela Hoje | falta `marca.local.json`, ou o app não foi reaberto |
| A proposta não mostra o botão de aceite | `whatsapp` vazio |
| "não dá para publicar" | a mensagem lista o que falta: WhatsApp, `urlBase` ou imagem |
| "marca.local.json está com erro de escrita" | vírgula ou aspas sobrando no arquivo |
