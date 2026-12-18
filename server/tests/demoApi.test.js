
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';

import { createDemoRouter } from '../src/modules/demo/demo.routes.js';
import {
  errorHandler,
  notFoundHandler,
} from '../src/middleware/errorHandler.js';

function createMemorySupabase() {
  const rows = new Map();
  const accessedTables = new Set();

  function query(table) {
    accessedTables.add(table);

    const filters = [];
    let operation = 'select';
    let payload = null;

    const builder = {
      insert(value) {
        operation = 'insert';
        payload = value;
        return builder;
      },

      update(value) {
        operation = 'update';
        payload = value;
        return builder;
      },

      select() {
        return builder;
      },

      eq(column, value) {
        filters.push((row) => row[column] === value);
        return builder;
      },

      gt(column, value) {
        filters.push((row) => row[column] > value);
        return builder;
      },

      async single() {
        const result = await execute();

        if (Array.isArray(result.data)) {
          return {
            data: result.data[0] ?? null,
            error: result.error,
          };
        }

        return result;
      },

      async maybeSingle() {
        const result = await execute();

        if (Array.isArray(result.data)) {
          return {
            data: result.data[0] ?? null,
            error: result.error,
          };
        }

        return result;
      },

      then(resolve, reject) {
        return execute().then(resolve, reject);
      },
    };

    async function execute() {
      if (!rows.has(table)) {
        rows.set(table, []);
      }

      const tableRows = rows.get(table);

      if (operation === 'insert') {
        const now = new Date().toISOString();

        const inserted = {
          id: crypto.randomUUID(),
          created_at: now,
          updated_at: now,
          ...structuredClone(payload),
        };

        tableRows.push(inserted);

        return {
          data: structuredClone(inserted),
          error: null,
        };
      }

      const matching = tableRows.filter((row) =>
        filters.every((filter) => filter(row)),
      );

      if (operation === 'update') {
        for (const row of matching) {
          Object.assign(row, structuredClone(payload));
        }

        return {
          data: matching.map((row) => ({ id: row.id })),
          error: null,
        };
      }

      return {
        data: structuredClone(matching),
        error: null,
      };
    }

    return builder;
  }

  return {
    from: query,
    rows,
    accessedTables,
  };
}

function createTestServer() {
  const supabase = createMemorySupabase();
  const app = express();

  app.use(express.json());
  app.use('/api/v1/demo', createDemoRouter({ supabase }));
  app.use(notFoundHandler);
  app.use(errorHandler);

  const server = app.listen(0, '127.0.0.1');

  return new Promise((resolve) => {
    server.on('listening', () => {
      const { port } = server.address();

      resolve({
        supabase,
        baseUrl: `http://127.0.0.1:${port}/api/v1/demo`,
        close: () =>
          new Promise((done, reject) => {
            server.close((error) => {
              if (error) reject(error);
              else done();
            });
          }),
      });
    });
  });
}

let server;

after(async () => {
  if (server) {
    await server.close();
  }
});

async function request(path, options = {}) {
  const response = await fetch(`${server.baseUrl}${path}`, {
    ...options,
    headers: {
      ...(options.body
        ? { 'Content-Type': 'application/json' }
        : {}),
      ...options.headers,
    },
  });

  const body = await response.json();

  return {
    status: response.status,
    body,
  };
}

async function createSession() {
  const response = await request('/sessions', {
    method: 'POST',
  });

  assert.equal(response.status, 201);
  assert.equal(response.body.ok, true);

  return {
    token: response.body.data.token,
    workspace: response.body.data.workspace,
  };
}

function auth(token) {
  return {
    Authorization: `Bearer ${token}`,
  };
}

const incidentPayload = {
  title: 'Checkout API outage',
  service_name: 'checkout-api',
  environment: 'production',
  severity: 'high',
  status: 'open',
  summary: 'Checkout requests are intermittently failing.',
  deployment_ref: 'deploy-test-001',
};

test.before(async () => {
  server = await createTestServer();
});

test('creates an isolated demo session with three seeded incidents', async () => {
  const session = await createSession();

  assert.ok(session.token);
  assert.equal(session.token.length, 64);
  assert.ok(session.workspace.id);
  assert.ok(session.workspace.expiresAt);

  const response = await request('/workspace', {
    headers: auth(session.token),
  });

  assert.equal(response.status, 200);
  assert.equal(response.body.ok, true);

  assert.equal(
    response.body.data.state.incidents.length,
    3,
  );

  assert.equal(
    response.body.data.state.observations.length,
    9,
  );

  assert.equal(
    response.body.data.state.hypotheses.length,
    6,
  );
});

test('rejects requests without a demo token', async () => {
  const response = await request('/workspace');

  assert.equal(response.status, 401);
  assert.equal(response.body.ok, false);
});

test('rejects malformed demo authorization tokens', async () => {
  const response = await request('/workspace', {
    headers: {
      Authorization: 'Bearer invalid-token',
    },
  });

  assert.equal(response.status, 401);
});

test('rejects invalid request payloads', async () => {
  const session = await createSession();

  const response = await request('/incidents', {
    method: 'POST',
    headers: auth(session.token),
    body: JSON.stringify({
      title: 'Bad',
    }),
  });

  assert.equal(response.status, 400);
  assert.equal(response.body.ok, false);
});

test('creates, updates, and deletes incidents inside the demo workspace', async () => {
  const session = await createSession();

  const created = await request('/incidents', {
    method: 'POST',
    headers: auth(session.token),
    body: JSON.stringify(incidentPayload),
  });

  assert.equal(created.status, 201);

  const incidentId = created.body.data.incident.id;

  assert.ok(incidentId);

  const updated = await request(`/incidents/${incidentId}`, {
    method: 'PATCH',
    headers: auth(session.token),
    body: JSON.stringify({
      severity: 'critical',
      status: 'investigating',
    }),
  });

  assert.equal(updated.status, 200);
  assert.equal(
    updated.body.data.incident.severity,
    'critical',
  );

  const deleted = await request(`/incidents/${incidentId}`, {
    method: 'DELETE',
    headers: auth(session.token),
  });

  assert.equal(deleted.status, 200);
});

test('keeps two demo sessions completely isolated', async () => {
  const first = await createSession();
  const second = await createSession();

  const created = await request('/incidents', {
    method: 'POST',
    headers: auth(first.token),
    body: JSON.stringify(incidentPayload),
  });

  assert.equal(created.status, 201);

  const firstList = await request('/incidents', {
    headers: auth(first.token),
  });

  const secondList = await request('/incidents', {
    headers: auth(second.token),
  });

  const firstIds = firstList.body.data.incidents.map(
    (item) => item.id,
  );

  const secondIds = secondList.body.data.incidents.map(
    (item) => item.id,
  );

  assert.ok(firstIds.includes(created.body.data.incident.id));
  assert.ok(!secondIds.includes(created.body.data.incident.id));
});

test('restores the original seeded scenarios on reset', async () => {
  const session = await createSession();

  await request('/incidents', {
    method: 'POST',
    headers: auth(session.token),
    body: JSON.stringify(incidentPayload),
  });

  const reset = await request('/reset', {
    method: 'POST',
    headers: auth(session.token),
  });

  assert.equal(reset.status, 200);

  const workspace = await request('/workspace', {
    headers: auth(session.token),
  });

  assert.equal(
    workspace.body.data.state.incidents.length,
    3,
  );

  assert.equal(
    workspace.body.data.state.observations.length,
    9,
  );
});

test('only accesses the dedicated demo_workspaces table', async () => {
  const session = await createSession();

  await request('/incidents', {
    headers: auth(session.token),
  });

  assert.deepEqual(
    [...server.supabase.accessedTables],
    ['demo_workspaces'],
  );
});


test('completes the investigation, resolution, verification, and demo memory lifecycle', async () => {
  const session = await createSession();
  const headers = auth(session.token);

  // 1. Create an incident.
  const incidentResponse = await request('/incidents', {
    method: 'POST',
    headers,
    body: JSON.stringify(incidentPayload),
  });

  assert.equal(incidentResponse.status, 201);

  const incidentId = incidentResponse.body.data.incident.id;
  assert.ok(incidentId);

  // 2. Add an observation.
  const observationResponse = await request(
    `/incidents/${incidentId}/observations`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        observation_type: 'log_snippet',
        content: 'Database connection latency increased after deployment.',
      }),
    },
  );

  assert.equal(observationResponse.status, 201);
  assert.equal(
    observationResponse.body.data.observation.observation_type,
    'log_snippet',
  );

  // 3. Create an investigation hypothesis.
  const hypothesisResponse = await request(
    `/incidents/${incidentId}/hypotheses`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        statement: 'A database connection pool change caused the latency.',
        evidence_summary: 'Latency increased immediately after deployment.',
      }),
    },
  );

  assert.equal(hypothesisResponse.status, 201);

  const hypothesisId =
    hypothesisResponse.body.data.hypothesis.id;

  assert.ok(hypothesisId);
  assert.equal(
    hypothesisResponse.body.data.hypothesis.status,
    'proposed',
  );

  // 4. Confirm the hypothesis.
  const confirmedHypothesis = await request(
    `/incidents/${incidentId}/hypotheses/${hypothesisId}`,
    {
      method: 'PATCH',
      headers,
      body: JSON.stringify({
        status: 'confirmed',
        evidence_summary: 'Investigation confirmed the connection pool change.',
      }),
    },
  );

  assert.equal(confirmedHypothesis.status, 200);
  assert.equal(
    confirmedHypothesis.body.data.hypothesis.status,
    'confirmed',
  );

  // 5. Create a resolution linked to the confirmed hypothesis.
  const resolutionResponse = await request(
    `/incidents/${incidentId}/resolution`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        root_cause: 'Incorrect database connection pool configuration.',
        resolution_steps: 'Restore the previous connection pool configuration.',
        preventive_actions: 'Add connection pool monitoring and deployment checks.',
        confirmed_hypothesis_id: hypothesisId,
      }),
    },
  );

  assert.equal(resolutionResponse.status, 201);

  const resolutionId =
    resolutionResponse.body.data.resolution.id;

  assert.ok(resolutionId);
  assert.equal(
    resolutionResponse.body.data.resolution.status,
    'pending_verification',
  );

  // 6. Verify the resolution.
  const verificationResponse = await request(
    `/incidents/${incidentId}/resolution/${resolutionId}/verify`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        verification_status: 'verified',
      }),
    },
  );

  assert.equal(verificationResponse.status, 200);
  assert.equal(
    verificationResponse.body.data.resolution.status,
    'verified',
  );

  // Confirm that the incident is now resolved.
  const incidentAfterVerification = await request(
    `/incidents/${incidentId}`,
    { headers },
  );

  assert.equal(incidentAfterVerification.status, 200);
  assert.equal(
    incidentAfterVerification.body.data.incident.status,
    'resolved',
  );

  // 7. Retain the verified resolution in isolated demo memory.
  const retentionResponse = await request(
    `/incidents/${incidentId}/resolution/${resolutionId}/retain`,
    {
      method: 'POST',
      headers,
    },
  );

  assert.equal(retentionResponse.status, 200);
  assert.equal(
    retentionResponse.body.data.memory.status,
    'illustrative',
  );
  assert.equal(
    retentionResponse.body.data.memory.source,
    'Isolated judge demo workspace',
  );
  assert.equal(
    retentionResponse.body.data.alreadyRetained,
    false,
  );

  // 8. Repeating retention must not create duplicate memory.
  const repeatedRetention = await request(
    `/incidents/${incidentId}/resolution/${resolutionId}/retain`,
    {
      method: 'POST',
      headers,
    },
  );

  assert.equal(repeatedRetention.status, 200);
  assert.equal(
    repeatedRetention.body.data.alreadyRetained,
    true,
  );
  assert.equal(
    repeatedRetention.body.data.memory.id,
    retentionResponse.body.data.memory.id,
  );

  // 9. Confirm exactly one memory entry exists for this resolution.
  const workspaceResponse = await request('/workspace', {
    headers,
  });

  assert.equal(workspaceResponse.status, 200);

  const retainedEntries =
    workspaceResponse.body.data.state.memory.filter(
      (item) => item.resolution_id === resolutionId,
    );

  assert.equal(retainedEntries.length, 1);
});
