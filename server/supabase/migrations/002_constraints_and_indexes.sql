-- 002_constraints_and_indexes.sql
-- FixLoop AI — Phase 2 Step 1.1: Composite Foreign Keys, Column-Specific SET NULL,
-- Integrity Triggers, Trust Gate & Performance Indexes (Idempotent)

-- ============================================================================
-- 1. Organization Constraints & Provisioning State Checks
-- ============================================================================
alter table public.organizations
  drop constraint if exists uq_organizations_id_bank,
  drop constraint if exists chk_organizations_name_len,
  drop constraint if exists chk_organizations_slug_fmt,
  drop constraint if exists chk_organizations_bank_fmt,
  drop constraint if exists chk_organizations_provisioning_status,
  drop constraint if exists chk_organizations_provisioned_at,
  drop constraint if exists chk_organizations_provisioning_error;

alter table public.organizations
  add constraint uq_organizations_id_bank unique (id, hindsight_bank_id),
  add constraint chk_organizations_name_len
    check (char_length(trim(name)) between 2 and 80),
  add constraint chk_organizations_slug_fmt
    check (slug ~ '^[a-z0-9-]+$'),
  add constraint chk_organizations_bank_fmt
    check (hindsight_bank_id ~ '^[a-z0-9-]+$'),
  add constraint chk_organizations_provisioning_status
    check (provisioning_status in ('pending', 'succeeded', 'failed')),
  add constraint chk_organizations_provisioned_at
    check (provisioning_status <> 'succeeded' or provisioned_at is not null),
  add constraint chk_organizations_provisioning_error
    check (
      provisioning_status <> 'failed'
      or (provisioning_error is not null and char_length(trim(provisioning_error)) > 0)
    );

alter table public.organization_members
  drop constraint if exists uq_organization_members_org_user,
  drop constraint if exists chk_organization_members_role;

alter table public.organization_members
  add constraint uq_organization_members_org_user unique (org_id, user_id),
  add constraint chk_organization_members_role
    check (role in ('owner', 'admin', 'engineer', 'viewer'));

-- ============================================================================
-- 2. Incidents & Org-Locked Member Assignments
-- ============================================================================
alter table public.incidents
  drop constraint if exists uq_incidents_org_key,
  drop constraint if exists uq_incidents_org_id,
  drop constraint if exists fk_incidents_org_assigned_to,
  drop constraint if exists chk_incidents_title_len,
  drop constraint if exists chk_incidents_service_len,
  drop constraint if exists chk_incidents_environment,
  drop constraint if exists chk_incidents_severity,
  drop constraint if exists chk_incidents_status;

alter table public.incidents
  add constraint uq_incidents_org_key unique (org_id, incident_key),
  add constraint uq_incidents_org_id unique (org_id, id),
  add constraint fk_incidents_org_assigned_to
    foreign key (org_id, assigned_to)
    references public.organization_members(org_id, user_id)
    on delete set null (assigned_to),
  add constraint chk_incidents_title_len
    check (char_length(trim(title)) between 4 and 200),
  add constraint chk_incidents_service_len
    check (char_length(trim(service_name)) between 1 and 100),
  add constraint chk_incidents_environment
    check (environment in ('production', 'staging', 'development', 'qa')),
  add constraint chk_incidents_severity
    check (severity in ('critical', 'high', 'medium', 'low')),
  add constraint chk_incidents_status
    check (status in ('open', 'investigating', 'mitigated', 'resolved', 'closed'));

-- ============================================================================
-- 3. Observations, Hypotheses & History (Composite Org-Scoped FKs)
-- ============================================================================
alter table public.incident_observations
  drop constraint if exists fk_observations_org_incident,
  drop constraint if exists chk_observations_type,
  drop constraint if exists chk_observations_content_nonempty;

alter table public.incident_observations
  add constraint fk_observations_org_incident
    foreign key (org_id, incident_id)
    references public.incidents(org_id, id)
    on delete cascade,
  add constraint chk_observations_type
    check (observation_type in ('log_snippet', 'stack_trace', 'metric_anomaly', 'deploy_diff', 'user_note')),
  add constraint chk_observations_content_nonempty
    check (char_length(trim(content)) > 0);

alter table public.investigation_hypotheses
  drop constraint if exists uq_hypotheses_org_id,
  drop constraint if exists fk_hypotheses_org_incident,
  drop constraint if exists fk_hypotheses_org_tested_by,
  drop constraint if exists chk_hypotheses_statement_len,
  drop constraint if exists chk_hypotheses_status,
  drop constraint if exists chk_hypotheses_failure_reason_required;

alter table public.investigation_hypotheses
  add constraint uq_hypotheses_org_id unique (org_id, id),
  add constraint fk_hypotheses_org_incident
    foreign key (org_id, incident_id)
    references public.incidents(org_id, id)
    on delete cascade,
  add constraint fk_hypotheses_org_tested_by
    foreign key (org_id, tested_by)
    references public.organization_members(org_id, user_id)
    on delete set null (tested_by),
  add constraint chk_hypotheses_statement_len
    check (char_length(trim(statement)) >= 4),
  add constraint chk_hypotheses_status
    check (status in ('proposed', 'testing', 'confirmed', 'disproven', 'abandoned')),
  add constraint chk_hypotheses_failure_reason_required
    check (
      status not in ('disproven', 'abandoned')
      or (failure_reason is not null and char_length(trim(failure_reason)) > 0)
    );

alter table public.investigation_history
  drop constraint if exists fk_history_org_incident,
  drop constraint if exists chk_history_event_type;

alter table public.investigation_history
  add constraint fk_history_org_incident
    foreign key (org_id, incident_id)
    references public.incidents(org_id, id)
    on delete cascade,
  add constraint chk_history_event_type
    check (
      event_type in (
        'incident_created',
        'status_changed',
        'observation_added',
        'hypothesis_added',
        'hypothesis_updated',
        'resolution_drafted',
        'resolution_verified',
        'resolution_invalidated',
        'memory_recalled',
        'memory_retained',
        'memory_invalidated'
      )
    );

-- ============================================================================
-- 4. Incident Resolutions (1:1 per Incident + Column-Specific SET NULL)
-- ============================================================================
alter table public.incident_resolutions
  drop constraint if exists uq_resolutions_incident,
  drop constraint if exists uq_resolutions_org_id,
  drop constraint if exists fk_resolutions_org_incident,
  drop constraint if exists fk_resolutions_org_hypothesis,
  drop constraint if exists chk_resolutions_root_cause_nonempty,
  drop constraint if exists chk_resolutions_steps_nonempty,
  drop constraint if exists chk_resolutions_verification_status,
  drop constraint if exists chk_resolutions_verified_attribution,
  drop constraint if exists chk_resolutions_invalidated_attribution;

alter table public.incident_resolutions
  add constraint uq_resolutions_incident unique (incident_id),
  add constraint uq_resolutions_org_id unique (org_id, id),
  add constraint fk_resolutions_org_incident
    foreign key (org_id, incident_id)
    references public.incidents(org_id, id)
    on delete cascade,
  add constraint fk_resolutions_org_hypothesis
    foreign key (org_id, confirmed_hypothesis_id)
    references public.investigation_hypotheses(org_id, id)
    on delete set null (confirmed_hypothesis_id),
  add constraint chk_resolutions_root_cause_nonempty
    check (char_length(trim(root_cause)) > 0),
  add constraint chk_resolutions_steps_nonempty
    check (char_length(trim(resolution_steps)) > 0),
  add constraint chk_resolutions_verification_status
    check (verification_status in ('draft', 'verified', 'rejected', 'invalidated')),
  add constraint chk_resolutions_verified_attribution
    check (
      verification_status <> 'verified'
      or (verified_by is not null and verified_at is not null)
    ),
  add constraint chk_resolutions_invalidated_attribution
    check (
      verification_status <> 'invalidated'
      or (
        invalidated_by is not null
        and invalidated_at is not null
        and invalidation_reason is not null
        and char_length(trim(invalidation_reason)) > 0
      )
    );

-- ============================================================================
-- 5. Memory Events & Evaluations (Column-Specific SET NULL + Bank Lock)
-- ============================================================================
alter table public.memory_events
  drop constraint if exists uq_memory_events_org_id,
  drop constraint if exists uq_memory_events_org_idempotency,
  drop constraint if exists fk_memory_events_org_bank,
  drop constraint if exists fk_memory_events_org_incident,
  drop constraint if exists fk_memory_events_org_resolution,
  drop constraint if exists chk_memory_events_kind,
  drop constraint if exists chk_memory_events_status,
  drop constraint if exists chk_memory_events_attempts,
  drop constraint if exists chk_memory_events_retain_links,
  drop constraint if exists chk_memory_events_completed_at,
  drop constraint if exists chk_memory_events_error_message,
  drop constraint if exists chk_memory_events_invalidation;

alter table public.memory_events
  add constraint uq_memory_events_org_id unique (org_id, id),
  add constraint uq_memory_events_org_idempotency unique (org_id, idempotency_key),
  add constraint fk_memory_events_org_bank
    foreign key (org_id, hindsight_bank_id)
    references public.organizations(id, hindsight_bank_id)
    on delete cascade,
  add constraint fk_memory_events_org_incident
    foreign key (org_id, incident_id)
    references public.incidents(org_id, id)
    on delete set null (incident_id),
  add constraint fk_memory_events_org_resolution
    foreign key (org_id, resolution_id)
    references public.incident_resolutions(org_id, id)
    on delete set null (resolution_id),
  add constraint chk_memory_events_kind
    check (event_kind in ('recall', 'retain', 'reflect')),
  add constraint chk_memory_events_status
    check (status in ('pending', 'processing', 'succeeded', 'failed', 'invalidated')),
  add constraint chk_memory_events_attempts
    check (attempt_count >= 1),
  add constraint chk_memory_events_retain_links
    check (
      event_kind <> 'retain'
      or status in ('failed', 'invalidated')
      or (incident_id is not null and resolution_id is not null)
    ),
  add constraint chk_memory_events_completed_at
    check (status <> 'succeeded' or completed_at is not null),
  add constraint chk_memory_events_error_message
    check (
      status <> 'failed'
      or (error_message is not null and char_length(trim(error_message)) > 0)
    ),
  add constraint chk_memory_events_invalidation
    check (
      status <> 'invalidated'
      or (
        invalidated_at is not null
        and invalidation_reason is not null
        and char_length(trim(invalidation_reason)) > 0
      )
    );

create unique index if not exists uq_memory_events_active_retain
  on public.memory_events (org_id, resolution_id)
  where (event_kind = 'retain' and status in ('pending', 'processing', 'succeeded'));

alter table public.memory_evaluations
  drop constraint if exists fk_memory_evals_org_incident,
  drop constraint if exists fk_memory_evals_org_event,
  drop constraint if exists chk_memory_evals_rating;

alter table public.memory_evaluations
  add constraint fk_memory_evals_org_incident
    foreign key (org_id, incident_id)
    references public.incidents(org_id, id)
    on delete cascade,
  add constraint fk_memory_evals_org_event
    foreign key (org_id, memory_event_id)
    references public.memory_events(org_id, id)
    on delete set null (memory_event_id),
  add constraint chk_memory_evals_rating
    check (rating in ('helpful', 'partially_helpful', 'irrelevant', 'misleading'));

-- ============================================================================
-- 6. Database-Level Security & Integrity Triggers (All search_path = '')
-- ============================================================================

-- 6a. Prevent deletion or demotion of the last owner of an active organization
create or replace function public.prevent_last_owner_loss()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_remaining_owners integer;
  v_org_exists boolean;
begin
  if old.role <> 'owner' then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' and new.role = 'owner' and new.org_id = old.org_id then
    return new;
  end if;

  -- Allow cascade cleanup when parent organization is already deleted
  select exists (
    select 1 from public.organizations o where o.id = old.org_id
  ) into v_org_exists;

  if tg_op = 'DELETE' and not v_org_exists then
    return old;
  end if;

  -- Serialize concurrent membership changes on this organization
  perform 1
     from public.organization_members m
    where m.org_id = old.org_id
      for update;

  select count(*)
    into v_remaining_owners
    from public.organization_members m
   where m.org_id = old.org_id
     and m.role = 'owner'
     and m.id <> old.id;

  if v_remaining_owners < 1 then
    raise exception 'Cannot remove or demote the last owner of organization %', old.org_id;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_org_members_prevent_last_owner_loss on public.organization_members;
create trigger trg_org_members_prevent_last_owner_loss
  before update or delete on public.organization_members
  for each row execute function public.prevent_last_owner_loss();

-- 6b. Protect system-managed organization columns from ordinary user updates
create or replace function public.protect_system_organization_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id is distinct from old.id then
    raise exception 'Organization ID is immutable';
  end if;

  if new.created_by is distinct from old.created_by then
    raise exception 'Organization created_by is immutable';
  end if;

  if current_user in ('authenticated', 'anon') then
    if new.hindsight_bank_id is distinct from old.hindsight_bank_id
       or new.provisioning_status is distinct from old.provisioning_status
       or new.provisioning_error is distinct from old.provisioning_error
       or new.provisioned_at is distinct from old.provisioned_at then
      raise exception 'System-managed organization fields cannot be modified directly';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_organizations_protect_system_fields on public.organizations;
create trigger trg_organizations_protect_system_fields
  before update on public.organizations
  for each row execute function public.protect_system_organization_fields();

-- 6c. Enforce immutable org_id and creator attribution on tenant records
create or replace function public.protect_immutable_tenant_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.org_id is distinct from old.org_id then
    raise exception 'org_id cannot be modified after record creation';
  end if;

  if tg_table_name in ('incidents', 'investigation_hypotheses', 'incident_resolutions') then
    if new.created_by is distinct from old.created_by then
      raise exception 'created_by cannot be modified after record creation';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_incidents_immutable_fields on public.incidents;
create trigger trg_incidents_immutable_fields
  before update on public.incidents
  for each row execute function public.protect_immutable_tenant_fields();

drop trigger if exists trg_hypotheses_immutable_fields on public.investigation_hypotheses;
create trigger trg_hypotheses_immutable_fields
  before update on public.investigation_hypotheses
  for each row execute function public.protect_immutable_tenant_fields();

drop trigger if exists trg_resolutions_immutable_fields on public.incident_resolutions;
create trigger trg_resolutions_immutable_fields
  before update on public.incident_resolutions
  for each row execute function public.protect_immutable_tenant_fields();

drop trigger if exists trg_memory_events_immutable_org on public.memory_events;
create trigger trg_memory_events_immutable_org
  before update on public.memory_events
  for each row execute function public.protect_immutable_tenant_fields();

-- 6d. Enforce that user references belong to the same organization on insert/update
create or replace function public.enforce_org_member_user_refs()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_should_check boolean;
begin
  if tg_table_name = 'incidents' then
    if tg_op = 'INSERT' then
      v_should_check := true;
    else
      v_should_check := new.created_by is distinct from old.created_by;
    end if;

    if v_should_check then
      if not exists (
        select 1 from public.organization_members m
         where m.org_id = new.org_id and m.user_id = new.created_by
      ) then
        raise exception 'User % is not a member of organization %', new.created_by, new.org_id;
      end if;
    end if;

    if new.assigned_to is not null then
      if tg_op = 'INSERT' then
        v_should_check := true;
      else
        v_should_check := new.assigned_to is distinct from old.assigned_to;
      end if;

      if v_should_check then
        if not exists (
          select 1 from public.organization_members m
           where m.org_id = new.org_id and m.user_id = new.assigned_to
        ) then
          raise exception 'Assignee % is not a member of organization %', new.assigned_to, new.org_id;
        end if;
      end if;
    end if;

  elsif tg_table_name = 'incident_observations' then
    if tg_op = 'INSERT' then
      v_should_check := true;
    else
      v_should_check := new.created_by is distinct from old.created_by;
    end if;

    if v_should_check then
      if not exists (
        select 1 from public.organization_members m
         where m.org_id = new.org_id and m.user_id = new.created_by
      ) then
        raise exception 'User % is not a member of organization %', new.created_by, new.org_id;
      end if;
    end if;

  elsif tg_table_name = 'investigation_hypotheses' then
    if tg_op = 'INSERT' then
      v_should_check := true;
    else
      v_should_check := new.created_by is distinct from old.created_by;
    end if;

    if v_should_check then
      if not exists (
        select 1 from public.organization_members m
         where m.org_id = new.org_id and m.user_id = new.created_by
      ) then
        raise exception 'User % is not a member of organization %', new.created_by, new.org_id;
      end if;
    end if;

    if new.tested_by is not null then
      if tg_op = 'INSERT' then
        v_should_check := true;
      else
        v_should_check := new.tested_by is distinct from old.tested_by;
      end if;

      if v_should_check then
        if not exists (
          select 1 from public.organization_members m
           where m.org_id = new.org_id and m.user_id = new.tested_by
        ) then
          raise exception 'Tester % is not a member of organization %', new.tested_by, new.org_id;
        end if;
      end if;
    end if;

  elsif tg_table_name = 'investigation_history' then
    if new.actor_id is not null then
      if tg_op = 'INSERT' then
        v_should_check := true;
      else
        v_should_check := new.actor_id is distinct from old.actor_id;
      end if;

      if v_should_check then
        if not exists (
          select 1 from public.organization_members m
           where m.org_id = new.org_id and m.user_id = new.actor_id
        ) then
          raise exception 'Actor % is not a member of organization %', new.actor_id, new.org_id;
        end if;
      end if;
    end if;

  elsif tg_table_name = 'incident_resolutions' then
    if tg_op = 'INSERT' then
      v_should_check := true;
    else
      v_should_check := new.created_by is distinct from old.created_by;
    end if;

    if v_should_check then
      if not exists (
        select 1 from public.organization_members m
         where m.org_id = new.org_id and m.user_id = new.created_by
      ) then
        raise exception 'User % is not a member of organization %', new.created_by, new.org_id;
      end if;
    end if;

    if new.verified_by is not null then
      if tg_op = 'INSERT' then
        v_should_check := true;
      else
        v_should_check := new.verified_by is distinct from old.verified_by;
      end if;

      if v_should_check then
        if not exists (
          select 1 from public.organization_members m
           where m.org_id = new.org_id and m.user_id = new.verified_by
        ) then
          raise exception 'Verifier % is not a member of organization %', new.verified_by, new.org_id;
        end if;
      end if;
    end if;

    if new.invalidated_by is not null then
      if tg_op = 'INSERT' then
        v_should_check := true;
      else
        v_should_check := new.invalidated_by is distinct from old.invalidated_by;
      end if;

      if v_should_check then
        if not exists (
          select 1 from public.organization_members m
           where m.org_id = new.org_id and m.user_id = new.invalidated_by
        ) then
          raise exception 'Invalidator % is not a member of organization %', new.invalidated_by, new.org_id;
        end if;
      end if;
    end if;

  elsif tg_table_name = 'memory_evaluations' then
    if tg_op = 'INSERT' then
      v_should_check := true;
    else
      v_should_check := new.evaluated_by is distinct from old.evaluated_by;
    end if;

    if v_should_check then
      if not exists (
        select 1 from public.organization_members m
         where m.org_id = new.org_id and m.user_id = new.evaluated_by
      ) then
        raise exception 'Evaluator % is not a member of organization %', new.evaluated_by, new.org_id;
      end if;
    end if;

  else
    raise exception 'enforce_org_member_user_refs() is not configured for table %', tg_table_name;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_incidents_member_refs on public.incidents;
create trigger trg_incidents_member_refs
  before insert or update on public.incidents
  for each row execute function public.enforce_org_member_user_refs();

drop trigger if exists trg_observations_member_refs on public.incident_observations;
create trigger trg_observations_member_refs
  before insert on public.incident_observations
  for each row execute function public.enforce_org_member_user_refs();

drop trigger if exists trg_hypotheses_member_refs on public.investigation_hypotheses;
create trigger trg_hypotheses_member_refs
  before insert or update on public.investigation_hypotheses
  for each row execute function public.enforce_org_member_user_refs();

drop trigger if exists trg_history_member_refs on public.investigation_history;
create trigger trg_history_member_refs
  before insert on public.investigation_history
  for each row execute function public.enforce_org_member_user_refs();

drop trigger if exists trg_resolutions_member_refs on public.incident_resolutions;
create trigger trg_resolutions_member_refs
  before insert or update on public.incident_resolutions
  for each row execute function public.enforce_org_member_user_refs();

drop trigger if exists trg_memory_evals_member_refs on public.memory_evaluations;
create trigger trg_memory_evals_member_refs
  before insert on public.memory_evaluations
  for each row execute function public.enforce_org_member_user_refs();

-- 6e. Validate hypothesis transitions and preserve failure reasons
create or replace function public.validate_hypothesis_transition()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status in ('disproven', 'abandoned') then
    if new.status is distinct from old.status then
      raise exception 'Terminal hypothesis status % cannot be reverted or changed', old.status;
    end if;
    if new.failure_reason is distinct from old.failure_reason then
      raise exception 'Failure reason of a % hypothesis cannot be erased or altered', old.status;
    end if;
  elsif old.status = 'confirmed' and new.status not in ('confirmed', 'disproven') then
    raise exception 'Confirmed hypothesis can only remain confirmed or transition to disproven';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_hypotheses_validate_transition on public.investigation_hypotheses;
create trigger trg_hypotheses_validate_transition
  before update on public.investigation_hypotheses
  for each row execute function public.validate_hypothesis_transition();

-- 6f. Prevent ordinary clients from forging resolution verification/invalidation
create or replace function public.protect_resolution_verification_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      if new.verification_status <> 'draft'
         or new.verified_by is not null
         or new.verified_at is not null
         or new.invalidated_by is not null
         or new.invalidated_at is not null
         or new.invalidation_reason is not null then
        raise exception 'Resolutions must start in draft without verification attribution';
      end if;
    elsif tg_op = 'UPDATE' then
      if new.verification_status is distinct from old.verification_status
         or new.verified_by is distinct from old.verified_by
         or new.verified_at is distinct from old.verified_at
         or new.invalidated_by is distinct from old.invalidated_by
         or new.invalidated_at is distinct from old.invalidated_at
         or new.invalidation_reason is distinct from old.invalidation_reason then
        raise exception 'Verification and invalidation attribution must use authorized workflow functions';
      end if;

      if old.verification_status = 'verified' then
        raise exception 'Verified resolutions cannot be edited directly; invalidate first via authorized workflow';
      end if;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_resolutions_protect_verification on public.incident_resolutions;
create trigger trg_resolutions_protect_verification
  before insert or update on public.incident_resolutions
  for each row execute function public.protect_resolution_verification_fields();

-- 6g. Append-only protection on investigation_history
create or replace function public.protect_append_only_history()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    raise exception 'investigation_history is append-only and cannot be modified or deleted';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_history_append_only on public.investigation_history;
create trigger trg_history_append_only
  before update or delete on public.investigation_history
  for each row execute function public.protect_append_only_history();

-- 6h. Verified-only trust gate for Hindsight retention
create or replace function public.enforce_verified_resolution_for_retain()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_status text;
  v_incident_id uuid;
begin
  if new.event_kind <> 'retain' then
    return new;
  end if;

  -- Allow failed or invalidated historical rows when source was removed/invalidated
  if new.status in ('failed', 'invalidated') and (new.resolution_id is null or new.incident_id is null) then
    return new;
  end if;

  select verification_status, incident_id
    into v_status, v_incident_id
    from public.incident_resolutions
   where id = new.resolution_id
     and org_id = new.org_id;

  if v_status is null then
    raise exception 'Cannot retain lesson: matching resolution not found in organization %', new.org_id;
  end if;

  if v_incident_id <> new.incident_id then
    raise exception 'Cannot retain lesson: resolution does not belong to incident %', new.incident_id;
  end if;

  if (tg_op = 'INSERT' or new.status in ('pending', 'processing', 'succeeded')) and v_status <> 'verified' then
    raise exception 'Trusted Hindsight retention requires verification_status = verified (got %)', v_status;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_memory_events_require_verified_retain on public.memory_events;
create trigger trg_memory_events_require_verified_retain
  before insert or update of event_kind, resolution_id, incident_id, org_id, status
  on public.memory_events
  for each row execute function public.enforce_verified_resolution_for_retain();

-- 6i. Automatically invalidate retained memory events when source resolution is invalidated/rejected/deleted
create or replace function public.invalidate_retained_memory_on_resolution_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.verification_status = 'verified' and new.verification_status <> 'verified' then
    update public.memory_events
       set status = 'invalidated',
           invalidated_at = now(),
           invalidation_reason = coalesce(
             nullif(trim(new.invalidation_reason), ''),
             'Source resolution status changed to ' || new.verification_status
           )
     where org_id = new.org_id
       and resolution_id = new.id
       and event_kind = 'retain'
       and status in ('pending', 'processing', 'succeeded');
  end if;

  return new;
end;
$$;

drop trigger if exists trg_resolutions_invalidate_memory on public.incident_resolutions;
create trigger trg_resolutions_invalidate_memory
  after update of verification_status on public.incident_resolutions
  for each row execute function public.invalidate_retained_memory_on_resolution_change();

create or replace function public.invalidate_retained_memory_on_source_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_table_name = 'incident_resolutions' then
    update public.memory_events
       set status = 'invalidated',
           invalidated_at = now(),
           invalidation_reason = 'Source resolution deleted'
     where org_id = old.org_id
       and resolution_id = old.id
       and event_kind = 'retain'
       and status in ('pending', 'processing', 'succeeded');
  elsif tg_table_name = 'incidents' then
    update public.memory_events
       set status = 'invalidated',
           invalidated_at = now(),
           invalidation_reason = 'Source incident deleted'
     where org_id = old.org_id
       and incident_id = old.id
       and event_kind = 'retain'
       and status in ('pending', 'processing', 'succeeded');
  end if;

  return old;
end;
$$;

drop trigger if exists trg_resolutions_invalidate_memory_on_delete on public.incident_resolutions;
create trigger trg_resolutions_invalidate_memory_on_delete
  before delete on public.incident_resolutions
  for each row execute function public.invalidate_retained_memory_on_source_delete();

drop trigger if exists trg_incidents_invalidate_memory_on_delete on public.incidents;
create trigger trg_incidents_invalidate_memory_on_delete
  before delete on public.incidents
  for each row execute function public.invalidate_retained_memory_on_source_delete();

-- ============================================================================
-- 7. Performance Indexes
-- ============================================================================
create index if not exists idx_org_members_user on public.organization_members (user_id, org_id);
create index if not exists idx_orgs_provisioning on public.organizations (provisioning_status, created_at desc);
create index if not exists idx_incidents_org_status on public.incidents (org_id, status, created_at desc);
create index if not exists idx_incidents_org_service on public.incidents (org_id, service_name, severity);
create index if not exists idx_observations_incident on public.incident_observations (org_id, incident_id, created_at asc);
create index if not exists idx_hypotheses_incident on public.investigation_hypotheses (org_id, incident_id, status);
create index if not exists idx_history_incident on public.investigation_history (org_id, incident_id, created_at asc);
create index if not exists idx_resolutions_org_status on public.incident_resolutions (org_id, verification_status);
create index if not exists idx_memory_events_org_created on public.memory_events (org_id, created_at desc);
create index if not exists idx_memory_events_incident on public.memory_events (org_id, incident_id, event_kind);
create index if not exists idx_memory_evals_org_incident on public.memory_evaluations (org_id, incident_id);
