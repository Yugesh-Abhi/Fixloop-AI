
import { ApiError, apiClient } from './apiClient';


const LIST_QUERY_KEYS = [
  'page',
  'limit',
  'status',
  'severity',
  'environment',
  'service_name',
  'assigned_to',
  'search',
];

const OBSERVATION_QUERY_KEYS = ['page', 'limit'];
const HYPOTHESIS_QUERY_KEYS = ['page', 'limit', 'status'];
const HISTORY_QUERY_KEYS = ['page', 'limit'];

const CREATE_PAYLOAD_KEYS = [
  'title',
  'service_name',
  'environment',
  'severity',
  'status',
  'summary',
  'deployment_ref',
  'assigned_to',
];

const UPDATE_PAYLOAD_KEYS = [
  'title',
  'service_name',
  'environment',
  'severity',
  'status',
  'summary',
  'deployment_ref',
  'assigned_to',
];

const OBSERVATION_TYPES = [
  'log_snippet',
  'stack_trace',
  'metric_anomaly',
  'deploy_diff',
  'user_note',
];

const HYPOTHESIS_STATUSES = [
  'proposed',
  'testing',
  'confirmed',
  'disproven',
  'abandoned',
];

function pickPermittedFields(source, allowedKeys) {
  const result = {};

  if (!source || typeof source !== 'object') return result;

  for (const key of allowedKeys) {
    if (Object.hasOwn(source, key) && source[key] !== undefined) {
      if (
        (key === 'assigned_to' || key === 'deployment_ref') &&
        source[key] === ''
      ) {
        result[key] = null;
      } else {
        result[key] = source[key];
      }
    }
  }

  return result;
}

function validateIncidentId(id) {
  if (!id || typeof id !== 'string' || !id.trim()) {
    throw new ApiError(
      400,
      'INVALID_INCIDENT_ID',
      'Incident ID is required.'
    );
  }

  return encodeURIComponent(id.trim());
}

function validateHypothesisId(id) {
  if (!id || typeof id !== 'string' || !id.trim()) {
    throw new ApiError(
      400,
      'INVALID_HYPOTHESIS_ID',
      'Hypothesis ID is required.'
    );
  }

  return encodeURIComponent(id.trim());
}

function validateHypothesisStatement(statement) {
  if (
    typeof statement !== 'string' ||
    statement.trim().length < 4 ||
    statement.trim().length > 5000
  ) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Hypothesis statement must contain between 4 and 5,000 characters.'
    );
  }

  return statement.trim();
}

function validateEvidenceSummary(value) {
  if (value === undefined || value === null) {
    return value;
  }

  if (
    typeof value !== 'string' ||
    value.trim().length > 10000
  ) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Evidence summary cannot exceed 10,000 characters.'
    );
  }

  return value.trim();
}

/**
 * Lists incidents within the active or specified organization.
 * GET /api/v1/incidents
 */
export async function listIncidents(params = {}, options = {}) {
  const searchParams = new URLSearchParams();

  for (const key of LIST_QUERY_KEYS) {
    const value = params?.[key];

    if (
      value !== undefined &&
      value !== null &&
      String(value).trim() !== ''
    ) {
      searchParams.set(key, String(value).trim());
    }
  }

  const queryString = searchParams.toString();
  const path = queryString
    ? `/incidents?${queryString}`
    : '/incidents';

  const response = await apiClient.get(path, {
    requireAuth: true,
    orgId: options.orgId,
    signal: options.signal,
  });

  return response.data;
}

/**
 * Fetches a single incident.
 * GET /api/v1/incidents/:id
 */
export async function getIncident(id, options = {}) {
  const safeId = validateIncidentId(id);

  const response = await apiClient.get(`/incidents/${safeId}`, {
    requireAuth: true,
    orgId: options.orgId,
    signal: options.signal,
  });

  return response.data.incident;
}

/**
 * Creates a new incident.
 * POST /api/v1/incidents
 */
export async function createIncident(payload, options = {}) {
  const sanitizedPayload = pickPermittedFields(
    payload,
    CREATE_PAYLOAD_KEYS
  );

  const response = await apiClient.post(
    '/incidents',
    sanitizedPayload,
    {
      requireAuth: true,
      orgId: options.orgId,
      signal: options.signal,
    }
  );

  return response.data.incident;
}

/**
 * Updates an incident.
 * PATCH /api/v1/incidents/:id
 */
export async function updateIncident(id, payload, options = {}) {
  const safeId = validateIncidentId(id);

  const sanitizedPayload = pickPermittedFields(
    payload,
    UPDATE_PAYLOAD_KEYS
  );

  if (Object.keys(sanitizedPayload).length === 0) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'At least one updatable field must be provided.'
    );
  }

  const response = await apiClient.patch(
    `/incidents/${safeId}`,
    sanitizedPayload,
    {
      requireAuth: true,
      orgId: options.orgId,
      signal: options.signal,
    }
  );

  return response.data.incident;
}

/**
 * Lists observations for an incident.
 * GET /api/v1/incidents/:id/observations
 */
export async function listIncidentObservations(
  incidentId,
  params = {},
  options = {}
) {
  const safeId = validateIncidentId(incidentId);
  const searchParams = new URLSearchParams();

  for (const key of OBSERVATION_QUERY_KEYS) {
    const value = params?.[key];

    if (
      value !== undefined &&
      value !== null &&
      String(value).trim() !== ''
    ) {
      searchParams.set(key, String(value).trim());
    }
  }

  const queryString = searchParams.toString();

  const path = queryString
    ? `/incidents/${safeId}/observations?${queryString}`
    : `/incidents/${safeId}/observations`;

  const response = await apiClient.get(path, {
    requireAuth: true,
    orgId: options.orgId,
    signal: options.signal,
  });

  return response.data;
}

/**
 * Creates an observation for an incident.
 * POST /api/v1/incidents/:id/observations
 */
export async function createIncidentObservation(
  incidentId,
  payload,
  options = {}
) {
  const safeId = validateIncidentId(incidentId);

  if (
    !payload ||
    !OBSERVATION_TYPES.includes(payload.observation_type)
  ) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'A valid observation type is required.'
    );
  }

  if (
    typeof payload.content !== 'string' ||
    !payload.content.trim() ||
    payload.content.trim().length > 10000
  ) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Observation content must contain between 1 and 10,000 characters.'
    );
  }

  const sanitizedPayload = {
    observation_type: payload.observation_type,
    content: payload.content.trim(),
  };

  const response = await apiClient.post(
    `/incidents/${safeId}/observations`,
    sanitizedPayload,
    {
      requireAuth: true,
      orgId: options.orgId,
      signal: options.signal,
    }
  );

  return response.data.observation;
}

// ============================================================================
// INVESTIGATION HYPOTHESES API
// ============================================================================

/**
 * Lists investigation hypotheses for an incident.
 * GET /api/v1/incidents/:id/hypotheses
 */
export async function listIncidentHypotheses(
  incidentId,
  params = {},
  options = {}
) {
  const safeId = validateIncidentId(incidentId);
  const searchParams = new URLSearchParams();

  for (const key of HYPOTHESIS_QUERY_KEYS) {
    const value = params?.[key];

    if (
      value !== undefined &&
      value !== null &&
      String(value).trim() !== ''
    ) {
      searchParams.set(key, String(value).trim());
    }
  }

  const queryString = searchParams.toString();

  const path = queryString
    ? `/incidents/${safeId}/hypotheses?${queryString}`
    : `/incidents/${safeId}/hypotheses`;

  const response = await apiClient.get(path, {
    requireAuth: true,
    orgId: options.orgId,
    signal: options.signal,
  });

  return response.data;
}

/**
 * Creates an investigation hypothesis.
 * POST /api/v1/incidents/:id/hypotheses
 */
export async function createIncidentHypothesis(
  incidentId,
  payload,
  options = {}
) {
  const safeId = validateIncidentId(incidentId);

  if (!payload || typeof payload !== 'object') {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Hypothesis payload is required.'
    );
  }

  const sanitizedPayload = {
    statement: validateHypothesisStatement(payload.statement),
  };

  if (Object.hasOwn(payload, 'evidence_summary')) {
    sanitizedPayload.evidence_summary = validateEvidenceSummary(
      payload.evidence_summary
    );
  }

  const response = await apiClient.post(
    `/incidents/${safeId}/hypotheses`,
    sanitizedPayload,
    {
      requireAuth: true,
      orgId: options.orgId,
      signal: options.signal,
    }
  );

  return response.data.hypothesis;
}

/**
 * Updates an investigation hypothesis.
 * PATCH /api/v1/incidents/:id/hypotheses/:hypothesisId
 */
export async function updateIncidentHypothesis(
  incidentId,
  hypothesisId,
  payload,
  options = {}
) {
  const safeId = validateIncidentId(incidentId);
  const safeHypothesisId = validateHypothesisId(hypothesisId);

  if (
    !payload ||
    typeof payload !== 'object' ||
    Array.isArray(payload)
  ) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Hypothesis update payload is required.'
    );
  }

  const sanitizedPayload = {};

  if (Object.hasOwn(payload, 'statement')) {
    sanitizedPayload.statement = validateHypothesisStatement(
      payload.statement
    );
  }

  if (Object.hasOwn(payload, 'status')) {
    if (!HYPOTHESIS_STATUSES.includes(payload.status)) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        'Invalid hypothesis status.'
      );
    }

    sanitizedPayload.status = payload.status;
  }

  if (Object.hasOwn(payload, 'evidence_summary')) {
    sanitizedPayload.evidence_summary = validateEvidenceSummary(
      payload.evidence_summary
    );
  }

  if (Object.hasOwn(payload, 'failure_reason')) {
    const reason = payload.failure_reason;

    if (
      reason !== null &&
      (
        typeof reason !== 'string' ||
        !reason.trim() ||
        reason.trim().length > 5000
      )
    ) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        'Failure reason must contain between 1 and 5,000 characters, or be null.'
      );
    }

    sanitizedPayload.failure_reason =
      typeof reason === 'string' ? reason.trim() : null;
  }

  if (Object.keys(sanitizedPayload).length === 0) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'At least one updatable hypothesis field must be provided.'
    );
  }

  const response = await apiClient.patch(
    `/incidents/${safeId}/hypotheses/${safeHypothesisId}`,
    sanitizedPayload,
    {
      requireAuth: true,
      orgId: options.orgId,
      signal: options.signal,
    }
  );

  return response.data.hypothesis;
}

// ============================================================================
// INVESTIGATION HISTORY API
// ============================================================================

/**
 * Lists investigation history for an incident.
 * GET /api/v1/incidents/:id/history
 */
export async function listIncidentHistory(
  incidentId,
  params = {},
  options = {}
) {
  const safeId = validateIncidentId(incidentId);
  const searchParams = new URLSearchParams();

  for (const key of HISTORY_QUERY_KEYS) {
    const value = params?.[key];

    if (
      value !== undefined &&
      value !== null &&
      String(value).trim() !== ''
    ) {
      searchParams.set(key, String(value).trim());
    }
  }

  const queryString = searchParams.toString();

  const path = queryString
    ? `/incidents/${safeId}/history?${queryString}`
    : `/incidents/${safeId}/history`;

  const response = await apiClient.get(path, {
    requireAuth: true,
    orgId: options.orgId,
    signal: options.signal,
  });

  return response.data;
}

/**
 * Runs a read-only investigation assessment.
 * POST /api/v1/investigation/:id/analyze
 */
export async function runInvestigationAnalysis(
  incidentId,
  options = {}
) {
  const safeId = validateIncidentId(incidentId);

  const response = await apiClient.post(
    `/investigation/${safeId}/analyze`,
    {},
    {
      requireAuth: true,
      orgId: options.orgId,
      signal: options.signal,
    }
  );

  return response.data;
}

// ============================================================================
// VERIFIED RESOLUTION & HINDSIGHT RETENTION API
// ============================================================================

function validateResolutionId(id) {
  if (!id || typeof id !== 'string' || !id.trim()) {
    throw new ApiError(
      400,
      'INVALID_RESOLUTION_ID',
      'Resolution ID is required.'
    );
  }

  return encodeURIComponent(id.trim());
}

/**
 * Fetches the resolution for an incident.
 * GET /api/v1/incidents/:id/resolution
 */
export async function getIncidentResolution(incidentId, options = {}) {
  const safeId = validateIncidentId(incidentId);

  const response = await apiClient.get(
    `/incidents/${safeId}/resolution`,
    {
      requireAuth: true,
      orgId: options.orgId,
      signal: options.signal,
    }
  );

  return response.data.resolution;
}

/**
 * Creates a draft resolution.
 * POST /api/v1/incidents/:id/resolution
 */
export async function createIncidentResolution(
  incidentId,
  payload,
  options = {}
) {
  const safeId = validateIncidentId(incidentId);

  if (!payload || typeof payload !== 'object') {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Resolution details are required.'
    );
  }

  const sanitizedPayload = {
    root_cause:
      typeof payload.root_cause === 'string'
        ? payload.root_cause.trim()
        : '',
    resolution_steps:
      typeof payload.resolution_steps === 'string'
        ? payload.resolution_steps.trim()
        : '',
    preventive_actions:
      typeof payload.preventive_actions === 'string'
        ? payload.preventive_actions.trim() || null
        : null,
    confirmed_hypothesis_id: payload.confirmed_hypothesis_id,
  };

  if (
    !sanitizedPayload.root_cause ||
    !sanitizedPayload.resolution_steps ||
    !sanitizedPayload.confirmed_hypothesis_id
  ) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Root cause, resolution steps, and a confirmed hypothesis are required.'
    );
  }

  const response = await apiClient.post(
    `/incidents/${safeId}/resolution`,
    sanitizedPayload,
    {
      requireAuth: true,
      orgId: options.orgId,
      signal: options.signal,
    }
  );

  return response.data.resolution;
}

/**
 * Verifies a draft resolution.
 * POST /api/v1/incidents/:id/resolution/:resolutionId/verify
 */
export async function verifyIncidentResolution(
  incidentId,
  resolutionId,
  options = {}
) {
  const safeId = validateIncidentId(incidentId);
  const safeResolutionId = validateResolutionId(resolutionId);

  const response = await apiClient.post(
    `/incidents/${safeId}/resolution/${safeResolutionId}/verify`,
    {},
    {
      requireAuth: true,
      orgId: options.orgId,
      signal: options.signal,
    }
  );

  return response.data.resolution;
}

/**
 * Retains a verified resolution in Hindsight.
 * POST /api/v1/memory/retain/:resolutionId
 */
export async function retainVerifiedResolution(
  resolutionId,
  options = {}
) {
  const safeResolutionId = validateResolutionId(resolutionId);

  const response = await apiClient.post(
    `/memory/retain/${safeResolutionId}`,
    {},
    {
      requireAuth: true,
      orgId: options.orgId,
      signal: options.signal,
    }
  );

  return response.data;
}
