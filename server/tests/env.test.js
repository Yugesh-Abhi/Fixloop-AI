import test from 'node:test';
import assert from 'node:assert/strict';
import { getIntegrationStatus, parseServerEnv } from '../src/config/env.js';

test('parseServerEnv applies safe defaults when optional env vars are omitted', () => {
  const parsed = parseServerEnv({});

  assert.equal(parsed.port, 5000);
  assert.equal(parsed.nodeEnv, 'development');
  assert.equal(parsed.clientOrigin, 'http://localhost:5173');
  assert.equal(parsed.supabaseUrl, '');
  assert.equal(parsed.supabasePublishableKey, '');
  assert.equal(parsed.supabaseSecretKey, '');
  assert.equal(parsed.hindsightApiUrl, '');
  assert.equal(parsed.hindsightApiKey, '');
  assert.equal(parsed.hindsightBankPrefix, 'fixloop-org-');
});

test('parseServerEnv supports modern publishable and secret keys with explicit precedence over legacy keys', () => {
  const modernOnly = parseServerEnv({
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_modern',
    SUPABASE_SECRET_KEY: 'sb_secret_modern',
  });
  assert.equal(modernOnly.supabasePublishableKey, 'sb_publishable_modern');
  assert.equal(modernOnly.supabaseSecretKey, 'sb_secret_modern');

  const bothConfigured = parseServerEnv({
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_modern',
    SUPABASE_ANON_KEY: 'legacy_anon_key',
    SUPABASE_SECRET_KEY: 'sb_secret_modern',
    SUPABASE_SERVICE_ROLE_KEY: 'legacy_service_role_key',
  });
  assert.equal(bothConfigured.supabasePublishableKey, 'sb_publishable_modern');
  assert.equal(bothConfigured.supabaseSecretKey, 'sb_secret_modern');

  const legacyFallback = parseServerEnv({
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_ANON_KEY: 'legacy_anon_key',
    SUPABASE_SERVICE_ROLE_KEY: 'legacy_service_role_key',
  });
  assert.equal(legacyFallback.supabasePublishableKey, 'legacy_anon_key');
  assert.equal(legacyFallback.supabaseSecretKey, 'legacy_service_role_key');
});

test('parseServerEnv rejects invalid URLs and invalid port numbers', () => {
  assert.throws(
    () => parseServerEnv({ SUPABASE_URL: 'not-a-url' }),
    /Invalid server environment configuration/
  );

  assert.throws(
    () => parseServerEnv({ PORT: '70000' }),
    /Invalid server environment configuration/
  );

  assert.throws(
    () => parseServerEnv({ HINDSIGHT_BANK_PREFIX: 'INVALID_UPPER' }),
    /Invalid server environment configuration/
  );
});

test('getIntegrationStatus reports boolean flags without exposing secrets', () => {
  const parsed = parseServerEnv({
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_example_placeholder',
    SUPABASE_SECRET_KEY: 'sb_secret_example_placeholder',
    HINDSIGHT_API_URL: 'https://hindsight.example.com',
    HINDSIGHT_API_KEY: 'hindsight-secret-placeholder',
  });

  const status = getIntegrationStatus(parsed);

  assert.deepEqual(status, {
    supabaseConfigured: true,
    supabaseAdminConfigured: true,
    hindsightConfigured: true,
  });

  const serialized = JSON.stringify(status);
  assert.equal(serialized.includes('sb_publishable_example_placeholder'), false);
  assert.equal(serialized.includes('sb_secret_example_placeholder'), false);
  assert.equal(serialized.includes('hindsight-secret-placeholder'), false);
});
