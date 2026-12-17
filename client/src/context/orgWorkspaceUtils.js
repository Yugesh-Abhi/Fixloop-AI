/**
 * Pure workspace helpers for organization persistence, selection validation,
 * and slug generation—kept separate from DOM/Vite globals for direct unit testing.
 */

export function getOrgStorageKey(userId) {
  if (!userId || typeof userId !== 'string') return null;
  return `fixloop:activeOrg:${userId}`;
}

export function readPersistedOrgId(userId, storage = typeof window !== 'undefined' ? window.localStorage : null) {
  const key = getOrgStorageKey(userId);
  if (!key || !storage) return null;

  try {
    const value = storage.getItem(key);
    return value && value.trim() ? value.trim() : null;
  } catch {
    return null;
  }
}

export function writePersistedOrgId(
  userId,
  orgId,
  storage = typeof window !== 'undefined' ? window.localStorage : null
) {
  const key = getOrgStorageKey(userId);
  if (!key || !storage) return;

  try {
    if (!orgId) {
      storage.removeItem(key);
    } else {
      storage.setItem(key, orgId);
    }
  } catch {
    // Ignore storage quota / privacy mode errors cleanly
  }
}

export function removePersistedOrgId(
  userId,
  storage = typeof window !== 'undefined' ? window.localStorage : null
) {
  writePersistedOrgId(userId, null, storage);
}

/**
 * Resolves a valid active organization ID strictly from the user's verified
 * memberships. Never trusts persisted localStorage IDs that are not present
 * in the server-returned organizations list.
 */
export function resolveActiveOrganizationId(organizations, { persistedOrgId = null, preferredOrgId = null } = {}) {
  if (!Array.isArray(organizations) || organizations.length === 0) {
    return null;
  }

  if (preferredOrgId && organizations.some((org) => org.id === preferredOrgId)) {
    return preferredOrgId;
  }

  if (persistedOrgId && organizations.some((org) => org.id === persistedOrgId)) {
    return persistedOrgId;
  }

  return organizations[0].id;
}

export function slugifyOrganizationName(name) {
  if (typeof name !== 'string') return '';
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

const SLUG_REGEX = /^[a-z0-9-]+$/;

export function validateWorkspaceInput({ name, slug }) {
  const errors = {};
  const trimmedName = typeof name === 'string' ? name.trim() : '';
  const trimmedSlug = typeof slug === 'string' ? slug.trim() : '';

  if (!trimmedName) {
    errors.name = 'Organization name is required.';
  } else if (trimmedName.length < 2) {
    errors.name = 'Organization name must be at least 2 characters.';
  } else if (trimmedName.length > 80) {
    errors.name = 'Organization name cannot exceed 80 characters.';
  }

  if (!trimmedSlug) {
    errors.slug = 'Workspace slug is required.';
  } else if (trimmedSlug.length < 2) {
    errors.slug = 'Workspace slug must be at least 2 characters.';
  } else if (trimmedSlug.length > 80) {
    errors.slug = 'Workspace slug cannot exceed 80 characters.';
  } else if (!SLUG_REGEX.test(trimmedSlug)) {
    errors.slug = 'Slug may only contain lowercase letters, numbers, and hyphens.';
  }

  return errors;
}
