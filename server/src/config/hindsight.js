
import { HindsightClient } from '@vectorize-io/hindsight-client';
import { env } from './env.js';

let cachedHindsightClient = null;

export function getHindsightClient(config = env) {
  if (!config.hindsightApiUrl || !config.hindsightApiKey) {
    const error = new Error(
      'Hindsight API URL and API key must be configured on the server.'
    );
    error.statusCode = 503;
    error.code = 'HINDSIGHT_NOT_CONFIGURED';
    throw error;
  }

  if (config === env && cachedHindsightClient) {
    return cachedHindsightClient;
  }

  const client = new HindsightClient({
    baseUrl: config.hindsightApiUrl,
    apiKey: config.hindsightApiKey,
  });

  if (config === env) {
    cachedHindsightClient = client;
  }

  return client;
}
