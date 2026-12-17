import { createClient } from '@supabase/supabase-js';
import { env } from '../config/env';

export const isSupabaseConfigured = Boolean(env.supabaseUrl && env.supabasePublishableKey);

/**
 * Supabase client initialized strictly from public environment variables.
 * Remains null when credentials are not yet configured.
 */
export const supabase = isSupabaseConfigured
  ? createClient(env.supabaseUrl, env.supabasePublishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
