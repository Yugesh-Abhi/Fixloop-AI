-- 001_initial_schema.sql
-- FixLoop AI — Phase 2 Step 1.1: Core Supabase PostgreSQL Schema (Hardened)
-- Separates operational application data (Supabase) from agentic persistent memory (Hindsight).

create extension if not exists "pgcrypto";

-- Shared updated_at trigger helper (locked search_path)
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. User Profiles (mirrors auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 2. Organizations / Workspaces (Tenant Boundary + Provisioning Lifecycle)
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  hindsight_bank_id text not null unique,
  provisioning_status text not null default 'pending',
  provisioning_error text,
  provisioned_at timestamptz,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_organizations_updated_at on public.organizations;
create trigger trg_organizations_updated_at
  before update on public.organizations
  for each row execute function public.set_updated_at();

-- 3. Organization Memberships (RBAC)
create table if not exists public.organization_members (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null,
  created_at timestamptz not null default now()
);

-- 4. Software Incidents
create table if not exists public.incidents (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  incident_key text not null,
  title text not null,
  service_name text not null,
  environment text not null,
  severity text not null,
  status text not null default 'open',
  summary text not null,
  deployment_ref text,
  created_by uuid not null references public.profiles(id),
  assigned_to uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz
);

drop trigger if exists trg_incidents_updated_at on public.incidents;
create trigger trg_incidents_updated_at
  before update on public.incidents
  for each row execute function public.set_updated_at();

-- 5. Incident Observations & Logs (Immutable Evidence)
create table if not exists public.incident_observations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  incident_id uuid not null,
  observation_type text not null,
  source text,
  content text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

-- 6. Investigation Hypotheses (Supports Active & Failed Investigation Awareness)
create table if not exists public.investigation_hypotheses (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  incident_id uuid not null,
  statement text not null,
  status text not null default 'proposed',
  evidence_summary text,
  failure_reason text,
  tested_by uuid,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_hypotheses_updated_at on public.investigation_hypotheses;
create trigger trg_hypotheses_updated_at
  before update on public.investigation_hypotheses
  for each row execute function public.set_updated_at();

-- 7. Investigation History (Append-Only Audit Timeline)
create table if not exists public.investigation_history (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  incident_id uuid not null,
  actor_id uuid references public.profiles(id) on delete set null,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 8. Verified Root Causes & Resolutions (1:1 per Incident)
create table if not exists public.incident_resolutions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  incident_id uuid not null,
  root_cause text not null,
  resolution_steps text not null,
  preventive_actions text,
  confirmed_hypothesis_id uuid,
  verification_status text not null default 'draft',
  verified_by uuid references public.profiles(id) on delete set null,
  verified_at timestamptz,
  invalidated_by uuid references public.profiles(id) on delete set null,
  invalidated_at timestamptz,
  invalidation_reason text,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_resolutions_updated_at on public.incident_resolutions;
create trigger trg_resolutions_updated_at
  before update on public.incident_resolutions
  for each row execute function public.set_updated_at();

-- 9. Hindsight Memory Operations & Idempotency Tracking
create table if not exists public.memory_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  incident_id uuid,
  resolution_id uuid,
  event_kind text not null,
  idempotency_key text not null,
  payload_hash text,
  hindsight_bank_id text not null,
  hindsight_ref_id text,
  status text not null default 'pending',
  attempt_count integer not null default 1,
  last_attempted_at timestamptz not null default now(),
  completed_at timestamptz,
  invalidated_at timestamptz,
  invalidation_reason text,
  query_or_summary text,
  error_message text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_memory_events_updated_at on public.memory_events;
create trigger trg_memory_events_updated_at
  before update on public.memory_events
  for each row execute function public.set_updated_at();

-- 10. Memory Evaluations (Usefulness & Accuracy Feedback)
create table if not exists public.memory_evaluations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  incident_id uuid not null,
  memory_event_id uuid,
  recalled_item_ref text not null,
  rating text not null,
  notes text,
  evaluated_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);
