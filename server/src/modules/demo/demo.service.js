
import { getServiceSupabaseClient } from '../../config/supabase.js';
import { createInitialDemoState } from './demo.fixtures.js';
import { createHash, randomBytes, randomUUID } from 'node:crypto';

const TABLE = 'demo_workspaces';
const SESSION_DURATION_HOURS = 8;

const HYPOTHESIS_TESTED_STATUSES = new Set([
  'testing',
  'confirmed',
  'disproven',
  'abandoned',
]);

function createRecordId() {
  return randomUUID();
}

function createServiceError(message, statusCode, code) {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  return error;
}

function requireIncident(state, incidentId) {
  const incident = state.incidents.find(
    (item) => item.id === incidentId,
  );

  if (!incident) {
    throw createServiceError(
      'Demo incident not found.',
      404,
      'DEMO_INCIDENT_NOT_FOUND',
    );
  }

  return incident;
}

// History is stored exclusively in workspace.state.history.
function appendHistory(incident, eventType, description, now) {
  return {
    id: createRecordId(),
    incident_id: incident.id,
    event_type: eventType,
    description,
    created_at: now.toISOString(),
    actor_name: 'Demo Engineer',
  };
}

function createPagination(items, page, limit) {
  const from = (page - 1) * limit;
  const results = items.slice(from, from + limit);
  const total = items.length;

  return {
    items: results,
    pagination: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

function createAccessToken() {
  return randomBytes(32).toString('hex');
}

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function validateToken(token) {
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) {
    throw createServiceError(
      'A valid demo session token is required.',
      401,
      'DEMO_SESSION_INVALID',
    );
  }

  return hashToken(token);
}

function assertDatabaseSuccess(error, operation) {
  if (!error) return;

  const wrapped = createServiceError(
    `Demo workspace ${operation} failed.`,
    503,
    'DEMO_STORAGE_UNAVAILABLE',
  );

  wrapped.cause = error;
  throw wrapped;
}

function ensureWorkspaceCollections(state) {
  state.incidents ??= [];
  state.observations ??= [];
  state.hypotheses ??= [];
  state.history ??= [];
  state.resolutions ??= [];
  state.memory ??= [];

  return state;
}

export async function createDemoWorkspace({
  supabase = getServiceSupabaseClient(),
  now = new Date(),
} = {}) {
  const token = createAccessToken();
  const tokenHash = hashToken(token);

  const expiresAt = new Date(
    now.getTime() + SESSION_DURATION_HOURS * 60 * 60 * 1000,
  ).toISOString();

  const initialState = createInitialDemoState();

  const { data, error } = await supabase
    .from(TABLE)
    .insert({
      token_hash: tokenHash,
      state: initialState,
      expires_at: expiresAt,
    })
    .select('id, expires_at')
    .single();

  assertDatabaseSuccess(error, 'creation');

  if (!data?.id) {
    throw createServiceError(
      'Demo workspace creation returned no workspace.',
      503,
      'DEMO_STORAGE_UNAVAILABLE',
    );
  }

  return {
    workspace: {
      id: data.id,
      expiresAt: data.expires_at,
      state: initialState,
    },
    token,
  };
}

export async function getDemoWorkspace({
  token,
  supabase = getServiceSupabaseClient(),
  now = new Date(),
} = {}) {
  const tokenHash = validateToken(token);

  const { data, error } = await supabase
    .from(TABLE)
    .select('id, state, created_at, updated_at, expires_at')
    .eq('token_hash', tokenHash)
    .gt('expires_at', now.toISOString())
    .maybeSingle();

  assertDatabaseSuccess(error, 'lookup');

  if (!data) {
    throw createServiceError(
      'This demo session is invalid or has expired. Start a new demo session.',
      401,
      'DEMO_SESSION_EXPIRED',
    );
  }

  return {
    id: data.id,
    state: ensureWorkspaceCollections(data.state ?? {}),
    createdAt: data.created_at,
    updatedAt: data.updated_at,
    expiresAt: data.expires_at,
  };
}

// Compare-and-swap prevents concurrent requests from silently overwriting
// changes made by another request to the same workspace.
async function persistWorkspaceState({
  workspace,
  nextState,
  supabase,
  now,
  operation,
}) {
  const previousUpdatedAt = Date.parse(workspace.updatedAt);

  const updatedAt = new Date(
    Math.max(now.getTime(), previousUpdatedAt + 1),
  ).toISOString();

  const normalizedState = ensureWorkspaceCollections(nextState);

  const { data, error } = await supabase
    .from(TABLE)
    .update({
      state: {
        ...normalizedState,
        version: 1,
        updated_at: updatedAt,
      },
      updated_at: updatedAt,
    })
    .eq('id', workspace.id)
    .eq('updated_at', workspace.updatedAt)
    .gt('expires_at', now.toISOString())
    .select('id')
    .maybeSingle();

  assertDatabaseSuccess(error, operation);

  if (!data) {
    throw createServiceError(
      'The workspace changed during this operation. Refresh and try again.',
      409,
      'DEMO_WORKSPACE_CONFLICT',
    );
  }

  return {
    id: workspace.id,
    state: {
      ...normalizedState,
      version: 1,
      updated_at: updatedAt,
    },
    updatedAt,
    expiresAt: workspace.expiresAt,
  };
}

// -----------------------------------------------------------------------------
// Demo incident operations
// -----------------------------------------------------------------------------

export async function listDemoIncidents({
  token,
  supabase = getServiceSupabaseClient(),
  now = new Date(),
  page = 1,
  limit = 20,
  status,
  severity,
  environment,
  service_name,
  search,
} = {}) {
  const workspace = await getDemoWorkspace({ token, supabase, now });

  let incidents = [...workspace.state.incidents];

  if (status) {
    incidents = incidents.filter(
      (incident) => incident.status === status,
    );
  }

  if (severity) {
    incidents = incidents.filter(
      (incident) => incident.severity === severity,
    );
  }

  if (environment) {
    incidents = incidents.filter(
      (incident) => incident.environment === environment,
    );
  }

  if (service_name) {
    incidents = incidents.filter(
      (incident) =>
        incident.service?.toLowerCase() ===
        String(service_name).toLowerCase(),
    );
  }

  if (search) {
    const query = String(search).trim().toLowerCase();

    incidents = incidents.filter((incident) =>
      [
        incident.title,
        incident.service,
        incident.environment,
        incident.symptom,
      ]
        .filter(Boolean)
        .some((value) => value.toLowerCase().includes(query)),
    );
  }

  incidents.sort(
    (a, b) =>
      new Date(b.reported_at).getTime() -
      new Date(a.reported_at).getTime(),
  );

  const result = createPagination(incidents, page, limit);

  return {
    incidents: result.items,
    pagination: result.pagination,
  };
}

export async function getDemoIncident({
  token,
  incidentId,
  supabase = getServiceSupabaseClient(),
  now = new Date(),
} = {}) {
  const workspace = await getDemoWorkspace({ token, supabase, now });
  const incident = requireIncident(workspace.state, incidentId);

  const observations = workspace.state.observations.filter(
    (item) => item.incident_id === incidentId,
  );

  const hypotheses = workspace.state.hypotheses.filter(
    (item) => item.incident_id === incidentId,
  );

  const history = workspace.state.history.filter(
    (item) => item.incident_id === incidentId,
  );

    const resolution = workspace.state.resolutions.find(
    (item) => item.incident_id === incidentId,
  ) ?? null;

  const memory = workspace.state.memory.filter(
    (item) => item.incident_id === incidentId,
  );

  return {
    incident,
    observations,
    hypotheses,
    history,
    resolution,
    memory,
  };
}

export async function createDemoIncident({
  token,
  payload,
  supabase = getServiceSupabaseClient(),
  now = new Date(),
} = {}) {
  const workspace = await getDemoWorkspace({ token, supabase, now });

  const title = String(payload?.title ?? '').trim();
  const service = String(payload?.service_name ?? '').trim();
  const symptom = String(payload?.summary ?? '').trim();

  if (
    title.length < 4 ||
    title.length > 200 ||
    service.length < 1 ||
    service.length > 100 ||
    symptom.length < 1 ||
    symptom.length > 10000
  ) {
    throw createServiceError(
      'The incident details are invalid.',
      400,
      'DEMO_INCIDENT_INVALID',
    );
  }

  const incident = {
    id: createRecordId(),
    title,
    service,
    environment: payload.environment ?? 'production',
    severity: payload.severity ?? 'medium',
    status: payload.status ?? 'open',
    symptom,
    deployment_ref: payload.deployment_ref ?? null,
    reported_at: now.toISOString(),
    is_synthetic: true,
  };

  const nextState = ensureWorkspaceCollections(
    structuredClone(workspace.state),
  );

  nextState.incidents.unshift(incident);

  const historyEntry = appendHistory(
    incident,
    'incident_created',
    'Incident created in the isolated judge demo workspace.',
    now,
  );

  nextState.history.unshift(historyEntry);

  const saved = await persistWorkspaceState({
    workspace,
    nextState,
    supabase,
    now,
    operation: 'incident creation',
  });

  return {
    incident,
    updatedAt: saved.updatedAt,
  };
}

export async function updateDemoIncident({
  token,
  incidentId,
  payload,
  supabase = getServiceSupabaseClient(),
  now = new Date(),
} = {}) {
  const workspace = await getDemoWorkspace({ token, supabase, now });
  const nextState = ensureWorkspaceCollections(
    structuredClone(workspace.state),
  );

  const incident = requireIncident(nextState, incidentId);

  const allowedFields = [
    'title',
    'service_name',
    'environment',
    'severity',
    'status',
    'summary',
    'deployment_ref',
  ];

  const updates = Object.fromEntries(
    Object.entries(payload ?? {}).filter(([key]) =>
      allowedFields.includes(key),
    ),
  );

  if (Object.keys(updates).length === 0) {
    throw createServiceError(
      'At least one valid incident field is required.',
      400,
      'DEMO_INCIDENT_INVALID',
    );
  }

  if (updates.title !== undefined) {
    incident.title = String(updates.title).trim();
  }

  if (updates.service_name !== undefined) {
    incident.service = String(updates.service_name).trim();
  }

  if (updates.environment !== undefined) {
    incident.environment = updates.environment;
  }

  if (updates.severity !== undefined) {
    incident.severity = updates.severity;
  }

  if (updates.status !== undefined) {
    incident.status = updates.status;
  }

  if (updates.summary !== undefined) {
    incident.symptom = String(updates.summary).trim();
  }

  if (updates.deployment_ref !== undefined) {
    incident.deployment_ref = updates.deployment_ref;
  }

  if (
    incident.title.length < 4 ||
    incident.title.length > 200 ||
    !incident.service ||
    incident.service.length > 100 ||
    !incident.symptom ||
    incident.symptom.length > 10000
  ) {
    throw createServiceError(
      'The updated incident details are invalid.',
      400,
      'DEMO_INCIDENT_INVALID',
    );
  }

  const historyEntry = appendHistory(
    incident,
    'incident_updated',
    'Incident details updated in the demo workspace.',
    now,
  );

  nextState.history.unshift(historyEntry);

  const saved = await persistWorkspaceState({
    workspace,
    nextState,
    supabase,
    now,
    operation: 'incident update',
  });

  return {
    incident,
    updatedAt: saved.updatedAt,
  };
}

export async function deleteDemoIncident({
  token,
  incidentId,
  supabase = getServiceSupabaseClient(),
  now = new Date(),
} = {}) {
  const workspace = await getDemoWorkspace({ token, supabase, now });
  const nextState = ensureWorkspaceCollections(
    structuredClone(workspace.state),
  );

  const incident = requireIncident(nextState, incidentId);

  nextState.incidents = nextState.incidents.filter(
    (item) => item.id !== incidentId,
  );

  for (const collection of [
    'observations',
    'hypotheses',
    'history',
    'resolutions',
    'memory',
  ]) {
    nextState[collection] = nextState[collection].filter(
      (item) => item.incident_id !== incidentId,
    );
  }

  const saved = await persistWorkspaceState({
    workspace,
    nextState,
    supabase,
    now,
    operation: 'incident deletion',
  });

  return {
    incident,
    deleted: true,
    updatedAt: saved.updatedAt,
  };
}

// -----------------------------------------------------------------------------
// Demo observation and history operations
// -----------------------------------------------------------------------------

export async function listDemoObservations({
  token,
  incidentId,
  supabase = getServiceSupabaseClient(),
  now = new Date(),
  page = 1,
  limit = 20,
} = {}) {
  const workspace = await getDemoWorkspace({ token, supabase, now });

  requireIncident(workspace.state, incidentId);

  const observations = workspace.state.observations
    .filter((item) => item.incident_id === incidentId)
    .sort(
      (a, b) =>
        new Date(b.created_at).getTime() -
        new Date(a.created_at).getTime(),
    );

  const result = createPagination(observations, page, limit);

  return {
    observations: result.items,
    pagination: result.pagination,
  };
}

export async function createDemoObservation({
  token,
  incidentId,
  payload,
  supabase = getServiceSupabaseClient(),
  now = new Date(),
} = {}) {
  const workspace = await getDemoWorkspace({ token, supabase, now });
  const nextState = ensureWorkspaceCollections(
    structuredClone(workspace.state),
  );

  const incident = requireIncident(nextState, incidentId);

  const content = String(payload?.content ?? '').trim();
  const observationType = payload?.observation_type;

  const allowedTypes = [
    'log_snippet',
    'stack_trace',
    'metric_anomaly',
    'deploy_diff',
    'user_note',
  ];

  if (
    !content ||
    content.length > 10000 ||
    !allowedTypes.includes(observationType)
  ) {
    throw createServiceError(
      'The observation details are invalid.',
      400,
      'DEMO_OBSERVATION_INVALID',
    );
  }

  const observation = {
    id: createRecordId(),
    incident_id: incidentId,
    type: observationType,
    observation_type: observationType,
    content,
    created_at: now.toISOString(),
    actor_name: 'Demo Engineer',
  };

  nextState.observations.unshift(observation);

  const historyEntry = appendHistory(
    incident,
    'observation_added',
    `New ${observationType.replaceAll('_', ' ')} added to the investigation.`,
    now,
  );

  nextState.history.unshift(historyEntry);

  const saved = await persistWorkspaceState({
    workspace,
    nextState,
    supabase,
    now,
    operation: 'observation creation',
  });

  return {
    observation,
    updatedAt: saved.updatedAt,
  };
}

export async function listDemoHistory({
  token,
  incidentId,
  supabase = getServiceSupabaseClient(),
  now = new Date(),
  page = 1,
  limit = 20,
} = {}) {
  const workspace = await getDemoWorkspace({ token, supabase, now });

  requireIncident(workspace.state, incidentId);

  const history = workspace.state.history
    .filter((item) => item.incident_id === incidentId)
    .sort(
      (a, b) =>
        new Date(b.created_at).getTime() -
        new Date(a.created_at).getTime(),
    );

  const result = createPagination(history, page, limit);

  return {
    history: result.items,
    pagination: result.pagination,
  };
}

// -----------------------------------------------------------------------------
// Demo hypothesis operations
// -----------------------------------------------------------------------------

export async function listDemoHypotheses({
  token,
  incidentId,
  supabase = getServiceSupabaseClient(),
  now = new Date(),
  page = 1,
  limit = 20,
  status,
} = {}) {
  const workspace = await getDemoWorkspace({ token, supabase, now });

  requireIncident(workspace.state, incidentId);

  let hypotheses = workspace.state.hypotheses.filter(
    (item) => item.incident_id === incidentId,
  );

  if (status) {
    hypotheses = hypotheses.filter(
      (item) => item.status === status,
    );
  }

  hypotheses.sort(
    (a, b) =>
      new Date(b.created_at).getTime() -
      new Date(a.created_at).getTime(),
  );

  const result = createPagination(hypotheses, page, limit);

  return {
    hypotheses: result.items,
    pagination: result.pagination,
  };
}

export async function createDemoHypothesis({
  token,
  incidentId,
  payload,
  supabase = getServiceSupabaseClient(),
  now = new Date(),
} = {}) {
  const workspace = await getDemoWorkspace({ token, supabase, now });
  const nextState = ensureWorkspaceCollections(
    structuredClone(workspace.state),
  );

  const incident = requireIncident(nextState, incidentId);

  const statement = String(payload?.statement ?? '').trim();
  const evidenceSummary = payload?.evidence_summary ?? null;

  if (
    statement.length < 4 ||
    statement.length > 5000 ||
    (evidenceSummary !== null &&
      (typeof evidenceSummary !== 'string' ||
        evidenceSummary.length > 10000))
  ) {
    throw createServiceError(
      'The hypothesis details are invalid.',
      400,
      'DEMO_HYPOTHESIS_INVALID',
    );
  }

  const hypothesis = {
    id: createRecordId(),
    incident_id: incidentId,
    title: statement,
    description: evidenceSummary,
    statement,
    evidence_summary: evidenceSummary,
    status: 'proposed',
    failure_reason: null,
    tested_by_name: null,
    created_at: now.toISOString(),
  };

  nextState.hypotheses.unshift(hypothesis);

  const historyEntry = appendHistory(
    incident,
    'hypothesis_created',
    `Investigation hypothesis added: ${statement}`,
    now,
  );

  nextState.history.unshift(historyEntry);

  const saved = await persistWorkspaceState({
    workspace,
    nextState,
    supabase,
    now,
    operation: 'hypothesis creation',
  });

  return {
    hypothesis,
    updatedAt: saved.updatedAt,
  };
}

export async function updateDemoHypothesis({
  token,
  incidentId,
  hypothesisId,
  payload,
  supabase = getServiceSupabaseClient(),
  now = new Date(),
} = {}) {
  const workspace = await getDemoWorkspace({ token, supabase, now });
  const nextState = ensureWorkspaceCollections(
    structuredClone(workspace.state),
  );

  const incident = requireIncident(nextState, incidentId);

  const hypothesis = nextState.hypotheses.find(
    (item) =>
      item.id === hypothesisId &&
      item.incident_id === incidentId,
  );

  if (!hypothesis) {
    throw createServiceError(
      'Demo hypothesis not found.',
      404,
      'DEMO_HYPOTHESIS_NOT_FOUND',
    );
  }

  const updates = payload ?? {};
  const allowedStatuses = [
    'proposed',
    'testing',
    'confirmed',
    'disproven',
    'abandoned',
  ];

  if (
    updates.statement !== undefined &&
    (typeof updates.statement !== 'string' ||
      updates.statement.trim().length < 4 ||
      updates.statement.trim().length > 5000)
  ) {
    throw createServiceError(
      'The hypothesis statement is invalid.',
      400,
      'DEMO_HYPOTHESIS_INVALID',
    );
  }

  if (
    updates.status !== undefined &&
    !allowedStatuses.includes(updates.status)
  ) {
    throw createServiceError(
      'The hypothesis status is invalid.',
      400,
      'DEMO_HYPOTHESIS_INVALID',
    );
  }

  if (
    ['disproven', 'abandoned'].includes(updates.status) &&
    (!updates.failure_reason ||
      typeof updates.failure_reason !== 'string' ||
      !updates.failure_reason.trim())
  ) {
    throw createServiceError(
      'A reason is required when a hypothesis is disproven or abandoned.',
      400,
      'DEMO_HYPOTHESIS_INVALID',
    );
  }

  if (updates.statement !== undefined) {
    hypothesis.statement = updates.statement.trim();
    hypothesis.title = updates.statement.trim();
  }

  if (updates.status !== undefined) {
    hypothesis.status = updates.status;
  }

  if (updates.evidence_summary !== undefined) {
    hypothesis.evidence_summary = updates.evidence_summary;
    hypothesis.description = updates.evidence_summary;
  }

  if (updates.failure_reason !== undefined) {
    hypothesis.failure_reason = updates.failure_reason;
  }

  if (HYPOTHESIS_TESTED_STATUSES.has(hypothesis.status)) {
    hypothesis.tested_by_name = 'Demo Engineer';
  }

  const historyEntry = appendHistory(
    incident,
    'hypothesis_updated',
    `Hypothesis updated: ${hypothesis.statement ?? hypothesis.title} — ${hypothesis.status}.`,
    now,
  );

  nextState.history.unshift(historyEntry);

  const saved = await persistWorkspaceState({
    workspace,
    nextState,
    supabase,
    now,
    operation: 'hypothesis update',
  });

  return {
    hypothesis,
    updatedAt: saved.updatedAt,
  };
}

// -----------------------------------------------------------------------------
// Demo resolution operations
// -----------------------------------------------------------------------------

export async function getDemoResolution({
  token,
  incidentId,
  supabase = getServiceSupabaseClient(),
  now = new Date(),
} = {}) {
  const workspace = await getDemoWorkspace({ token, supabase, now });

  requireIncident(workspace.state, incidentId);

  const resolution = workspace.state.resolutions.find(
    (item) => item.incident_id === incidentId,
  ) ?? null;

  return { resolution };
}

export async function createDemoResolution({
  token,
  incidentId,
  payload,
  supabase = getServiceSupabaseClient(),
  now = new Date(),
} = {}) {
  const workspace = await getDemoWorkspace({ token, supabase, now });
  const nextState = ensureWorkspaceCollections(
    structuredClone(workspace.state),
  );

  const incident = requireIncident(nextState, incidentId);

  const rootCause = String(payload?.root_cause ?? '').trim();
  const resolutionSteps = String(payload?.resolution_steps ?? '').trim();
  const preventiveActions = payload?.preventive_actions ?? null;
  const confirmedHypothesisId = payload?.confirmed_hypothesis_id;

  if (
    !rootCause ||
    rootCause.length > 10000 ||
    !resolutionSteps ||
    resolutionSteps.length > 10000 ||
    (preventiveActions !== null &&
      (typeof preventiveActions !== 'string' ||
        preventiveActions.length > 10000))
  ) {
    throw createServiceError(
      'The resolution details are invalid.',
      400,
      'DEMO_RESOLUTION_INVALID',
    );
  }

  const hypothesis = nextState.hypotheses.find(
    (item) =>
      item.id === confirmedHypothesisId &&
      item.incident_id === incidentId &&
      item.status === 'confirmed',
  );

  if (!hypothesis) {
    throw createServiceError(
      'A confirmed hypothesis belonging to this incident is required.',
      400,
      'DEMO_CONFIRMED_HYPOTHESIS_REQUIRED',
    );
  }

  if (
    nextState.resolutions.some(
      (item) => item.incident_id === incidentId,
    )
  ) {
    throw createServiceError(
      'A resolution already exists for this incident.',
      409,
      'DEMO_RESOLUTION_EXISTS',
    );
  }

  const resolution = {
    id: createRecordId(),
    incident_id: incidentId,
    root_cause: rootCause,
    resolution_steps: resolutionSteps,
    preventive_actions: preventiveActions,
    confirmed_hypothesis_id: confirmedHypothesisId,
    status: 'pending_verification',
    verified_by_name: null,
    verified_at: null,
    created_at: now.toISOString(),
  };

  nextState.resolutions.unshift(resolution);

  const historyEntry = appendHistory(
    incident,
    'resolution_created',
    'A proposed resolution was recorded for this incident.',
    now,
  );

  nextState.history.unshift(historyEntry);

  const saved = await persistWorkspaceState({
    workspace,
    nextState,
    supabase,
    now,
    operation: 'resolution creation',
  });

  return {
    resolution,
    updatedAt: saved.updatedAt,
  };
}

export async function verifyDemoResolution({
  token,
  incidentId,
  resolutionId,
  payload,
  supabase = getServiceSupabaseClient(),
  now = new Date(),
} = {}) {
  const workspace = await getDemoWorkspace({ token, supabase, now });
  const nextState = ensureWorkspaceCollections(
    structuredClone(workspace.state),
  );

  const incident = requireIncident(nextState, incidentId);

  const resolution = nextState.resolutions.find(
    (item) =>
      item.id === resolutionId &&
      item.incident_id === incidentId,
  );

  if (!resolution) {
    throw createServiceError(
      'Demo resolution not found.',
      404,
      'DEMO_RESOLUTION_NOT_FOUND',
    );
  }

  const verificationStatus = payload?.verification_status;

  if (!['verified', 'rejected'].includes(verificationStatus)) {
    throw createServiceError(
      'A valid verification status is required.',
      400,
      'DEMO_VERIFICATION_INVALID',
    );
  }

  if (resolution.status !== 'pending_verification') {
    throw createServiceError(
      'Only a pending resolution can be verified.',
      409,
      'DEMO_RESOLUTION_ALREADY_PROCESSED',
    );
  }

  resolution.status = verificationStatus;
  resolution.verified_by_name =
    verificationStatus === 'verified' ? 'Demo Engineer' : null;
  resolution.verified_at = now.toISOString();

  if (verificationStatus === 'verified') {
    incident.status = 'resolved';
  }

  const historyEntry = appendHistory(
    incident,
    'resolution_verification',
    `Resolution ${verificationStatus} in the demo workspace.`,
    now,
  );

  nextState.history.unshift(historyEntry);

  const saved = await persistWorkspaceState({
    workspace,
    nextState,
    supabase,
    now,
    operation: 'resolution verification',
  });

  return {
    resolution,
    updatedAt: saved.updatedAt,
  };
}

export async function retainDemoResolution({
  token,
  incidentId,
  resolutionId,
  supabase = getServiceSupabaseClient(),
  now = new Date(),
} = {}) {
  const workspace = await getDemoWorkspace({ token, supabase, now });
  const nextState = ensureWorkspaceCollections(
    structuredClone(workspace.state),
  );

  requireIncident(nextState, incidentId);

  const resolution = nextState.resolutions.find(
    (item) =>
      item.id === resolutionId &&
      item.incident_id === incidentId,
  );

  if (!resolution || resolution.status !== 'verified') {
    throw createServiceError(
      'Only a verified resolution can be retained.',
      400,
      'DEMO_VERIFIED_RESOLUTION_REQUIRED',
    );
  }

  const existing = nextState.memory.find(
    (item) => item.resolution_id === resolutionId,
  );

  if (existing) {
    return {
      memory: existing,
      alreadyRetained: true,
    };
  }

  const memory = {
    id: createRecordId(),
    incident_id: incidentId,
    resolution_id: resolutionId,
    lesson: `${resolution.root_cause}. Resolution: ${resolution.resolution_steps}`,
    status: 'illustrative',
    source: 'Isolated judge demo workspace',
    retained_at: now.toISOString(),
  };

  nextState.memory.push(memory);

  const saved = await persistWorkspaceState({
    workspace,
    nextState,
    supabase,
    now,
    operation: 'demo memory retention',
  });

  return {
    memory,
    alreadyRetained: false,
    updatedAt: saved.updatedAt,
  };
}

// -----------------------------------------------------------------------------
// Demo workspace reset
// -----------------------------------------------------------------------------

export async function resetDemoWorkspace({
  token,
  supabase = getServiceSupabaseClient(),
  now = new Date(),
} = {}) {
  const workspace = await getDemoWorkspace({ token, supabase, now });
  const initialState = createInitialDemoState();

  return persistWorkspaceState({
    workspace,
    nextState: initialState,
    supabase,
    now,
    operation: 'reset',
  });
}
