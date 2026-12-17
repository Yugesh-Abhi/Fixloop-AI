
import {
  createOrganization,
  getCurrentUserContext,
  listUserOrganizations,
} from './orgs.service.js';

export async function getMeHandler(req, res, next) {
  try {
    const context = await getCurrentUserContext({
      supabase: req.supabase,
      user: req.user,
    });

    return res.status(200).json({
      ok: true,
      data: context,
    });
  } catch (err) {
    return next(err);
  }
}

export async function listOrgsHandler(req, res, next) {
  try {
    const organizations = await listUserOrganizations({
      supabase: req.supabase,
      userId: req.user.id,
    });

    return res.status(200).json({
      ok: true,
      data: { organizations },
    });
  } catch (err) {
    return next(err);
  }
}

export async function createOrgHandler(
  req,
  res,
  next,
  { provisionOrganization } = {}
) {
  try {
    let organization = await createOrganization({
      supabase: req.supabase,
      payload: req.validated.body,
    });

    let provisioning = {
      status: organization.provisioning_status || 'pending',
      error: null,
    };

    if (typeof provisionOrganization === 'function') {
      try {
        const result = await provisionOrganization({ organization });

        organization = result.organization || organization;

        provisioning = {
          status: organization.provisioning_status || (
            result.provisioned ? 'succeeded' : 'failed'
          ),
          error: result.error || null,
        };
      } catch (provisioningError) {
        // Organization creation has already committed. Do not make the
        // client retry creation and accidentally create a duplicate.
        console.error(
          'Organization created, but provisioning needs reconciliation:',
          provisioningError?.code || 'PROVISIONING_ERROR'
        );

        provisioning = {
          status: organization.provisioning_status || 'pending',
          error: 'Memory bank provisioning needs to be retried.',
        };
      }
    }

    return res.status(201).json({
      ok: true,
      data: {
        organization,
        provisioning,
      },
    });
  } catch (err) {
    return next(err);
  }
}
