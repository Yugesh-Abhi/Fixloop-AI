import { createClient } from '@supabase/supabase-js';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { createUserSupabaseClient } from '../src/config/supabase.js';

/**
 * Live Supabase integration smoke test for Incident Management APIs.
 *
 * Security & audit invariants:
 * - Never prints passwords, secret keys, publishable keys, or JWTs.
 * - Never uses getServiceSupabaseClient() or SUPABASE_SECRET_KEY.
 * - Executes all HTTP calls against the real Express app and real Supabase project.
 * - Targets a dedicated test organization (SMOKE_TEST_ORG_ID recommended).
 * - Performs non-destructive cleanup by closing the synthetic incident (`status = 'closed'`)
 *   instead of deleting records, preserving the append-only `investigation_history` audit guarantee.
 */

const results = [];

function record(step, status, detail = '') {
  results.push({ step, status, detail });
  const suffix = detail ? ` — ${detail}` : '';
  console.log(`[${status}] ${step}${suffix}`);
}

async function resolveAccessToken({ tokenEnv, emailEnv, passwordEnv, label }) {
  const directToken = process.env[tokenEnv]?.trim();
  if (directToken) {
    return directToken;
  }

  const email = process.env[emailEnv]?.trim();
  const password = process.env[passwordEnv];

  if (!email || !password) {
    return null;
  }

  const authClient = createClient(env.supabaseUrl, env.supabasePublishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  const { data, error } = await authClient.auth.signInWithPassword({ email, password });
  if (error || !data?.session?.access_token) {
    throw new Error(`Authentication failed for ${label}: ${error?.message || 'No session returned'}`);
  }

  return data.session.access_token;
}

function buildHeaders(token, orgId, withJson = false) {
  const headers = {
    Authorization: `Bearer ${token}`,
  };
  if (orgId) {
    headers['X-Organization-Id'] = orgId;
  }
  if (withJson) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}

async function run() {
  if (!env.supabaseUrl || !env.supabasePublishableKey) {
    console.error(
      'Cannot run live Supabase smoke test: SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY must be configured in server/.env.'
    );
    process.exitCode = 1;
    return;
  }

  let primaryToken;
  let viewerToken = null;
  let outsiderToken = null;

  try {
    primaryToken = await resolveAccessToken({
      tokenEnv: 'SMOKE_TEST_ACCESS_TOKEN',
      emailEnv: 'SMOKE_TEST_USER_EMAIL',
      passwordEnv: 'SMOKE_TEST_USER_PASSWORD',
      label: 'primary test user',
    });

    if (!primaryToken) {
      console.error(
        'Cannot run live Supabase smoke test: set SMOKE_TEST_ACCESS_TOKEN or SMOKE_TEST_USER_EMAIL + SMOKE_TEST_USER_PASSWORD locally in server/.env.'
      );
      process.exitCode = 1;
      return;
    }

    viewerToken = await resolveAccessToken({
      tokenEnv: 'SMOKE_TEST_VIEWER_ACCESS_TOKEN',
      emailEnv: 'SMOKE_TEST_VIEWER_EMAIL',
      passwordEnv: 'SMOKE_TEST_VIEWER_PASSWORD',
      label: 'viewer test user',
    });

    outsiderToken = await resolveAccessToken({
      tokenEnv: 'SMOKE_TEST_OUTSIDER_ACCESS_TOKEN',
      emailEnv: 'SMOKE_TEST_OUTSIDER_EMAIL',
      passwordEnv: 'SMOKE_TEST_OUTSIDER_PASSWORD',
      label: 'outsider test user',
    });
  } catch (authErr) {
    console.error(authErr.message);
    process.exitCode = 1;
    return;
  }

  const configuredOrgId = process.env.SMOKE_TEST_ORG_ID?.trim() || null;
  if (!configuredOrgId) {
    console.log(
      '[NOTICE] SMOKE_TEST_ORG_ID is not set. Using single-membership auto-derivation; using a dedicated test organization ID is recommended.'
    );
  }
  const app = createApp();
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });

  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;

  let createdIncidentId = null;
  let resolvedOrgId = configuredOrgId;
  const uniqueTag = `SMOKE-${Date.now()}`;

  try {
    // 1. Resolve organization membership
    const membershipCheck = await fetch(`${baseUrl}/incidents?page=1&limit=1`, {
      headers: buildHeaders(primaryToken, configuredOrgId),
    });
    const membershipBody = await membershipCheck.json();

    if (membershipCheck.status !== 200 || !membershipBody.ok) {
      record(
        '1. Resolve organization membership',
        'FAIL',
        `HTTP ${membershipCheck.status} (${membershipBody?.error?.code || 'ERROR'}): ${membershipBody?.error?.message || 'Unexpected error'}`
      );
      process.exitCode = 1;
      return;
    }
    record('1. Resolve organization membership', 'PASS');

    // 2. POST creates an incident
    const createRes = await fetch(`${baseUrl}/incidents`, {
      method: 'POST',
      headers: buildHeaders(primaryToken, configuredOrgId, true),
      body: JSON.stringify({
        title: `${uniqueTag} Checkout worker memory pressure`,
        service_name: 'smoke-test-service',
        environment: 'staging',
        severity: 'medium',
        summary: 'Automated Phase 2 Step 2 live Supabase integration verification incident.',
      }),
    });
    const createBody = await createRes.json();

    if (createRes.status !== 201 || !createBody?.data?.incident?.id) {
      record(
        '2. POST /api/v1/incidents',
        'FAIL',
        `HTTP ${createRes.status} (${createBody?.error?.code || 'ERROR'}): ${createBody?.error?.message || 'Unexpected error'}`
      );
      process.exitCode = 1;
      return;
    }

    createdIncidentId = createBody.data.incident.id;
    resolvedOrgId = createBody.data.incident.org_id;
    record('2. POST /api/v1/incidents', 'PASS', `Created ${createBody.data.incident.incident_key}`);

    // 3. GET list returns created incident
    const listRes = await fetch(
      `${baseUrl}/incidents?search=${encodeURIComponent(uniqueTag)}&page=1&limit=10`,
      { headers: buildHeaders(primaryToken, resolvedOrgId) }
    );
    const listBody = await listRes.json();
    const foundInList = listBody?.data?.incidents?.some((item) => item.id === createdIncidentId);

    if (listRes.status !== 200 || !foundInList) {
      record('3. GET /api/v1/incidents (list)', 'FAIL', `HTTP ${listRes.status}`);
      process.exitCode = 1;
    } else {
      record('3. GET /api/v1/incidents (list)', 'PASS');
    }

    // 4. GET by ID returns correct incident
    const getRes = await fetch(`${baseUrl}/incidents/${createdIncidentId}`, {
      headers: buildHeaders(primaryToken, resolvedOrgId),
    });
    const getBody = await getRes.json();

    if (getRes.status !== 200 || getBody?.data?.incident?.id !== createdIncidentId) {
      record('4. GET /api/v1/incidents/:id', 'FAIL', `HTTP ${getRes.status}`);
      process.exitCode = 1;
    } else {
      record('4. GET /api/v1/incidents/:id', 'PASS');
    }

    // 5. PATCH updates an allowed field (including status -> investigating)
    const patchRes = await fetch(`${baseUrl}/incidents/${createdIncidentId}`, {
      method: 'PATCH',
      headers: buildHeaders(primaryToken, resolvedOrgId, true),
      body: JSON.stringify({
        status: 'investigating',
        severity: 'high',
      }),
    });
    const patchBody = await patchRes.json();

    if (
      patchRes.status !== 200 ||
      patchBody?.data?.incident?.status !== 'investigating' ||
      patchBody?.data?.incident?.severity !== 'high'
    ) {
      record('5. PATCH /api/v1/incidents/:id', 'FAIL', `HTTP ${patchRes.status}`);
      process.exitCode = 1;
    } else {
      record('5. PATCH /api/v1/incidents/:id', 'PASS');
    }

    // 6. Viewer cannot create or update incidents
    if (!viewerToken) {
      record(
        '6. Viewer write denial',
        'SKIPPED',
        'Set SMOKE_TEST_VIEWER_ACCESS_TOKEN or SMOKE_TEST_VIEWER_EMAIL/PASSWORD locally to run'
      );
    } else {
      const viewerCreate = await fetch(`${baseUrl}/incidents`, {
        method: 'POST',
        headers: buildHeaders(viewerToken, resolvedOrgId, true),
        body: JSON.stringify({
          title: `${uniqueTag} Viewer denied`,
          service_name: 'smoke-test-service',
          environment: 'staging',
          severity: 'low',
          summary: 'Should be rejected with 403',
        }),
      });
      const viewerPatch = await fetch(`${baseUrl}/incidents/${createdIncidentId}`, {
        method: 'PATCH',
        headers: buildHeaders(viewerToken, resolvedOrgId, true),
        body: JSON.stringify({ severity: 'low' }),
      });

      if (viewerCreate.status === 403 && viewerPatch.status === 403) {
        record('6. Viewer write denial', 'PASS');
      } else {
        record(
          '6. Viewer write denial',
          'FAIL',
          `Expected 403/403, got ${viewerCreate.status}/${viewerPatch.status}`
        );
        process.exitCode = 1;
      }
    }

    // 7. User without membership cannot access another org's incidents
    if (!outsiderToken) {
      record(
        '7. Cross-org access denial',
        'SKIPPED',
        'Set SMOKE_TEST_OUTSIDER_ACCESS_TOKEN or SMOKE_TEST_OUTSIDER_EMAIL/PASSWORD locally to run'
      );
    } else {
      const outsiderOrgHeaderCheck = await fetch(`${baseUrl}/incidents/${createdIncidentId}`, {
        headers: buildHeaders(outsiderToken, resolvedOrgId),
      });
      const outsiderOwnOrgCheck = await fetch(`${baseUrl}/incidents/${createdIncidentId}`, {
        headers: buildHeaders(outsiderToken, null),
      });

      const headerBlocked = outsiderOrgHeaderCheck.status === 403;
      const directBlocked =
        outsiderOwnOrgCheck.status === 404 || outsiderOwnOrgCheck.status === 403;

      if (headerBlocked && directBlocked) {
        record('7. Cross-org access denial', 'PASS');
      } else {
        record(
          '7. Cross-org access denial',
          'FAIL',
          `Got HTTP ${outsiderOrgHeaderCheck.status} (with org header) and ${outsiderOwnOrgCheck.status} (without)`
        );
        process.exitCode = 1;
      }
    }

    // 8. Investigation history records expected events (checked via user JWT-scoped client)
    const userSupabase = createUserSupabaseClient(primaryToken);
    const { data: historyRows, error: historyError } = await userSupabase
      .from('investigation_history')
      .select('event_type')
      .eq('org_id', resolvedOrgId)
      .eq('incident_id', createdIncidentId);

    if (historyError) {
      record('8. Investigation history events', 'FAIL', historyError.message);
      process.exitCode = 1;
    } else {
      const eventTypes = new Set((historyRows || []).map((row) => row.event_type));
      if (eventTypes.has('incident_created') && eventTypes.has('status_changed')) {
        record('8. Investigation history events', 'PASS');
      } else {
        record(
          '8. Investigation history events',
          'FAIL',
          `Expected incident_created & status_changed; found [${[...eventTypes].join(', ')}]`
        );
        process.exitCode = 1;
      }
    }
  } finally {
    if (createdIncidentId && resolvedOrgId) {
      try {
        const closeRes = await fetch(`${baseUrl}/incidents/${createdIncidentId}`, {
          method: 'PATCH',
          headers: buildHeaders(primaryToken, resolvedOrgId, true),
          body: JSON.stringify({ status: 'closed' }),
        });

        if (closeRes.ok) {
          console.log(
            `[CLEANUP OK] Closed synthetic incident ${createdIncidentId} in org ${resolvedOrgId}; append-only investigation_history preserved.`
          );
        } else {
          const closeBody = await closeRes.json().catch(() => null);
          console.log(
            `[CLEANUP SKIPPED/FAILED] Could not close synthetic incident ${createdIncidentId}: HTTP ${closeRes.status} (${closeBody?.error?.code || 'ERROR'})`
          );
        }
      } catch (cleanupErr) {
        console.log(
          `[CLEANUP SKIPPED/FAILED] Could not close synthetic incident ${createdIncidentId}: ${cleanupErr.message}`
        );
      }
    }

    await new Promise((resolve) => server.close(resolve));
  }
}

run();
