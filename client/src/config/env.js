// Modern VITE_SUPABASE_PUBLISHABLE_KEY takes precedence over legacy VITE_SUPABASE_ANON_KEY.
const supabasePublishableKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  '';

export const env = {
  appName: import.meta.env.VITE_APP_NAME || 'FixLoop AI',
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1',
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL || '',
  supabasePublishableKey,
};
