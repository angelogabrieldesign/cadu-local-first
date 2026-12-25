-- A sincronia entre dois computadores: um registro da base por linha. Ver src/core/sincronia.js.
CREATE TABLE IF NOT EXISTS registros (
  chave   TEXT PRIMARY KEY,
  dados   TEXT NOT NULL,
  em      INTEGER NOT NULL,
  apagado INTEGER NOT NULL DEFAULT 0,
  rev     INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS registros_rev ON registros (rev);
