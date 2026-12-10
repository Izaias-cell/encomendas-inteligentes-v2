-- ENCOMENDAS INTELIGENTES — Planilha de Moradores
-- Migração idempotente: pode ser executada mais de uma vez.
-- Não altera nem apaga registros existentes.

BEGIN;

ALTER TABLE moradores ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE moradores ADD COLUMN IF NOT EXISTS veiculo_1 TEXT;
ALTER TABLE moradores ADD COLUMN IF NOT EXISTS placa_1 TEXT;
ALTER TABLE moradores ADD COLUMN IF NOT EXISTS tag_1 BOOLEAN;
ALTER TABLE moradores ADD COLUMN IF NOT EXISTS veiculo_2 TEXT;
ALTER TABLE moradores ADD COLUMN IF NOT EXISTS placa_2 TEXT;
ALTER TABLE moradores ADD COLUMN IF NOT EXISTS tag_2 BOOLEAN;
ALTER TABLE moradores ADD COLUMN IF NOT EXISTS autorizados_retirada TEXT;
ALTER TABLE moradores ADD COLUMN IF NOT EXISTS responsavel_unidade BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_moradores_condominio_unidade
  ON moradores (condominium_id, unidade);

CREATE INDEX IF NOT EXISTS idx_moradores_placa_1
  ON moradores (UPPER(placa_1))
  WHERE placa_1 IS NOT NULL AND TRIM(placa_1) <> '';

CREATE INDEX IF NOT EXISTS idx_moradores_placa_2
  ON moradores (UPPER(placa_2))
  WHERE placa_2 IS NOT NULL AND TRIM(placa_2) <> '';

COMMIT;
