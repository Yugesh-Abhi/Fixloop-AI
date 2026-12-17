
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../src/app.js';
import { createUserSupabaseClient } from '../src/config/supabase.js';
import { createRequireAuth } from '../src/middleware/requireAuth.js';
import { buildIncidentSearchFilter } from '../src/modules/incidents/incidents.service.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const USER_A = '11111111-1111-1111-1111-111111111111';
const USER_B = '22222222-2222-2222-2222-222222222222';
const VIEWER_A = '33333333-3333-3333-3333-333333333333';
const LONE_USER = '44444444-4444-4444-4444-444444444444';
const MULTI_ORG_USER = '55555555-5555-5555-5555-555555555555';
const OWNER_A = '66666666-6666-6666-6666-666666666666';

const ORG_A = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const ORG_B = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

function createMemoryDb() {
  return {
    memberships: [
      { org_id: ORG_A, user_id: USER_A, role: 'engineer' },
      { org_id: ORG_A, user_id: VIEWER_A, role: 'viewer' },
      { org_id: ORG_B, user_id: USER_B, role: 'owner' },
      { org_id: ORG_A, user_id: MULTI_ORG_USER, role: 'engineer' },
      { org_id: ORG_B, user_id: MULTI_ORG_USER, role: 'engineer' },
      { org_id: ORG_A, user_id: OWNER_A, role: 'owner' },
    ],
    incidents: [],
    history: [],
    observations: [],
    hypotheses: [],
    resolutions: [],
    forcedError: null,
    organizations: [
      {
        id: ORG_A,
        hindsight_bank_id: 'test-bank-org-a',
        provisioning_status: 'succeeded',
      },
      {
        id: ORG_B,
        hindsight_bank_id: 'test-bank-org-b',
        provisioning_status: 'succeeded',
      },
    ],
  };
}

function createFakeUserClient(db, token) {
  const tokenToUser = {
    'token-user-a': { id: USER_A, email: 'a@example.com' },
    'token-user-b': { id: USER_B, email: 'b@example.com' },
    'token-viewer-a': { id: VIEWER_A, email: 'viewer@example.com' },
    'token-lone': { id: LONE_USER, email: 'lone@example.com' },
    'token-multi': { id: MULTI_ORG_USER, email: 'multi@example.com' },
    'token-owner-a': { id: OWNER_A, email: 'owner@example.com' },
  };

  const caller = tokenToUser[token] || null;

  class QueryBuilder {
    constructor(table) {
      this.table = table;
      this.op = 'select';
      this.filters = [];
      this.orClause = null;
      this.payload = null;
      this.orderClauses = [];
      this.rangeBounds = null;
      this.wantCount = false;
      this.singleMode = null;
    }

    select(_cols, opts = {}) {
      if (opts?.count === 'exact') this.wantCount = true;
      return this;
    }

    insert(record) {
      this.op = 'insert';
      this.payload = record;
      return this;
    }

    update(record) {
      this.op = 'update';
      this.payload = record;
      return this;
    }

    eq(col, val) {
      this.filters.push((row) => row[col] === val);
      return this;
    }

    or(expr) {
      this.orClause = expr;
      return this;
    }

    order(col, { ascending = true } = {}) {
      this.orderClauses.push({ col, ascending });
      return this;
    }

    range(from, to) {
      this.rangeBounds = [from, to];
      return this;
    }

    maybeSingle() {
      this.singleMode = 'maybeSingle';
      return this.execute();
    }

    single() {
      this.singleMode = 'single';
      return this.execute();
    }

    then(resolve, reject) {
      return this.execute().then(resolve, reject);
    }

    async execute() {
      if (db.forcedError) {
        const err = db.forcedError;
        db.forcedError = null;
        return { data: null, error: err, count: null };
      }

      const memberOrgs = new Set(
        db.memberships
          .filter((m) => m.user_id === caller?.id)
          .map((m) => m.org_id)
      );

      // INSERT operations with simulated RLS.
      if (this.op === 'insert') {
        if (this.table === 'incidents') {
          const rec = this.payload;

          if (!memberOrgs.has(rec.org_id)) {
            return {
              data: null,
              error: { code: '42501', message: 'RLS denied' },
            };
          }

          if (
            rec.assigned_to &&
            !db.memberships.some(
              (m) => m.org_id === rec.org_id && m.user_id === rec.assigned_to
            )
          ) {
            return {
              data: null,
              error: {
                code: '23503',
                message: 'violates foreign key fk_incidents_org_assigned_to',
              },
            };
          }

          if (
            db.incidents.some(
              (i) =>
                i.org_id === rec.org_id &&
                i.incident_key === rec.incident_key
            )
          ) {
            return {
              data: null,
              error: {
                code: '23505',
                message: 'duplicate incident_key',
              },
            };
          }

          const now = new Date().toISOString();

          const created = {
            id: `00000000-0000-4000-8000-${String(
              db.incidents.length + 1
            ).padStart(12, '0')}`,
            ...rec,
            created_at: now,
            updated_at: now,
            resolved_at: null,
          };

          db.incidents.push(created);

          return { data: created, error: null };
        }

        if (this.table === 'incident_observations') {
          const rec = this.payload;

          if (!memberOrgs.has(rec.org_id)) {
            return {
              data: null,
              error: { code: '42501', message: 'RLS denied' },
            };
          }

          const incidentExists = db.incidents.some(
            (incident) =>
              incident.id === rec.incident_id &&
              incident.org_id === rec.org_id
          );

          if (!incidentExists) {
            return {
              data: null,
              error: {
                code: '23503',
                message: 'Incident foreign key violation',
              },
            };
          }

          const created = {
            id: `20000000-0000-4000-8000-${String(
              db.observations.length + 1
            ).padStart(12, '0')}`,
            ...rec,
            created_at: new Date().toISOString(),
          };

          db.observations.push(created);

          return { data: created, error: null };
        }

        if (this.table === 'investigation_hypotheses') {
          const rec = this.payload;

          if (!memberOrgs.has(rec.org_id)) {
            return {
              data: null,
              error: { code: '42501', message: 'RLS denied' },
            };
            if (this.table === 'incident_resolutions') {
  const rec = this.payload;

  if (!memberOrgs.has(rec.org_id)) {
    return {
      data: null,
      error: { code: '42501', message: 'RLS denied' },
    };
  }

  const incidentExists = db.incidents.some(
    (incident) =>
      incident.id === rec.incident_id &&
      incident.org_id === rec.org_id
  );

  if (!incidentExists) {
    return {
      data: null,
      error: {
        code: '23503',
        message: 'Incident foreign key violation',
      },
    };
  }

  const created = {
    id: `40000000-0000-4000-8000-${String(
      db.resolutions.length + 1
    ).padStart(12, '0')}`,
    ...rec,
    verification_status: 'draft',
    verified_by: null,
    verified_at: null,
    invalidated_by: null,
    invalidated_at: null,
    invalidation_reason: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  db.resolutions.push(created);

  return { data: created, error: null };
}
          }

          const incidentExists = db.incidents.some(
            (incident) =>
              incident.id === rec.incident_id &&
              incident.org_id === rec.org_id
          );

          if (!incidentExists) {
            return {
              data: null,
              error: {
                code: '23503',
                message: 'Incident foreign key violation',
              },
            };
          }

          const created = {
            id: `30000000-0000-4000-8000-${String(
              db.hypotheses.length + 1
            ).padStart(12, '0')}`,
            ...rec,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          };

          db.hypotheses.push(created);

          return { data: created, error: null };
        }

        if (this.table === 'investigation_history') {
          const entry = {
            id: `10000000-0000-4000-8000-${String(
              db.history.length + 1
            ).padStart(12, '0')}`,
            ...this.payload,
            created_at: new Date().toISOString(),
          };

          db.history.push(entry);

          return { data: entry, error: null };
        }
      }

      // UPDATE operations.
      if (this.op === 'update' && this.table === 'incidents') {
        const matched = db.incidents.filter(
          (row) =>
            memberOrgs.has(row.org_id) &&
            this.filters.every((fn) => fn(row))
        );

        if (matched.length === 0) {
          return { data: null, error: null };
        }

        const target = matched[0];

        if (
          Object.hasOwn(this.payload, 'assigned_to') &&
          this.payload.assigned_to &&
          !db.memberships.some(
            (m) =>
              m.org_id === target.org_id &&
              m.user_id === this.payload.assigned_to
          )
        ) {
          return {
            data: null,
            error: {
              code: '23503',
              message: 'violates foreign key fk_incidents_org_assigned_to',
            },
          };
        }

        Object.assign(target, this.payload, {
          updated_at: new Date().toISOString(),
        });

        return { data: { ...target }, error: null };
      }

      if (
        this.op === 'update' &&
        this.table === 'investigation_hypotheses'
      ) {
        const matched = db.hypotheses.filter(
          (row) =>
            memberOrgs.has(row.org_id) &&
            this.filters.every((fn) => fn(row))
        );

        if (matched.length === 0) {
          return { data: null, error: null };
        }

        const target = matched[0];

        Object.assign(target, this.payload, {
          updated_at: new Date().toISOString(),
        });

        return { data: { ...target }, error: null };
      }

      // SELECT operations with simulated RLS.
      let rows = [];

     if (this.table === 'organization_members') {
  rows = db.memberships.filter((m) => memberOrgs.has(m.org_id));
} else if (this.table === 'organizations') {
  rows = db.organizations.filter((org) => memberOrgs.has(org.id));
} else if (this.table === 'incidents') {
        rows = db.incidents.filter((i) => memberOrgs.has(i.org_id));
      } else if (this.table === 'incident_observations') {
        rows = db.observations.filter((o) => memberOrgs.has(o.org_id));
      } else if (this.table === 'investigation_hypotheses') {
        rows = db.hypotheses.filter((h) => memberOrgs.has(h.org_id));
      } else if (this.table === 'investigation_history') {
        rows = db.history.filter((entry) =>
          memberOrgs.has(entry.org_id)
        );
      }

      rows = rows.filter((row) => this.filters.every((fn) => fn(row)));

      if (this.orClause) {
        db.lastOrClause = this.orClause;

        const clauses = this.orClause.split(',');

        if (clauses.length !== 3 || /[()"]/.test(this.orClause)) {
          return {
            data: null,
            error: {
              code: 'PGRST100',
              message: 'failed to parse logic tree',
            },
            count: null,
          };
        }

        const match = /^title\.ilike\.%((?:\\.|[^%])*)%$/.exec(
          clauses[0]
        );

        if (match) {
          const term = match[1]
            .replace(/\\([%_\\])/g, '$1')
            .toLowerCase();

          rows = rows.filter(
            (r) =>
              r.title.toLowerCase().includes(term) ||
              r.service_name.toLowerCase().includes(term) ||
              r.incident_key.toLowerCase().includes(term)
          );
        }
      }

      const totalCount = rows.length;

      if (this.orderClauses.length > 0) {
        rows = [...rows].sort((a, b) => {
          for (const { col, ascending } of this.orderClauses) {
            const comparison = String(a[col]).localeCompare(
              String(b[col])
            );

            if (comparison !== 0) {
              return ascending ? comparison : -comparison;
            }
          }

          return 0;
        });
      }

      if (this.rangeBounds) {
        const [from, to] = this.rangeBounds;
        rows = rows.slice(from, to + 1);
      }

      if (this.singleMode === 'maybeSingle') {
        return {
          data: rows[0] ? { ...rows[0] } : null,
          error: null,
          count: this.wantCount ? totalCount : null,
        };
      }

      return {
        data: rows.map((r) => ({ ...r })),
        error: null,
        count: this.wantCount ? totalCount : null,
      };
    }
  }

  return {
    auth: {
      async getUser() {
        if (!caller) {
          return {
            data: { user: null },
            error: { message: 'Invalid JWT' },
          };
        }

        return {
          data: { user: caller },
          error: null,
        };
      },
    },

    from(table) {
      return new QueryBuilder(table);
    },
  };
}

async function startTestServer(
  db = createMemoryDb(),
  hindsightClient = {
    recall: async () => ({ results: [] }),
  }
) {
  const authMiddleware = createRequireAuth((token) =>
    createFakeUserClient(db, token)
  );

 const app = createApp({
  authMiddleware,
  hindsightClient,
});

  const server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () =>
      resolve(instance)
    );
  });

  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;

  return {
    db,
    baseUrl,
    close: () =>
      new Promise((resolve) => server.close(resolve)),
  };
}

test('incidents module never imports or uses getServiceSupabaseClient', () => {
  const files = [
    'incidents.service.js',
    'incidents.controller.js',
    'incidents.routes.js',
  ];

  for (const file of files) {
    const content = fs.readFileSync(
      path.resolve(__dirname, '../src/modules/incidents', file),
      'utf8'
    );

    assert.equal(content.includes('getServiceSupabaseClient'), false);
    assert.equal(content.includes('supabaseSecretKey'), false);
  }
});

test('authentication errors return 401 and unconfigured Supabase returns 503', async () => {
  const { baseUrl, close } = await startTestServer();

  try {
    const noAuthRes = await fetch(`${baseUrl}/incidents`);

    assert.equal(noAuthRes.status, 401);

    const noAuthBody = await noAuthRes.json();

    assert.equal(noAuthBody.ok, false);
    assert.equal(noAuthBody.error.code, 'UNAUTHORIZED');

    const badTokenRes = await fetch(`${baseUrl}/incidents`, {
      headers: { Authorization: 'Bearer invalid-jwt' },
    });

    assert.equal(badTokenRes.status, 401);
  } finally {
    await close();
  }

  const unconfiguredAuth = createRequireAuth((token) =>
    createUserSupabaseClient(token, {
      supabaseUrl: '',
      supabasePublishableKey: '',
    })
  );

  const app = createApp({ authMiddleware: unconfiguredAuth });

  const server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () =>
      resolve(instance)
    );
  });

  try {
    const { port } = server.address();

    const res = await fetch(
      `http://127.0.0.1:${port}/api/v1/incidents`,
      {
        headers: { Authorization: 'Bearer some-token' },
      }
    );

    assert.equal(res.status, 503);

    const body = await res.json();

    assert.equal(body.error.code, 'SUPABASE_NOT_CONFIGURED');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('organization membership and role authorization are strictly enforced', async () => {
  const { baseUrl, close } = await startTestServer();

  try {
    const loneRes = await fetch(`${baseUrl}/incidents`, {
      headers: { Authorization: 'Bearer token-lone' },
    });

    assert.equal(loneRes.status, 403);
    assert.equal(
      (await loneRes.json()).error.code,
      'NO_ORGANIZATION_MEMBERSHIP'
    );

    const multiNoHeader = await fetch(`${baseUrl}/incidents`, {
      headers: { Authorization: 'Bearer token-multi' },
    });

    assert.equal(multiNoHeader.status, 400);
    assert.equal(
      (await multiNoHeader.json()).error.code,
      'ORGANIZATION_HEADER_REQUIRED'
    );

    const badOrgHeader = await fetch(`${baseUrl}/incidents`, {
      headers: {
        Authorization: 'Bearer token-user-a',
        'X-Organization-Id': 'not-a-uuid',
      },
    });

    assert.equal(badOrgHeader.status, 400);
    assert.equal(
      (await badOrgHeader.json()).error.code,
      'INVALID_ORGANIZATION_ID'
    );

    const wrongOrgRes = await fetch(`${baseUrl}/incidents`, {
      headers: {
        Authorization: 'Bearer token-user-a',
        'X-Organization-Id': ORG_B,
      },
    });

    assert.equal(wrongOrgRes.status, 403);

    const viewerWriteRes = await fetch(`${baseUrl}/incidents`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-viewer-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: 'Viewer attempted create',
        service_name: 'api',
        environment: 'production',
        severity: 'high',
        summary: 'Should be blocked',
      }),
    });

    assert.equal(viewerWriteRes.status, 403);
    assert.equal(
      (await viewerWriteRes.json()).error.code,
      'INSUFFICIENT_ROLE'
    );
  } finally {
    await close();
  }
});

test('Zod validation rejects invalid payloads, immutable fields, and malformed IDs', async () => {
  const { baseUrl, close } = await startTestServer();

  try {
    const invalidCreate = await fetch(`${baseUrl}/incidents`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-user-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: 'Bad',
        service_name: '',
        environment: 'invalid-env',
        severity: 'urgent',
        summary: '',
        org_id: ORG_B,
      }),
    });

    assert.equal(invalidCreate.status, 400);

    const invalidBody = await invalidCreate.json();

    assert.equal(invalidBody.error.code, 'VALIDATION_ERROR');

    const badParam = await fetch(
      `${baseUrl}/incidents/not-a-uuid`,
      {
        headers: { Authorization: 'Bearer token-user-a' },
      }
    );

    assert.equal(badParam.status, 400);

    const badQuery = await fetch(
      `${baseUrl}/incidents?limit=500`,
      {
        headers: { Authorization: 'Bearer token-user-a' },
      }
    );

    assert.equal(badQuery.status, 400);
  } finally {
    await close();
  }
});

test('CRUD lifecycle, pagination, filtering, history logging, and cross-org 404 isolation', async () => {
  const { db, baseUrl, close } = await startTestServer();

  try {
    const create1 = await fetch(`${baseUrl}/incidents`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-user-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: 'Postgres Connection Pool Exhaustion',
        service_name: 'billing-api',
        environment: 'production',
        severity: 'critical',
        summary: 'p99 spiked to 6s after migration',
      }),
    });

    assert.equal(create1.status, 201);

    const body1 = await create1.json();

    assert.equal(body1.ok, true);
    assert.equal(body1.data.incident.org_id, ORG_A);
    assert.equal(body1.data.incident.created_by, USER_A);
    assert.equal(body1.data.incident.incident_key, 'INC-1');
    assert.equal(db.history.length, 1);
    assert.equal(db.history[0].event_type, 'incident_created');

    const create2 = await fetch(`${baseUrl}/incidents`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-user-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: 'Redis TLS Cold Start Timeout',
        service_name: 'session-edge',
        environment: 'staging',
        severity: 'medium',
        summary: 'ETIMEDOUT on cold starts',
      }),
    });

    assert.equal(create2.status, 201);

    const body2 = await create2.json();

    assert.equal(body2.data.incident.incident_key, 'INC-2');

    const listRes = await fetch(
      `${baseUrl}/incidents?severity=critical&page=1&limit=1`,
      {
        headers: { Authorization: 'Bearer token-user-a' },
      }
    );

    assert.equal(listRes.status, 200);

    const listBody = await listRes.json();

    assert.equal(listBody.data.incidents.length, 1);
    assert.equal(listBody.data.pagination.total, 1);
    assert.equal(listBody.data.incidents[0].service_name, 'billing-api');

    const inc1Id = body1.data.incident.id;

    const getRes = await fetch(`${baseUrl}/incidents/${inc1Id}`, {
      headers: { Authorization: 'Bearer token-viewer-a' },
    });

    assert.equal(getRes.status, 200);
    assert.equal((await getRes.json()).data.incident.id, inc1Id);

    const crossGet = await fetch(`${baseUrl}/incidents/${inc1Id}`, {
      headers: { Authorization: 'Bearer token-user-b' },
    });

    assert.equal(crossGet.status, 404);
    assert.equal(
      (await crossGet.json()).error.code,
      'INCIDENT_NOT_FOUND'
    );

    const crossPatch = await fetch(`${baseUrl}/incidents/${inc1Id}`, {
      method: 'PATCH',
      headers: {
        Authorization: 'Bearer token-user-b',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: 'Cross-org tamper attempt',
      }),
    });

    assert.equal(crossPatch.status, 404);

    const multiScopedGet = await fetch(`${baseUrl}/incidents/${inc1Id}`, {
      headers: {
        Authorization: 'Bearer token-multi',
        'X-Organization-Id': ORG_B,
      },
    });

    assert.equal(multiScopedGet.status, 404);

    const badPatch = await fetch(`${baseUrl}/incidents/${inc1Id}`, {
      method: 'PATCH',
      headers: {
        Authorization: 'Bearer token-user-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ org_id: ORG_B }),
    });

    assert.equal(badPatch.status, 400);

    const patchRes = await fetch(`${baseUrl}/incidents/${inc1Id}`, {
      method: 'PATCH',
      headers: {
        Authorization: 'Bearer token-user-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        status: 'resolved',
        severity: 'high',
      }),
    });

    assert.equal(patchRes.status, 200);

    const patchBody = await patchRes.json();

    assert.equal(patchBody.data.incident.status, 'resolved');
    assert.equal(patchBody.data.incident.severity, 'high');
    assert.ok(patchBody.data.incident.resolved_at);
    assert.equal(
      db.history[db.history.length - 1].event_type,
      'status_changed'
    );
  } finally {
    await close();
  }
});

test('database constraint and unexpected errors map to safe HTTP responses', async () => {
  const { db, baseUrl, close } = await startTestServer();

  try {
    const badAssignee = await fetch(`${baseUrl}/incidents`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-user-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: 'Assign to non-member',
        service_name: 'auth-service',
        environment: 'production',
        severity: 'high',
        summary: 'Testing cross-org assignee error mapping',
        assigned_to: USER_B,
      }),
    });

    assert.equal(badAssignee.status, 400);
    assert.equal(
      (await badAssignee.json()).error.code,
      'INVALID_ASSIGNEE'
    );

    db.forcedError = {
      code: 'XX000',
      message: 'internal postgres failure',
    };

    const dbFailRes = await fetch(`${baseUrl}/incidents`, {
      headers: { Authorization: 'Bearer token-user-a' },
    });

    assert.equal(dbFailRes.status, 500);
    assert.equal(
      (await dbFailRes.json()).error.code,
      'DATABASE_ERROR'
    );
  } finally {
    await close();
  }
});

test('buildIncidentSearchFilter safely escapes special characters and neutralizes PostgREST delimiters', () => {
  assert.equal(buildIncidentSearchFilter('   '), null);
  assert.equal(buildIncidentSearchFilter(',,,()""'), null);

  const likeFilter = buildIncidentSearchFilter('50%_cpu\\load');

  assert.equal(
    likeFilter,
    'title.ilike.%50\\%\\_cpu\\\\load%,service_name.ilike.%50\\%\\_cpu\\\\load%,incident_key.ilike.%50\\%\\_cpu\\\\load%'
  );

  const injectionFilter = buildIncidentSearchFilter(
    'foo),id.neq.null,(bar,"baz"'
  );

  assert.ok(injectionFilter);
  assert.equal(injectionFilter.split(',').length, 3);
  assert.equal(/[()"]/.test(injectionFilter), false);

  assert.equal(
    injectionFilter,
    'title.ilike.%foo id.neq.null bar baz%,service_name.ilike.%foo id.neq.null bar baz%,incident_key.ilike.%foo id.neq.null bar baz%'
  );
});

test('GET /incidents search handles commas, parentheses, backslashes, %, and _ without altering filter AST', async () => {
  const { db, baseUrl, close } = await startTestServer();

  try {
    const fixtures = [
      {
        title: 'CPU at 50% on edge_1 worker',
        service_name: 'edge_1',
        environment: 'production',
        severity: 'high',
        summary: 'Literal percent and underscore',
      },
      {
        title: 'Windows path C:\\logs\\app.log locked',
        service_name: 'win-agent',
        environment: 'staging',
        severity: 'medium',
        summary: 'Literal backslashes',
      },
      {
        title: 'Normal healthy service degradation',
        service_name: 'auth-api',
        environment: 'production',
        severity: 'low',
        summary: 'Should not match 50% or backslash searches',
      },
    ];

    for (const item of fixtures) {
      const res = await fetch(`${baseUrl}/incidents`, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer token-user-a',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(item),
      });

      assert.equal(res.status, 201);
    }

    const pctRes = await fetch(
      `${baseUrl}/incidents?search=${encodeURIComponent('50%')}`,
      {
        headers: { Authorization: 'Bearer token-user-a' },
      }
    );

    assert.equal(pctRes.status, 200);

    const pctBody = await pctRes.json();

    assert.equal(pctBody.data.incidents.length, 1);
    assert.equal(pctBody.data.incidents[0].service_name, 'edge_1');

    const underscoreRes = await fetch(
      `${baseUrl}/incidents?search=${encodeURIComponent('edge_1')}`,
      {
        headers: { Authorization: 'Bearer token-user-a' },
      }
    );

    assert.equal(underscoreRes.status, 200);
    assert.equal(
      (await underscoreRes.json()).data.incidents.length,
      1
    );

    const slashRes = await fetch(
      `${baseUrl}/incidents?search=${encodeURIComponent('C:\\logs')}`,
      {
        headers: { Authorization: 'Bearer token-user-a' },
      }
    );

    assert.equal(slashRes.status, 200);

    const slashBody = await slashRes.json();

    assert.equal(slashBody.data.incidents.length, 1);
    assert.equal(slashBody.data.incidents[0].service_name, 'win-agent');

    const injectRes = await fetch(
      `${baseUrl}/incidents?search=${encodeURIComponent(
        '50%),id.neq.null,(edge_1'
      )}`,
      {
        headers: { Authorization: 'Bearer token-user-a' },
      }
    );

    assert.equal(injectRes.status, 200);
    assert.equal(db.lastOrClause.split(',').length, 3);
    assert.equal(/[()"]/.test(db.lastOrClause), false);

    db.lastOrClause = null;

    const delimOnlyRes = await fetch(
      `${baseUrl}/incidents?search=${encodeURIComponent(',,,()')}`,
      {
        headers: { Authorization: 'Bearer token-user-a' },
      }
    );

    assert.equal(delimOnlyRes.status, 200);
    assert.equal(db.lastOrClause, null);
    assert.equal(
      (await delimOnlyRes.json()).data.incidents.length,
      3
    );
  } finally {
    await close();
  }
});

// ============================================================================
// PHASE 4 — INCIDENT OBSERVATIONS API TESTS
// ============================================================================

test('incident observations can be created, listed, paginated, and logged in history', async () => {
  const { db, baseUrl, close } = await startTestServer();

  try {
    const createIncidentRes = await fetch(`${baseUrl}/incidents`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-user-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: 'Payment API Latency Spike',
        service_name: 'payment-api',
        environment: 'production',
        severity: 'high',
        summary: 'Latency increased unexpectedly.',
      }),
    });

    assert.equal(createIncidentRes.status, 201);

    const incidentBody = await createIncidentRes.json();
    const incidentId = incidentBody.data.incident.id;

    const createObservationRes = await fetch(
      `${baseUrl}/incidents/${incidentId}/observations`,
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer token-user-a',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          observation_type: 'log_snippet',
          content: 'Database connection timeout observed in application logs.',
        }),
      }
    );

    assert.equal(createObservationRes.status, 201);

    const observationBody = await createObservationRes.json();
    const observation = observationBody.data.observation;

    assert.equal(observation.org_id, ORG_A);
    assert.equal(observation.incident_id, incidentId);
    assert.equal(observation.created_by, USER_A);
    assert.equal(observation.observation_type, 'log_snippet');
    assert.ok(observation.id);
    assert.equal(db.observations.length, 1);

    const observationHistory = db.history.find(
      (entry) => entry.event_type === 'observation_added'
    );

    assert.ok(observationHistory);
    assert.equal(observationHistory.org_id, ORG_A);
    assert.equal(observationHistory.incident_id, incidentId);
    assert.equal(observationHistory.actor_id, USER_A);
    assert.equal(
      observationHistory.payload.observation_id,
      observation.id
    );
    assert.equal(
      observationHistory.payload.observation_type,
      'log_snippet'
    );

    const secondObservationRes = await fetch(
      `${baseUrl}/incidents/${incidentId}/observations`,
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer token-user-a',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          observation_type: 'metric_anomaly',
          content: 'CPU utilization increased above its normal baseline.',
        }),
      }
    );

    assert.equal(secondObservationRes.status, 201);

    const listRes = await fetch(
      `${baseUrl}/incidents/${incidentId}/observations?page=1&limit=1`,
      {
        headers: {
          Authorization: 'Bearer token-user-a',
        },
      }
    );

    assert.equal(listRes.status, 200);

    const listBody = await listRes.json();

    assert.equal(listBody.ok, true);
    assert.equal(listBody.data.observations.length, 1);
    assert.equal(listBody.data.pagination.page, 1);
    assert.equal(listBody.data.pagination.limit, 1);
    assert.equal(listBody.data.pagination.total, 2);
    assert.equal(listBody.data.pagination.totalPages, 2);

    const secondPageRes = await fetch(
      `${baseUrl}/incidents/${incidentId}/observations?page=2&limit=1`,
      {
        headers: {
          Authorization: 'Bearer token-user-a',
        },
      }
    );

    assert.equal(secondPageRes.status, 200);

    const secondPageBody = await secondPageRes.json();

    assert.equal(secondPageBody.data.observations.length, 1);
    assert.equal(secondPageBody.data.pagination.page, 2);
  } finally {
    await close();
  }
});

test('observation validation rejects invalid types, empty content, and immutable fields', async () => {
  const { baseUrl, close } = await startTestServer();

  try {
    const createIncidentRes = await fetch(`${baseUrl}/incidents`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-user-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: 'Authentication Service Failure',
        service_name: 'auth-api',
        environment: 'production',
        severity: 'critical',
        summary: 'Authentication requests are failing.',
      }),
    });

    assert.equal(createIncidentRes.status, 201);

    const incidentId = (await createIncidentRes.json()).data.incident.id;

    const headers = {
      Authorization: 'Bearer token-user-a',
      'Content-Type': 'application/json',
    };

    const invalidType = await fetch(
      `${baseUrl}/incidents/${incidentId}/observations`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          observation_type: 'invalid_type',
          content: 'Some observation content.',
        }),
      }
    );

    assert.equal(invalidType.status, 400);
    assert.equal(
      (await invalidType.json()).error.code,
      'VALIDATION_ERROR'
    );

    const emptyContent = await fetch(
      `${baseUrl}/incidents/${incidentId}/observations`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          observation_type: 'user_note',
          content: '   ',
        }),
      }
    );

    assert.equal(emptyContent.status, 400);

    const immutableFields = await fetch(
      `${baseUrl}/incidents/${incidentId}/observations`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          observation_type: 'user_note',
          content: 'Attempted organization injection.',
          org_id: ORG_B,
          created_by: USER_B,
        }),
      }
    );

    assert.equal(immutableFields.status, 400);

    const invalidId = await fetch(
      `${baseUrl}/incidents/not-a-uuid/observations`,
      {
        headers: {
          Authorization: 'Bearer token-user-a',
        },
      }
    );

    assert.equal(invalidId.status, 400);

    const invalidPagination = await fetch(
      `${baseUrl}/incidents/${incidentId}/observations?limit=500`,
      {
        headers: {
          Authorization: 'Bearer token-user-a',
        },
      }
    );

    assert.equal(invalidPagination.status, 400);
  } finally {
    await close();
  }
});

test('viewers can read observations but cannot create them', async () => {
  const { baseUrl, close } = await startTestServer();

  try {
    const createIncidentRes = await fetch(`${baseUrl}/incidents`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-user-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: 'Frontend Gateway Failure',
        service_name: 'frontend-gateway',
        environment: 'production',
        severity: 'medium',
        summary: 'Gateway requests are intermittently failing.',
      }),
    });

    assert.equal(createIncidentRes.status, 201);

    const incidentId = (await createIncidentRes.json()).data.incident.id;

    const createObservationRes = await fetch(
      `${baseUrl}/incidents/${incidentId}/observations`,
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer token-user-a',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          observation_type: 'user_note',
          content: 'Observed intermittent gateway errors.',
        }),
      }
    );

    assert.equal(createObservationRes.status, 201);

    const viewerGet = await fetch(
      `${baseUrl}/incidents/${incidentId}/observations`,
      {
        headers: {
          Authorization: 'Bearer token-viewer-a',
        },
      }
    );

    assert.equal(viewerGet.status, 200);

    const viewerBody = await viewerGet.json();

    assert.equal(viewerBody.data.observations.length, 1);

    const viewerPost = await fetch(
      `${baseUrl}/incidents/${incidentId}/observations`,
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer token-viewer-a',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          observation_type: 'user_note',
          content: 'Viewer write attempt.',
        }),
      }
    );

    assert.equal(viewerPost.status, 403);
    assert.equal(
      (await viewerPost.json()).error.code,
      'INSUFFICIENT_ROLE'
    );
  } finally {
    await close();
  }
});

test('observation endpoints enforce cross-organization incident isolation', async () => {
  const { db, baseUrl, close } = await startTestServer();

  try {
    const createIncidentRes = await fetch(`${baseUrl}/incidents`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-user-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: 'Cross Organization Isolation Test',
        service_name: 'isolation-service',
        environment: 'production',
        severity: 'high',
        summary: 'Testing tenant isolation.',
      }),
    });

    assert.equal(createIncidentRes.status, 201);

    const incidentId = (await createIncidentRes.json()).data.incident.id;

    const headers = {
      Authorization: 'Bearer token-user-b',
      'X-Organization-Id': ORG_B,
      'Content-Type': 'application/json',
    };

    const crossGet = await fetch(
      `${baseUrl}/incidents/${incidentId}/observations`,
      { headers }
    );

    assert.equal(crossGet.status, 404);
    assert.equal(
      (await crossGet.json()).error.code,
      'INCIDENT_NOT_FOUND'
    );

    const crossPost = await fetch(
      `${baseUrl}/incidents/${incidentId}/observations`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          observation_type: 'user_note',
          content: 'Cross-organization write attempt.',
        }),
      }
    );

    assert.equal(crossPost.status, 404);
    assert.equal(
      (await crossPost.json()).error.code,
      'INCIDENT_NOT_FOUND'
    );

    assert.equal(db.observations.length, 0);
  } finally {
    await close();
  }
});

// ============================================================================
// PHASE 4 — INVESTIGATION HYPOTHESES API TESTS
// ============================================================================

async function createTestIncident(baseUrl) {
  const response = await fetch(`${baseUrl}/incidents`, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer token-user-a',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title: 'Hypothesis Test Incident',
      service_name: 'hypothesis-service',
      environment: 'production',
      severity: 'high',
      summary: 'Incident created for hypothesis API tests.',
    }),
  });

  assert.equal(response.status, 201);

  const body = await response.json();

  return body.data.incident;
}

test('hypotheses can be created, listed, paginated, filtered, and logged in history', async () => {
  const { db, baseUrl, close } = await startTestServer();

  try {
    const incident = await createTestIncident(baseUrl);

    const headers = {
      Authorization: 'Bearer token-user-a',
      'Content-Type': 'application/json',
    };

    const createFirst = await fetch(
      `${baseUrl}/incidents/${incident.id}/hypotheses`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          statement: 'Database connection pool exhaustion is causing the latency spike.',
          evidence_summary: 'Connection usage reached the configured pool limit.',
        }),
      }
    );

    assert.equal(createFirst.status, 201);

    const firstBody = await createFirst.json();
    const first = firstBody.data.hypothesis;

    assert.equal(first.org_id, ORG_A);
    assert.equal(first.incident_id, incident.id);
    assert.equal(first.created_by, USER_A);
    assert.equal(first.status, 'proposed');
    assert.equal(first.tested_by, null);
    assert.ok(first.id);

    assert.equal(db.hypotheses.length, 1);

    const createdHistory = db.history.find(
      (entry) => entry.event_type === 'hypothesis_added'
    );

    assert.ok(createdHistory);
    assert.equal(createdHistory.org_id, ORG_A);
    assert.equal(createdHistory.incident_id, incident.id);
    assert.equal(createdHistory.actor_id, USER_A);
    assert.equal(
      createdHistory.payload.hypothesis_id,
      first.id
    );

    const createSecond = await fetch(
      `${baseUrl}/incidents/${incident.id}/hypotheses`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          statement: 'A recent deployment introduced an inefficient database query.',
          evidence_summary: 'The deployment preceded the first observed latency increase.',
        }),
      }
    );

    assert.equal(createSecond.status, 201);

    const listResponse = await fetch(
      `${baseUrl}/incidents/${incident.id}/hypotheses?page=1&limit=1`,
      {
        headers,
      }
    );

    assert.equal(listResponse.status, 200);

    const listBody = await listResponse.json();

    assert.equal(listBody.ok, true);
    assert.equal(listBody.data.hypotheses.length, 1);
    assert.equal(listBody.data.pagination.page, 1);
    assert.equal(listBody.data.pagination.limit, 1);
    assert.equal(listBody.data.pagination.total, 2);
    assert.equal(listBody.data.pagination.totalPages, 2);

    const secondPage = await fetch(
      `${baseUrl}/incidents/${incident.id}/hypotheses?page=2&limit=1`,
      { headers }
    );

    assert.equal(secondPage.status, 200);
    assert.equal(
      (await secondPage.json()).data.hypotheses.length,
      1
    );

    const statusFilter = await fetch(
      `${baseUrl}/incidents/${incident.id}/hypotheses?status=proposed`,
      { headers }
    );

    assert.equal(statusFilter.status, 200);

    const statusBody = await statusFilter.json();

    assert.equal(statusBody.data.hypotheses.length, 2);
    assert.ok(
      statusBody.data.hypotheses.every(
        (item) => item.status === 'proposed'
      )
    );
  } finally {
    await close();
  }
});

test('hypothesis validation rejects invalid statements, statuses, failure reasons, and immutable fields', async () => {
  const { baseUrl, close } = await startTestServer();

  try {
    const incident = await createTestIncident(baseUrl);

    const headers = {
      Authorization: 'Bearer token-user-a',
      'Content-Type': 'application/json',
    };

    const invalidStatement = await fetch(
      `${baseUrl}/incidents/${incident.id}/hypotheses`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          statement: 'abc',
        }),
      }
    );

    assert.equal(invalidStatement.status, 400);

    const immutableCreate = await fetch(
      `${baseUrl}/incidents/${incident.id}/hypotheses`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          statement: 'A valid hypothesis statement.',
          org_id: ORG_B,
          created_by: USER_B,
          status: 'confirmed',
          tested_by: USER_B,
        }),
      }
    );

    assert.equal(immutableCreate.status, 400);

    const invalidStatus = await fetch(
      `${baseUrl}/incidents/${incident.id}/hypotheses`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          statement: 'Another valid hypothesis statement.',
          status: 'confirmed',
        }),
      }
    );

    assert.equal(invalidStatus.status, 400);

    const invalidPagination = await fetch(
      `${baseUrl}/incidents/${incident.id}/hypotheses?limit=500`,
      { headers }
    );

    assert.equal(invalidPagination.status, 400);

    const invalidFilter = await fetch(
      `${baseUrl}/incidents/${incident.id}/hypotheses?status=invalid`,
      { headers }
    );

    assert.equal(invalidFilter.status, 400);
  } finally {
    await close();
  }
});

test('hypothesis status updates enforce testing attribution and failure reasons', async () => {
  const { db, baseUrl, close } = await startTestServer();

  try {
    const incident = await createTestIncident(baseUrl);

    const headers = {
      Authorization: 'Bearer token-user-a',
      'Content-Type': 'application/json',
    };

    const createResponse = await fetch(
      `${baseUrl}/incidents/${incident.id}/hypotheses`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          statement: 'A database connection pool limit caused the failure.',
        }),
      }
    );

    assert.equal(createResponse.status, 201);

    const hypothesis = (
      await createResponse.json()
    ).data.hypothesis;

    const testingResponse = await fetch(
      `${baseUrl}/incidents/${incident.id}/hypotheses/${hypothesis.id}`,
      {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          status: 'testing',
        }),
      }
    );

    assert.equal(testingResponse.status, 200);

    const testingBody = await testingResponse.json();

    assert.equal(testingBody.data.hypothesis.status, 'testing');
    assert.equal(testingBody.data.hypothesis.tested_by, USER_A);

    const disprovenWithoutReason = await fetch(
      `${baseUrl}/incidents/${incident.id}/hypotheses/${hypothesis.id}`,
      {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          status: 'disproven',
        }),
      }
    );

    assert.equal(disprovenWithoutReason.status, 400);

    const disproven = await fetch(
      `${baseUrl}/incidents/${incident.id}/hypotheses/${hypothesis.id}`,
      {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          status: 'disproven',
          failure_reason: 'Connection pool metrics remained normal during the incident.',
        }),
      }
    );

    assert.equal(disproven.status, 200);

    const disprovenBody = await disproven.json();

    assert.equal(disprovenBody.data.hypothesis.status, 'disproven');
    assert.equal(
      disprovenBody.data.hypothesis.failure_reason,
      'Connection pool metrics remained normal during the incident.'
    );
    assert.equal(disprovenBody.data.hypothesis.tested_by, USER_A);

    const historyEvents = db.history.filter(
      (entry) => entry.event_type === 'hypothesis_updated'
    );

    assert.equal(historyEvents.length, 2);
    assert.equal(historyEvents[0].actor_id, USER_A);
    assert.equal(historyEvents[1].actor_id, USER_A);
  } finally {
    await close();
  }
});

test('terminal hypotheses cannot be reopened or have their failure reason altered', async () => {
  const { baseUrl, close } = await startTestServer();

  try {
    const incident = await createTestIncident(baseUrl);

    const headers = {
      Authorization: 'Bearer token-user-a',
      'Content-Type': 'application/json',
    };

    const createResponse = await fetch(
      `${baseUrl}/incidents/${incident.id}/hypotheses`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          statement: 'A deployment caused the application failure.',
        }),
      }
    );

    assert.equal(createResponse.status, 201);

    const hypothesis = (
      await createResponse.json()
    ).data.hypothesis;

    const terminalResponse = await fetch(
      `${baseUrl}/incidents/${incident.id}/hypotheses/${hypothesis.id}`,
      {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          status: 'abandoned',
          failure_reason: 'The investigation was superseded by stronger evidence.',
        }),
      }
    );

    assert.equal(terminalResponse.status, 200);

    const reopenResponse = await fetch(
      `${baseUrl}/incidents/${incident.id}/hypotheses/${hypothesis.id}`,
      {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          status: 'testing',
        }),
      }
    );

    assert.equal(reopenResponse.status, 409);

    const changeReasonResponse = await fetch(
      `${baseUrl}/incidents/${incident.id}/hypotheses/${hypothesis.id}`,
      {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          failure_reason: 'Changed after terminal state.',
        }),
      }
    );

    assert.equal(changeReasonResponse.status, 409);
  } finally {
    await close();
  }
});

test('viewers can read hypotheses but cannot create or update them', async () => {
  const { baseUrl, close } = await startTestServer();

  try {
    const incident = await createTestIncident(baseUrl);

    const createResponse = await fetch(
      `${baseUrl}/incidents/${incident.id}/hypotheses`,
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer token-user-a',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          statement: 'A recent deployment caused the incident.',
        }),
      }
    );

    assert.equal(createResponse.status, 201);

    const hypothesis = (
      await createResponse.json()
    ).data.hypothesis;

    const viewerHeaders = {
      Authorization: 'Bearer token-viewer-a',
      'Content-Type': 'application/json',
    };

    const viewerList = await fetch(
      `${baseUrl}/incidents/${incident.id}/hypotheses`,
      {
        headers: viewerHeaders,
      }
    );

    assert.equal(viewerList.status, 200);
    assert.equal(
      (await viewerList.json()).data.hypotheses.length,
      1
    );

    const viewerCreate = await fetch(
      `${baseUrl}/incidents/${incident.id}/hypotheses`,
      {
        method: 'POST',
        headers: viewerHeaders,
        body: JSON.stringify({
          statement: 'Viewer write attempt hypothesis.',
        }),
      }
    );

    assert.equal(viewerCreate.status, 403);
    assert.equal(
      (await viewerCreate.json()).error.code,
      'INSUFFICIENT_ROLE'
    );

    const viewerUpdate = await fetch(
      `${baseUrl}/incidents/${incident.id}/hypotheses/${hypothesis.id}`,
      {
        method: 'PATCH',
        headers: viewerHeaders,
        body: JSON.stringify({
          status: 'testing',
        }),
      }
    );

    assert.equal(viewerUpdate.status, 403);
    assert.equal(
      (await viewerUpdate.json()).error.code,
      'INSUFFICIENT_ROLE'
    );
  } finally {
    await close();
  }
});

test('hypothesis endpoints enforce cross-organization incident and hypothesis isolation', async () => {
  const { db, baseUrl, close } = await startTestServer();

  try {
    const incident = await createTestIncident(baseUrl);

    const createResponse = await fetch(
      `${baseUrl}/incidents/${incident.id}/hypotheses`,
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer token-user-a',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          statement: 'The database connection pool caused the incident.',
        }),
      }
    );

    assert.equal(createResponse.status, 201);

    const hypothesis = (
      await createResponse.json()
    ).data.hypothesis;

    const crossHeaders = {
      Authorization: 'Bearer token-user-b',
      'X-Organization-Id': ORG_B,
      'Content-Type': 'application/json',
    };

    const crossList = await fetch(
      `${baseUrl}/incidents/${incident.id}/hypotheses`,
      {
        headers: crossHeaders,
      }
    );

    assert.equal(crossList.status, 404);
    assert.equal(
      (await crossList.json()).error.code,
      'INCIDENT_NOT_FOUND'
    );

    const crossCreate = await fetch(
      `${baseUrl}/incidents/${incident.id}/hypotheses`,
      {
        method: 'POST',
        headers: crossHeaders,
        body: JSON.stringify({
          statement: 'Cross-organization hypothesis attempt.',
        }),
      }
    );

    assert.equal(crossCreate.status, 404);

    const crossUpdate = await fetch(
      `${baseUrl}/incidents/${incident.id}/hypotheses/${hypothesis.id}`,
      {
        method: 'PATCH',
        headers: crossHeaders,
        body: JSON.stringify({
          status: 'testing',
        }),
      }
    );

    assert.equal(crossUpdate.status, 404);

    assert.equal(db.hypotheses.length, 1);
    assert.equal(db.hypotheses[0].org_id, ORG_A);
  } finally {
    await close();
  }
});

// ============================================================================
// PHASE 4 — INVESTIGATION HISTORY API TESTS
// ============================================================================

test('investigation history can be listed with pagination and newest-first ordering', async () => {
  const { db, baseUrl, close } = await startTestServer();

  try {
    const incident = await createTestIncident(baseUrl);

    const createdAt = Date.parse(
  db.history.find(
    (entry) => entry.event_type === 'incident_created'
  ).created_at
);

const baseTime = createdAt + 1000;

    db.history.push(
      {
        id: '90000000-0000-4000-8000-000000000001',
        org_id: ORG_A,
        incident_id: incident.id,
        actor_id: USER_A,
        event_type: 'observation_added',
        payload: { observation_type: 'log_snippet' },
        created_at: new Date(baseTime + 1000).toISOString(),
      },
      {
        id: '90000000-0000-4000-8000-000000000002',
        org_id: ORG_A,
        incident_id: incident.id,
        actor_id: USER_A,
        event_type: 'hypothesis_added',
        payload: { status: 'proposed' },
        created_at: new Date(baseTime + 2000).toISOString(),
      }
    );

    const headers = {
      Authorization: 'Bearer token-user-a',
    };

    const firstPage = await fetch(
      `${baseUrl}/incidents/${incident.id}/history?page=1&limit=2`,
      { headers }
    );

    assert.equal(firstPage.status, 200);

    const firstBody = await firstPage.json();

    assert.equal(firstBody.ok, true);
    assert.equal(firstBody.data.history.length, 2);
    assert.equal(firstBody.data.pagination.page, 1);
    assert.equal(firstBody.data.pagination.limit, 2);
    assert.equal(firstBody.data.pagination.total, 3);
    assert.equal(firstBody.data.pagination.totalPages, 2);

    assert.equal(
      firstBody.data.history[0].event_type,
      'hypothesis_added'
    );

    assert.equal(
      firstBody.data.history[1].event_type,
      'observation_added'
    );

    const secondPage = await fetch(
      `${baseUrl}/incidents/${incident.id}/history?page=2&limit=2`,
      { headers }
    );

    assert.equal(secondPage.status, 200);

    const secondBody = await secondPage.json();

    assert.equal(secondBody.data.history.length, 1);
    assert.equal(
      secondBody.data.history[0].event_type,
      'incident_created'
    );
    assert.equal(secondBody.data.pagination.page, 2);
  } finally {
    await close();
  }
});

test('viewers can read investigation history', async () => {
  const { baseUrl, close } = await startTestServer();

  try {
    const incident = await createTestIncident(baseUrl);

    const response = await fetch(
      `${baseUrl}/incidents/${incident.id}/history`,
      {
        headers: {
          Authorization: 'Bearer token-viewer-a',
        },
      }
    );

    assert.equal(response.status, 200);

    const body = await response.json();

    assert.equal(body.ok, true);
    assert.ok(body.data.history.length >= 1);
    assert.equal(
      body.data.history[0].event_type,
      'incident_created'
    );
  } finally {
    await close();
  }
});

test('investigation history enforces cross-organization isolation', async () => {
  const { db, baseUrl, close } = await startTestServer();

  try {
    const incident = await createTestIncident(baseUrl);

    const crossHeaders = {
      Authorization: 'Bearer token-user-b',
      'X-Organization-Id': ORG_B,
    };

    const response = await fetch(
      `${baseUrl}/incidents/${incident.id}/history`,
      { headers: crossHeaders }
    );

    assert.equal(response.status, 404);
    assert.equal(
      (await response.json()).error.code,
      'INCIDENT_NOT_FOUND'
    );

    assert.equal(
      db.history.every((entry) => entry.org_id === ORG_A),
      true
    );
  } finally {
    await close();
  }
});

test('investigation history validates pagination and exposes no write endpoints', async () => {
  const { baseUrl, close } = await startTestServer();

  try {
    const incident = await createTestIncident(baseUrl);

    const headers = {
      Authorization: 'Bearer token-user-a',
      'Content-Type': 'application/json',
    };

    const invalidPagination = await fetch(
      `${baseUrl}/incidents/${incident.id}/history?limit=500`,
      { headers }
    );

    assert.equal(invalidPagination.status, 400);

    for (const method of ['POST', 'PATCH', 'DELETE']) {
      const response = await fetch(
        `${baseUrl}/incidents/${incident.id}/history`,
        {
          method,
          headers,
          body: method === 'POST' || method === 'PATCH'
            ? JSON.stringify({ event_type: 'tampered_event' })
            : undefined,
        }
      );

      assert.equal(response.status, 404);
    }
  } finally {
    await close();
  }
});
// ============================================================================
// PHASE 5 — INVESTIGATION ANALYSIS API TESTS
// ============================================================================

test('investigation analysis returns evidence coverage and hypotheses without modifying records', async () => {
  const { db, baseUrl, close } = await startTestServer();

  try {
    const incident = await createTestIncident(baseUrl);

    const headers = {
      Authorization: 'Bearer token-user-a',
      'Content-Type': 'application/json',
    };

    // Add an observation through the existing API.
    const observationResponse = await fetch(
      `${baseUrl}/incidents/${incident.id}/observations`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          observation_type: 'log_snippet',
          content: 'Database connection timeout observed in application logs.',
        }),
      }
    );

    assert.equal(observationResponse.status, 201);

    // Add a hypothesis through the existing API.
    const hypothesisResponse = await fetch(
      `${baseUrl}/incidents/${incident.id}/hypotheses`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          statement:
            'Database connection pool exhaustion may be causing the incident.',
          evidence_summary:
            'Connection timeout messages were observed in application logs.',
        }),
      }
    );

    assert.equal(hypothesisResponse.status, 201);

    // Snapshot existing records before running the read-only analysis.
    const observationsBefore = structuredClone(db.observations);
    const hypothesesBefore = structuredClone(db.hypotheses);
    const historyBefore = structuredClone(db.history);

    const analysisResponse = await fetch(
      `${baseUrl}/investigation/${incident.id}/analyze`,
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer token-user-a',
        },
      }
    );

    assert.equal(analysisResponse.status, 200);

    const body = await analysisResponse.json();

    assert.equal(body.ok, true);
    assert.equal(body.data.incident.id, incident.id);

    const assessment = body.data.assessment;

    assert.equal(
      assessment.analysis_type,
      'deterministic_evidence_assessment'
    );

    assert.ok(assessment.generated_at);
    assert.ok(assessment.evidence_coverage);
    assert.equal(
      assessment.evidence_coverage.total_observations,
      1
    );

    assert.equal(
      assessment.observation_type_counts.log_snippet,
      1
    );

    assert.ok(Array.isArray(assessment.evidence_coverage.present));
    assert.ok(Array.isArray(assessment.evidence_coverage.missing));
    assert.ok(Array.isArray(assessment.hypotheses));
    assert.ok(Array.isArray(assessment.suggestions));
    assert.ok(Array.isArray(assessment.limitations));

    assert.equal(assessment.hypotheses.length, 1);

    assert.equal(
      assessment.hypotheses[0].assessment_status,
      'requires_engineer_review'
    );

    // Analysis must not change existing records or append history.
    assert.deepEqual(db.observations, observationsBefore);
    assert.deepEqual(db.hypotheses, hypothesesBefore);
    assert.deepEqual(db.history, historyBefore);
  } finally {
    await close();
  }
});

test('viewers can run read-only investigation analysis', async () => {
  const { baseUrl, close } = await startTestServer();

  try {
    const incident = await createTestIncident(baseUrl);

    const response = await fetch(
      `${baseUrl}/investigation/${incident.id}/analyze`,
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer token-viewer-a',
        },
      }
    );

    assert.equal(response.status, 200);

    const body = await response.json();

    assert.equal(body.ok, true);
    assert.equal(body.data.incident.id, incident.id);
  } finally {
    await close();
  }
});

test('investigation analysis prevents cross-organization access and memory recall', async () => {
  let recallCalled = false;

  const hindsightClient = {
    recall: async () => {
      recallCalled = true;
      return { results: [] };
    },
  };

  const { baseUrl, close } = await startTestServer(
    undefined,
    hindsightClient
  );

  try {
    const incident = await createTestIncident(baseUrl);

    const response = await fetch(
      `${baseUrl}/investigation/${incident.id}/analyze`,
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer token-user-b',
          'X-Organization-Id': ORG_B,
        },
      }
    );

    assert.equal(response.status, 404);

    const body = await response.json();

    assert.equal(body.ok, false);
    assert.equal(body.error.code, 'INCIDENT_NOT_FOUND');
    assert.equal(recallCalled, false);
  } finally {
    await close();
  }
});

test('investigation analysis rejects invalid incident IDs', async () => {
  const { baseUrl, close } = await startTestServer();

  try {
    const response = await fetch(
      `${baseUrl}/investigation/not-a-valid-uuid/analyze`,
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer token-user-a',
        },
      }
    );

    assert.equal(response.status, 400);

    const body = await response.json();

    assert.equal(body.ok, false);
    assert.equal(body.error.code, 'VALIDATION_ERROR');
  } finally {
    await close();
  }
});
test('investigation analysis recalls memories from the authenticated organization bank', async () => {
  let recalledBankId = null;
  let recalledQuery = null;

  const hindsightClient = {
    recall: async (bankId, query, options) => {
      recalledBankId = bankId;
      recalledQuery = query;

      assert.equal(options.maxTokens, 1200);
      assert.equal(options.preferObservations, true);

      return {
        results: [
          {
            id: 'memory-test-1',
            text: 'A previous verified incident was resolved by correcting database connection pool configuration.',
            type: 'observation',
            context: 'Verified historical incident',
            scores: { final: 0.92 },
          },
        ],
      };
    },
  };

  const { baseUrl, close } = await startTestServer(
    undefined,
    hindsightClient
  );

  try {
    const incident = await createTestIncident(baseUrl);

    const response = await fetch(
      `${baseUrl}/investigation/${incident.id}/analyze`,
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer token-user-a',
        },
      }
    );

    assert.equal(response.status, 200);

    const body = await response.json();

    assert.equal(body.ok, true);
    assert.equal(recalledBankId, 'test-bank-org-a');
    assert.ok(recalledQuery.includes('Hypothesis Test Incident'));

    assert.equal(body.data.memory_context.status, 'available');
    assert.equal(body.data.memory_context.results.length, 1);

    assert.equal(
      body.data.memory_context.results[0].id,
      'memory-test-1'
    );

    assert.equal(
      body.data.memory_context.results[0].interpretation,
      'historical_context_requires_engineer_review'
    );

    assert.ok(body.data.memory_context.disclaimer);
  } finally {
    await close();
  }
});
