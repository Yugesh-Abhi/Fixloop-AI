
import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { validate } from '../../middleware/validate.js';
import { createOrganizationSchema } from './orgs.schemas.js';
import {
  createOrgHandler,
  getMeHandler,
  listOrgsHandler,
} from './orgs.controller.js';

export function createMeRouter({ authMiddleware = requireAuth } = {}) {
  const router = Router();

  router.get('/', authMiddleware, getMeHandler);

  return router;
}

export function createOrgsRouter({
  authMiddleware = requireAuth,
  provisionOrganization,
} = {}) {
  const router = Router();

  router.use(authMiddleware);
  router.get('/', listOrgsHandler);

  router.post(
    '/',
    validate(createOrganizationSchema, 'body'),
    (req, res, next) =>
      createOrgHandler(req, res, next, { provisionOrganization })
  );

  return router;
}

export default createOrgsRouter();
