import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const optionalUrlSchema = z
  .string()
  .trim()
  .refine(
    (val) => {
      if (!val) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'Must be a valid http(s) URL when provided' }
  );

const serverEnvSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  CLIENT_ORIGIN: optionalUrlSchema.default('http://localhost:5173'),
  SUPABASE_URL: optionalUrlSchema.default(''),
  SUPABASE_PUBLISHABLE_KEY: z.string().trim().default(''),
  SUPABASE_SECRET_KEY: z.string().trim().default(''),
  // Legacy key names retained for backward compatibility; modern keys take precedence
  SUPABASE_ANON_KEY: z.string().trim().default(''),
  SUPABASE_SERVICE_ROLE_KEY: z.string().trim().default(''),
  HINDSIGHT_API_URL: optionalUrlSchema.default(''),
  HINDSIGHT_API_KEY: z.string().trim().default(''),
  HINDSIGHT_BANK_PREFIX: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]+$/, 'Must contain only lowercase alphanumeric characters and hyphens')
    .default('fixloop-org-'),
});

/**
 * Parses and validates an environment object against the server schema.
 * Modern SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY take precedence
 * over legacy SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY if both are set.
 * Throws a descriptive Error without echoing secret values if validation fails.
 */
export function parseServerEnv(rawEnv = process.env) {
  const result = serverEnvSchema.safeParse(rawEnv);

  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'ENV'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid server environment configuration: ${issues}`);
  }

  const parsed = result.data;

  return {
    port: parsed.PORT,
    nodeEnv: parsed.NODE_ENV,
    clientOrigin: parsed.CLIENT_ORIGIN || 'http://localhost:5173',
    supabaseUrl: parsed.SUPABASE_URL,
    supabasePublishableKey: parsed.SUPABASE_PUBLISHABLE_KEY || parsed.SUPABASE_ANON_KEY,
    supabaseSecretKey: parsed.SUPABASE_SECRET_KEY || parsed.SUPABASE_SERVICE_ROLE_KEY,
    hindsightApiUrl: parsed.HINDSIGHT_API_URL,
    hindsightApiKey: parsed.HINDSIGHT_API_KEY,
    hindsightBankPrefix: parsed.HINDSIGHT_BANK_PREFIX,
  };
}

export const env = parseServerEnv(process.env);

/**
 * Returns non-sensitive readiness flags for service health reporting.
 * Never exposes API keys, Supabase secrets, or internal URLs.
 */
export function getIntegrationStatus(config = env) {
  return {
    supabaseConfigured: Boolean(config.supabaseUrl && config.supabasePublishableKey),
    supabaseAdminConfigured: Boolean(config.supabaseUrl && config.supabaseSecretKey),
    hindsightConfigured: Boolean(config.hindsightApiUrl && config.hindsightApiKey),
  };
}
