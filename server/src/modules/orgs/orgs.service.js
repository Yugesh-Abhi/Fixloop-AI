import { AppError, mapDatabaseError } from '../../utils/appError.js';
import { ORGANIZATION_SELECT_FIELDS } from './orgs.schemas.js';

/**
 * Lists organizations the authenticated user belongs to under RLS.
 */
export async function listUserOrganizations({ supabase, userId }) {
  const { data, error } = await supabase
    .from('organization_members')
    .select(
      `role, created_at, organization:organizations(${ORGANIZATION_SELECT_FIELDS})`
    )
    .eq('user_id', userId)
    .order('created_at', { ascending: true });

  if (error) {
    throw mapDatabaseError(error, 'Failed to list user organizations.');
  }

  return (data || [])
    .filter((row) => row.organization)
    .map((row) => ({
      ...row.organization,
      role: row.role,
      membership_created_at: row.created_at,
    }));
}

/**
 * Fetches authenticated user's profile and organization memberships under RLS.
 */
export async function getCurrentUserContext({ supabase, user }) {
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, email, full_name, created_at, updated_at')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError) {
    throw mapDatabaseError(profileError, 'Failed to fetch user profile.');
  }

  const organizations = await listUserOrganizations({ supabase, userId: user.id });

  return {
    user: {
      id: user.id,
      email: user.email || profile?.email || null,
      full_name: profile?.full_name ?? user.user_metadata?.full_name ?? null,
    },
    profile: profile || null,
    organizations,
  };
}

/**
 * Atomically provisions an organization and initial owner membership
 * via the database RPC `create_organization_workspace`, leaving
 * `provisioning_status = 'pending'` until Hindsight bank integration runs.
 */
export async function createOrganization({ supabase, payload }) {
  const { data, error } = await supabase.rpc('create_organization_workspace', {
    p_name: payload.name,
    p_slug: payload.slug,
  });

  if (error) {
    if (error.code === '23505') {
      throw new AppError(
        409,
        'ORG_SLUG_TAKEN',
        'An organization with this slug already exists.'
      );
    }

    if (
      error.code === 'P0001' &&
      typeof error.message === 'string' &&
      error.message.toLowerCase().includes('profile must exist')
    ) {
      throw new AppError(
        409,
        'PROFILE_NOT_INITIALIZED',
        'User profile must exist before creating an organization.'
      );
    }

    throw mapDatabaseError(error, 'Failed to create organization.');
  }

  const organization = Array.isArray(data) ? data[0] : data;

  if (!organization) {
    throw new AppError(
      500,
      'ORGANIZATION_CREATION_EMPTY',
      'Organization creation did not return a workspace record.'
    );
  }

  return {
    ...organization,
    role: 'owner',
  };
}
