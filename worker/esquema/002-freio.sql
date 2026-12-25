-- O freio por IP das rotas que recebem dado. O Worker cria a tabela sozinho na
-- primeira tentativa (freado() em worker/index.mjs); este arquivo é o registro do formato.
-- O IP fica só como hash; linhas com mais de um dia são apagadas pelo próprio Worker.
CREATE TABLE IF NOT EXISTS freio (
  ip   TEXT NOT NULL,     -- hash do IP (SHA-256 com FREIO_SEGREDO ou sal fixo), 24 caracteres
  tipo TEXT NOT NULL,     -- 'aceite' · 'briefing' · 'aprovacao'
  em   INTEGER NOT NULL   -- ms desde 1970
);
CREATE INDEX IF NOT EXISTS freio_ip ON freio (ip, tipo, em);
