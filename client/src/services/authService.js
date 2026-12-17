import { isSupabaseConfigured, supabase } from '../lib/supabase';

const NOT_CONFIGURED_MESSAGE =
  'Supabase authentication is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to client/.env.';

/**
 * Auth service wrapping Supabase Auth without hardcoding or mocking credentials.
 */
export const authService = {
  isConfigured: isSupabaseConfigured,

  async getSession() {
    if (!supabase) {
      return { session: null, error: null };
    }
    const { data, error } = await supabase.auth.getSession();
    return { session: data?.session || null, error };
  },

  onAuthStateChange(callback) {
    if (!supabase) {
      return { data: { subscription: { unsubscribe: () => {} } } };
    }
    return supabase.auth.onAuthStateChange(callback);
  },

  async signIn({ email, password }) {
    if (!supabase) {
      return { data: null, error: new Error(NOT_CONFIGURED_MESSAGE) };
    }
    return supabase.auth.signInWithPassword({ email, password });
  },

  async signUp({ email, password, fullName }) {
    if (!supabase) {
      return { data: null, error: new Error(NOT_CONFIGURED_MESSAGE) };
    }
    return supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
      },
    });
  },

  async signOut() {
    if (!supabase) {
      return { error: null };
    }
    return supabase.auth.signOut();
  },
};
