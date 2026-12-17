
import { runInvestigationAnalysis } from './investigation.service.js';

/**
 * Runs a read-only investigation assessment for an incident.
 */
export async function runInvestigationAnalysisHandler(
  req,
  res,
  next,
  { hindsightClient } = {}
) {
  try {
    const result = await runInvestigationAnalysis({
      supabase: req.supabase,
      orgId: req.org.id,
      incidentId: req.validated.params.id,
      hindsightClient,
    });

    return res.status(200).json({
      ok: true,
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}
