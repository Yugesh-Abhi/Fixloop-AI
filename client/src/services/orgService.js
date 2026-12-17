import { apiClient } from './apiClient';

/**
 * Fetches the authenticated user's identity, profile, and organization memberships.
 * Connected to GET /api/v1/me.
 */
export async function fetchMe() {
  const response = await apiClient.get('/me', {
    requireAuth: true,
    orgId: null,
  });
  return response.data;
}

/**
 * Lists organizations the authenticated user belongs to.
 * Connected to GET /api/v1/orgs.
 */
export async function fetchOrgs() {
  const response = await apiClient.get('/orgs', {
    requireAuth: true,
    orgId: null,
  });
  return response.data.organizations;
}

/**
 * Atomically provisions a new organization and owner membership for the current user.
 * Sends only permitted fields (`name`, `slug`) to match strict backend validation.
 * Connected to POST /api/v1/orgs.
 */
export async function createOrg({ name, slug }) {
  const payload = {
    name: typeof name === 'string' ? name.trim() : name,
    slug: typeof slug === 'string' ? slug.trim().toLowerCase() : slug,
  };

  const response = await apiClient.post('/orgs', payload, {
    requireAuth: true,
    orgId: null,
  });
  return response.data.organization;
}
