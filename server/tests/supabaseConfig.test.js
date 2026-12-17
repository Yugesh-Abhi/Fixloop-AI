import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createUserSupabaseClient,
  getServiceSupabaseClient,
} from '../src/config/supabase.js';

const unconfiguredEnv = {
  supabaseUrl: '',
  supabasePublishableKey: '',
  supabaseSecretKey: '',
};

const configuredEnv = {
  supabaseUrl: 'https://example.supabase.co',
  supabasePublishableKey: 'sb_publishable_test_key',
  supabaseSecretKey: 'sb_secret_test_key',
};

test('createUserSupabaseClient throws 503 when Supabase config is missing', () => {
  assert.throws(
    () => createUserSupabaseClient('jwt-token', unconfiguredEnv),
    (err) => err.statusCode === 503 && err.code === 'SUPABASE_NOT_CONFIGURED'
  );
});

test('createUserSupabaseClient throws 401 when user access token is missing', () => {
  assert.throws(
    () => createUserSupabaseClient('', configuredEnv),
    (err) => err.statusCode === 401 && err.code === 'UNAUTHORIZED'
  );
});

test('createUserSupabaseClient uses publishable key, preserves user JWT, and disables session persistence', () => {
  const client = createUserSupabaseClient('user-jwt-token', configuredEnv);
  assert.equal(typeof client.from, 'function');
  assert.equal(typeof client.auth.getUser, 'function');
  assert.equal(client.supabaseKey, 'sb_publishable_test_key');
  assert.equal(client.headers.Authorization, 'Bearer user-jwt-token');
  assert.equal(client.rest.headers.get('Authorization'), 'Bearer user-jwt-token');
  assert.equal(client.auth.persistSession, false);
  assert.equal(client.auth.autoRefreshToken, false);
});

test('getServiceSupabaseClient throws 503 when secret key is missing', () => {
  assert.throws(
    () => getServiceSupabaseClient(unconfiguredEnv),
    (err) => err.statusCode === 503 && err.code === 'SUPABASE_ADMIN_NOT_CONFIGURED'
  );
});

test('getServiceSupabaseClient uses secret key and disables session persistence and auto-refresh', () => {
  const client = getServiceSupabaseClient(configuredEnv);
  assert.equal(typeof client.from, 'function');
  assert.equal(client.supabaseKey, 'sb_secret_test_key');
  assert.equal(client.auth.persistSession, false);
  assert.equal(client.auth.autoRefreshToken, false);
});

test('supabaseConfig prefers modern keys over legacy keys when both exist on a config object', () => {
  const mixedConfig = {
    supabaseUrl: 'https://example.supabase.co',
    supabasePublishableKey: 'sb_publishable_modern',
    supabaseAnonKey: 'legacy_anon',
    supabaseSecretKey: 'sb_secret_modern',
    supabaseServiceRoleKey: 'legacy_service',
  };

  const userClient = createUserSupabaseClient('jwt', mixedConfig);
  const serviceClient = getServiceSupabaseClient(mixedConfig);

  assert.equal(userClient.supabaseKey, 'sb_publishable_modern');
  assert.equal(serviceClient.supabaseKey, 'sb_secret_modern');
});
