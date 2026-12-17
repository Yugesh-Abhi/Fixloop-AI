/**
 * Synthetic read-only software incident examples strictly for the /demo judge walkthrough.
 * These records are static illustration fixtures and are never presented as live user data
 * or live Hindsight memory responses.
 */
export const SYNTHETIC_DEMO_CASES = [
  {
    id: 'DEMO-1042',
    isSynthetic: true,
    title: 'Checkout Worker CrashLoopBackOff After Node Pool Upgrade',
    service: 'checkout-worker',
    environment: 'production-us-east',
    severity: 'High',
    status: 'Resolved (Sample)',
    reportedAt: 'Synthetic Case #1',
    symptom:
      'Pods restarted every 4 minutes with exit code 137 during peak queue consumption despite CPU usage staying below 45%.',
    signals: [
      'Kubernetes event: OOMKilled on container worker-main',
      'JVM/Node heap limit mismatched cgroup v2 memory ceiling',
      'Queue backlog spiked +310% between retries',
    ],
    hypotheses: [
      {
        label: 'Unbounded batch prefetch consuming container RSS',
        outcome: 'Confirmed root cause',
      },
      {
        label: 'Downstream payment gateway timeout',
        outcome: 'Ruled out after latency trace check',
      },
    ],
    resolution:
      'Capped worker prefetch concurrency from 64 to 16 and aligned runtime max-old-space-size to 75% of container memory limit.',
    memoryLesson:
      'Architectural preview note: cgroup v2 node upgrades expose implicit prefetch memory spikes when runtime heap caps are omitted—preventing future teams from re-testing payment gateway timeouts first.',
  },
  {
    id: 'DEMO-1038',
    isSynthetic: true,
    title: 'PostgreSQL Connection Pool Saturation Following Schema Migration',
    service: 'billing-api',
    environment: 'production-eu-west',
    severity: 'Critical',
    status: 'Resolved (Sample)',
    reportedAt: 'Synthetic Case #2',
    symptom:
      'API p99 latency jumped from 85ms to 6.4s with intermittent "remaining connection slots are reserved" errors.',
    signals: [
      'pg_stat_activity showed 94% idle-in-transaction sessions',
      'Recent migration dropped a partial index used by invoice reconciliation',
      'Read replicas remained under 20% utilization',
    ],
    hypotheses: [
      {
        label: 'Sequential scan holding long transactions open',
        outcome: 'Confirmed root cause',
      },
      {
        label: 'PgBouncer max_client_conn misconfiguration',
        outcome: 'Secondary amplifier, not primary trigger',
      },
    ],
    resolution:
      'Restored concurrent composite index on invoices(account_id, status) and enforced statement_timeout = 4000ms.',
    memoryLesson:
      'Architectural preview note: connection pool saturation paired with idle-in-transaction growth points to missing query index coverage rather than PgBouncer limits or traffic spikes.',
  },
  {
    id: 'DEMO-1031',
    isSynthetic: true,
    title: 'Redis TLS Handshake Timeouts Across Ephemeral Serverless Workers',
    service: 'session-edge',
    environment: 'staging-global',
    severity: 'Medium',
    status: 'Resolved (Sample)',
    reportedAt: 'Synthetic Case #3',
    symptom:
      'Cold-start invocations failed 12% of session lookups with ETIMEDOUT during TLS negotiation.',
    signals: [
      'Failures clustered strictly on cold-start invocations',
      'Warm containers completed TLS handshake in < 6ms',
      'NAT gateway SNAT port utilization reached 88%',
    ],
    hypotheses: [
      {
        label: 'SNAT port exhaustion from unpooled short-lived TLS sockets',
        outcome: 'Confirmed root cause',
      },
      {
        label: 'Expired intermediate TLS certificate',
        outcome: 'Ruled out via openssl s_client verification',
      },
    ],
    resolution:
      'Enabled persistent connection reuse across warm invocations and switched cluster endpoint to private VPC peering.',
    memoryLesson:
      'Architectural preview note: cold-start-only TLS timeouts with healthy warm instances point to ephemeral SNAT port exhaustion rather than expired TLS certificates.',
  },
];
