import { env } from '../config/env.js';

/**
 * Route protection placeholder for Supabase JWT verification.
 * Phase 1 establishes the auth boundary without faking verified user sessions.
 */
export function requireAuthPlaceholder(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const hasBearerToken = authHeader.startsWith('Bearer ') && authHeader.length > 7;

  if (!env.supabaseUrl || !env.supabasePublishableKey) {
    return res.status(503).json({
      ok: false,
      error: {
        code: 'AUTH_NOT_CONFIGURED',
        message: 'Supabase authentication is not configured on the server yet.',
      },
    });
  }

  if (!hasBearerToken) {
    return res.status(401).json({
      ok: false,
      error: {
        code: 'UNAUTHORIZED',
        message: 'Missing or invalid Authorization Bearer token.',
      },
    });
  }

  // Token verification against Supabase JWKS / Auth API will be added in the auth wiring phase.
  return res.status(501).json({
    ok: false,
    error: {
      code: 'AUTH_VERIFICATION_PENDING',
      message: 'Server-side JWT verification is scheduled for the next implementation phase.',
    },
  });
}
