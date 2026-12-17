import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getOrgStorageKey,
  readPersistedOrgId,
  removePersistedOrgId,
  resolveActiveOrganizationId,
  slugifyOrganizationName,
  validateWorkspaceInput,
  writePersistedOrgId,
} from '../src/context/orgWorkspaceUtils.js';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem(k) {
      return store.has(k) ? store.get(k) : null;
    },
    setItem(k, v) {
      store.set(k, String(v));
    },
    removeItem(k) {
      store.delete(k);
    },
  };
}

test('storage keys are strictly scoped per user ID and isolate cross-user selections', () => {
  const storage = createMemoryStorage();
  assert.equal(getOrgStorageKey('user-1'), 'fixloop:activeOrg:user-1');
  assert.equal(getOrgStorageKey(null), null);

  writePersistedOrgId('user-1', 'org-a', storage);
  writePersistedOrgId('user-2', 'org-b', storage);

  assert.equal(readPersistedOrgId('user-1', storage), 'org-a');
  assert.equal(readPersistedOrgId('user-2', storage), 'org-b');

  removePersistedOrgId('user-1', storage);
  assert.equal(readPersistedOrgId('user-1', storage), null);
  assert.equal(readPersistedOrgId('user-2', storage), 'org-b');
});

test('resolveActiveOrganizationId handles 0, 1, multiple orgs and rejects forged/stale persisted orgs', () => {
  const orgA = { id: 'org-a', name: 'Org A', role: 'owner' };
  const orgB = { id: 'org-b', name: 'Org B', role: 'engineer' };

  // Zero organizations -> null
  assert.equal(resolveActiveOrganizationId([], { persistedOrgId: 'org-a' }), null);

  // One organization -> selects it even if localStorage has stale/other org ID
  assert.equal(
    resolveActiveOrganizationId([orgA], { persistedOrgId: 'org-forged' }),
    'org-a'
  );

  // Multiple organizations -> uses persistedOrgId ONLY when verified in memberships
  assert.equal(
    resolveActiveOrganizationId([orgA, orgB], { persistedOrgId: 'org-b' }),
    'org-b'
  );
  assert.equal(
    resolveActiveOrganizationId([orgA, orgB], { persistedOrgId: 'org-not-a-member' }),
    'org-a'
  );

  // Preferred org ID (e.g. newly created org) takes priority when verified
  assert.equal(
    resolveActiveOrganizationId([orgA, orgB], {
      persistedOrgId: 'org-a',
      preferredOrgId: 'org-b',
    }),
    'org-b'
  );
});

test('slugifyOrganizationName produces valid lowercase hyphenated slugs', () => {
  assert.equal(slugifyOrganizationName('Acme Platform Engineering'), 'acme-platform-engineering');
  assert.equal(slugifyOrganizationName('  --FixLoop AI (Prod) 2026!!  '), 'fixloop-ai-prod-2026');
  assert.equal(slugifyOrganizationName(''), '');
});

test('validateWorkspaceInput enforces 2-80 char names and valid lowercase slugs', () => {
  assert.deepEqual(
    validateWorkspaceInput({ name: 'Acme Reliability', slug: 'acme-reliability' }),
    {}
  );

  const shortErrors = validateWorkspaceInput({ name: 'A', slug: 'a' });
  assert.ok(shortErrors.name);
  assert.ok(shortErrors.slug);

  const badSlugErrors = validateWorkspaceInput({ name: 'Valid Name', slug: 'Bad_Slug!' });
  assert.equal(badSlugErrors.name, undefined);
  assert.ok(badSlugErrors.slug);

  const longNameErrors = validateWorkspaceInput({
    name: 'x'.repeat(81),
    slug: 'valid-slug',
  });
  assert.ok(longNameErrors.name);
  assert.equal(longNameErrors.slug, undefined);
});
