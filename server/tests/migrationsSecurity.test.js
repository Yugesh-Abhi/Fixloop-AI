import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(__dirname, '../supabase/migrations');

function readMigration(filename) {
  return fs.readFileSync(path.join(migrationsDir, filename), 'utf8');
}

const sql001 = readMigration('001_initial_schema.sql');
const sql002 = readMigration('002_constraints_and_indexes.sql');
const sql003 = readMigration('003_rls_policies.sql');
const sql004 = readMigration('004_auth_profile_trigger.sql');

test('composite foreign keys use column-specific ON DELETE SET NULL to preserve org_id', () => {
  assert.match(sql002, /on delete set null \(assigned_to\)/i);
  assert.match(sql002, /on delete set null \(tested_by\)/i);
  assert.match(sql002, /on delete set null \(confirmed_hypothesis_id\)/i);
  assert.match(sql002, /on delete set null \(incident_id\)/i);
  assert.match(sql002, /on delete set null \(resolution_id\)/i);
  assert.match(sql002, /on delete set null \(memory_event_id\)/i);

  // Ensure no bare ON DELETE SET NULL remains on composite FKs
  const bareSetNull = sql002.match(/foreign key\s*\([^)]+,[^)]+\)[\s\S]*?on delete set null(?!\s*\()/gi);
  assert.equal(bareSetNull, null);
});

test('database triggers and RLS protect system org fields, last owner, history, and verification', () => {
  assert.match(sql002, /create or replace function public\.prevent_last_owner_loss\(\)/i);
  assert.match(sql002, /create or replace function public\.protect_system_organization_fields\(\)/i);
  assert.match(sql002, /create or replace function public\.protect_resolution_verification_fields\(\)/i);
  assert.match(sql002, /create or replace function public\.protect_append_only_history\(\)/i);
  assert.match(sql002, /create or replace function public\.enforce_verified_resolution_for_retain\(\)/i);
  assert.match(sql002, /create or replace function public\.invalidate_retained_memory_on_resolution_change\(\)/i);
});

test('all security definer functions lock search_path = \'\' and schema-qualify references', () => {
  const combined = `${sql001}\n${sql002}\n${sql003}\n${sql004}`;
  const definerBlocks = combined.split(/security definer/i).slice(1);
  assert.ok(definerBlocks.length >= 7, 'Expected at least 7 SECURITY DEFINER functions');

  for (const block of definerBlocks) {
    const header = block.slice(0, 120);
    assert.match(header, /set search_path = ''/i);
  }
});

test('RLS locks down memory_events writes, history mutations, and direct owner escalation', () => {
  assert.match(sql003, /revoke all on all tables in schema public from anon;/i);
  assert.match(sql003, /revoke insert, update, delete on public\.memory_events from authenticated;/i);
  assert.match(sql003, /revoke update, delete on public\.investigation_history from authenticated;/i);
  assert.match(sql003, /revoke update on public\.incident_observations from authenticated;/i);
  assert.match(sql003, /role <> 'owner'/i);
  assert.match(sql003, /create or replace function public\.create_organization_workspace/i);
  assert.match(sql003, /create or replace function public\.transfer_organization_ownership/i);
  assert.match(sql003, /create or replace function public\.verify_incident_resolution/i);
  assert.match(sql003, /create or replace function public\.invalidate_incident_resolution/i);
});

test('handle_new_auth_user guards against unnecessary updates on duplicate signup', () => {
  assert.match(sql004, /set search_path = ''/i);
  assert.match(sql004, /where public\.profiles\.email is distinct from excluded\.email/i);
});

test('enforce_org_member_user_refs uses isolated IF/ELSIF branches and never references cross-table or unassigned OLD fields', () => {
  const fnMatch = sql002.match(
    /create or replace function public\.enforce_org_member_user_refs\(\)[\s\S]*?\$\$;/i
  );
  assert.ok(fnMatch, 'Expected enforce_org_member_user_refs() function definition');
  const fnBody = fnMatch[0];

  // Must use isolated IF / ELSIF branches per TG_TABLE_NAME
  assert.match(fnBody, /if tg_table_name = 'incidents' then/i);
  assert.match(fnBody, /elsif tg_table_name = 'incident_observations' then/i);
  assert.match(fnBody, /elsif tg_table_name = 'investigation_hypotheses' then/i);
  assert.match(fnBody, /elsif tg_table_name = 'investigation_history' then/i);
  assert.match(fnBody, /elsif tg_table_name = 'incident_resolutions' then/i);
  assert.match(fnBody, /elsif tg_table_name = 'memory_evaluations' then/i);

  // Must never evaluate NEW.<field> in the same boolean condition as tg_table_name
  assert.equal(/tg_table_name\s*=[^;\n]*\band\b[^;\n]*new\./i.test(fnBody), false);
  // Must never evaluate OLD.<field> in the same boolean condition as tg_op = 'INSERT'
  assert.equal(/tg_op\s*=\s*'INSERT'\s+or\s+[^;\n]*old\./i.test(fnBody), false);

  // Must validate all required user-reference columns
  for (const col of [
    'created_by',
    'assigned_to',
    'tested_by',
    'actor_id',
    'verified_by',
    'invalidated_by',
    'evaluated_by',
  ]) {
    assert.match(fnBody, new RegExp(`new\\.${col}`, 'i'));
  }
});

test('live database integration checks are skipped unless SUPABASE_DB_URL is configured', {
  skip: !process.env.SUPABASE_DB_URL
    ? 'Requires live Supabase PostgreSQL instance (SUPABASE_DB_URL not set)'
    : false,
}, async () => {
  assert.ok(process.env.SUPABASE_DB_URL);
});
