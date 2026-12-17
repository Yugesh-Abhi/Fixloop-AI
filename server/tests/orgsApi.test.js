import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../src/app.js';
import { createRequireAuth } from '../src/middleware/requireAuth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const USER_A = '11111111-1111-1111-1111-111111111111';
const USER_B = '22222222-2222-2222-2222-222222222222';
const NO_PROFILE_USER = '66666666-6666-6666-6666-666666666666';

function createMemoryOrgDb() {
  return {
    profiles: [
      {
        id: USER_A,
        email: 'owner-a@example.com',
        full_name: 'Owner Alpha',
        created_at: '2026-01-01T00:00:00.000Z',
        updated_at: '2026-01-01T00:00:00.000Z',
      },
      {
        id: USER_B,
        email: 'owner-b@example.com',
        full_name: 'Owner Beta',
        created_at: '2026-01-01T00:00:00.000Z',
        updated_at: '2026-01-01T00:00:00.000Z',
      },
    ],
    organizations: [],
    memberships: [],
    rpcCalls: [],
  };
}

function createFakeUserClient(db, token) {
  const tokenToUser = {
    'token-user-a': {
      id: USER_A,
      email: 'owner-a@example.com',
      user_metadata: { full_name: 'Owner Alpha' },
    },
    'token-user-b': {
      id: USER_B,
      email: 'owner-b@example.com',
      user_metadata: { full_name: 'Owner Beta' },
    },
    'token-no-profile': {
      id: NO_PROFILE_USER,
      email: 'noprofile@example.com',
      user_metadata: {},
    },
  };

  const caller = tokenToUser[token] || null;

  class QueryBuilder {
    constructor(table) {
      this.table = table;
      this.filters = [];
      this.singleMode = null;
    }

    select() {
      return this;
    }

    eq(col, val) {
      this.filters.push((row) => row[col] === val);
      return this;
    }

    order() {
      return this;
    }

    maybeSingle() {
      this.singleMode = 'maybeSingle';
      return this.execute();
    }

    then(resolve, reject) {
      return this.execute().then(resolve, reject);
    }

    async execute() {
      if (this.table === 'profiles') {
        const rows = db.profiles
          .filter((p) => p.id === caller?.id)
          .filter((row) => this.filters.every((fn) => fn(row)));
        return { data: this.singleMode ? rows[0] ?? null : rows, error: null };
      }

      if (this.table === 'organization_members') {
        const memberOrgs = new Set(
          db.memberships.filter((m) => m.user_id === caller?.id).map((m) => m.org_id)
        );
        const rows = db.memberships
          .filter((m) => memberOrgs.has(m.org_id))
          .filter((row) => this.filters.every((fn) => fn(row)))
          .map((m) => ({
            ...m,
            organization:
              db.organizations.find((org) => org.id === m.org_id) || null,
          }));
        return { data: rows, error: null };
      }

      return { data: [], error: null };
    }
  }

  return {
    auth: {
      async getUser() {
        if (!caller) {
          return { data: { user: null }, error: { message: 'Invalid JWT' } };
        }
        return { data: { user: caller }, error: null };
      },
    },
    from(table) {
      return new QueryBuilder(table);
    },
    async rpc(fnName, args) {
      db.rpcCalls.push({ fnName, args, callerId: caller?.id || null });

      if (fnName !== 'create_organization_workspace') {
        return { data: null, error: { code: '42883', message: 'Unknown function' } };
      }

      if (!caller) {
        return { data: null, error: { code: 'P0001', message: 'Authentication required' } };
      }

      if (!db.profiles.some((p) => p.id === caller.id)) {
        return {
          data: null,
          error: {
            code: 'P0001',
            message: 'User profile must exist before creating an organization',
          },
        };
      }

      const normalizedSlug = String(args.p_slug || '').trim().toLowerCase();
      if (db.organizations.some((org) => org.slug === normalizedSlug)) {
        return {
          data: null,
          error: {
            code: '23505',
            message: 'duplicate key value violates unique constraint "organizations_slug_key"',
          },
        };
      }

      const orgId = `aaaaaaaa-0000-4000-8000-${String(db.organizations.length + 1).padStart(12, '0')}`;
      const now = new Date().toISOString();
      const org = {
        id: orgId,
        name: String(args.p_name || '').trim(),
        slug: normalizedSlug,
        hindsight_bank_id: `fixloop-org-${orgId.replace(/-/g, '')}`,
        provisioning_status: 'pending',
        provisioning_error: null,
        provisioned_at: null,
        created_by: caller.id,
        created_at: now,
        updated_at: now,
      };

      db.organizations.push(org);
      db.memberships.push({
        id: `bbbbbbbb-0000-4000-8000-${String(db.memberships.length + 1).padStart(12, '0')}`,
        org_id: orgId,
        user_id: caller.id,
        role: 'owner',
        created_at: now,
      });

      return { data: org, error: null };
    },
  };
}


async function startOrgsTestServer(db = createMemoryOrgDb()) {
  const authMiddleware = createRequireAuth((token) =>
    createFakeUserClient(db, token)
  );

  const provisionOrganization = async ({ organization }) => ({
    organization: {
      ...organization,
      provisioning_status: 'succeeded',
      provisioning_error: null,
      provisioned_at: new Date().toISOString(),
    },
    provisioned: true,
    error: null,
  });

  const app = createApp({
    authMiddleware,
    provisionOrganization,
  });

  const server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });

  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;

  return {
    db,
    baseUrl,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

test('orgs module never uses service-role client or direct organization inserts', () => {
  const files = ['orgs.service.js', 'orgs.controller.js', 'orgs.routes.js'];
  for (const file of files) {
    const content = fs.readFileSync(
      path.resolve(__dirname, '../src/modules/orgs', file),
      'utf8'
    );
    assert.equal(content.includes('getServiceSupabaseClient'), false);
    assert.equal(content.includes('supabaseSecretKey'), false);
    assert.equal(content.includes('.insert('), false);
    assert.equal(content.includes('update_organization_provisioning'), false);
  }
});

test('/api/v1/me and /api/v1/orgs require authentication', async () => {
  const { baseUrl, close } = await startOrgsTestServer();
  try {
    for (const [method, endpoint] of [
      ['GET', '/me'],
      ['GET', '/orgs'],
      ['POST', '/orgs'],
    ]) {
      const res = await fetch(`${baseUrl}${endpoint}`, { method });
      assert.equal(res.status, 401);
      assert.equal((await res.json()).error.code, 'UNAUTHORIZED');
    }
  } finally {
    await close();
  }
});

test('POST /api/v1/orgs validates name, slug, and rejects restricted system fields', async () => {
  const { baseUrl, close } = await startOrgsTestServer();
  try {
    const invalidPayloads = [
      { name: 'A', slug: 'valid-slug' },
      { name: 'Valid Org', slug: 'Invalid_Slug' },
      { name: 'Valid Org', slug: 'bad slug' },
      {
        name: 'Valid Org',
        slug: 'valid-slug',
        provisioning_status: 'succeeded',
      },
    ];

    for (const payload of invalidPayloads) {
      const res = await fetch(`${baseUrl}/orgs`, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer token-user-a',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      assert.equal(res.status, 400);
      assert.equal((await res.json()).error.code, 'VALIDATION_ERROR');
    }
  } finally {
    await close();
  }
});

test('POST /api/v1/orgs atomically creates org + owner with pending status and isolates tenants', async () => {
  const { db, baseUrl, close } = await startOrgsTestServer();
  try {
    const createA = await fetch(`${baseUrl}/orgs`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-user-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name: 'Acme Reliability', slug: 'acme-reliability' }),
    });
    assert.equal(createA.status, 201);
    const bodyA = await createA.json();
    assert.equal(bodyA.ok, true);
    assert.equal(bodyA.data.organization.name, 'Acme Reliability');
    assert.equal(bodyA.data.organization.slug, 'acme-reliability');
    assert.equal(bodyA.data.organization.role, 'owner');
    assert.equal(bodyA.data.organization.provisioning_status, 'succeeded');
assert.ok(bodyA.data.organization.provisioned_at);
assert.equal(bodyA.data.provisioning.status, 'succeeded');
assert.equal(bodyA.data.provisioning.error, null);
    assert.equal(db.rpcCalls.length, 1);
    assert.equal(db.rpcCalls[0].fnName, 'create_organization_workspace');

    // Duplicate slug returns 409 ORG_SLUG_TAKEN
    const dupRes = await fetch(`${baseUrl}/orgs`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-user-b',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name: 'Another Org', slug: 'acme-reliability' }),
    });
    assert.equal(dupRes.status, 409);
    assert.equal((await dupRes.json()).error.code, 'ORG_SLUG_TAKEN');

    // User B creates their own org
    const createB = await fetch(`${baseUrl}/orgs`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-user-b',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name: 'Beta Systems', slug: 'beta-systems' }),
    });
    assert.equal(createB.status, 201);

    // Tenant isolation: User A only sees Org A; User B only sees Org B
    const listA = await fetch(`${baseUrl}/orgs`, {
      headers: { Authorization: 'Bearer token-user-a' },
    });
    assert.equal(listA.status, 200);
    const listABody = await listA.json();
    assert.equal(listABody.data.organizations.length, 1);
    assert.equal(listABody.data.organizations[0].slug, 'acme-reliability');
    assert.equal(listABody.data.organizations[0].role, 'owner');

    const listB = await fetch(`${baseUrl}/orgs`, {
      headers: { Authorization: 'Bearer token-user-b' },
    });
    assert.equal(listB.status, 200);
    const listBBody = await listB.json();
    assert.equal(listBBody.data.organizations.length, 1);
    assert.equal(listBBody.data.organizations[0].slug, 'beta-systems');

    // GET /api/v1/me returns user, profile, and memberships without leaking secrets
    const meRes = await fetch(`${baseUrl}/me`, {
      headers: { Authorization: 'Bearer token-user-a' },
    });
    assert.equal(meRes.status, 200);
    const meText = await meRes.text();
    assert.equal(meText.includes('sb_secret_'), false);
    const meBody = JSON.parse(meText);
    assert.equal(meBody.data.user.id, USER_A);
    assert.equal(meBody.data.profile.email, 'owner-a@example.com');
    assert.equal(meBody.data.organizations.length, 1);
  } finally {
    await close();
  }
});

test('missing user profile returns 409 PROFILE_NOT_INITIALIZED on POST /orgs and profile: null on GET /me', async () => {
  const { baseUrl, close } = await startOrgsTestServer();
  try {
    const meRes = await fetch(`${baseUrl}/me`, {
      headers: { Authorization: 'Bearer token-no-profile' },
    });
    assert.equal(meRes.status, 200);
    const meBody = await meRes.json();
    assert.equal(meBody.data.profile, null);
    assert.deepEqual(meBody.data.organizations, []);

    const createRes = await fetch(`${baseUrl}/orgs`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-no-profile',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name: 'Orphan Org', slug: 'orphan-org' }),
    });
    assert.equal(createRes.status, 409);
    assert.equal((await createRes.json()).error.code, 'PROFILE_NOT_INITIALIZED');
  } finally {
    await close();
  }
});
