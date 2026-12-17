import { apiRequest } from './apiClient';

/**
 * Checks backend API liveness and integration readiness flags.
 */
export function fetchServerHealth() {
  return apiRequest('/health', { method: 'GET' });
}
