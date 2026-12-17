import { retainVerifiedResolution } from './memory.service.js';

export async function retainResolutionHandler(req, res, next) {
  try {
    const result = await retainVerifiedResolution({
      supabase: req.supabase,
      orgId: req.org.id,
      userId: req.user.id,
      resolutionId: req.validated.params.resolutionId,
    });

    return res.status(200).json({
      ok: true,
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}