
import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { requireOrgMember } from '../../middleware/requireOrgMember.js';
import { validate } from '../../middleware/validate.js';

import { runInvestigationParamsSchema } from './investigation.schemas.js';
import { runInvestigationAnalysisHandler } from './investigation.controller.js';

export function createInvestigationRouter({
  authMiddleware = requireAuth,
   hindsightClient,
} = {}) {
  const router = Router();

  router.use(authMiddleware);
  router.use(requireOrgMember());

  router.post(
    '/:id/analyze',
    validate(runInvestigationParamsSchema, 'params'),
    (req, res, next) =>
  runInvestigationAnalysisHandler(req, res, next, { hindsightClient })
  );

  return router;
}

export default createInvestigationRouter();
