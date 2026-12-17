
import { createHash } from 'node:crypto';
import { getHindsightClient } from '../../config/hindsight.js';
import { getServiceSupabaseClient } from '../../config/supabase.js';
import { AppError, mapDatabaseError } from '../../utils/appError.js';
import { getIncidentById } from '../incidents/incidents.service.js';






const MEMORY_EVENT_FIELDS = [
  'id',
  'org_id',
  'incident_id',
  'resolution_id',
  'event_kind',
  'idempotency_key',
  'hindsight_ref_id',
  'status',
  'attempt_count',
  'completed_at',
  'error_message',
  'created_at',
  'updated_at',
].join(', ');

function buildVerifiedResolutionContent({ incident, resolution }) {
  return [
    'Verified incident resolution',
    `Incident: ${incident.title}`,
    `Service: ${incident.service_name || 'Unknown'}`,
    `Environment: ${incident.environment || 'Unknown'}`,
    `Incident summary: ${incident.summary || 'Not provided'}`,
    `Deployment reference: ${incident.deployment_ref || 'Unknown'}`,
    `Verified root cause: ${resolution.root_cause}`,
    `Resolution steps: ${resolution.resolution_steps}`,
    `Preventive actions: ${resolution.preventive_actions || 'Not documented'}`,
    'Verification status: verified',
  ].join('\n');
}

function buildPayloadHash(content) {
  return createHash('sha256').update(content).digest('hex');
}



async function updateMemoryEvent(serviceSupabase, eventId, updates) {
  const { data, error } = await serviceSupabase
    .from('memory_events')
    .update(updates)
    .eq('id', eventId)
    .select(MEMORY_EVENT_FIELDS)
    .single();

  if (error) {
    throw mapDatabaseError(error, 'Failed to update memory event.');
  }

  return data;
}

export async function retainVerifiedResolution({
  supabase,
  orgId,
  userId,
  resolutionId,
  hindsightClient,
  serviceSupabase: injectedServiceSupabase,
}) {
  if (!supabase || !orgId || !userId || !resolutionId) {
    throw new AppError(
      400,
      'INVALID_RETAIN_REQUEST',
      'Organization, user, and resolution information are required.'
    );
  }

  // 1. Verify the resolution using the caller's JWT-scoped client.
  const { data: resolution, error: resolutionError } = await supabase
    .from('incident_resolutions')
    .select(
      'id, org_id, incident_id, root_cause, resolution_steps, preventive_actions, verification_status, verified_at'
    )
    .eq('id', resolutionId)
    .eq('org_id', orgId)
    .maybeSingle();

  if (resolutionError) {
    throw mapDatabaseError(
      resolutionError,
      'Failed to retrieve the incident resolution.'
    );
  }

  if (!resolution) {
    throw new AppError(
      404,
      'RESOLUTION_NOT_FOUND',
      'Incident resolution was not found.'
    );
  }

  if (resolution.verification_status !== 'verified') {
    throw new AppError(
      409,
      'RESOLUTION_NOT_VERIFIED',
      'Only verified incident resolutions can be retained.'
    );
  }

  // 2. Retrieve the incident through the same authorized client.
  const incident = await getIncidentById({
    supabase,
    orgId,
    incidentId: resolution.incident_id,
  });

  // 3. Resolve the organization's Hindsight bank from trusted database data.
  const { data: organization, error: organizationError } = await supabase
    .from('organizations')
    .select('hindsight_bank_id, provisioning_status')
    .eq('id', orgId)
    .maybeSingle();

  if (organizationError) {
    throw mapDatabaseError(
      organizationError,
      'Failed to retrieve organization memory configuration.'
    );
  }

  if (
    !organization ||
    organization.provisioning_status !== 'succeeded' ||
    !organization.hindsight_bank_id
  ) {
    throw new AppError(
      409,
      'HINDSIGHT_BANK_NOT_READY',
      'Organization memory has not been provisioned successfully.'
    );
  }

  const bankId = organization.hindsight_bank_id;

  // 4. Build factual content exclusively from verified database records.
  const content = buildVerifiedResolutionContent({
    incident,
    resolution,
  });

  const payloadHash = buildPayloadHash(content);
  const idempotencyKey = `retain:resolution:${resolution.id}`;

  const serviceSupabase =
    injectedServiceSupabase ?? getServiceSupabaseClient();

  // 5. Check whether this resolution has already been retained.
  const { data: existingEvent, error: existingEventError } =
    await serviceSupabase
      .from('memory_events')
      .select(MEMORY_EVENT_FIELDS)
      .eq('org_id', orgId)
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle();

  if (existingEventError) {
    throw mapDatabaseError(
      existingEventError,
      'Failed to check existing memory retention.'
    );
  }

  if (existingEvent?.status === 'succeeded') {
    return {
      event: existingEvent,
      alreadyRetained: true,
    };
  }

  if (
    existingEvent?.status === 'pending' ||
    existingEvent?.status === 'processing'
  ) {
    return {
      event: existingEvent,
      alreadyRetained: false,
      inProgress: true,
    };
  }

  if (existingEvent?.status === 'invalidated') {
    throw new AppError(
      409,
      'MEMORY_EVENT_INVALIDATED',
      'This resolution has an invalidated memory event and cannot be retained again.'
    );
  }

  // 6. Reuse failed events for retries, or create a new event.
  let memoryEvent;

  if (existingEvent) {
    memoryEvent = await updateMemoryEvent(
      serviceSupabase,
      existingEvent.id,
      {
        status: 'processing',
        attempt_count: existingEvent.attempt_count + 1,
        last_attempted_at: new Date().toISOString(),
        error_message: null,
        payload_hash: payloadHash,
        hindsight_bank_id: bankId,
        query_or_summary: content.slice(0, 2000),
      }
    );
  } else {
    const { data: createdEvent, error: createEventError } =
      await serviceSupabase
        .from('memory_events')
        .insert({
          org_id: orgId,
          incident_id: incident.id,
          resolution_id: resolution.id,
          event_kind: 'retain',
          idempotency_key: idempotencyKey,
          payload_hash: payloadHash,
          hindsight_bank_id: bankId,
          status: 'processing',
          attempt_count: 1,
          last_attempted_at: new Date().toISOString(),
          query_or_summary: content.slice(0, 2000),
          created_by: userId,
        })
        .select(MEMORY_EVENT_FIELDS)
        .single();

    if (createEventError) {
      // Another request may have created the same event concurrently.
      if (createEventError.code === '23505') {
        const { data: concurrentEvent, error: concurrentError } =
          await serviceSupabase
            .from('memory_events')
            .select(MEMORY_EVENT_FIELDS)
            .eq('org_id', orgId)
            .eq('idempotency_key', idempotencyKey)
            .maybeSingle();

        if (concurrentError) {
          throw mapDatabaseError(
            concurrentError,
            'Failed to retrieve concurrent memory event.'
          );
        }

        if (concurrentEvent) {
          return {
            event: concurrentEvent,
            alreadyRetained: concurrentEvent.status === 'succeeded',
            inProgress: ['pending', 'processing'].includes(
              concurrentEvent.status
            ),
          };
        }
      }

      throw mapDatabaseError(
        createEventError,
        'Failed to create memory event.'
      );
    }

    memoryEvent = createdEvent;
  }

  // 7. Retain the verified resolution in Hindsight.
  

 
  // 7. Retain the verified resolution in Hindsight.
  
  let retainResponse;

  try {
    retainResponse = await hindsight.retain(bankId, content, {
      context:
        'FixLoop AI verified incident resolution. Historical organizational knowledge; not proof of a new incident root cause.',
      documentId: memoryEvent.id,
      async: false,
      metadata: {
        org_id: orgId,
        incident_id: incident.id,
        resolution_id: resolution.id,
        event_kind: 'verified_resolution',
      },
    });
  } catch (error) {
    try {
      await updateMemoryEvent(serviceSupabase, memoryEvent.id, {
        status: 'failed',
        error_message: 'Hindsight retention failed. Retry the operation.',
      });
    } catch (trackingError) {
      console.error(
        'Failed to record memory retention failure:',
        trackingError?.code || 'MEMORY_EVENT_UPDATE_FAILED'
      );
    }

    console.error(
      'Hindsight retention failed:',
      error?.status || error?.code || 'RETAIN_ERROR'
    );

    throw new AppError(
      502,
      'HINDSIGHT_RETAIN_FAILED',
      'The verified resolution could not be retained. The operation can be retried.'
    );
  }

  // 8. Validate Hindsight's response.
  if (
    !retainResponse?.success ||
    retainResponse.bank_id !== bankId
  ) {
    await updateMemoryEvent(serviceSupabase, memoryEvent.id, {
      status: 'failed',
      error_message: 'Hindsight did not confirm successful retention.',
    });

    throw new AppError(
      502,
      'HINDSIGHT_RETAIN_FAILED',
      'Hindsight did not confirm successful retention.'
    );
  }

  // Async operations require a separate status-check workflow.
  if (retainResponse.async === true) {
    const pendingEvent = await updateMemoryEvent(
      serviceSupabase,
      memoryEvent.id,
      {
        status: 'processing',
        hindsight_ref_id: retainResponse.operation_id || null,
      }
    );

    return {
      event: pendingEvent,
      alreadyRetained: false,
      inProgress: true,
    };
  }

  if (
    !Number.isInteger(retainResponse.items_count) ||
    retainResponse.items_count < 1
  ) {
    await updateMemoryEvent(serviceSupabase, memoryEvent.id, {
      status: 'failed',
      error_message: 'Hindsight retained no memory items.',
    });

    throw new AppError(
      502,
      'HINDSIGHT_EMPTY_RETENTION',
      'Hindsight did not retain any memory items.'
    );
  }

  // 9. Mark success separately from the external Retain call.
  // If this database update fails, do not incorrectly mark Hindsight as failed.
  const completedEvent = await updateMemoryEvent(
    serviceSupabase,
    memoryEvent.id,
    {
      status: 'succeeded',
      hindsight_ref_id: null,
      completed_at: new Date().toISOString(),
      error_message: null,
    }
  );

  return {
    event: completedEvent,
    alreadyRetained: false,
  };
}
