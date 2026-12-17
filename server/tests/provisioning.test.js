
import test from 'node:test';
import assert from 'node:assert/strict';

import { provisionOrganization } from '../src/modules/provisioning/provisioning.service.js';

const organization = {
  id: 'aaaaaaaa-0000-4000-8000-000000000001',
  name: 'Acme Reliability',
  hindsight_bank_id: 'fixloop-org-aaaaaaaa000040008000000000000001',
};

function createMockSupabase({ rpcError = null, rpcData = null } = {}) {
  const calls = [];

  return {
    calls,
    async rpc(functionName, args) {
      calls.push({ functionName, args });

      if (rpcError) {
        return { data: null, error: rpcError };
      }

      return {
        data: rpcData ?? {
          ...organization,
          provisioning_status: args.p_status,
          provisioning_error: args.p_error,
          provisioned_at:
            args.p_status === 'succeeded'
              ? '2026-12-17T10:00:00.000Z'
              : null,
        },
        error: null,
      };
    },
  };
}

test('successfully provisions a Hindsight bank and marks organization succeeded', async () => {
  const hindsightCalls = [];

  const hindsightClient = {
    async createBank(bankId, options) {
      hindsightCalls.push({ bankId, options });
      return { bankId };
    },
  };

  const serviceSupabase = createMockSupabase();

  const result = await provisionOrganization({
    organization,
    hindsightClient,
    serviceSupabase,
  });

  assert.equal(hindsightCalls.length, 1);
  assert.equal(hindsightCalls[0].bankId, organization.hindsight_bank_id);

  assert.equal(serviceSupabase.calls.length, 1);
  assert.equal(
    serviceSupabase.calls[0].functionName,
    'update_organization_provisioning'
  );
  assert.equal(serviceSupabase.calls[0].args.p_org_id, organization.id);
  assert.equal(serviceSupabase.calls[0].args.p_status, 'succeeded');
  assert.equal(serviceSupabase.calls[0].args.p_error, null);

  assert.equal(result.provisioned, true);
  assert.equal(result.organization.provisioning_status, 'succeeded');
  assert.equal(result.error, null);
});

test('records failed provisioning when Hindsight rejects bank creation', async () => {
  const hindsightClient = {
    async createBank() {
      throw new Error('Hindsight service unavailable');
    },
  };

  const serviceSupabase = createMockSupabase();

  const result = await provisionOrganization({
    organization,
    hindsightClient,
    serviceSupabase,
  });

  assert.equal(serviceSupabase.calls.length, 1);
  assert.equal(
    serviceSupabase.calls[0].args.p_status,
    'failed'
  );
  assert.equal(
    serviceSupabase.calls[0].args.p_error,
    'Hindsight service unavailable'
  );

  assert.equal(result.provisioned, false);
  assert.equal(result.organization.provisioning_status, 'failed');
  assert.equal(result.error, 'Hindsight service unavailable');
});

test('does not mark provisioning failed when the success status update fails', async () => {
  const hindsightClient = {
    async createBank() {
      return { ok: true };
    },
  };

  const serviceSupabase = createMockSupabase({
    rpcError: {
      message: 'Database temporarily unavailable',
      code: '08006',
    },
  });

  await assert.rejects(
    provisionOrganization({
      organization,
      hindsightClient,
      serviceSupabase,
    }),
    (error) => {
      assert.equal(error.code, 'PROVISIONING_STATUS_UPDATE_FAILED');
      return true;
    }
  );

  assert.equal(serviceSupabase.calls.length, 1);
  assert.equal(
    serviceSupabase.calls[0].args.p_status,
    'succeeded'
  );
});

test('rejects invalid organization input before making external calls', async () => {
  let hindsightCalled = false;

  await assert.rejects(
    provisionOrganization({
      organization: { id: organization.id },
      hindsightClient: {
        async createBank() {
          hindsightCalled = true;
        },
      },
      serviceSupabase: createMockSupabase(),
    }),
    (error) => {
      assert.equal(error.code, 'INVALID_PROVISIONING_INPUT');
      return true;
    }
  );

  assert.equal(hindsightCalled, false);
});
