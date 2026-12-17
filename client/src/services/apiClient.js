import { env } from '../config/env';
import { supabase } from '../lib/supabase';

const DEFAULT_TIMEOUT_MS = 10000;
const TOKEN_REFRESH_BUFFER_SECONDS = 30;

let cachedSession = null;
let pendingSessionPromise = null;
let authListenerInitialized = false;
let activeOrgScope = {
  userId: null,
  orgId: null,
};

/**
 * Structured API error preserving backend error codes and Zod validation details.
 */
export class ApiError extends Error {
  constructor(status, code, message, details = undefined) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    if (details !== undefined) {
      this.details = details;
    }
  }
}

function syncUserScope(nextSession) {
  const nextUserId = nextSession?.user?.id || null;
  if (!nextUserId || (activeOrgScope.userId && activeOrgScope.userId !== nextUserId)) {
    activeOrgScope = { userId: null, orgId: null };
  }
  cachedSession = nextSession || null;
}

function ensureAuthListener() {
  if (authListenerInitialized || !supabase) return;
  authListenerInitialized = true;

  supabase.auth.onAuthStateChange((_event, nextSession) => {
    syncUserScope(nextSession);
  });
}

function isSessionNearExpiry(session) {
  if (!session?.expires_at) return false;
  const nowSeconds = Math.floor(Date.now() / 1000);
  return session.expires_at - nowSeconds <= TOKEN_REFRESH_BUFFER_SECONDS;
}

/**
 * Retrieves the current Supabase session without manually storing tokens
 * and deduplicates concurrent in-flight getSession() requests.
 */
async function getCurrentSession() {
  if (!supabase) {
    syncUserScope(null);
    return null;
  }

  ensureAuthListener();

  if (cachedSession?.access_token && !isSessionNearExpiry(cachedSession)) {
    return cachedSession;
  }

  if (!pendingSessionPromise) {
    pendingSessionPromise = supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (error) {
          syncUserScope(null);
          throw new ApiError(401, 'SESSION_ERROR', error.message || 'Unable to verify session.');
        }
        syncUserScope(data?.session || null);
        return cachedSession;
      })
      .finally(() => {
        pendingSessionPromise = null;
      });
  }

  return pendingSessionPromise;
}

/**
 * Binds an active organization ID to a specific authenticated user ID.
 * Prevents stale organization headers from leaking across user sessions.
 */
export function setActiveOrganization(orgId, userId) {
  if (!orgId || !userId) {
    activeOrgScope = { userId: null, orgId: null };
    return;
  }
  activeOrgScope = { userId, orgId };
}

/**
 * Clears the active organization header scope (e.g., on sign-out or workspace reset).
 */
export function clearActiveOrganization() {
  activeOrgScope = { userId: null, orgId: null };
}

function resolveOrgHeader(explicitOrgId, currentUserId) {
  if (explicitOrgId === null) {
    return null;
  }
  if (typeof explicitOrgId === 'string' && explicitOrgId.trim()) {
    return explicitOrgId.trim();
  }
  if (currentUserId && activeOrgScope.userId === currentUserId && activeOrgScope.orgId) {
    return activeOrgScope.orgId;
  }
  return null;
}

/**
 * Centralized authenticated HTTP client isolating network, auth, and error handling from UI.
 */
export async function apiRequest(path, options = {}) {
  const {
    method = 'GET',
    body,
    headers: customHeaders = {},
    timeoutMs = DEFAULT_TIMEOUT_MS,
    signal: externalSignal,
    requireAuth = false,
    includeAuth = true,
    orgId,
  } = options;

  let session = null;
  if (includeAuth) {
    session = await getCurrentSession();
    if (requireAuth && !session?.access_token) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Authentication session is required.');
    }
  }

  const headers = { ...customHeaders };

  if (session?.access_token && !headers.Authorization) {
    headers.Authorization = `Bearer ${session.access_token}`;
  }

  const resolvedOrgId = resolveOrgHeader(orgId, session?.user?.id || null);
  if (resolvedOrgId && !headers['X-Organization-Id']) {
    headers['X-Organization-Id'] = resolvedOrgId;
  }

  let serializedBody = body;
  if (body !== undefined && body !== null && typeof body === 'object' && !(body instanceof FormData)) {
    serializedBody = JSON.stringify(body);
    if (!headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
  }

  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timeoutId);
      throw new ApiError(499, 'REQUEST_ABORTED', 'Request was cancelled.');
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const url = `${env.apiBaseUrl}${path}`;

  try {
    const response = await fetch(url, {
      method,
      headers,
      body: serializedBody,
      signal: controller.signal,
    });

    const rawText = await response.text().catch(() => '');
    let data = null;
    if (rawText) {
      try {
        data = JSON.parse(rawText);
      } catch {
        data = null;
      }
    }

    if (!response.ok) {
      throw new ApiError(
        response.status,
        data?.error?.code || 'API_ERROR',
        data?.error?.message || `Request failed with status ${response.status}.`,
        data?.error?.details
      );
    }

    return data;
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }

    if (err?.name === 'AbortError') {
      if (timedOut) {
        throw new ApiError(408, 'REQUEST_TIMEOUT', 'Request timed out. Please try again.');
      }
      throw new ApiError(499, 'REQUEST_ABORTED', 'Request was cancelled.');
    }

    throw new ApiError(
      0,
      'NETWORK_ERROR',
      'Unable to reach the FixLoop API server. Check your connection and try again.'
    );
  } finally {
    clearTimeout(timeoutId);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export const apiClient = {
  get(path, options = {}) {
    return apiRequest(path, { ...options, method: 'GET' });
  },
  post(path, body, options = {}) {
    return apiRequest(path, { ...options, method: 'POST', body });
  },
  patch(path, body, options = {}) {
    return apiRequest(path, { ...options, method: 'PATCH', body });
  },
  delete(path, options = {}) {
    return apiRequest(path, { ...options, method: 'DELETE' });
  },
};
