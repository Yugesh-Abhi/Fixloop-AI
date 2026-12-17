
import { getHindsightClient } from '../../config/hindsight.js';
import { getServiceSupabaseClient } from '../../config/supabase.js';

const PROVISIONING_ERROR_MAX_LENGTH = 1000;

function getSafeErrorMessage(error) {
  const message =
    typeof error?.message === 'string'
      ? error.message
      : 'Hindsight bank provisioning failed.';

  return message
    .replace(/[\r\n\t]+/g, ' ')
    .slice(0, PROVISIONING_ERROR_MAX_LENGTH);
}

async function updateProvisioningStatus({
  supabase,
  organizationId,
  status,
  errorMessage = null,
}) {
  const { data, error } = await supabase.rpc(
    'update_organization_provisioning',
    {
      p_org_id: organizationId,
      p_status: status,
      p_error: errorMessage,
    }
  );

  if (error) {
    const updateError = new Error(
      `Failed to update organization provisioning status: ${error.message}`
    );
    updateError.statusCode = 500;
    updateError.code = 'PROVISIONING_STATUS_UPDATE_FAILED';
    throw updateError;
  }

  const organization = Array.isArray(data) ? data[0] : data;

  if (!organization) {
    const updateError = new Error(
      'Provisioning status update returned no organization.'
    );
    updateError.statusCode = 500;
    updateError.code = 'PROVISIONING_STATUS_UPDATE_EMPTY';
    throw updateError;
  }

  return organization;
}

/**
 * Provisions the Hindsight memory bank for an existing organization.
 */
export async function provisionOrganization({
  organization,
  hindsightClient,
  serviceSupabase,
}) {
  if (!organization?.id || !organization?.hindsight_bank_id) {
    const error = new Error(
      'A valid organization ID and Hindsight bank ID are required.'
    );
    error.statusCode = 400;
    error.code = 'INVALID_PROVISIONING_INPUT';
    throw error;
  }

  // Resolve the database client before provisioning so failures in
  // Hindsight configuration can still be recorded in the database.
  const database = serviceSupabase ?? getServiceSupabaseClient();

  try {
    const hindsight = hindsightClient ?? getHindsightClient();

    await hindsight.createBank(organization.hindsight_bank_id, {
      reflectMission:
        'Help engineers investigate software incidents using relevant historical evidence and verified resolutions. Distinguish established facts from hypotheses.',
      retainMission:
        'Store only verified incident causes, evidence, and successful resolutions. Never treat unverified hypotheses or AI-generated suggestions as confirmed facts.',
      enableObservations: true,
      enableTextSearch: true,
      enableTemporalRetrieval: true,
      enableGraphRetrieval: true,
      enableReranking: true,
    });

    const updatedOrganization = await updateProvisioningStatus({
      supabase: database,
      organizationId: organization.id,
      status: 'succeeded',
    });

    return {
      organization: updatedOrganization,
      provisioned: true,
      error: null,
    };
  } catch (error) {
    if (
      error?.code === 'PROVISIONING_STATUS_UPDATE_FAILED' ||
      error?.code === 'PROVISIONING_STATUS_UPDATE_EMPTY'
    ) {
      throw error;
    }

    const safeMessage = getSafeErrorMessage(error);

    const updatedOrganization = await updateProvisioningStatus({
      supabase: database,
      organizationId: organization.id,
      status: 'failed',
      errorMessage: safeMessage,
    });

    return {
      organization: updatedOrganization,
      provisioned: false,
      error: safeMessage,
    };
  }
}
