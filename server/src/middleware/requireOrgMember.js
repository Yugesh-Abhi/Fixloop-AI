import { z } from 'zod';
import { AppError, mapDatabaseError } from '../utils/appError.js';

const uuidSchema = z.string().uuid();

/**
 * Resolves and authorizes the active organization from verified membership
 * using the caller's JWT-scoped Supabase client (under RLS).
 * Never trusts a client-supplied org_id without verifying organization_members.
 */
export function requireOrgMember(allowedRoles = null) {
  return async function verifyOrgMembership(req, _res, next) {
    try {
      if (!req.user || !req.supabase) {
        return next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required.'));
      }

      const headerOrgId = req.get('x-organization-id')?.trim();

      if (headerOrgId) {
        const parsedId = uuidSchema.safeParse(headerOrgId);
        if (!parsedId.success) {
          return next(
            new AppError(400, 'INVALID_ORGANIZATION_ID', 'X-Organization-Id must be a valid UUID.')
          );
        }

        const { data: membership, error } = await req.supabase
          .from('organization_members')
          .select('org_id, role')
          .eq('org_id', parsedId.data)
          .eq('user_id', req.user.id)
          .maybeSingle();

        if (error) {
          return next(mapDatabaseError(error, 'Failed to verify organization membership.'));
        }

        if (!membership) {
          return next(
            new AppError(403, 'FORBIDDEN', 'You are not a member of the requested organization.')
          );
        }

        if (allowedRoles && !allowedRoles.includes(membership.role)) {
          return next(
            new AppError(
              403,
              'INSUFFICIENT_ROLE',
              'Your organization role does not permit this operation.'
            )
          );
        }

        req.org = { id: membership.org_id, role: membership.role };
        return next();
      }

      // Derive organization from verified membership when caller omits header
      const { data: memberships, error } = await req.supabase
        .from('organization_members')
        .select('org_id, role')
        .eq('user_id', req.user.id);

      if (error) {
        return next(mapDatabaseError(error, 'Failed to resolve organization memberships.'));
      }

      if (!memberships || memberships.length === 0) {
        return next(
          new AppError(
            403,
            'NO_ORGANIZATION_MEMBERSHIP',
            'User does not belong to any organization.'
          )
        );
      }

      if (memberships.length > 1) {
        return next(
          new AppError(
            400,
            'ORGANIZATION_HEADER_REQUIRED',
            'X-Organization-Id header is required when you belong to multiple organizations.'
          )
        );
      }

      const [membership] = memberships;
      if (allowedRoles && !allowedRoles.includes(membership.role)) {
        return next(
          new AppError(
            403,
            'INSUFFICIENT_ROLE',
            'Your organization role does not permit this operation.'
          )
        );
      }

      req.org = { id: membership.org_id, role: membership.role };
      return next();
    } catch (err) {
      return next(err);
    }
  };
}
