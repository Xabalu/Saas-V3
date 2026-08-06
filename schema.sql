-- =====================================================================
-- SaaS MÉTODO V3 — Esquema completo de backend (PostgreSQL / Supabase)
-- =====================================================================
-- Espelha fielmente o modelo local (Dexie/IndexedDB) definido em
-- src/lib/db.ts, acrescentando multi-tenancy por usuário (owner_id),
-- Row Level Security, papéis de usuário e índices de performance.
--
-- Ordem obrigatória por tabela:
--   1) CREATE TABLE  2) GRANT  3) ENABLE RLS  4) CREATE POLICY
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. Extensões
-- ---------------------------------------------------------------------
create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- 1. Tipos enumerados (espelham os union types do TypeScript)
-- ---------------------------------------------------------------------
do $$ begin
  create type public.app_role as enum ('admin', 'moderator', 'user');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.stage_key as enum (
    'lead',
    'diagnostico',
    'proposta',
    'proposta_analise',
    'contrato_analise',
    'cliente',
    'upsell',
    'proposta_excluida',
    'proposta_recusada'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.revenue_type as enum ('recurring', 'transactional');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.lifecycle_stage as enum (
    'lead',
    'transactional_customer',
    'recurring_customer',
    'churned'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.template_type as enum ('RN1', 'RN2');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.plano_variant as enum ('google', 'meta', 'absoluto');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------
-- 2. Funções utilitárias
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 3. Perfis de usuário (operadores)
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text,
  operator    text,                       -- nome exibido no seletor de operador
  avatar_url  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

grant select, insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;

alter table public.profiles enable row level security;

create policy "profiles_select_own" on public.profiles
  for select to authenticated using (auth.uid() = id);
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check (auth.uid() = id);
create policy "profiles_update_own" on public.profiles
  for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Cria o perfil automaticamente ao registrar um usuário
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, operator)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- 4. Papéis de usuário (NUNCA guardar role no profile)
-- ---------------------------------------------------------------------
create table if not exists public.user_roles (
  id       uuid primary key default gen_random_uuid(),
  user_id  uuid not null references auth.users(id) on delete cascade,
  role     public.app_role not null,
  unique (user_id, role)
);

grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;

alter table public.user_roles enable row level security;

create policy "user_roles_select_own" on public.user_roles
  for select to authenticated using (auth.uid() = user_id);

-- Security definer: evita recursão de RLS ao checar papéis
create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = _user_id and role = _role
  );
$$;

-- ---------------------------------------------------------------------
-- 5. Nichos (banco de nichos + perguntas de diagnóstico)
-- ---------------------------------------------------------------------
create table if not exists public.niches (
  id                   uuid primary key default gen_random_uuid(),
  owner_id             uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name                 text not null,
  slug                 text not null,
  description          text,
  raw_markdown         text,
  system_instructions  text,
  -- NicheQuestion[]: { id, title, body, enabled, order, questionNumber, slideNumber }
  questions            jsonb not null default '[]'::jsonb,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (owner_id, slug)
);

grant select, insert, update, delete on public.niches to authenticated;
grant all on public.niches to service_role;

alter table public.niches enable row level security;

create policy "niches_all_own" on public.niches
  for all to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

create index if not exists idx_niches_owner on public.niches (owner_id);
create index if not exists idx_niches_name  on public.niches (owner_id, name);

create trigger trg_niches_updated_at
  before update on public.niches
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 6. Colunas do Kanban (pipeline configurável)
-- ---------------------------------------------------------------------
create table if not exists public.pipeline_columns (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null default auth.uid() references auth.users(id) on delete cascade,
  key        public.stage_key not null,
  label      text not null,
  color      text not null default '#c5a880',
  "order"    integer not null default 0,
  created_at timestamptz not null default now(),
  unique (owner_id, key)
);

grant select, insert, update, delete on public.pipeline_columns to authenticated;
grant all on public.pipeline_columns to service_role;

alter table public.pipeline_columns enable row level security;

create policy "pipeline_columns_all_own" on public.pipeline_columns
  for all to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

create index if not exists idx_pipeline_columns_order
  on public.pipeline_columns (owner_id, "order");

-- ---------------------------------------------------------------------
-- 7. Clientes (cards do Kanban)
-- ---------------------------------------------------------------------
create table if not exists public.clients (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null default auth.uid() references auth.users(id) on delete cascade,

  -- identificação
  name             text not null,
  company          text,
  whatsapp         text,
  email            text,
  cpf_cnpj         text,
  city             text,
  uf               char(2),

  -- posição no funil
  stage            public.stage_key not null default 'lead',
  niche_id         uuid references public.niches(id) on delete set null,
  "order"          integer not null default 0,

  -- valores comerciais
  estimated_value  numeric(12,2),
  proposal_value   numeric(12,2),
  closed_value     numeric(12,2),

  -- natureza da receita
  revenue_type     public.revenue_type not null default 'recurring',
  lifecycle_stage  public.lifecycle_stage not null default 'lead',
  one_off_value    numeric(12,2),
  one_off_service  text,
  one_off_at       timestamptz,
  upsell_due_at    timestamptz,

  responsible      text,
  reason           text,

  -- dados estruturados da conta (ficha técnica de clientes de fato)
  account_data     jsonb default '{}'::jsonb,

  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),

  constraint clients_values_non_negative check (
    coalesce(estimated_value, 0) >= 0 and
    coalesce(proposal_value, 0)  >= 0 and
    coalesce(closed_value, 0)    >= 0 and
    coalesce(one_off_value, 0)   >= 0
  )
);

grant select, insert, update, delete on public.clients to authenticated;
grant all on public.clients to service_role;

alter table public.clients enable row level security;

create policy "clients_all_own" on public.clients
  for all to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

create index if not exists idx_clients_owner_stage on public.clients (owner_id, stage, "order");
create index if not exists idx_clients_niche       on public.clients (niche_id);
create index if not exists idx_clients_lifecycle   on public.clients (owner_id, lifecycle_stage);
create index if not exists idx_clients_one_off_at  on public.clients (owner_id, one_off_at);
create index if not exists idx_clients_upsell_due  on public.clients (owner_id, upsell_due_at);

create trigger trg_clients_updated_at
  before update on public.clients
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 8. Histórico de movimentações (auditoria dos cards)
-- ---------------------------------------------------------------------
create table if not exists public.client_history (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id  uuid not null references public.clients(id) on delete cascade,
  operator   text not null default '',
  action     text not null,
  from_stage public.stage_key,
  to_stage   public.stage_key,
  delta      jsonb not null default '{}'::jsonb,
  at         timestamptz not null default now()
);

grant select, insert on public.client_history to authenticated;
grant all on public.client_history to service_role;

alter table public.client_history enable row level security;

create policy "client_history_select_own" on public.client_history
  for select to authenticated using (auth.uid() = owner_id);
create policy "client_history_insert_own" on public.client_history
  for insert to authenticated with check (auth.uid() = owner_id);

create index if not exists idx_client_history_client on public.client_history (client_id, at desc);
create index if not exists idx_client_history_owner  on public.client_history (owner_id, at desc);

-- Registra automaticamente a mudança de estágio
create or replace function public.log_client_stage_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.stage is distinct from old.stage then
    insert into public.client_history (owner_id, client_id, operator, action, from_stage, to_stage)
    values (new.owner_id, new.id, coalesce(new.responsible, ''), 'stage_change', old.stage, new.stage);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_clients_stage_history on public.clients;
create trigger trg_clients_stage_history
  after update of stage on public.clients
  for each row execute function public.log_client_stage_change();

-- ---------------------------------------------------------------------
-- 9. Templates de apresentação (RN1 / RN2) e slides
-- ---------------------------------------------------------------------
create table if not exists public.templates (
  id                          uuid primary key default gen_random_uuid(),
  owner_id                    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  type                        public.template_type not null,
  name                        text not null,
  source_file_name            text,
  is_default                  boolean not null default false,
  question_insert_after_slide integer not null default 0,
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now()
);

grant select, insert, update, delete on public.templates to authenticated;
grant all on public.templates to service_role;

alter table public.templates enable row level security;

create policy "templates_all_own" on public.templates
  for all to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

-- Apenas um template padrão por tipo, por operador
create unique index if not exists uq_templates_default_per_type
  on public.templates (owner_id, type) where is_default;

create index if not exists idx_templates_owner_type on public.templates (owner_id, type);

create trigger trg_templates_updated_at
  before update on public.templates
  for each row execute function public.set_updated_at();

create table if not exists public.template_slides (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  template_id    uuid not null references public.templates(id) on delete cascade,
  index          integer not null default 0,     -- ordem 1-based do arquivo original
  title          text not null default '',
  body           text not null default '',
  -- caminho no Storage (bucket "slides"); evita inflar a linha com Data URLs
  image_path     text,
  image_data_url text,
  width          integer,
  height         integer
);

grant select, insert, update, delete on public.template_slides to authenticated;
grant all on public.template_slides to service_role;

alter table public.template_slides enable row level security;

create policy "template_slides_all_own" on public.template_slides
  for all to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

create index if not exists idx_template_slides_template
  on public.template_slides (template_id, index);

-- ---------------------------------------------------------------------
-- 10. Planos de escopo (legado simples)
-- ---------------------------------------------------------------------
create table if not exists public.planos_escopos (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null,
  description text not null default '',
  price       numeric(12,2) not null default 0,
  is_default  boolean not null default false,
  created_at  timestamptz not null default now()
);

grant select, insert, update, delete on public.planos_escopos to authenticated;
grant all on public.planos_escopos to service_role;

alter table public.planos_escopos enable row level security;

create policy "planos_escopos_all_own" on public.planos_escopos
  for all to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

create unique index if not exists uq_planos_escopos_default
  on public.planos_escopos (owner_id) where is_default;

-- ---------------------------------------------------------------------
-- 11. Planos comerciais V3 (Propostas V3 / folha A4 editável)
-- ---------------------------------------------------------------------
create table if not exists public.planos_comerciais (
  id                 uuid primary key default gen_random_uuid(),
  owner_id           uuid not null default auth.uid() references auth.users(id) on delete cascade,
  code               text not null,
  name               text not null,
  subtitle           text not null default '',
  variant            public.plano_variant not null,
  multi              boolean not null default false,
  tagline            text not null default '',
  price              numeric(12,2) not null default 0,
  setup              numeric(12,2) not null default 0,
  assessoria         numeric(12,2) not null default 0,
  combustivel_google numeric(12,2) not null default 0,
  combustivel_meta   numeric(12,2) not null default 0,
  "order"            integer not null default 0,
  is_default         boolean not null default false,

  -- HTML personalizado (tokens {{cliente}}, {{mensalidade}}, {{setup}}…)
  custom_html        text,
  html_file_name     text,
  use_custom_html    boolean not null default false,

  -- Conteúdo estruturado da folha A4 (PlanDoc — src/lib/plan-doc.ts)
  doc                jsonb,

  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (owner_id, code)
);

grant select, insert, update, delete on public.planos_comerciais to authenticated;
grant all on public.planos_comerciais to service_role;

alter table public.planos_comerciais enable row level security;

create policy "planos_comerciais_all_own" on public.planos_comerciais
  for all to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

create unique index if not exists uq_planos_comerciais_default
  on public.planos_comerciais (owner_id) where is_default;

create index if not exists idx_planos_comerciais_order
  on public.planos_comerciais (owner_id, "order");

create trigger trg_planos_comerciais_updated_at
  before update on public.planos_comerciais
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 12. Propostas emitidas (snapshot imutável enviado ao cliente)
-- ---------------------------------------------------------------------
create table if not exists public.proposals (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id   uuid references public.clients(id) on delete set null,
  plano_id    uuid references public.planos_comerciais(id) on delete set null,
  client_name text not null default '',
  total_value numeric(12,2) not null default 0,
  setup_value numeric(12,2) not null default 0,
  -- cópia congelada do PlanDoc/HTML no momento da emissão
  snapshot    jsonb not null default '{}'::jsonb,
  status      text not null default 'draft'
              check (status in ('draft', 'sent', 'accepted', 'refused', 'expired')),
  sent_at     timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

grant select, insert, update, delete on public.proposals to authenticated;
grant all on public.proposals to service_role;

alter table public.proposals enable row level security;

create policy "proposals_all_own" on public.proposals
  for all to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

create index if not exists idx_proposals_client on public.proposals (client_id, created_at desc);
create index if not exists idx_proposals_owner  on public.proposals (owner_id, created_at desc);

create trigger trg_proposals_updated_at
  before update on public.proposals
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 13. Sessões de apresentação (Modo Palco)
-- ---------------------------------------------------------------------
create table if not exists public.presentation_sessions (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id     uuid references public.clients(id) on delete set null,
  template_id   uuid references public.templates(id) on delete set null,
  meeting_type  public.template_type not null default 'RN1',
  started_at    timestamptz not null default now(),
  ended_at      timestamptz,
  duration_ms   integer,
  last_slide    integer not null default 0,
  notes         text,
  privacy_mode  boolean not null default true
);

grant select, insert, update, delete on public.presentation_sessions to authenticated;
grant all on public.presentation_sessions to service_role;

alter table public.presentation_sessions enable row level security;

create policy "presentation_sessions_all_own" on public.presentation_sessions
  for all to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

create index if not exists idx_sessions_owner  on public.presentation_sessions (owner_id, started_at desc);
create index if not exists idx_sessions_client on public.presentation_sessions (client_id, started_at desc);

-- ---------------------------------------------------------------------
-- 14. Configurações do operador (settings-store / privacy-store)
-- ---------------------------------------------------------------------
create table if not exists public.app_settings (
  owner_id                uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  theme                   text not null default 'dark',
  privacy_auto_reenable   boolean not null default true,
  privacy_timeout_seconds integer not null default 15 check (privacy_timeout_seconds between 5 and 600),
  ask_stage_mode_on_start boolean not null default true,
  operator_name           text,
  extras                  jsonb not null default '{}'::jsonb,
  updated_at              timestamptz not null default now()
);

grant select, insert, update on public.app_settings to authenticated;
grant all on public.app_settings to service_role;

alter table public.app_settings enable row level security;

create policy "app_settings_all_own" on public.app_settings
  for all to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

create trigger trg_app_settings_updated_at
  before update on public.app_settings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 15. Views analíticas (Dashboard executivo)
-- ---------------------------------------------------------------------
-- MRR = soma dos contratos recorrentes ativos
create or replace view public.v_mrr
with (security_invoker = true) as
select
  owner_id,
  sum(coalesce(closed_value, proposal_value, 0))::numeric(14,2) as mrr,
  count(*)                                                      as active_clients
from public.clients
where stage = 'cliente' and revenue_type = 'recurring'
group by owner_id;

-- Receita transacional (iscas/tripwire) por mês
create or replace view public.v_transactional_revenue
with (security_invoker = true) as
select
  owner_id,
  date_trunc('month', one_off_at) as month,
  sum(coalesce(one_off_value, 0))::numeric(14,2) as revenue,
  count(*) as deals
from public.clients
where revenue_type = 'transactional' and one_off_at is not null
group by owner_id, date_trunc('month', one_off_at);

-- Distribuição do funil por estágio
create or replace view public.v_pipeline_summary
with (security_invoker = true) as
select
  owner_id,
  stage,
  count(*) as total,
  sum(coalesce(estimated_value, proposal_value, closed_value, 0))::numeric(14,2) as pipeline_value
from public.clients
group by owner_id, stage;

grant select on public.v_mrr, public.v_transactional_revenue, public.v_pipeline_summary to authenticated;

-- ---------------------------------------------------------------------
-- 16. Storage — arquivos de templates (PDF/PPTX) e slides renderizados
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('templates', 'templates', false)
on conflict (id) do nothing;

create policy "templates_storage_select_own" on storage.objects
  for select to authenticated
  using (bucket_id = 'templates' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "templates_storage_insert_own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'templates' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "templates_storage_update_own" on storage.objects
  for update to authenticated
  using (bucket_id = 'templates' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "templates_storage_delete_own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'templates' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------------
-- 17. Sementes por operador (colunas do Kanban + Tabela Oficial V3)
-- ---------------------------------------------------------------------
-- Sem dados fictícios de clientes/nichos/templates: apenas a estrutura
-- operacional mínima, idêntica a DEFAULT_COLUMNS e DEFAULT_PLANOS_V3.
create or replace function public.seed_workspace(_owner uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.pipeline_columns (owner_id, key, label, color, "order") values
    (_owner, 'lead',              'QUALIFICAÇÃO',      '#c5a880', 0),
    (_owner, 'diagnostico',       'REU. DIAGNÓSTICO',  '#3b82f6', 1),
    (_owner, 'proposta',          'REU. PROPOSTA',     '#8b5cf6', 2),
    (_owner, 'proposta_analise',  'ANÁLISE PPT',       '#f59e0b', 3),
    (_owner, 'contrato_analise',  'ANÁLISE CTT',       '#f97316', 4),
    (_owner, 'cliente',           'CLIENTE ATIVO',     '#10b981', 5),
    (_owner, 'upsell',            'FILA DE UPSELL',    '#eab308', 6),
    (_owner, 'proposta_excluida', 'PPT EXCLUÍDA',      '#64748b', 7),
    (_owner, 'proposta_recusada', 'PPT RECUSADA',      '#ef4444', 8)
  on conflict (owner_id, key) do nothing;

  insert into public.planos_comerciais
    (owner_id, code, name, subtitle, variant, multi, tagline, price, setup, assessoria,
     combustivel_google, combustivel_meta, "order", is_default) values
    (_owner, 'PLANO 10', 'V3 Google Dominante',                'Unidade Individual',              'google',   false, 'Exclusivo Google Ads',                1897, 1500,  997,  900,    0, 0, false),
    (_owner, 'PLANO 11', 'V3 Google Dominante Multiunidade',   'Matriz + 1 Unidade',              'google',   true,  'Exclusivo Google Ads (Multiunidade)', 3467, 2500, 1867, 1600,    0, 1, false),
    (_owner, 'PLANO 20', 'V3 Meta Dominante',                  'Unidade Individual',              'meta',     false, 'Exclusivo Meta Ads',                  1897, 1500,  997,    0,  900, 2, false),
    (_owner, 'PLANO 21', 'V3 Meta Dominante',                  'Multiunidade (Matriz + 1 Unidade)','meta',    true,  'Exclusivo Meta Ads (Multiunidade)',   3467, 2500, 1867,    0, 1600, 3, false),
    (_owner, 'PLANO 01', 'V3 Absoluto Dominante',              'Unidade Individual',              'absoluto', false, 'Google + Meta (Unidade Única)',       3467, 2500, 1867,  800,  800, 4, true),
    (_owner, 'PLANO 02', 'V3 Absoluto Dominante Multiunidade', 'Matriz + 1 Unidade',              'absoluto', true,  'Google + Meta (Multiunidade)',        6607, 4500, 3467, 1600, 1600, 5, false)
  on conflict (owner_id, code) do nothing;

  insert into public.app_settings (owner_id) values (_owner)
  on conflict (owner_id) do nothing;
end;
$$;

revoke all on function public.seed_workspace(uuid) from public, anon;
grant execute on function public.seed_workspace(uuid) to service_role;

-- Executa a semeadura no primeiro login
create or replace function public.handle_new_user_workspace()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.seed_workspace(new.id);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_workspace on auth.users;
create trigger on_auth_user_created_workspace
  after insert on auth.users
  for each row execute function public.handle_new_user_workspace();

-- =====================================================================
-- MIGRAÇÃO DE COLUNAS — PLANOS COMERCIAIS
-- =====================================================================

-- 1. Se estiver utilizando Turso / SQLite (banco principal do aplicativo):
ALTER TABLE clients ADD COLUMN account_data TEXT;
ALTER TABLE planos_comerciais ADD COLUMN custom_html TEXT;
ALTER TABLE planos_comerciais ADD COLUMN html_file_name TEXT;
ALTER TABLE planos_comerciais ADD COLUMN use_custom_html INTEGER DEFAULT 0;
ALTER TABLE planos_comerciais ADD COLUMN doc TEXT;

-- 2. Se estiver utilizando PostgreSQL / Supabase:
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS account_data jsonb default '{}'::jsonb;
ALTER TABLE public.planos_comerciais ADD COLUMN IF NOT EXISTS custom_html text;
ALTER TABLE public.planos_comerciais ADD COLUMN IF NOT EXISTS html_file_name text;
ALTER TABLE public.planos_comerciais ADD COLUMN IF NOT EXISTS use_custom_html boolean default false;
ALTER TABLE public.planos_comerciais ADD COLUMN IF NOT EXISTS doc jsonb;

-- =====================================================================
-- FIM DO ESQUEMA
-- =====================================================================
