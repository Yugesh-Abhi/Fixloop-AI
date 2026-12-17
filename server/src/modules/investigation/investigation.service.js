
import { AppError, mapDatabaseError } from '../../utils/appError.js';
import { getIncidentById } from '../incidents/incidents.service.js';
import {
  OBSERVATION_TYPES,
  OBSERVATION_SELECT_FIELDS,
  HYPOTHESIS_SELECT_FIELDS,
} from '../incidents/incidents.schemas.js';
import { getHindsightClient } from '../../config/hindsight.js';

const MAX_ANALYSIS_OBSERVATIONS = 500;
const MAX_ANALYSIS_HYPOTHESES = 200;

/**
 * Suggested evidence checks based on the observation types
 * supported by the existing incident schema.
 *
 * These are investigation prompts, not claims that evidence exists.
 */
const EVIDENCE_CHECKS = {
  log_snippet: {
    label: 'Application logs',
    suggestion:
      'Collect relevant application logs around the incident period and compare successful and failed requests.',
  },
  stack_trace: {
    label: 'Stack traces',
    suggestion:
      'Collect representative stack traces and identify the affected functions and call paths.',
  },
  metric_anomaly: {
    label: 'Metrics and monitoring',
    suggestion:
      'Compare latency, error rates, resource utilization, and traffic against a normal baseline.',
  },
  deploy_diff: {
    label: 'Deployment changes',
    suggestion:
      'Compare recent deployment changes, configuration changes, and dependency updates with the last known healthy state.',
  },
  user_note: {
    label: 'Operational context',
    suggestion:
      'Record the observed symptoms, their approximate start time, and any relevant reports from users or operators.',
  },
};

function countObservationTypes(observations) {
  const counts = Object.fromEntries(
    OBSERVATION_TYPES.map((type) => [type, 0])
  );

  for (const observation of observations) {
    if (Object.hasOwn(counts, observation.observation_type)) {
      counts[observation.observation_type] += 1;
    }
  }

  return counts;
}

function buildEvidenceCoverage(observations, counts) {
  const present = [];
  const missing = [];

  for (const type of OBSERVATION_TYPES) {
    const check = EVIDENCE_CHECKS[type];

    const item = {
      type,
      label: check.label,
      observation_count: counts[type],
    };

    if (counts[type] > 0) {
      present.push(item);
    } else {
      missing.push({
        ...item,
        reason: `No ${check.label.toLowerCase()} observation has been recorded.`,
      });
    }
  }

  return {
    present,
    missing,
    total_observations: observations.length,
  };
}

function buildInvestigationSuggestions(missingEvidence, incident) {
  const suggestions = missingEvidence.map((item) => ({
    category: item.type,
    priority: 'recommended',
    title: `Collect ${item.label.toLowerCase()}`,
    reason: item.reason,
    suggested_action: EVIDENCE_CHECKS[item.type].suggestion,
  }));

  if (!incident.deployment_ref) {
    suggestions.push({
      category: 'deployment_context',
      priority: 'recommended',
      title: 'Identify the relevant deployment',
      reason: 'No deployment reference is recorded for this incident.',
      suggested_action:
        'Check the deployment history and record the relevant release or deployment reference if applicable.',
    });
  }

  if (!incident.summary || incident.summary.trim().length < 30) {
    suggestions.push({
      category: 'incident_context',
      priority: 'recommended',
      title: 'Expand the incident summary',
      reason: 'The recorded incident summary provides limited context.',
      suggested_action:
        'Document the observed impact, approximate start time, affected functionality, and expected behavior.',
    });
  }

  return suggestions;
}

/**
 * Produces a read-only, deterministic investigation assessment.
 *
 * All database reads are scoped to the verified organization and incident.
 * This function does not create or update observations, hypotheses, or history.
 */
function buildMemoryRecallQuery(incident, observations) {
  const observationContext = observations
    .slice(0, 30)
    .map(
      (observation) =>
        `[${observation.observation_type}] ${observation.content}`
    )
    .join('\n');

  return [
    `Incident: ${incident.title}`,
    `Service: ${incident.service_name || 'Unknown'}`,
    `Environment: ${incident.environment || 'Unknown'}`,
    `Summary: ${incident.summary || 'No summary provided'}`,
    `Deployment: ${incident.deployment_ref || 'Unknown'}`,
    'Current evidence:',
    observationContext || 'No observations recorded.',
    'Find historically relevant verified incident causes and resolutions.',
  ]
    .join('\n')
    .slice(0, 6000);
}
export async function runInvestigationAnalysis({
  supabase,
  orgId,
  incidentId,
  hindsightClient,
}) {
  if (!supabase || !orgId || !incidentId) {
    throw new AppError(
      400,
      'INVALID_INVESTIGATION_CONTEXT',
      'A Supabase client, organization ID, and incident ID are required.'
    );
  }

  // Verify incident ownership before retrieving related evidence.
  const incident = await getIncidentById({
    supabase,
    orgId,
    incidentId,
  });
  const {
  data: organization,
  error: organizationError,
} = await supabase
  .from('organizations')
  .select('hindsight_bank_id, provisioning_status')
  .eq('id', orgId)
  .maybeSingle();

if (organizationError) {
  throw mapDatabaseError(
    organizationError,
    'Failed to retrieve organization memory configuration.'
  );
}

const hindsightBankId =
  organization?.provisioning_status === 'succeeded'
    ? organization.hindsight_bank_id
    : null;

  // Retrieve observations belonging to this organization and incident.
  const {
    data: observations,
    count: observationCount,
    error: observationError,
  } = await supabase
    .from('incident_observations')
    .select(OBSERVATION_SELECT_FIELDS, { count: 'exact' })
    .eq('org_id', orgId)
    .eq('incident_id', incidentId)
    .order('created_at', { ascending: true })
    .range(0, MAX_ANALYSIS_OBSERVATIONS - 1);

  if (observationError) {
    throw mapDatabaseError(
      observationError,
      'Failed to retrieve incident evidence for investigation.'
    );
  }

  // Retrieve existing hypotheses without changing their state.
  const {
    data: hypotheses,
    count: hypothesisCount,
    error: hypothesisError,
  } = await supabase
    .from('investigation_hypotheses')
    .select(HYPOTHESIS_SELECT_FIELDS, { count: 'exact' })
    .eq('org_id', orgId)
    .eq('incident_id', incidentId)
    .order('created_at', { ascending: false })
    .range(0, MAX_ANALYSIS_HYPOTHESES - 1);

  if (hypothesisError) {
    throw mapDatabaseError(
      hypothesisError,
      'Failed to retrieve investigation hypotheses.'
    );
  }

  const evidence = observations || [];
  const existingHypotheses = hypotheses || [];

  const counts = countObservationTypes(evidence);
  const coverage = buildEvidenceCoverage(evidence, counts);

  const suggestions = buildInvestigationSuggestions(
    coverage.missing,
    incident
  );
  let memoryContext = {
  status: 'not_provisioned',
  results: [],
};

if (hindsightBankId) {
  try {
    const hindsight = hindsightClient ?? getHindsightClient();

    const recallResponse = await hindsight.recall(
      hindsightBankId,
      buildMemoryRecallQuery(incident, evidence),
      {
        maxTokens: 1200,
        preferObservations: true,
      }
    );

    memoryContext = {
      status: 'available',
      results: (recallResponse.results || [])
        .slice(0, 5)
        .map((memory) => ({
          id: memory.id,
          text: memory.text,
          type: memory.type || null,
          context: memory.context || null,
          occurred_start: memory.occurred_start || null,
          relevance_score: memory.scores?.final ?? null,
          interpretation: 'historical_context_requires_engineer_review',
        })),
    };
  } catch (error) {
    console.error(
      'Hindsight recall failed:',
      error?.status || error?.code || 'RECALL_ERROR'
    );

    memoryContext = {
      status: 'unavailable',
      results: [],
    };
  }
}

  const observationsTruncated =
    (observationCount ?? 0) > MAX_ANALYSIS_OBSERVATIONS;

  const hypothesesTruncated =
    (hypothesisCount ?? 0) > MAX_ANALYSIS_HYPOTHESES;

  return {
    incident: {
      id: incident.id,
      incident_key: incident.incident_key,
      title: incident.title,
      service_name: incident.service_name,
      environment: incident.environment,
      severity: incident.severity,
      status: incident.status,
      summary: incident.summary,
      deployment_ref: incident.deployment_ref,
    },
    memory_context: {
  ...memoryContext,
  disclaimer:
    'Retrieved memories are historical context, not proof of the current incident root cause.',
},

    assessment: {
      analysis_type: 'deterministic_evidence_assessment',
      generated_at: new Date().toISOString(),
      evidence_coverage: coverage,
      observation_type_counts: counts,

      hypotheses: existingHypotheses.map((hypothesis) => ({
        id: hypothesis.id,
        statement: hypothesis.statement,
        status: hypothesis.status,
        evidence_summary: hypothesis.evidence_summary,
        failure_reason: hypothesis.failure_reason,
        created_at: hypothesis.created_at,
        updated_at: hypothesis.updated_at,
        assessment_status: 'requires_engineer_review',
      })),

      suggestions,

      limitations: [
        'This assessment identifies evidence coverage gaps; it does not establish root cause.',
        'Suggestions are investigation prompts, not verified findings.',
        'Existing hypothesis statuses are preserved and are not changed by this analysis.',
      ],
    },

    metadata: {
      observations_returned: evidence.length,
      observations_total: observationCount ?? 0,
      hypotheses_returned: existingHypotheses.length,
      hypotheses_total: hypothesisCount ?? 0,
      observations_truncated: observationsTruncated,
      hypotheses_truncated: hypothesesTruncated,
    },
  };
}
