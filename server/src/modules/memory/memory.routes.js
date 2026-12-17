import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { requireOrgMember } from '../../middleware/requireOrgMember.js';
import { validate } from '../../middleware/validate.js';
import { retainResolutionHandler } from './memory.controller.js';
import { retainResolutionParamsSchema } from './memory.schemas.js';

export function createMemoryRouter({
  authMiddleware = requireAuth,
} = {}) {
  const router = Router();

  router.use(authMiddleware);

  router.post(
    '/retain/:resolutionId',
    requireOrgMember(['owner', 'admin']),
    validate(retainResolutionParamsSchema, 'params'),
    retainResolutionHandler
  );

  return router;
}

export default createMemoryRouter();