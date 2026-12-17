import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { getServiceSupabaseClient } from '../src/config/supabase.js';

/**
 * FixLoop AI — Phase 2 Real-Environment Integration Verification
 *
 * Security invariants:
 * - Service-role/secret client is used ONLY to create & delete ephemeral auth.users test accounts
 *   and clean up ephemeral test organizations in `finally`.
 * - ALL API calls (/api/v1/me, /api/v1/orgs, /api/v1/incidents) run through the real Express
 *   app using request-scoped publishable-key + user-JWT Supabase clients under active RLS.
 * - Never prints passwords, secret keys, publishable keys, or access tokens.
 */

const checks = [];
const allResponseBodies = [];

function record(name, status, httpStatus = null, detail = '') {
  checks.push({ name, status, httpStatus, detail });
  const statusPart = httpStatus !== null ? ` [HTTP ${httpStatus}]` : '';
  const detailPart = detail ? ` — ${detail}` : '';
  console.log(`[${status}] ${name}${statusPart}${detailPart}`);
}

async function callApi(baseUrl, path, { method = 'GET', token, orgId, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (orgId) headers['X-Organization-Id'] = orgId;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  allResponseBodies.push(text);
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }

  return { status: res.status, json, text };
}

async function main() {
  if (!env.supabaseUrl || !env.supabasePublishableKey || !env.supabaseSecretKey) {
    console.error(
      'Missing required server/.env keys (SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY).'
    );
    process.exitCode = 1;
    return;
  }

  const serviceClient = getServiceSupabaseClient();
  const publishableAuthClient = createClient(env.supabaseUrl, env.supabasePublishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  const createdUserIds = [];
  const createdOrgIds = [];
  let server = null;
  let user1Token = null;
  let user2Token = null;

  const runSuffix = `${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  const user1Email = `fixloop.verify.u1.${runSuffix}@example.com`;
  const user2Email = `fixloop.verify.u2.${runSuffix}@example.com`;
  const user1Password = crypto.randomBytes(24).toString('hex');
  const user2Password = crypto.randomBytes(24).toString('hex');

  try {
    // 1. Provision two dedicated ephemeral test users and sign in with publishable key for real JWTs
    const { data: u1Create, error: u1Err } = await serviceClient.auth.admin.createUser({
      email: user1Email,
      password: user1Password,
      email_confirm: true,
      user_metadata: { full_name: 'Phase2 Verify User1' },
    });
    if (u1Err || !u1Create?.user?.id) {
      record('1. Authenticate dedicated test users', 'FAIL', null, u1Err?.message || 'User 1 create failed');
      process.exitCode = 1;
      return;
    }
    createdUserIds.push(u1Create.user.id);

    const { data: u2Create, error: u2Err } = await serviceClient.auth.admin.createUser({
      email: user2Email,
      password: user2Password,
      email_confirm: true,
      user_metadata: { full_name: 'Phase2 Verify User2' },
    });
    if (u2Err || !u2Create?.user?.id) {
      record('1. Authenticate dedicated test users', 'FAIL', null, u2Err?.message || 'User 2 create failed');
      process.exitCode = 1;
      return;
    }
    createdUserIds.push(u2Create.user.id);

    const { data: s1, error: s1Err } = await publishableAuthClient.auth.signInWithPassword({
      email: user1Email,
      password: user1Password,
    });
    const { data: s2, error: s2Err } = await publishableAuthClient.auth.signInWithPassword({
      email: user2Email,
      password: user2Password,
    });

    if (s1Err || !s1?.session?.access_token || s2Err || !s2?.session?.access_token) {
      record(
        '1. Authenticate dedicated test users',
        'FAIL',
        null,
        s1Err?.message || s2Err?.message || 'Sign-in failed'
      );
      process.exitCode = 1;
      return;
    }
    user1Token = s1.session.access_token;
    user2Token = s2.session.access_token;
    record('1. Authenticate dedicated test users', 'PASS', null, 'Obtained real Supabase user JWTs');

    // Boot real Express app on ephemeral local port
    const app = createApp();
    server = await new Promise((resolve) => {
      const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
    });
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}/api/v1`;

    // 2. GET /api/v1/me (initial)
    const meInitial = await callApi(baseUrl, '/me', { token: user1Token });
    if (
      meInitial.status === 200 &&
      meInitial.json?.ok === true &&
      meInitial.json?.data?.user?.id === u1Create.user.id &&
      meInitial.json?.data?.profile?.id === u1Create.user.id &&
      Array.isArray(meInitial.json?.data?.organizations) &&
      meInitial.json.data.organizations.length === 0
    ) {
      record('2. GET /api/v1/me (initial profile + empty orgs)', 'PASS', meInitial.status);
    } else {
      record(
        '2. GET /api/v1/me (initial profile + empty orgs)',
        'FAIL',
        meInitial.status,
        meInitial.json?.error?.message || 'Unexpected /me payload'
      );
      process.exitCode = 1;
      return;
    }

    // 3a. GET /api/v1/orgs (initial empty)
    const orgsInitial = await callApi(baseUrl, '/orgs', { token: user1Token });
    if (
      orgsInitial.status === 200 &&
      Array.isArray(orgsInitial.json?.data?.organizations) &&
      orgsInitial.json.data.organizations.length === 0
    ) {
      record('3a. GET /api/v1/orgs (initial empty)', 'PASS', orgsInitial.status);
    } else {
      record('3a. GET /api/v1/orgs (initial empty)', 'FAIL', orgsInitial.status);
      process.exitCode = 1;
    }

    // 4 & 5 & 8. POST /api/v1/orgs via RPC + atomic owner + pending provisioning_status
    const org1Slug = `verify-org-1-${runSuffix}`.toLowerCase();
    const createOrg1 = await callApi(baseUrl, '/orgs', {
      method: 'POST',
      token: user1Token,
      body: { name: 'Verify Workspace Alpha', slug: org1Slug },
    });

    const org1 = createOrg1.json?.data?.organization;
    if (createOrg1.status === 201 && org1?.id) {
      createdOrgIds.push(org1.id);
      record('4. POST /api/v1/orgs (RPC creation)', 'PASS', createOrg1.status, `org_id=${org1.id}`);
    } else {
      record(
        '4. POST /api/v1/orgs (RPC creation)',
        'FAIL',
        createOrg1.status,
        createOrg1.json?.error?.message || 'Create failed'
      );
      process.exitCode = 1;
      return;
    }

    // Verify owner membership atomically via GET /api/v1/me and GET /api/v1/orgs
    const meAfter = await callApi(baseUrl, '/me', { token: user1Token });
    const orgsAfter = await callApi(baseUrl, '/orgs', { token: user1Token });
    const orgFromList = orgsAfter.json?.data?.organizations?.find((o) => o.id === org1.id);
    const orgFromMe = meAfter.json?.data?.organizations?.find((o) => o.id === org1.id);

    if (
      org1.role === 'owner' &&
      orgFromList?.role === 'owner' &&
      orgFromMe?.role === 'owner' &&
      orgsAfter.json?.data?.organizations?.length === 1
    ) {
      record('3b. GET /api/v1/orgs (returns User 1 org only)', 'PASS', orgsAfter.status);
      record('5. Atomic owner membership verified', 'PASS', meAfter.status);
    } else {
      record('3b. GET /api/v1/orgs (returns User 1 org only)', 'FAIL', orgsAfter.status);
      record('5. Atomic owner membership verified', 'FAIL', meAfter.status);
      process.exitCode = 1;
    }

    if (org1.provisioning_status === 'pending' && org1.provisioned_at === null) {
      record('8. Provisioning status remains pending', 'PASS', createOrg1.status);
    } else {
      record(
        '8. Provisioning status remains pending',
        'FAIL',
        createOrg1.status,
        `Expected pending/null, got ${org1.provisioning_status}/${org1.provisioned_at}`
      );
      process.exitCode = 1;
    }

    // 6. Duplicate slug -> HTTP 409 ORG_SLUG_TAKEN
    const dupOrg = await callApi(baseUrl, '/orgs', {
      method: 'POST',
      token: user2Token,
      body: { name: 'Duplicate Slug Org', slug: org1Slug },
    });
    if (dupOrg.status === 409 && dupOrg.json?.error?.code === 'ORG_SLUG_TAKEN') {
      record('6. Duplicate slug returns 409 ORG_SLUG_TAKEN', 'PASS', dupOrg.status);
    } else {
      record(
        '6. Duplicate slug returns 409 ORG_SLUG_TAKEN',
        'FAIL',
        dupOrg.status,
        dupOrg.json?.error?.code || 'Unexpected response'
      );
      process.exitCode = 1;
    }

    // 7. Cross-tenant isolation + live incident CRUD verification
    const user2OrgsBefore = await callApi(baseUrl, '/orgs', { token: user2Token });
    const user2ForbiddenOrgHeader = await callApi(baseUrl, '/incidents', {
      token: user2Token,
      orgId: org1.id,
    });

    // User 1 creates & updates an incident in Org 1
    const createInc1 = await callApi(baseUrl, '/incidents', {
      method: 'POST',
      token: user1Token,
      orgId: org1.id,
      body: {
        title: 'Verify live incident isolation',
        service_name: 'verify-api',
        environment: 'staging',
        severity: 'medium',
        summary: 'Phase 2 final live integration verification incident.',
      },
    });
    const inc1 = createInc1.json?.data?.incident;

    const listInc1 = await callApi(baseUrl, '/incidents?page=1&limit=10', {
      token: user1Token,
      orgId: org1.id,
    });
    const getInc1 = inc1
      ? await callApi(baseUrl, `/incidents/${inc1.id}`, { token: user1Token, orgId: org1.id })
      : null;
    const patchInc1 = inc1
      ? await callApi(baseUrl, `/incidents/${inc1.id}`, {
          method: 'PATCH',
          token: user1Token,
          orgId: org1.id,
          body: { status: 'investigating', severity: 'high' },
        })
      : null;

    // User 2 creates Org 2 and tries to read Org 1's incident -> must return 404 (no existence leak)
    const org2Slug = `verify-org-2-${runSuffix}`.toLowerCase();
    const createOrg2 = await callApi(baseUrl, '/orgs', {
      method: 'POST',
      token: user2Token,
      body: { name: 'Verify Workspace Beta', slug: org2Slug },
    });
    const org2 = createOrg2.json?.data?.organization;
    if (org2?.id) createdOrgIds.push(org2.id);

    const user2CrossIncident =
      inc1 && org2
        ? await callApi(baseUrl, `/incidents/${inc1.id}`, {
            token: user2Token,
            orgId: org2.id,
          })
        : null;

    const isolationOk =
      user2OrgsBefore.status === 200 &&
      user2OrgsBefore.json?.data?.organizations?.length === 0 &&
      user2ForbiddenOrgHeader.status === 403 &&
      user2CrossIncident?.status === 404;

    if (isolationOk) {
      record(
        '7. Cross-tenant isolation (User 2 denied Org 1 & 404 on incident)',
        'PASS',
        user2CrossIncident.status
      );
    } else {
      record(
        '7. Cross-tenant isolation',
        'FAIL',
        user2CrossIncident?.status ?? user2ForbiddenOrgHeader.status
      );
      process.exitCode = 1;
    }

    const incidentCrudOk =
      createInc1.status === 201 &&
      listInc1.status === 200 &&
      listInc1.json?.data?.incidents?.some((i) => i.id === inc1?.id) &&
      getInc1?.status === 200 &&
      patchInc1?.status === 200 &&
      patchInc1?.json?.data?.incident?.status === 'investigating';

    if (incidentCrudOk) {
      record(
        '10. Live Incident CRUD + RLS (POST/GET/PATCH)',
        'PASS',
        patchInc1.status,
        `incident_key=${inc1.incident_key}`
      );
    } else {
      record('10. Live Incident CRUD + RLS (POST/GET/PATCH)', 'FAIL', createInc1.status);
      process.exitCode = 1;
    }

    // 9. Confirm no secret key or access token leaked into any API response body
    const combinedResponses = allResponseBodies.join('\n');
    const secretLeaked =
      combinedResponses.includes(env.supabaseSecretKey) ||
      combinedResponses.includes('sb_secret_') ||
      combinedResponses.includes(user1Token) ||
      combinedResponses.includes(user2Token) ||
      combinedResponses.includes(user1Password) ||
      combinedResponses.includes(user2Password);

    if (!secretLeaked) {
      record('9. No secret keys or tokens exposed in API responses', 'PASS');
    } else {
      record('9. No secret keys or tokens exposed in API responses', 'FAIL');
      process.exitCode = 1;
    }
  } finally {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }

    for (const orgId of createdOrgIds) {
      const { error } = await serviceClient.from('organizations').delete().eq('id', orgId);
      if (error) {
        console.log(`[CLEANUP WARN] Failed to delete test org ${orgId}: ${error.message}`);
      } else {
        console.log(`[CLEANUP OK] Deleted ephemeral test organization ${orgId}`);
      }
    }

    for (const uid of createdUserIds) {
      const { error } = await serviceClient.auth.admin.deleteUser(uid);
      if (error) {
        console.log(`[CLEANUP WARN] Failed to delete test user ${uid}: ${error.message}`);
      } else {
        console.log(`[CLEANUP OK] Deleted ephemeral test user ${uid}`);
      }
    }
  }
}

main();
