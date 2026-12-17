# FixLoop AI — Supabase Database Setup (Phase 2 Step 1.1 Hardened)

This directory contains the hardened PostgreSQL schema, composite tenant-isolation constraints, Row Level Security (RLS) policies, controlled workflow RPCs, and auth profile trigger for FixLoop AI.

## Data Separation & Security Guarantees

- **Supabase (PostgreSQL)**: Operational source of truth for user profiles, organizations (with explicit `pending` / `succeeded` / `failed` provisioning states), RBAC memberships, software incidents, immutable observations/logs, investigation hypotheses (with terminal `disproven` / `abandoned` failure reasons), append-only `investigation_history`, verified/invalidated resolutions, and Hindsight operation/evaluation logs (`memory_events`, `memory_evaluations`).
- **Vectorize Hindsight**: Persistent engineering memory bank (`organizations.hindsight_bank_id`), accessed **exclusively from the Express backend** using `HINDSIGHT_API_KEY`.
  - Ordinary `authenticated` users have `SELECT`-only access on `memory_events`.
  - Database trigger `enforce_verified_resolution_for_retain()` ensures only explicitly `verified` resolutions can enter `retain` memory events.
  - Database triggers `invalidate_retained_memory_on_resolution_change()` and `invalidate_retained_memory_on_source_delete()` automatically mark retained `memory_events` as `invalidated` if the source resolution is invalidated, rejected, or deleted.
  - Column-specific `ON DELETE SET NULL (<col>)` preserves `org_id` on nullable composite foreign keys (requires PostgreSQL 15+, standard on Supabase).

---

## Migration Order

Run the SQL files in exact numerical order in the **Supabase Dashboard → SQL Editor** (or via Supabase CLI if linked):

1. `migrations/001_initial_schema.sql` — Core tables and `updated_at` triggers.
2. `migrations/002_constraints_and_indexes.sql` — Composite `(org_id, ...)` foreign keys with column-specific `ON DELETE SET NULL`, domain checks, immutability/last-owner/trust-gate triggers, idempotency indexes, and query indexes.
3. `migrations/003_rls_policies.sql` — Locked `search_path = ''` membership helpers (`is_org_member`, `has_org_role`), least-privilege table/column grants, strict RLS policies, and controlled `SECURITY DEFINER` RPCs (`create_organization_workspace`, `update_organization_provisioning`, `transfer_organization_ownership`, `verify_incident_resolution`, `invalidate_incident_resolution`).
4. `migrations/004_auth_profile_trigger.sql` — Hardened `on_auth_user_created` profile sync trigger.

---

## Verification

1. **Confirm RLS is enabled across all 10 tables**:
   ```sql
   select tablename, rowsecurity
   from pg_tables
   where schemaname = 'public'
   order by tablename;
   ```
2. **Run the PostgreSQL Security & Integrity Verification Script**:
   Paste and execute `tests/security_and_integrity.sql` in Supabase SQL Editor (runs inside `BEGIN ... ROLLBACK` so no test data persists). It verifies all 10 tenant-isolation, RBAC, last-owner, verification, retention trust-gate, and immutability checks.

---

## Required Environment Variables

### Backend (`server/.env`)
- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SECRET_KEY` (**server-only**, never expose to `client/`, API responses, or logs)

### Frontend (`client/.env`)
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

*(Leave `HINDSIGHT_API_URL` and `HINDSIGHT_API_KEY` blank until the Hindsight integration step.)*

---

## Live Incident Smoke Test & Cleanup Behavior

Run `npm run smoke:incidents` inside `server/` after populating `server/.env`:
- Point `SMOKE_TEST_ORG_ID` to a **dedicated non-production test organization** so synthetic incidents remain isolated from real workspaces.
- To preserve the strict append-only guarantee on `public.investigation_history` (`REVOKE DELETE` + `protect_append_only_history()`), the smoke test performs **non-destructive cleanup** by transitioning the synthetic incident to `status = 'closed'` via `PATCH /api/v1/incidents/:id` rather than deleting incidents or altering audit history.
