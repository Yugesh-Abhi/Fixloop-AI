
import { z } from 'zod';

import {
  createIncidentSchema,
  updateIncidentSchema,
  createObservationSchema,
  createHypothesisSchema,
  updateHypothesisSchema,
  createResolutionSchema,
} from '../incidents/incidents.schemas.js';

// Demo fixtures use identifiers such as DEMO-1042.
// Newly created demo records will use UUIDs.
export const demoRecordIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(
  /^(DEMO-\d{4}(?:-(?:observation|hypothesis|history)-\d+|-resolution)?|[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i,
  'Invalid demo record identifier.',
);

export const demoIncidentParamsSchema = z.object({
  id: demoRecordIdSchema,
});

export const demoHypothesisParamsSchema = z.object({
  id: demoRecordIdSchema,
  hypothesisId: demoRecordIdSchema,
});

export const demoResolutionParamsSchema = z.object({
  id: demoRecordIdSchema,
  resolutionId: demoRecordIdSchema,
});

// Reuse production validation rules.
export {
  createIncidentSchema as createDemoIncidentSchema,
  updateIncidentSchema as updateDemoIncidentSchema,
  createObservationSchema as createDemoObservationSchema,
  createHypothesisSchema as createDemoHypothesisSchema,
  updateHypothesisSchema as updateDemoHypothesisSchema,
  createResolutionSchema as createDemoResolutionSchema,
};

export const updateDemoResolutionVerificationSchema = z
  .object({
    verification_status: z.enum(['verified', 'rejected']),
  })
  .strict();
