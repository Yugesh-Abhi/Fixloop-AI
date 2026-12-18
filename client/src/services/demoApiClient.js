
import { env } from '../config/env';

const DEFAULT_TIMEOUT_MS = 10000;

export class DemoApiError extends Error {
  constructor(status, code, message, details = undefined) {
    super(message);
    this.name = 'DemoApiError';
    this.status = status;
    this.code = code;

    if (details !== undefined) {
      this.details = details;
    }
  }
}

/**
 * Isolated demo HTTP client.
 *
 * Important:
 * - Never reads Supabase authentication.
 * - Never sends organization headers.
 * - Uses only the isolated demo session token.
 */
async function demoRequest(path, options = {}) {
  const {
    method = 'GET',
    body,
    token,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    signal: externalSignal,
  } = options;

  const headers = {};

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let serializedBody = body;

  if (
    body !== undefined &&
    body !== null &&
    typeof body === 'object' &&
    !(body instanceof FormData)
  ) {
    serializedBody = JSON.stringify(body);
    headers['Content-Type'] = 'application/json';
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
      throw new DemoApiError(499, 'REQUEST_ABORTED', 'Request was cancelled.');
    }

    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    const response = await fetch(`${env.apiBaseUrl}/demo${path}`, {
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
      throw new DemoApiError(
        response.status,
        data?.error?.code || 'API_ERROR',
        data?.error?.message || `Request failed with status ${response.status}.`,
        data?.error?.details
      );
    }

    return data;
  } catch (error) {
    if (error instanceof DemoApiError) {
      throw error;
    }

    if (error?.name === 'AbortError') {
      if (timedOut) {
        throw new DemoApiError(
          408,
          'REQUEST_TIMEOUT',
          'Demo request timed out. Please try again.'
        );
      }

      throw new DemoApiError(499, 'REQUEST_ABORTED', 'Request was cancelled.');
    }

    throw new DemoApiError(
      0,
      'NETWORK_ERROR',
      'Unable to reach the FixLoop API server.'
    );
  } finally {
    clearTimeout(timeoutId);

    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export const demoApiClient = {
  createSession() {
    return demoRequest('/sessions', { method: 'POST' });
  },

  get(path, token, options = {}) {
    return demoRequest(path, { ...options, method: 'GET', token });
  },

  post(path, body, token, options = {}) {
    return demoRequest(path, { ...options, method: 'POST', body, token });
  },

  patch(path, body, token, options = {}) {
    return demoRequest(path, { ...options, method: 'PATCH', body, token });
  },

  delete(path, token, options = {}) {
    return demoRequest(path, { ...options, method: 'DELETE', token });
  },
};
