
/**
 * FixLoop AI — Judge Demo Fixtures
 *
 * Synthetic scenarios stored in normalized workspace-level collections.
 * These records never enter production incident tables.
 */

const createHistory = (incidentId, entries) =>
  entries.map((entry, index) => ({
    id: `${incidentId}-history-${index + 1}`,
    incident_id: incidentId,
    event_type: entry.event_type,
    description: entry.description,
    created_at: entry.created_at,
    actor_name: 'Demo Engineer',
  }));

const createObservation = (incidentId, index, content) => ({
  id: `${incidentId}-observation-${index + 1}`,
  incident_id: incidentId,
  type: 'user_note',
  observation_type: 'user_note',
  content,
  created_at: `2026-12-17T10:${String(index * 5).padStart(2, '0')}:00.000Z`,
  actor_name: 'Demo Engineer',
});

const createHypothesis = (incidentId, index, label, outcome) => {
  const status =
    outcome === 'Confirmed root cause'
      ? 'confirmed'
      : outcome.startsWith('Ruled out')
        ? 'disproven'
        : 'testing';

  return {
    id: `${incidentId}-hypothesis-${index + 1}`,
    incident_id: incidentId,
    title: label,
    description: label,
    statement: label,
    evidence_summary: label,
    status,
    failure_reason: status === 'disproven' ? outcome : null,
    tested_by_name: 'Demo Engineer',
    created_at: `2026-12-17T11:${String(index * 5).padStart(2, '0')}:00.000Z`,
  };
};

const scenarios = [
  {
    id: 'DEMO-1042',
    title: 'Checkout Worker CrashLoopBackOff After Node Pool Upgrade',
    service: 'checkout-worker',
    environment: 'production-us-east',
    severity: 'high',
    status: 'resolved',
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
      'Cgroup v2 node upgrades can expose implicit prefetch memory spikes when runtime heap caps are omitted. Check memory limits and worker concurrency before investigating downstream payment gateway timeouts.',
    reported_at: '2026-12-17T10:00:00.000Z',
  },
  {
    id: 'DEMO-1038',
    title: 'PostgreSQL Connection Pool Saturation Following Schema Migration',
    service: 'billing-api',
    environment: 'production-eu-west',
    severity: 'critical',
    status: 'resolved',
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
      'Connection pool saturation paired with idle-in-transaction growth can indicate missing query index coverage. Investigate query plans and transaction duration before assuming PgBouncer limits or traffic spikes are the primary cause.',
    reported_at: '2026-12-17T11:00:00.000Z',
  },
  {
    id: 'DEMO-1031',
    title: 'Redis TLS Handshake Timeouts Across Ephemeral Serverless Workers',
    service: 'session-edge',
    environment: 'staging-global',
    severity: 'medium',
    status: 'resolved',
    symptom:
      'Cold-start invocations failed 12% of session lookups with ETIMEDOUT during TLS negotiation.',
    signals: [
      'Failures clustered strictly on cold-start invocations',
      'Warm containers completed TLS handshake in under 6ms',
      'NAT gateway SNAT port utilization reached 88%',
    ],
    hypotheses: [
      {
        label: 'SNAT port exhaustion from unpooled short-lived TLS sockets',
        outcome: 'Confirmed root cause',
      },
      {
        label: 'Expired intermediate TLS certificate',
        outcome: 'Ruled out via certificate verification',
      },
    ],
    resolution:
      'Enabled persistent connection reuse across warm invocations and switched cluster endpoint to private VPC peering.',
    memoryLesson:
      'Cold-start-only TLS timeouts with healthy warm instances can indicate ephemeral SNAT port exhaustion rather than expired TLS certificates.',
    reported_at: '2026-12-17T12:00:00.000Z',
  },
];

export function createInitialDemoState() {
  const incidents = [];
  const observations = [];
  const hypotheses = [];
  const history = [];
  const resolutions = [];
  const memory = [];

  for (const scenario of scenarios) {
    const {
      signals,
      hypotheses: hypothesisFixtures,
      resolution,
      memoryLesson,
      ...incident
    } = scenario;

    incidents.push({
      ...incident,
      is_synthetic: true,
    });

    const incidentObservations = signals.map((signal, index) =>
      createObservation(incident.id, index, signal)
    );

    const incidentHypotheses = hypothesisFixtures.map(
      (hypothesis, index) =>
        createHypothesis(
          incident.id,
          index,
          hypothesis.label,
          hypothesis.outcome
        )
    );

    const confirmedHypothesis = incidentHypotheses.find(
      (item) => item.status === 'confirmed'
    );

    const incidentHistory = createHistory(incident.id, [
      {
        event_type: 'incident_created',
        description: 'Synthetic incident report created.',
        created_at: incident.reported_at,
      },
      {
        event_type: 'observations_added',
        description: `${incidentObservations.length} evidence observations recorded.`,
        created_at: '2026-12-17T12:15:00.000Z',
      },
      {
        event_type: 'hypotheses_tested',
        description: 'Investigation hypotheses evaluated.',
        created_at: '2026-12-17T12:30:00.000Z',
      },
      {
        event_type: 'resolution_verified',
        description: 'Sample resolution verified for demonstration.',
        created_at: '2026-12-17T13:00:00.000Z',
      },
    ]);

    const incidentResolution = {
      id: `${incident.id}-resolution`,
      incident_id: incident.id,
      root_cause: confirmedHypothesis?.statement ?? 'Not specified',
      resolution_steps: resolution,
      preventive_actions: null,
      confirmed_hypothesis_id: confirmedHypothesis?.id ?? null,
      status: 'verified',
      verified_by_name: 'Demo Engineer',
      verified_at: '2026-12-17T13:00:00.000Z',
      created_at: '2026-12-17T12:45:00.000Z',
    };

    observations.push(...incidentObservations);
    hypotheses.push(...incidentHypotheses);
    history.push(...incidentHistory);
    resolutions.push(incidentResolution);

    memory.push({
      id: `${incident.id}-memory`,
      incident_id: incident.id,
      resolution_id: incidentResolution.id,
      lesson: memoryLesson,
      status: 'illustrative',
      source: 'Synthetic demonstration fixture',
      retained_at: '2026-12-17T13:05:00.000Z',
    });
  }

  return {
    version: 1,
    incidents,
    observations,
    hypotheses,
    history,
    resolutions,
    memory,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}

export const DEMO_SCENARIO_COUNT = scenarios.length;
