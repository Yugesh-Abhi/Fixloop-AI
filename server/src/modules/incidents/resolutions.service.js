
import { AppError, mapDatabaseError } from '../../utils/appError.js';
import { getIncidentById } from './incidents.service.js';
import { RESOLUTION_SELECT_FIELDS } from './incidents.schemas.js';

export async function getIncidentResolution({
  supabase,
  orgId,
  incidentId,
}) {
  await getIncidentById({ supabase, orgId, incidentId });

  const { data, error } = await supabase
    .from('incident_resolutions')
    .select(RESOLUTION_SELECT_FIELDS)
    .eq('org_id', orgId)
    .eq('incident_id', incidentId)
    .maybeSingle();

  if (error) {
    throw mapDatabaseError(error, 'Failed to retrieve incident resolution.');
  }

  return data;
}

export async function createIncidentResolution({
  supabase,
  orgId,
  userId,
  incidentId,
  payload,
}) {
  await getIncidentById({ supabase, orgId, incidentId });

  // Only a confirmed hypothesis belonging to this exact incident can be linked.
  const { data: hypothesis, error: hypothesisError } = await supabase
    .from('investigation_hypotheses')
    .select('id')
    .eq('id', payload.confirmed_hypothesis_id)
    .eq('org_id', orgId)
    .eq('incident_id', incidentId)
    .eq('status', 'confirmed')
    .maybeSingle();

  if (hypothesisError) {
    throw mapDatabaseError(
      hypothesisError,
      'Failed to validate the confirmed hypothesis.'
    );
  }

  if (!hypothesis) {
    throw new AppError(
      400,
      'INVALID_CONFIRMED_HYPOTHESIS',
      'Select a confirmed hypothesis belonging to this incident.'
    );
  }

  const { data, error } = await supabase
    .from('incident_resolutions')
    .insert({
      org_id: orgId,
      incident_id: incidentId,
      created_by: userId,
      root_cause: payload.root_cause,
      resolution_steps: payload.resolution_steps,
      preventive_actions: payload.preventive_actions ?? null,
      confirmed_hypothesis_id: payload.confirmed_hypothesis_id,
      verification_status: 'draft',
    })
    .select(RESOLUTION_SELECT_FIELDS)
    .single();

  if (error) {
    throw mapDatabaseError(error, 'Failed to create incident resolution.');
  }

  return data;
}

export async function verifyIncidentResolution({
  supabase,
  orgId,
  incidentId,
  resolutionId,
}) {
  // Confirm that this resolution belongs to the active organization
  // and the incident in the URL before invoking the verification RPC.
  const { data: existingResolution, error: lookupError } = await supabase
    .from('incident_resolutions')
    .select('id, verification_status')
    .eq('id', resolutionId)
    .eq('org_id', orgId)
    .eq('incident_id', incidentId)
    .maybeSingle();

  if (lookupError) {
    throw mapDatabaseError(lookupError, 'Failed to retrieve resolution.');
  }

  if (!existingResolution) {
    throw new AppError(404, 'RESOLUTION_NOT_FOUND', 'Incident resolution was not found.');
  }

  const { data, error } = await supabase.rpc('verify_incident_resolution', {
    p_resolution_id: resolutionId,
  });

  if (error) {
    throw mapDatabaseError(error, 'Failed to verify incident resolution.');
  }

  return data;
}
