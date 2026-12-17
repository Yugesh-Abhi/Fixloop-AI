import { env, getIntegrationStatus } from '../config/env.js';

/**
 * Reports backend service liveness and Phase 1 integration readiness flags.
 */
export function getHealth(req, res) {
  const integrations = getIntegrationStatus();

  res.status(200).json({
    ok: true,
    service: 'fixloop-server',
    phase: 'phase-1-foundation',
    environment: env.nodeEnv,
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
    integrations: {
      supabaseAuth: integrations.supabaseConfigured ? 'configured' : 'unconfigured',
      supabaseAdmin: integrations.supabaseAdminConfigured ? 'configured' : 'unconfigured',
      hindsightMemory: integrations.hindsightConfigured ? 'configured' : 'pending_integration',
    },
  });
}
