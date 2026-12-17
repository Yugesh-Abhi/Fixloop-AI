
import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { requireOrgMember } from '../../middleware/requireOrgMember.js';
import { validate } from '../../middleware/validate.js';

import {
  WRITE_ROLES,
  createIncidentSchema,
  createObservationSchema,
  createHypothesisSchema,
  incidentIdParamsSchema,
  listIncidentsQuerySchema,
  listObservationsQuerySchema,
  listHistoryQuerySchema,
  listHypothesesQuerySchema,
  updateIncidentSchema,
  updateHypothesisSchema,
} from './incidents.schemas.js';

import {
  createIncidentHandler,
  createIncidentObservationHandler,
  createIncidentHypothesisHandler,
  getIncidentHandler,
  listIncidentHistoryHandler,
  listIncidentObservationsHandler,
  listIncidentHypothesesHandler,
  listIncidentsHandler,
  updateIncidentHandler,
  updateIncidentHypothesisHandler,
} from './incidents.controller.js';

import {
  createResolutionSchema,
  resolutionIdParamsSchema,
} from './incidents.schemas.js';

import {
  createIncidentResolutionHandler,
  getIncidentResolutionHandler,
  verifyIncidentResolutionHandler,
} from './incidents.controller.js';

export function createIncidentsRouter({ authMiddleware = requireAuth } = {}) {
  const router = Router();

  router.use(authMiddleware);

  // ---------------------------------------------------------------------------
  // Incident listing and creation
  // ---------------------------------------------------------------------------

  router.get(
    '/',
    requireOrgMember(),
    validate(listIncidentsQuerySchema, 'query'),
    listIncidentsHandler
  );

  router.post(
    '/',
    requireOrgMember(WRITE_ROLES),
    validate(createIncidentSchema, 'body'),
    createIncidentHandler
  );

  // ---------------------------------------------------------------------------
  // Observations
  // ---------------------------------------------------------------------------

  router.get(
    '/:id/observations',
    requireOrgMember(),
    validate(incidentIdParamsSchema, 'params'),
    validate(listObservationsQuerySchema, 'query'),
    listIncidentObservationsHandler
  );

  router.post(
    '/:id/observations',
    requireOrgMember(WRITE_ROLES),
    validate(incidentIdParamsSchema, 'params'),
    validate(createObservationSchema, 'body'),
    createIncidentObservationHandler
  );

  // ---------------------------------------------------------------------------
  // Investigation History (read-only)
  // ---------------------------------------------------------------------------

  router.get(
    '/:id/history',
    requireOrgMember(),
    validate(incidentIdParamsSchema, 'params'),
    validate(listHistoryQuerySchema, 'query'),
    listIncidentHistoryHandler
  );

  // ---------------------------------------------------------------------------
  // Investigation hypotheses
  // ---------------------------------------------------------------------------

  router.get(
    '/:id/hypotheses',
    requireOrgMember(),
    validate(incidentIdParamsSchema, 'params'),
    validate(listHypothesesQuerySchema, 'query'),
    listIncidentHypothesesHandler
  );

  router.post(
    '/:id/hypotheses',
    requireOrgMember(WRITE_ROLES),
    validate(incidentIdParamsSchema, 'params'),
    validate(createHypothesisSchema, 'body'),
    createIncidentHypothesisHandler
  );

  router.patch(
    '/:id/hypotheses/:hypothesisId',
    requireOrgMember(WRITE_ROLES),
    validate(
      incidentIdParamsSchema.extend({
        hypothesisId: incidentIdParamsSchema.shape.id,
      }),
      'params'
    ),
    validate(updateHypothesisSchema, 'body'),
    updateIncidentHypothesisHandler
  );
  // ---------------------------------------------------------------------------
// Incident Resolutions
// ---------------------------------------------------------------------------

router.get(
  '/:id/resolution',
  requireOrgMember(),
  validate(incidentIdParamsSchema, 'params'),
  getIncidentResolutionHandler
);

router.post(
  '/:id/resolution',
  requireOrgMember(WRITE_ROLES),
  validate(incidentIdParamsSchema, 'params'),
  validate(createResolutionSchema, 'body'),
  createIncidentResolutionHandler
);


router.post(
  '/:id/resolution/:resolutionId/verify',
  requireOrgMember(['owner', 'admin']),
  validate(
    incidentIdParamsSchema.extend({
      resolutionId: resolutionIdParamsSchema.shape.id,
    }),
    'params'
  ),
  verifyIncidentResolutionHandler
);

  // ---------------------------------------------------------------------------
  // Single incident retrieval and update
  // ---------------------------------------------------------------------------

  router.get(
    '/:id',
    requireOrgMember(),
    validate(incidentIdParamsSchema, 'params'),
    getIncidentHandler
  );

  router.patch(
    '/:id',
    requireOrgMember(WRITE_ROLES),
    validate(incidentIdParamsSchema, 'params'),
    validate(updateIncidentSchema, 'body'),
    updateIncidentHandler
  );

  return router;
}

export default createIncidentsRouter();
