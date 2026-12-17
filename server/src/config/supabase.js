import { createClient } from '@supabase/supabase-js';
import { env } from './env.js';

let cachedServiceClient = null;

/**
 * Creates a request-scoped Supabase client using the publishable key and the caller's JWT.
 * All database reads/writes through this client execute under PostgreSQL RLS policies.
 */
export function createUserSupabaseClient(accessToken, config = env) {
  const publishableKey = config.supabasePublishableKey || config.supabaseAnonKey || '';

  if (!config.supabaseUrl || !publishableKey) {
    const error = new Error(
      'Supabase URL and publishable key must be configured on the server.'
    );
    error.statusCode = 503;
    error.code = 'SUPABASE_NOT_CONFIGURED';
    throw error;
  }

  if (!accessToken || typeof accessToken !== 'string') {
    const error = new Error('A valid user access token is required.');
    error.statusCode = 401;
    error.code = 'UNAUTHORIZED';
    throw error;
  }

  return createClient(config.supabaseUrl, publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}

/**
 * Returns a server-only Supabase client authenticated with the secret key.
 * Reserved strictly for trusted backend operations (e.g., atomic org provisioning).
 * Never expose this client or its secret key to the frontend, API responses, or logs.
 */
export function getServiceSupabaseClient(config = env) {
  const secretKey = config.supabaseSecretKey || config.supabaseServiceRoleKey || '';

  if (!config.supabaseUrl || !secretKey) {
    const error = new Error('Supabase secret key credentials are not configured on the server.');
    error.statusCode = 503;
    error.code = 'SUPABASE_ADMIN_NOT_CONFIGURED';
    throw error;
  }

  if (config === env && cachedServiceClient) {
    return cachedServiceClient;
  }

  const client = createClient(config.supabaseUrl, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  if (config === env) {
    cachedServiceClient = client;
  }

  return client;
}
