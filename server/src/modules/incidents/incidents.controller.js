
import {
  createIncident,
  createIncidentHypothesis,
  createIncidentObservation,
  getIncidentById,
  listIncidentHistory,
  listIncidentHypotheses,
  listIncidentObservations,
  listIncidents,
  updateIncident,
  updateIncidentHypothesis,
} from './incidents.service.js';
import {
  createIncidentResolution,
  getIncidentResolution,
  verifyIncidentResolution,
} from './resolutions.service.js';

export async function listIncidentsHandler(req, res, next) {
  try {
    const result = await listIncidents({
      supabase: req.supabase,
      orgId: req.org.id,
      filters: req.validated.query,
    });

    return res.status(200).json({
      ok: true,
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

export async function createIncidentHandler(req, res, next) {
  try {
    const incident = await createIncident({
      supabase: req.supabase,
      orgId: req.org.id,
      userId: req.user.id,
      payload: req.validated.body,
    });

    return res.status(201).json({
      ok: true,
      data: { incident },
    });
  } catch (err) {
    return next(err);
  }
}

export async function getIncidentHandler(req, res, next) {
  try {
    const incident = await getIncidentById({
      supabase: req.supabase,
      orgId: req.org.id,
      incidentId: req.validated.params.id,
    });

    return res.status(200).json({
      ok: true,
      data: { incident },
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateIncidentHandler(req, res, next) {
  try {
    const incident = await updateIncident({
      supabase: req.supabase,
      orgId: req.org.id,
      userId: req.user.id,
      incidentId: req.validated.params.id,
      payload: req.validated.body,
    });

    return res.status(200).json({
      ok: true,
      data: { incident },
    });
  } catch (err) {
    return next(err);
  }
}

// -----------------------------------------------------------------------------
// Observations
// -----------------------------------------------------------------------------

export async function listIncidentObservationsHandler(req, res, next) {
  try {
    const result = await listIncidentObservations({
      supabase: req.supabase,
      orgId: req.org.id,
      incidentId: req.validated.params.id,
      filters: req.validated.query,
    });

    return res.status(200).json({
      ok: true,
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

export async function createIncidentObservationHandler(req, res, next) {
  try {
    const observation = await createIncidentObservation({
      supabase: req.supabase,
      orgId: req.org.id,
      userId: req.user.id,
      incidentId: req.validated.params.id,
      payload: req.validated.body,
    });

    return res.status(201).json({
      ok: true,
      data: { observation },
    });
  } catch (err) {
    return next(err);
  }
}

// -----------------------------------------------------------------------------
// Investigation History
// -----------------------------------------------------------------------------

export async function listIncidentHistoryHandler(req, res, next) {
  try {
    const result = await listIncidentHistory({
      supabase: req.supabase,
      orgId: req.org.id,
      incidentId: req.validated.params.id,
      filters: req.validated.query,
    });

    return res.status(200).json({
      ok: true,
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

// -----------------------------------------------------------------------------
// Investigation Hypotheses
// -----------------------------------------------------------------------------

export async function listIncidentHypothesesHandler(req, res, next) {
  try {
    const result = await listIncidentHypotheses({
      supabase: req.supabase,
      orgId: req.org.id,
      incidentId: req.validated.params.id,
      filters: req.validated.query,
    });

    return res.status(200).json({
      ok: true,
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

export async function createIncidentHypothesisHandler(req, res, next) {
  try {
    const hypothesis = await createIncidentHypothesis({
      supabase: req.supabase,
      orgId: req.org.id,
      userId: req.user.id,
      incidentId: req.validated.params.id,
      payload: req.validated.body,
    });

    return res.status(201).json({
      ok: true,
      data: { hypothesis },
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateIncidentHypothesisHandler(req, res, next) {
  try {
    const hypothesis = await updateIncidentHypothesis({
      supabase: req.supabase,
      orgId: req.org.id,
      userId: req.user.id,
      incidentId: req.validated.params.id,
      hypothesisId: req.validated.params.hypothesisId,
      payload: req.validated.body,
    });

    return res.status(200).json({
      ok: true,
      data: { hypothesis },
    });
  } catch (err) {
    return next(err);
  }
}
// -----------------------------------------------------------------------------
// Incident Resolutions
// -----------------------------------------------------------------------------

export async function getIncidentResolutionHandler(req, res, next) {
  try {
    const resolution = await getIncidentResolution({
      supabase: req.supabase,
      orgId: req.org.id,
      incidentId: req.validated.params.id,
    });

    return res.status(200).json({
      ok: true,
      data: { resolution },
    });
  } catch (err) {
    return next(err);
  }
}

export async function createIncidentResolutionHandler(req, res, next) {
  try {
    const resolution = await createIncidentResolution({
      supabase: req.supabase,
      orgId: req.org.id,
      userId: req.user.id,
      incidentId: req.validated.params.id,
      payload: req.validated.body,
    });

    return res.status(201).json({
      ok: true,
      data: { resolution },
    });
  } catch (err) {
    return next(err);
  }
}

export async function verifyIncidentResolutionHandler(req, res, next) {
  try {
    const resolution = await verifyIncidentResolution({
      supabase: req.supabase,
      orgId: req.org.id,
      incidentId: req.validated.params.id,
      resolutionId: req.validated.params.resolutionId,
    });

    return res.status(200).json({
      ok: true,
      data: { resolution },
    });
  } catch (err) {
    return next(err);
  }
}