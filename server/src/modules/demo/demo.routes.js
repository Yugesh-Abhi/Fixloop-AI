import { Router } from 'express';
import { z } from 'zod';

import {
  createDemoWorkspace,
  getDemoWorkspace,
  resetDemoWorkspace,
  listDemoIncidents,
  getDemoIncident,
  createDemoIncident,
  updateDemoIncident,
  deleteDemoIncident,
  listDemoObservations,
  createDemoObservation,
  listDemoHistory,
  listDemoHypotheses,
  createDemoHypothesis,
  updateDemoHypothesis,
  getDemoResolution,
  createDemoResolution,
  verifyDemoResolution,
  retainDemoResolution,
} from './demo.service.js';

import {
  demoRecordIdSchema,
  demoIncidentParamsSchema,
  demoHypothesisParamsSchema,
  demoResolutionParamsSchema,
  createDemoIncidentSchema,
  updateDemoIncidentSchema,
  createDemoObservationSchema,
  createDemoHypothesisSchema,
  updateDemoHypothesisSchema,
  updateDemoResolutionVerificationSchema,
} from './demo.schemas.js';

function createRouteError(message, statusCode, code) {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  return error;
}

function parse(schema, value, label = 'Request') {
  const result = schema.safeParse(value);

  if (!result.success) {
    throw createRouteError(
      `${label} validation failed.`,
      400,
      'DEMO_VALIDATION_ERROR',
    );
  }

  return result.data;
}

function getDemoToken(req) {
  const authorization = req.headers.authorization;

  if (typeof authorization !== 'string') {
    throw createRouteError(
      'Demo session token is required.',
      401,
      'DEMO_SESSION_REQUIRED',
    );
  }

  const match = authorization.match(/^Bearer ([a-f0-9]{64})$/);

  if (!match) {
    throw createRouteError(
      'Invalid demo authorization header.',
      401,
      'DEMO_SESSION_INVALID',
    );
  }

  return match[1];
}

const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).strict();

const incidentQuerySchema = paginationSchema.extend({
  status: z.enum([
    'open',
    'investigating',
    'mitigated',
    'resolved',
    'closed',
  ]).optional(),
  severity: z.enum([
    'critical',
    'high',
    'medium',
    'low',
  ]).optional(),
  environment: z.string().trim().min(1).max(100).optional(),
  service_name: z.string().trim().min(1).max(100).optional(),
  search: z.string().max(200).optional(),
}).strict();

const hypothesisQuerySchema = paginationSchema.extend({
  status: z.enum([
    'proposed',
    'testing',
    'confirmed',
    'disproven',
    'abandoned',
  ]).optional(),
}).strict();

const resolutionBodySchema = z.object({
  root_cause: z.string().trim().min(1).max(10000),
  resolution_steps: z.string().trim().min(1).max(10000),
  preventive_actions: z.string().max(10000).nullable().optional(),
  confirmed_hypothesis_id: demoRecordIdSchema,
}).strict();

function send(handler, statusCode = 200) {
  return async (req, res, next) => {
    try {
      const data = await handler(req);

      res.status(statusCode).json({
        ok: true,
        data,
      });
    } catch (error) {
      next(error);
    }
  };
}

export function createDemoRouter({
  supabase,
  createWorkspace = createDemoWorkspace,
  getWorkspace = getDemoWorkspace,
  resetWorkspace = resetDemoWorkspace,
} = {}) {
  const router = Router();

  // Pass the injected client only when supplied. Otherwise service defaults
  // continue using the production service-role Supabase client.
  const storageOptions = supabase ? { supabase } : {};

  const withStorage = (options) => ({
    ...options,
    ...storageOptions,
  });

  router.post('/sessions', async (_req, res, next) => {
    try {
      const result = await createWorkspace(storageOptions);

      res.status(201).json({
        ok: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  });

  router.use((req, _res, next) => {
    try {
      req.demoToken = getDemoToken(req);
      next();
    } catch (error) {
      next(error);
    }
  });

  router.get('/workspace', send((req) =>
    getWorkspace(withStorage({ token: req.demoToken })),
  ));

  router.post('/reset', async (req, res, next) => {
    try {
      const workspace = await resetWorkspace(
        withStorage({ token: req.demoToken }),
      );

      res.status(200).json({
        ok: true,
        message: 'Demo workspace restored successfully.',
        data: workspace,
      });
    } catch (error) {
      next(error);
    }
  });

  router.get('/incidents', send((req) => {
    const query = parse(incidentQuerySchema, req.query, 'Incident query');

    return listDemoIncidents(withStorage({
      token: req.demoToken,
      ...query,
    }));
  }));

  router.post('/incidents', send((req) => {
    const payload = parse(createDemoIncidentSchema, req.body, 'Incident');

    return createDemoIncident(withStorage({
      token: req.demoToken,
      payload,
    }));
  }, 201));

  router.get('/incidents/:id', send((req) => {
    const { id } = parse(
      demoIncidentParamsSchema,
      req.params,
      'Incident parameters',
    );

    return getDemoIncident(withStorage({
      token: req.demoToken,
      incidentId: id,
    }));
  }));

  router.patch('/incidents/:id', send((req) => {
    const { id } = parse(
      demoIncidentParamsSchema,
      req.params,
      'Incident parameters',
    );
    const payload = parse(
      updateDemoIncidentSchema,
      req.body,
      'Incident update',
    );

    return updateDemoIncident(withStorage({
      token: req.demoToken,
      incidentId: id,
      payload,
    }));
  }));

  router.delete('/incidents/:id', send((req) => {
    const { id } = parse(
      demoIncidentParamsSchema,
      req.params,
      'Incident parameters',
    );

    return deleteDemoIncident(withStorage({
      token: req.demoToken,
      incidentId: id,
    }));
  }));

  router.get('/incidents/:id/observations', send((req) => {
    const { id } = parse(
      demoIncidentParamsSchema,
      req.params,
      'Incident parameters',
    );
    const query = parse(paginationSchema, req.query, 'Observation query');

    return listDemoObservations(withStorage({
      token: req.demoToken,
      incidentId: id,
      ...query,
    }));
  }));

  router.post('/incidents/:id/observations', send((req) => {
    const { id } = parse(
      demoIncidentParamsSchema,
      req.params,
      'Incident parameters',
    );
    const payload = parse(
      createDemoObservationSchema,
      req.body,
      'Observation',
    );

    return createDemoObservation(withStorage({
      token: req.demoToken,
      incidentId: id,
      payload,
    }));
  }, 201));

  router.get('/incidents/:id/history', send((req) => {
    const { id } = parse(
      demoIncidentParamsSchema,
      req.params,
      'Incident parameters',
    );
    const query = parse(paginationSchema, req.query, 'History query');

    return listDemoHistory(withStorage({
      token: req.demoToken,
      incidentId: id,
      ...query,
    }));
  }));

  router.get('/incidents/:id/hypotheses', send((req) => {
    const { id } = parse(
      demoIncidentParamsSchema,
      req.params,
      'Incident parameters',
    );
    const query = parse(
      hypothesisQuerySchema,
      req.query,
      'Hypothesis query',
    );

    return listDemoHypotheses(withStorage({
      token: req.demoToken,
      incidentId: id,
      ...query,
    }));
  }));

  router.post('/incidents/:id/hypotheses', send((req) => {
    const { id } = parse(
      demoIncidentParamsSchema,
      req.params,
      'Incident parameters',
    );
    const payload = parse(
      createDemoHypothesisSchema,
      req.body,
      'Hypothesis',
    );

    return createDemoHypothesis(withStorage({
      token: req.demoToken,
      incidentId: id,
      payload,
    }));
  }, 201));

  router.patch('/incidents/:id/hypotheses/:hypothesisId', send((req) => {
    const { id, hypothesisId } = parse(
      demoHypothesisParamsSchema,
      req.params,
      'Hypothesis parameters',
    );
    const payload = parse(
      updateDemoHypothesisSchema,
      req.body,
      'Hypothesis update',
    );

    return updateDemoHypothesis(withStorage({
      token: req.demoToken,
      incidentId: id,
      hypothesisId,
      payload,
    }));
  }));

  router.get('/incidents/:id/resolution', send((req) => {
    const { id } = parse(
      demoIncidentParamsSchema,
      req.params,
      'Incident parameters',
    );

    return getDemoResolution(withStorage({
      token: req.demoToken,
      incidentId: id,
    }));
  }));

  router.post('/incidents/:id/resolution', send((req) => {
    const { id } = parse(
      demoIncidentParamsSchema,
      req.params,
      'Incident parameters',
    );
    const payload = parse(resolutionBodySchema, req.body, 'Resolution');

    return createDemoResolution(withStorage({
      token: req.demoToken,
      incidentId: id,
      payload,
    }));
  }, 201));

  router.post(
    '/incidents/:id/resolution/:resolutionId/verify',
    send((req) => {
      const { id, resolutionId } = parse(
        demoResolutionParamsSchema,
        req.params,
        'Resolution parameters',
      );
      const payload = parse(
        updateDemoResolutionVerificationSchema,
        req.body,
        'Resolution verification',
      );

      return verifyDemoResolution(withStorage({
        token: req.demoToken,
        incidentId: id,
        resolutionId,
        payload,
      }));
    }),
  );

  router.post(
    '/incidents/:id/resolution/:resolutionId/retain',
    send((req) => {
      const { id, resolutionId } = parse(
        demoResolutionParamsSchema,
        req.params,
        'Resolution parameters',
      );

      return retainDemoResolution(withStorage({
        token: req.demoToken,
        incidentId: id,
        resolutionId,
      }));
    }),
  );

  return router;
}
