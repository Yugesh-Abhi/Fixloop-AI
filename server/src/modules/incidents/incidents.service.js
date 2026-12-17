
import { AppError, mapDatabaseError } from '../../utils/appError.js';
import {
  INCIDENT_SELECT_FIELDS,
  OBSERVATION_SELECT_FIELDS,
  HYPOTHESIS_SELECT_FIELDS,
} from './incidents.schemas.js';

const CLOSED_STATUSES = new Set(['resolved', 'closed']);
const MAX_KEY_ATTEMPTS = 3;

const HYPOTHESIS_TERMINAL_STATUSES = new Set(['disproven', 'abandoned']);
const HYPOTHESIS_TESTED_STATUSES = new Set([
  'testing',
  'confirmed',
  'disproven',
  'abandoned',
]);

function escapeLikePattern(value) {
  return value.replace(/[\\%_]/g, (match) => `\\${match}`);
}

/**
 * Sanitizes user search text before embedding it inside PostgREST `.or(...)`.
 * Strips/normalizes PostgREST filter delimiters and escapes SQL ILIKE wildcards.
 */
export function buildIncidentSearchFilter(rawSearch) {
  if (typeof rawSearch !== 'string') return null;

  const normalized = rawSearch
    .replace(/[,()"]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) return null;

  const escaped = escapeLikePattern(normalized);
  return `title.ilike.%${escaped}%,service_name.ilike.%${escaped}%,incident_key.ilike.%${escaped}%`;
}

async function computeNextIncidentKey(supabase, orgId, offset = 0) {
  const { data, error } = await supabase
    .from('incidents')
    .select('incident_key')
    .eq('org_id', orgId);

  if (error) {
    throw mapDatabaseError(error, 'Failed to allocate incident key.');
  }

  let maxNum = 0;
  for (const row of data || []) {
    const match = /^INC-(\d+)$/i.exec(row.incident_key || '');
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (parsed > maxNum) maxNum = parsed;
    }
  }

  return `INC-${maxNum + 1 + offset}`;
}

/**
 * Lists incidents scoped strictly to the verified organization.
 */
export async function listIncidents({ supabase, orgId, filters }) {
  const { page, limit, status, severity, environment, service_name, assigned_to, search } =
    filters;

  const from = (page - 1) * limit;
  const to = from + limit - 1;

  let query = supabase
    .from('incidents')
    .select(INCIDENT_SELECT_FIELDS, { count: 'exact' })
    .eq('org_id', orgId);

  if (status) query = query.eq('status', status);
  if (severity) query = query.eq('severity', severity);
  if (environment) query = query.eq('environment', environment);
  if (service_name) query = query.eq('service_name', service_name);
  if (assigned_to) query = query.eq('assigned_to', assigned_to);

  if (search) {
    const orFilter = buildIncidentSearchFilter(search);
    if (orFilter) query = query.or(orFilter);
  }

  const { data, count, error } = await query
    .order('created_at', { ascending: false })
    .range(from, to);

  if (error) {
    throw mapDatabaseError(error, 'Failed to list incidents.');
  }

  const total = count ?? 0;

  return {
    incidents: data || [],
    pagination: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

/**
 * Fetches a single incident inside the verified organization.
 * Returns 404 both when nonexistent and when belonging to another organization.
 */
export async function getIncidentById({ supabase, orgId, incidentId }) {
  const { data, error } = await supabase
    .from('incidents')
    .select(INCIDENT_SELECT_FIELDS)
    .eq('id', incidentId)
    .eq('org_id', orgId)
    .maybeSingle();

  if (error) {
    throw mapDatabaseError(error, 'Failed to fetch incident.');
  }

  if (!data) {
    throw new AppError(404, 'INCIDENT_NOT_FOUND', 'Incident not found.');
  }

  return data;
}

/**
 * Creates a new software incident and records the initial investigation_history event.
 */
export async function createIncident({ supabase, orgId, userId, payload }) {
  let created = null;

  for (let attempt = 0; attempt < MAX_KEY_ATTEMPTS; attempt += 1) {
    const incidentKey = await computeNextIncidentKey(supabase, orgId, attempt);

    const record = {
      org_id: orgId,
      incident_key: incidentKey,
      title: payload.title,
      service_name: payload.service_name,
      environment: payload.environment,
      severity: payload.severity,
      status: payload.status || 'open',
      summary: payload.summary,
      deployment_ref: payload.deployment_ref ?? null,
      created_by: userId,
      assigned_to: payload.assigned_to ?? null,
    };

    const { data, error } = await supabase
      .from('incidents')
      .insert(record)
      .select(INCIDENT_SELECT_FIELDS)
      .single();

    if (!error) {
      created = data;
      break;
    }

    if (error.code === '23505' && attempt < MAX_KEY_ATTEMPTS - 1) {
      continue;
    }

    throw mapDatabaseError(error, 'Failed to create incident.');
  }

  const { error: historyError } = await supabase.from('investigation_history').insert({
    org_id: orgId,
    incident_id: created.id,
    actor_id: userId,
    event_type: 'incident_created',
    payload: {
      incident_key: created.incident_key,
      severity: created.severity,
      environment: created.environment,
      service_name: created.service_name,
    },
  });

  if (historyError) {
    throw mapDatabaseError(
      historyError,
      'Incident created, but failed to log investigation history.'
    );
  }

  return created;
}

/**
 * Updates explicitly permitted fields of an incident within the verified organization.
 */
export async function updateIncident({ supabase, orgId, userId, incidentId, payload }) {
  const existing = await getIncidentById({ supabase, orgId, incidentId });

  const updates = {};
  const allowedKeys = [
    'title',
    'service_name',
    'environment',
    'severity',
    'status',
    'summary',
    'deployment_ref',
    'assigned_to',
  ];

  for (const key of allowedKeys) {
    if (Object.hasOwn(payload, key)) {
      updates[key] = payload[key];
    }
  }

  if (Object.hasOwn(payload, 'status')) {
    if (CLOSED_STATUSES.has(payload.status) && !existing.resolved_at) {
      updates.resolved_at = new Date().toISOString();
    } else if (!CLOSED_STATUSES.has(payload.status) && existing.resolved_at) {
      updates.resolved_at = null;
    }
  }

  const { data: updated, error } = await supabase
    .from('incidents')
    .update(updates)
    .eq('id', incidentId)
    .eq('org_id', orgId)
    .select(INCIDENT_SELECT_FIELDS)
    .maybeSingle();

  if (error) {
    throw mapDatabaseError(error, 'Failed to update incident.');
  }

  if (!updated) {
    throw new AppError(404, 'INCIDENT_NOT_FOUND', 'Incident not found.');
  }

  if (payload.status && payload.status !== existing.status) {
    const { error: historyError } = await supabase.from('investigation_history').insert({
      org_id: orgId,
      incident_id: updated.id,
      actor_id: userId,
      event_type: 'status_changed',
      payload: {
        from_status: existing.status,
        to_status: updated.status,
      },
    });

    if (historyError) {
      throw mapDatabaseError(
        historyError,
        'Incident updated, but failed to log status change history.'
      );
    }
  }

  return updated;
}

/**
 * Lists observations belonging to a specific incident.
 * Incident ownership is verified before querying observations.
 */
export async function listIncidentObservations({
  supabase,
  orgId,
  incidentId,
  filters,
}) {
  await getIncidentById({ supabase, orgId, incidentId });

  const { page, limit } = filters;
  const from = (page - 1) * limit;
  const to = from + limit - 1;

  const { data, count, error } = await supabase
    .from('incident_observations')
    .select(OBSERVATION_SELECT_FIELDS, { count: 'exact' })
    .eq('org_id', orgId)
    .eq('incident_id', incidentId)
    .order('created_at', { ascending: true })
    .range(from, to);

  if (error) {
    throw mapDatabaseError(error, 'Failed to list incident observations.');
  }

  const total = count ?? 0;

  return {
    observations: data || [],
    pagination: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

/**
 * Creates an observation and records its investigation history event.
 *
 * These are two separate database writes, not an atomic transaction.
 */
export async function createIncidentObservation({
  supabase,
  orgId,
  userId,
  incidentId,
  payload,
}) {
  await getIncidentById({ supabase, orgId, incidentId });

  const record = {
    org_id: orgId,
    incident_id: incidentId,
    observation_type: payload.observation_type,
    content: payload.content,
    created_by: userId,
  };

  const { data: created, error } = await supabase
    .from('incident_observations')
    .insert(record)
    .select(OBSERVATION_SELECT_FIELDS)
    .single();

  if (error) {
    throw mapDatabaseError(error, 'Failed to create incident observation.');
  }

  const { error: historyError } = await supabase
    .from('investigation_history')
    .insert({
      org_id: orgId,
      incident_id: incidentId,
      actor_id: userId,
      event_type: 'observation_added',
      payload: {
        observation_id: created.id,
        observation_type: created.observation_type,
      },
    });

  if (historyError) {
    throw mapDatabaseError(
      historyError,
      'Observation created, but failed to log investigation history.'
    );
  }

  return created;
}
/**
 * Lists the append-only investigation history for an incident.
 * Accessible to all verified organization members, including viewers.
 */
export async function listIncidentHistory({
  supabase,
  orgId,
  incidentId,
  filters,
}) {
  await getIncidentById({ supabase, orgId, incidentId });

  const { page, limit } = filters;
  const from = (page - 1) * limit;
  const to = from + limit - 1;

  const { data, count, error } = await supabase
    .from('investigation_history')
    .select(
      'id, org_id, incident_id, actor_id, event_type, payload, created_at',
      { count: 'exact' }
    )
    .eq('org_id', orgId)
    .eq('incident_id', incidentId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(from, to);

  if (error) {
    throw mapDatabaseError(error, 'Failed to list investigation history.');
  }

  const total = count ?? 0;

  return {
    history: data || [],
    pagination: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}
// -----------------------------------------------------------------------------
// Investigation Hypotheses
// -----------------------------------------------------------------------------

/**
 * Lists hypotheses for an incident, scoped to the verified organization.
 */
export async function listIncidentHypotheses({
  supabase,
  orgId,
  incidentId,
  filters,
}) {
  await getIncidentById({ supabase, orgId, incidentId });

  const { page, limit, status } = filters;
  const from = (page - 1) * limit;
  const to = from + limit - 1;

  let query = supabase
    .from('investigation_hypotheses')
    .select(HYPOTHESIS_SELECT_FIELDS, { count: 'exact' })
    .eq('org_id', orgId)
    .eq('incident_id', incidentId);

  if (status) {
    query = query.eq('status', status);
  }

  const { data, count, error } = await query
    .order('created_at', { ascending: false })
    .range(from, to);

  if (error) {
    throw mapDatabaseError(error, 'Failed to list investigation hypotheses.');
  }

  const total = count ?? 0;

  return {
    hypotheses: data || [],
    pagination: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

/**
 * Creates a proposed hypothesis for an incident.
 *
 * Creation and history logging are separate database writes.
 */
export async function createIncidentHypothesis({
  supabase,
  orgId,
  userId,
  incidentId,
  payload,
}) {
  await getIncidentById({ supabase, orgId, incidentId });

  const record = {
    org_id: orgId,
    incident_id: incidentId,
    statement: payload.statement,
    status: 'proposed',
    evidence_summary: payload.evidence_summary ?? null,
    failure_reason: null,
    tested_by: null,
    created_by: userId,
  };

  const { data: created, error } = await supabase
    .from('investigation_hypotheses')
    .insert(record)
    .select(HYPOTHESIS_SELECT_FIELDS)
    .single();

  if (error) {
    throw mapDatabaseError(error, 'Failed to create investigation hypothesis.');
  }

  const { error: historyError } = await supabase
    .from('investigation_history')
    .insert({
      org_id: orgId,
      incident_id: incidentId,
      actor_id: userId,
      event_type: 'hypothesis_added',
      payload: {
        hypothesis_id: created.id,
        status: created.status,
      },
    });

  if (historyError) {
    throw mapDatabaseError(
      historyError,
      'Hypothesis created, but failed to log investigation history.'
    );
  }

  return created;
}

/**
 * Updates a hypothesis while enforcing the database transition rules.
 *
 * The authenticated user is assigned as tested_by when a hypothesis enters
 * a tested state. Client-supplied tested_by values are never accepted.
 *
 * Update and history logging are separate database writes.
 */
export async function updateIncidentHypothesis({
  supabase,
  orgId,
  userId,
  incidentId,
  hypothesisId,
  payload,
}) {
  await getIncidentById({ supabase, orgId, incidentId });

  const { data: existing, error: fetchError } = await supabase
    .from('investigation_hypotheses')
    .select(HYPOTHESIS_SELECT_FIELDS)
    .eq('id', hypothesisId)
    .eq('org_id', orgId)
    .eq('incident_id', incidentId)
    .maybeSingle();

  if (fetchError) {
    throw mapDatabaseError(fetchError, 'Failed to fetch investigation hypothesis.');
  }

  if (!existing) {
    throw new AppError(
      404,
      'HYPOTHESIS_NOT_FOUND',
      'Investigation hypothesis not found.'
    );
  }

  const nextStatus = Object.hasOwn(payload, 'status')
    ? payload.status
    : existing.status;

  const nextFailureReason = Object.hasOwn(payload, 'failure_reason')
    ? payload.failure_reason
    : existing.failure_reason;

  // The database trigger makes disproven and abandoned hypotheses terminal.
  if (HYPOTHESIS_TERMINAL_STATUSES.has(existing.status)) {
    if (nextStatus !== existing.status) {
      throw new AppError(
        409,
        'HYPOTHESIS_TERMINAL',
        'A disproven or abandoned hypothesis cannot change status.'
      );
    }

    if (nextFailureReason !== existing.failure_reason) {
      throw new AppError(
        409,
        'HYPOTHESIS_TERMINAL',
        'The failure reason of a disproven or abandoned hypothesis cannot be changed.'
      );
    }
  }

  // The database trigger only permits confirmed -> confirmed or disproven.
  if (
    existing.status === 'confirmed' &&
    !['confirmed', 'disproven'].includes(nextStatus)
  ) {
    throw new AppError(
      409,
      'INVALID_HYPOTHESIS_TRANSITION',
      'A confirmed hypothesis can only remain confirmed or become disproven.'
    );
  }

  // Enforce the database CHECK constraint against the combined final state.
  if (
    HYPOTHESIS_TERMINAL_STATUSES.has(nextStatus) &&
    (typeof nextFailureReason !== 'string' || !nextFailureReason.trim())
  ) {
    throw new AppError(
      400,
      'HYPOTHESIS_FAILURE_REASON_REQUIRED',
      'A non-empty failure reason is required for disproven or abandoned hypotheses.'
    );
  }

  const updates = {};

  for (const key of ['statement', 'evidence_summary', 'failure_reason']) {
    if (Object.hasOwn(payload, key)) {
      updates[key] = payload[key];
    }
  }

  if (Object.hasOwn(payload, 'status')) {
    updates.status = payload.status;

    if (HYPOTHESIS_TESTED_STATUSES.has(payload.status)) {
      updates.tested_by = userId;
    } else if (payload.status === 'proposed') {
      updates.tested_by = null;
    }
  }

  const { data: updated, error: updateError } = await supabase
    .from('investigation_hypotheses')
    .update(updates)
    .eq('id', hypothesisId)
    .eq('org_id', orgId)
    .eq('incident_id', incidentId)
    .select(HYPOTHESIS_SELECT_FIELDS)
    .maybeSingle();

  if (updateError) {
    throw mapDatabaseError(updateError, 'Failed to update investigation hypothesis.');
  }

  if (!updated) {
    throw new AppError(
      404,
      'HYPOTHESIS_NOT_FOUND',
      'Investigation hypothesis not found.'
    );
  }

  const changedFields = Object.keys(updates).filter(
    (key) => existing[key] !== updated[key]
  );

  if (changedFields.length > 0) {
    const { error: historyError } = await supabase
      .from('investigation_history')
      .insert({
        org_id: orgId,
        incident_id: incidentId,
        actor_id: userId,
        event_type: 'hypothesis_updated',
        payload: {
          hypothesis_id: updated.id,
          changed_fields: changedFields,
          from_status: existing.status,
          to_status: updated.status,
        },
      });

    if (historyError) {
      throw mapDatabaseError(
        historyError,
        'Hypothesis updated, but failed to log investigation history.'
      );
    }
  }

  return updated;
}
