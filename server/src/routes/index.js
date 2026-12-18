
import { Router } from 'express';
import { getHealth } from '../controllers/healthController.js';
import { requireAuthPlaceholder } from '../middleware/authPlaceholder.js';
import { createIncidentsRouter } from '../modules/incidents/incidents.routes.js';
import { createMeRouter, createOrgsRouter } from '../modules/orgs/orgs.routes.js';
import { createInvestigationRouter } from '../modules/investigation/investigation.routes.js';
import { createMemoryRouter } from '../modules/memory/memory.routes.js';
import { createDemoRouter } from '../modules/demo/demo.routes.js';

export function createApiRouter({
  authMiddleware,
  provisionOrganization,
  hindsightClient,
} = {}) {
  const router = Router();

  router.get('/health', getHealth);
  router.use('/demo', createDemoRouter());
  router.use('/me', createMeRouter({ authMiddleware }));
  router.use(
    '/orgs',
    createOrgsRouter({
      authMiddleware,
      provisionOrganization,
    })
  );
  router.use('/incidents', createIncidentsRouter({ authMiddleware }));
  router.use(
  '/investigation',
  createInvestigationRouter({ authMiddleware, hindsightClient })
);

  // Deferred legacy/memory route boundaries
  router.all('/cases*', requireAuthPlaceholder, (_req, res) => {
    res.status(501).json({
      ok: false,
      error: {
        code: 'NOT_IMPLEMENTED',
        message: 'Case management endpoints are deferred beyond Phase 1.',
      },
    });
  });

  router.use('/memory', createMemoryRouter({ authMiddleware }));

  return router;
}

export default createApiRouter();
