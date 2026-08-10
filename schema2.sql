-- ---------------------------------------------------------------------
-- 1. TABELA CLIENTES
-- ---------------------------------------------------------------------
-- A table já é criada pela auto-migração no código, mas a definição
-- abaixo é a definitiva esperada por src/lib/server-db.ts (createClient,
-- updateClient, getClient) e por rowToClient (server-db.helpers.ts).
CREATE TABLE IF NOT EXISTS clients (
  id               TEXT PRIMARY KEY,           -- crypto.randomUUID()
  owner_id         TEXT NOT NULL DEFAULT 'default-owner',
  name             TEXT NOT NULL,
  company          TEXT,
  whatsapp         TEXT,
  email            TEXT,
  cpf_cnpj         TEXT,
  city             TEXT,
  uf               TEXT,
  stage            TEXT NOT NULL DEFAULT 'lead',
  niche_id         TEXT,                        -- id de niches (sem FK p/ robustez)
  "order"          INTEGER NOT NULL DEFAULT 0,
  estimated_value  REAL,
  proposal_value   REAL,
  closed_value     REAL,
  revenue_type     TEXT NOT NULL DEFAULT 'recurring',   -- 'recurring' | 'transactional'
  lifecycle_stage  TEXT NOT NULL DEFAULT 'lead',        -- 'lead' | 'transactional_customer' | 'recurring_customer' | 'churned'
  one_off_value    REAL,
  one_off_service  TEXT,
  one_off_at       TEXT,                        -- ISO datetime
  upsell_due_at    TEXT,                        -- ISO datetime
  responsible      TEXT,
  reason           TEXT,
  account_data     TEXT,                        -- JSON (ClientAccountData: nps, activatedAt, reuniao2Date...)
  created_at       TEXT NOT NULL,               -- ISO datetime
  updated_at       TEXT NOT NULL                -- ISO datetime
);

-- Colunas legadas de datas de reunião. O código (rowToClient) lê
-- reuniao1_date/reuniao2_date como FALLBACK quando os dados ainda não
-- estão dentro de account_data. Se estas colunas não existirem no seu
-- banco, insira-as aqui. Se já existirem, o ALTER falha com "duplicate
-- column name" — ignore, a coluna já está lá:
ALTER TABLE clients ADD COLUMN reuniao1_date TEXT;
ALTER TABLE clients ADD COLUMN reuniao2_date TEXT;

-- ---------------------------------------------------------------------
-- 2. TABELA CLIENT_HISTORY (auditoria / timeline / funis)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS client_history (
  id          TEXT PRIMARY KEY,                -- crypto.randomUUID()
  owner_id    TEXT NOT NULL DEFAULT 'default-owner',
  client_id   TEXT NOT NULL,                   -- FK lógica p/ clients.id
  operator    TEXT NOT NULL DEFAULT '',
  action      TEXT NOT NULL,                   -- 'stage_change' | 'move' | ...
  from_stage  TEXT,
  to_stage    TEXT,
  delta       TEXT NOT NULL DEFAULT '{}',      -- JSON
  at          TEXT NOT NULL                    -- ISO datetime
);

CREATE INDEX IF NOT EXISTS idx_client_history_client ON client_history (client_id);
CREATE INDEX IF NOT EXISTS idx_client_history_owner  ON client_history (owner_id, at DESC);

-- ---------------------------------------------------------------------
-- 3. NICHES (banco de nichos + perguntas de diagnóstico)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS niches (
  id                   TEXT PRIMARY KEY,
  owner_id             TEXT NOT NULL DEFAULT 'default-owner',
  name                 TEXT NOT NULL,
  slug                 TEXT NOT NULL,
  description          TEXT,
  raw_markdown         TEXT,
  system_instructions  TEXT,
  questions            TEXT NOT NULL DEFAULT '[]',   -- JSON NicheQuestion[]
  created_at           TEXT NOT NULL,
  updated_at           TEXT NOT NULL
);

-- ---------------------------------------------------------------------
-- 4. PIPELINE COLUMNS (Kanban configurável)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pipeline_columns (
  id          TEXT PRIMARY KEY,
  owner_id    TEXT NOT NULL DEFAULT 'default-owner',
  key         TEXT NOT NULL,                  -- StageKey
  label       TEXT NOT NULL,
  color       TEXT NOT NULL DEFAULT '#c5a880',
  "order"     INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ---------------------------------------------------------------------
-- 5. TEMPLATES (RN1/RN2) e SLIDES
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS templates (
  id                          TEXT PRIMARY KEY,
  owner_id                    TEXT NOT NULL DEFAULT 'default-owner',
  type                        TEXT NOT NULL,             -- 'RN1' | 'RN2'
  name                        TEXT NOT NULL,
  source_file_name            TEXT,
  is_default                  INTEGER NOT NULL DEFAULT 0, -- bool (1/0)
  question_insert_after_slide INTEGER NOT NULL DEFAULT 0,
  created_at                  TEXT NOT NULL,
  updated_at                  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS template_slides (
  id             TEXT PRIMARY KEY,
  owner_id       TEXT NOT NULL DEFAULT 'default-owner',
  template_id    TEXT NOT NULL,                 -- FK lógica p/ templates
  "index"        INTEGER NOT NULL DEFAULT 0,    -- ordem 1-based
  title          TEXT NOT NULL DEFAULT '',
  body           TEXT NOT NULL DEFAULT '',
  image_path     TEXT,
  image_data_url TEXT,
  width          INTEGER,
  height         INTEGER
);

CREATE INDEX IF NOT EXISTS idx_template_slides_template ON template_slides (template_id);

-- ---------------------------------------------------------------------
-- 6. PLANOS COMERCIAIS V3 (folha A4 / HTML personalizado)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS planos_comerciais (
  id                TEXT PRIMARY KEY,
  owner_id          TEXT NOT NULL DEFAULT 'default-owner',
  code              TEXT NOT NULL,
  name              TEXT NOT NULL,
  subtitle          TEXT NOT NULL DEFAULT '',
  variant           TEXT NOT NULL,            -- 'google' | 'meta' | 'absoluto'
  multi             INTEGER NOT NULL DEFAULT 0,
  tagline           TEXT NOT NULL DEFAULT '',
  price             REAL NOT NULL DEFAULT 0,
  setup             REAL NOT NULL DEFAULT 0,
  assessoria        REAL NOT NULL DEFAULT 0,
  combustivel_google REAL NOT NULL DEFAULT 0,
  combustivel_meta  REAL NOT NULL DEFAULT 0,
  "order"           INTEGER NOT NULL DEFAULT 0,
  is_default        INTEGER NOT NULL DEFAULT 0,
  -- colunas de HTML personalizado (o código ensurePlanosColumns também
  -- adiciona no arranque, com try/catch, se o banco herdado não as tiver):
  custom_html       TEXT,
  html_file_name    TEXT,
  use_custom_html   INTEGER NOT NULL DEFAULT 0,
  doc               TEXT,                     -- JSON (PlanDoc)
  created_at        TEXT NOT NULL,
  updated_at        TEXT NOT NULL
);

-- NOTA: não colocamos ALTER TABLE ADD COLUMN para custom_html/html_file_name/
-- use_custom_html/doc aqui de propósito — elas já vêm no CREATE TABLE. Para
-- um banco legado que JÁ tenha planos_comerciais SEM essas colunas, o app
-- adiciona sozinho via ensurePlanosColumns() no arranque (como o schema.sql
-- também tenta nas suas linhas 703-706).

-- ---------------------------------------------------------------------
-- 7. SNAPSHOTS MENSAIS — KPIs HISTÓRICOS (Fase F4 do plano)
-- ---------------------------------------------------------------------
-- Tabela NOVA das fases Florence. Não existe no schema.sql. Hoje é criada
-- no ar por src/lib/server-db.ts (SNAPSHOT_DDL). Criá-la manualmente
-- garante que a tabela esteja presente mesmo antes do primeiro GET/POST.
CREATE TABLE IF NOT EXISTS monthly_snapshots (
  id                     TEXT PRIMARY KEY,
  owner_id              TEXT NOT NULL DEFAULT 'default-owner',
  month_key             TEXT NOT NULL,         -- 'YYYY-MM'
  mrr                    REAL NOT NULL DEFAULT 0,
  active_count           INTEGER NOT NULL DEFAULT 0,
  total_clients          INTEGER NOT NULL DEFAULT 0,
  new_clients            INTEGER NOT NULL DEFAULT 0,
  churned                INTEGER NOT NULL DEFAULT 0,
  transactional_revenue  REAL NOT NULL DEFAULT 0,
  created_at             TEXT NOT NULL,        -- ISO datetime
  UNIQUE (owner_id, month_key)
);

CREATE INDEX IF NOT EXISTS idx_monthly_snapshots_owner ON monthly_snapshots (owner_id, month_key);

-- ---------------------------------------------------------------------
-- 8. AI SETTINGS (chave NVIDIA NIM + modelo) — configuração de IA
-- ---------------------------------------------------------------------
-- Tabela DEDICADA para a chave NVIDIA. NÃO usamos a `app_settings` pré-
-- existente do app (que guarda theme/privacy/operator com outro schema) —
-- assim a chave de IA fica isolada e nunca colide com a configuração do app.
-- A chave fica SOMENTE no servidor; o cliente recebe apenas { hasKey, model }.
CREATE TABLE IF NOT EXISTS ai_settings (
  id          TEXT PRIMARY KEY,
  owner_id    TEXT NOT NULL DEFAULT 'default-owner',
  key         TEXT NOT NULL,               -- 'nvidia_api_key' | 'nvidia_model'
  value       TEXT,                        -- a chave NUNCA volta ao cliente
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  UNIQUE (owner_id, key)
);

-- ---------------------------------------------------------------------
-- 9. CLASSIFICAÇÕES DE CLIENTE (Análise e Classificação — snapshots)
-- ---------------------------------------------------------------------
-- Cada análise (manual ou IA) grava um snapshot. 1 cliente : N snapshots,
-- de modo que o histórico de classificações fica preservado ao longo do tempo.
CREATE TABLE IF NOT EXISTS client_classifications (
  id          TEXT PRIMARY KEY,
  owner_id    TEXT NOT NULL DEFAULT 'default-owner',
  client_id   TEXT NOT NULL,               -- FK lógica p/ clients.id
  data        TEXT NOT NULL,               -- JSON ClassificationData
  created_at  TEXT NOT NULL                -- ISO datetime
);

CREATE INDEX IF NOT EXISTS idx_client_classifications_client ON client_classifications (client_id);
CREATE INDEX IF NOT EXISTS idx_ai_settings_owner_key ON ai_settings (owner_id, key);

-- =====================================================================
-- FIM — schema2.sql
-- =====================================================================