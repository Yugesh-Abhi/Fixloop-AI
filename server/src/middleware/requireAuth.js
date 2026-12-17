import { createUserSupabaseClient } from '../config/supabase.js';
import { AppError } from '../utils/appError.js';

/**
 * Extracts and verifies the caller's Supabase JWT using a request-scoped
 * publishable-key Supabase client so RLS remains active for all queries.
 */
export function createRequireAuth(clientFactory = createUserSupabaseClient) {
  return async function requireAuth(req, _res, next) {
    try {
      const authHeader = req.headers.authorization || '';
      if (!authHeader.startsWith('Bearer ')) {
        return next(
          new AppError(401, 'UNAUTHORIZED', 'Missing or invalid Authorization Bearer token.')
        );
      }

      const token = authHeader.slice(7).trim();
      if (!token) {
        return next(
          new AppError(401, 'UNAUTHORIZED', 'Missing or invalid Authorization Bearer token.')
        );
      }

      const supabase = clientFactory(token);
      const { data, error } = await supabase.auth.getUser(token);

      if (error || !data?.user) {
        return next(
          new AppError(401, 'UNAUTHORIZED', 'Invalid or expired authentication token.')
        );
      }

      req.accessToken = token;
      req.user = data.user;
      req.supabase = supabase;
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

export const requireAuth = createRequireAuth();
