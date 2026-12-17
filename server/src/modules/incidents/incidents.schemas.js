
import { z } from 'zod';

export const INCIDENT_ENVIRONMENTS = ['production', 'staging', 'development', 'qa'];
export const INCIDENT_SEVERITIES = ['critical', 'high', 'medium', 'low'];
export const INCIDENT_STATUSES = ['open', 'investigating', 'mitigated', 'resolved', 'closed'];

export const OBSERVATION_TYPES = [
  'log_snippet',
  'stack_trace',
  'metric_anomaly',
  'deploy_diff',
  'user_note',
];

export const HYPOTHESIS_STATUSES = [
  'proposed',
  'testing',
  'confirmed',
  'disproven',
  'abandoned',
];

export const WRITE_ROLES = ['owner', 'admin', 'engineer'];

export const INCIDENT_SELECT_FIELDS =
  'id, org_id, incident_key, title, service_name, environment, severity, status, summary, deployment_ref, created_by, assigned_to, created_at, updated_at, resolved_at';

export const OBSERVATION_SELECT_FIELDS =
  'id, org_id, incident_id, observation_type, content, created_by, created_at';

export const HYPOTHESIS_SELECT_FIELDS =
  'id, org_id, incident_id, statement, status, evidence_summary, failure_reason, tested_by, created_by, created_at, updated_at';

export const incidentIdParamsSchema = z.object({
  id: z.string().uuid('Incident ID must be a valid UUID.'),
});

export const listIncidentsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(INCIDENT_STATUSES).optional(),
  severity: z.enum(INCIDENT_SEVERITIES).optional(),
  environment: z.enum(INCIDENT_ENVIRONMENTS).optional(),
  service_name: z.string().trim().min(1).max(100).optional(),
  assigned_to: z.string().uuid('assigned_to filter must be a valid UUID.').optional(),
  search: z.string().trim().min(1).max(120).optional(),
});

export const createIncidentSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(4, 'Title must be at least 4 characters.')
      .max(200, 'Title cannot exceed 200 characters.'),
    service_name: z
      .string()
      .trim()
      .min(1, 'Service name is required.')
      .max(100, 'Service name cannot exceed 100 characters.'),
    environment: z.enum(INCIDENT_ENVIRONMENTS),
    severity: z.enum(INCIDENT_SEVERITIES),
    status: z.enum(['open', 'investigating']).default('open'),
    summary: z
      .string()
      .trim()
      .min(1, 'Summary is required.')
      .max(10000, 'Summary cannot exceed 10000 characters.'),
    deployment_ref: z
      .string()
      .trim()
      .max(200, 'Deployment reference cannot exceed 200 characters.')
      .nullable()
      .optional(),
    assigned_to: z.string().uuid('assigned_to must be a valid UUID.').nullable().optional(),
  })
  .strict();

export const updateIncidentSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(4, 'Title must be at least 4 characters.')
      .max(200, 'Title cannot exceed 200 characters.')
      .optional(),
    service_name: z
      .string()
      .trim()
      .min(1, 'Service name cannot be empty.')
      .max(100, 'Service name cannot exceed 100 characters.')
      .optional(),
    environment: z.enum(INCIDENT_ENVIRONMENTS).optional(),
    severity: z.enum(INCIDENT_SEVERITIES).optional(),
    status: z.enum(INCIDENT_STATUSES).optional(),
    summary: z
      .string()
      .trim()
      .min(1, 'Summary cannot be empty.')
      .max(10000, 'Summary cannot exceed 10000 characters.')
      .optional(),
    deployment_ref: z
      .string()
      .trim()
      .max(200, 'Deployment reference cannot exceed 200 characters.')
      .nullable()
      .optional(),
    assigned_to: z.string().uuid('assigned_to must be a valid UUID.').nullable().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one updatable field must be provided.',
  });

export const createObservationSchema = z
  .object({
    observation_type: z.enum(OBSERVATION_TYPES),
    content: z
      .string()
      .trim()
      .min(1, 'Observation content is required.')
      .max(10000, 'Observation content cannot exceed 10000 characters.'),
  })
  .strict();

export const listObservationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const listHistoryQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

// -----------------------------------------------------------------------------
// Investigation Hypotheses
// -----------------------------------------------------------------------------

export const createHypothesisSchema = z
  .object({
    statement: z
      .string()
      .trim()
      .min(4, 'Hypothesis statement must be at least 4 characters.')
      .max(5000, 'Hypothesis statement cannot exceed 5000 characters.'),
    evidence_summary: z
      .string()
      .trim()
      .max(10000, 'Evidence summary cannot exceed 10000 characters.')
      .nullable()
      .optional(),
  })
  .strict();

export const updateHypothesisSchema = z
  .object({
    statement: z
      .string()
      .trim()
      .min(4, 'Hypothesis statement must be at least 4 characters.')
      .max(5000, 'Hypothesis statement cannot exceed 5000 characters.')
      .optional(),

    status: z.enum(HYPOTHESIS_STATUSES).optional(),

    evidence_summary: z
      .string()
      .trim()
      .max(10000, 'Evidence summary cannot exceed 10000 characters.')
      .nullable()
      .optional(),

    failure_reason: z
      .string()
      .trim()
      .min(1, 'Failure reason cannot be empty.')
      .max(5000, 'Failure reason cannot exceed 5000 characters.')
      .nullable()
      .optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one updatable hypothesis field must be provided.',
  })
  .refine(
    (data) =>
      !['disproven', 'abandoned'].includes(data.status) ||
      (typeof data.failure_reason === 'string' && data.failure_reason.trim().length > 0),
    {
      message: 'A non-empty failure reason is required for disproven or abandoned hypotheses.',
      path: ['failure_reason'],
    },
  );

export const listHypothesesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  status: z.enum(HYPOTHESIS_STATUSES).optional(),
});
// -----------------------------------------------------------------------------
// Verified Incident Resolutions
// -----------------------------------------------------------------------------

export const RESOLUTION_SELECT_FIELDS =
  'id, org_id, incident_id, root_cause, resolution_steps, preventive_actions, confirmed_hypothesis_id, verification_status, verified_by, verified_at, invalidated_by, invalidated_at, invalidation_reason, created_by, created_at, updated_at';

export const resolutionIdParamsSchema = z.object({
  id: z.string().uuid('Resolution ID must be a valid UUID.'),
});

export const createResolutionSchema = z
  .object({
    root_cause: z
      .string()
      .trim()
      .min(1, 'Root cause is required.')
      .max(10000, 'Root cause cannot exceed 10000 characters.'),

    resolution_steps: z
      .string()
      .trim()
      .min(1, 'Resolution steps are required.')
      .max(10000, 'Resolution steps cannot exceed 10000 characters.'),

    preventive_actions: z
      .string()
      .trim()
      .max(10000, 'Preventive actions cannot exceed 10000 characters.')
      .nullable()
      .optional(),

    confirmed_hypothesis_id: z
      .string()
      .uuid('A valid confirmed hypothesis ID is required.'),
  })
  .strict();