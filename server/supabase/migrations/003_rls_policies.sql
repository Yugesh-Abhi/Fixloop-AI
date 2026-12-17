-- 003_rls_policies.sql
-- FixLoop AI — Phase 2 Step 1.1: Hardened RLS, Role Matrix & Controlled Workflow RPCs

-- ============================================================================
-- 1. Hardened Membership & Role Helper Functions (Non-Recursive, search_path = '')
-- ============================================================================
create or replace function public.is_org_member(target_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and exists (
      select 1
        from public.organization_members m
       where m.org_id = target_org_id
         and m.user_id = auth.uid()
    );
$$;

create or replace function public.has_org_role(target_org_id uuid, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and exists (
      select 1
        from public.organization_members m
       where m.org_id = target_org_id
         and m.user_id = auth.uid()
         and m.role = any(allowed_roles)
    );
$$;

revoke all on function public.is_org_member(uuid) from public, anon;
grant execute on function public.is_org_member(uuid) to authenticated, service_role;

revoke all on function public.has_org_role(uuid, text[]) from public, anon;
grant execute on function public.has_org_role(uuid, text[]) to authenticated, service_role;

-- ============================================================================
-- 2. Enable RLS & Enforce Least-Privilege Table / Column Grants
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.incidents enable row level security;
alter table public.incident_observations enable row level security;
alter table public.investigation_hypotheses enable row level security;
alter table public.investigation_history enable row level security;
alter table public.incident_resolutions enable row level security;
alter table public.memory_events enable row level security;
alter table public.memory_evaluations enable row level security;

-- Lock down anon completely on all public tables
revoke all on all tables in schema public from anon;

-- Profiles: users may read self/org teammates and update only full_name
revoke insert, update, delete on public.profiles from authenticated;
grant select on public.profiles to authenticated;
grant update (full_name) on public.profiles to authenticated;

-- Organizations: read + update (name, slug) + delete (owner); creation via RPC or service_role
revoke insert, update, delete on public.organizations from authenticated;
grant select, delete on public.organizations to authenticated;
grant update (name, slug) on public.organizations to authenticated;

-- Organization Members: managed within strict role boundaries
revoke insert, update, delete on public.organization_members from authenticated;
grant select, insert, delete on public.organization_members to authenticated;
grant update (role) on public.organization_members to authenticated;

-- Incident Observations: immutable after creation (no UPDATE)
revoke update on public.incident_observations from authenticated;

-- Investigation Hypotheses: cannot be deleted by ordinary users (preserves failed investigations)
revoke delete on public.investigation_hypotheses from authenticated;

-- Investigation History: strictly append-only
revoke update, delete on public.investigation_history from authenticated;

-- Incident Resolutions: cannot be deleted by ordinary users
revoke delete on public.incident_resolutions from authenticated;

-- Memory Events: read-only to ordinary authenticated users; writes strictly backend-controlled
revoke insert, update, delete on public.memory_events from authenticated;
grant select on public.memory_events to authenticated;

-- Memory Evaluations: immutable feedback records once submitted
revoke update, delete on public.memory_evaluations from authenticated;

-- ============================================================================
-- 3. Profiles Policies
-- ============================================================================
drop policy if exists "profiles_select_self_or_teammate" on public.profiles;
create policy "profiles_select_self_or_teammate"
  on public.profiles for select
  to authenticated
  using (
    id = auth.uid()
    or exists (
      select 1
        from public.organization_members m1
        join public.organization_members m2 on m1.org_id = m2.org_id
       where m1.user_id = auth.uid()
         and m2.user_id = profiles.id
    )
  );

drop policy if exists "profiles_insert_self" on public.profiles;

drop policy if exists "profiles_update_self" on public.profiles;
create policy "profiles_update_self"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- ============================================================================
-- 4. Organizations Policies
-- ============================================================================
drop policy if exists "organizations_select_member" on public.organizations;
create policy "organizations_select_member"
  on public.organizations for select
  to authenticated
  using (public.is_org_member(id));

drop policy if exists "organizations_insert_creator" on public.organizations;

drop policy if exists "organizations_update_admin" on public.organizations;
create policy "organizations_update_admin"
  on public.organizations for update
  to authenticated
  using (public.has_org_role(id, array['owner', 'admin']))
  with check (public.has_org_role(id, array['owner', 'admin']));

drop policy if exists "organizations_delete_owner" on public.organizations;
create policy "organizations_delete_owner"
  on public.organizations for delete
  to authenticated
  using (public.has_org_role(id, array['owner']));

-- ============================================================================
-- 5. Organization Members Policies (No Direct Owner Grant/Modification)
-- ============================================================================
drop policy if exists "org_members_select_member" on public.organization_members;
create policy "org_members_select_member"
  on public.organization_members for select
  to authenticated
  using (public.is_org_member(org_id));

drop policy if exists "org_members_insert_admin_or_bootstrap_owner" on public.organization_members;
drop policy if exists "org_members_insert_role_matrix" on public.organization_members;
create policy "org_members_insert_role_matrix"
  on public.organization_members for insert
  to authenticated
  with check (
    role <> 'owner'
    and (
      (public.has_org_role(org_id, array['owner']) and role in ('admin', 'engineer', 'viewer'))
      or (public.has_org_role(org_id, array['admin']) and role in ('engineer', 'viewer'))
    )
  );

drop policy if exists "org_members_update_admin" on public.organization_members;
drop policy if exists "org_members_update_role_matrix" on public.organization_members;
create policy "org_members_update_role_matrix"
  on public.organization_members for update
  to authenticated
  using (
    role <> 'owner'
    and (
      public.has_org_role(org_id, array['owner'])
      or (public.has_org_role(org_id, array['admin']) and role in ('engineer', 'viewer'))
    )
  )
  with check (
    role <> 'owner'
    and (
      (public.has_org_role(org_id, array['owner']) and role in ('admin', 'engineer', 'viewer'))
      or (public.has_org_role(org_id, array['admin']) and role in ('engineer', 'viewer'))
    )
  );

drop policy if exists "org_members_delete_admin" on public.organization_members;
drop policy if exists "org_members_delete_role_matrix" on public.organization_members;
create policy "org_members_delete_role_matrix"
  on public.organization_members for delete
  to authenticated
  using (
    role <> 'owner'
    and (
      public.has_org_role(org_id, array['owner'])
      or (public.has_org_role(org_id, array['admin']) and role in ('engineer', 'viewer'))
    )
  );

-- ============================================================================
-- 6. Incidents Policies
-- ============================================================================
drop policy if exists "incidents_select_member" on public.incidents;
create policy "incidents_select_member"
  on public.incidents for select
  to authenticated
  using (public.is_org_member(org_id));

drop policy if exists "incidents_insert_engineer" on public.incidents;
create policy "incidents_insert_engineer"
  on public.incidents for insert
  to authenticated
  with check (
    public.has_org_role(org_id, array['owner', 'admin', 'engineer'])
    and created_by = auth.uid()
  );

drop policy if exists "incidents_update_engineer" on public.incidents;
create policy "incidents_update_engineer"
  on public.incidents for update
  to authenticated
  using (public.has_org_role(org_id, array['owner', 'admin', 'engineer']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'engineer']));

drop policy if exists "incidents_delete_admin" on public.incidents;
create policy "incidents_delete_admin"
  on public.incidents for delete
  to authenticated
  using (public.has_org_role(org_id, array['owner', 'admin']));

-- ============================================================================
-- 7. Incident Observations Policies
-- ============================================================================
drop policy if exists "observations_select_member" on public.incident_observations;
create policy "observations_select_member"
  on public.incident_observations for select
  to authenticated
  using (public.is_org_member(org_id));

drop policy if exists "observations_insert_engineer" on public.incident_observations;
create policy "observations_insert_engineer"
  on public.incident_observations for insert
  to authenticated
  with check (
    public.has_org_role(org_id, array['owner', 'admin', 'engineer'])
    and created_by = auth.uid()
  );

drop policy if exists "observations_delete_admin" on public.incident_observations;
create policy "observations_delete_admin"
  on public.incident_observations for delete
  to authenticated
  using (public.has_org_role(org_id, array['owner', 'admin']));

-- ============================================================================
-- 8. Investigation Hypotheses Policies
-- ============================================================================
drop policy if exists "hypotheses_select_member" on public.investigation_hypotheses;
create policy "hypotheses_select_member"
  on public.investigation_hypotheses for select
  to authenticated
  using (public.is_org_member(org_id));

drop policy if exists "hypotheses_insert_engineer" on public.investigation_hypotheses;
create policy "hypotheses_insert_engineer"
  on public.investigation_hypotheses for insert
  to authenticated
  with check (
    public.has_org_role(org_id, array['owner', 'admin', 'engineer'])
    and created_by = auth.uid()
  );

drop policy if exists "hypotheses_update_engineer" on public.investigation_hypotheses;
create policy "hypotheses_update_engineer"
  on public.investigation_hypotheses for update
  to authenticated
  using (public.has_org_role(org_id, array['owner', 'admin', 'engineer']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'engineer']));

-- ============================================================================
-- 9. Investigation History Policies (Append-Only Audit Trail)
-- ============================================================================
drop policy if exists "history_select_member" on public.investigation_history;
create policy "history_select_member"
  on public.investigation_history for select
  to authenticated
  using (public.is_org_member(org_id));

drop policy if exists "history_insert_engineer" on public.investigation_history;
create policy "history_insert_engineer"
  on public.investigation_history for insert
  to authenticated
  with check (
    public.has_org_role(org_id, array['owner', 'admin', 'engineer'])
    and actor_id = auth.uid()
  );

-- ============================================================================
-- 10. Incident Resolutions Policies
-- ============================================================================
drop policy if exists "resolutions_select_member" on public.incident_resolutions;
create policy "resolutions_select_member"
  on public.incident_resolutions for select
  to authenticated
  using (public.is_org_member(org_id));

drop policy if exists "resolutions_insert_engineer" on public.incident_resolutions;
create policy "resolutions_insert_engineer"
  on public.incident_resolutions for insert
  to authenticated
  with check (
    public.has_org_role(org_id, array['owner', 'admin', 'engineer'])
    and created_by = auth.uid()
    and verification_status = 'draft'
  );

drop policy if exists "resolutions_update_engineer" on public.incident_resolutions;
create policy "resolutions_update_engineer"
  on public.incident_resolutions for update
  to authenticated
  using (public.has_org_role(org_id, array['owner', 'admin', 'engineer']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'engineer']));

-- ============================================================================
-- 11. Memory Events & Evaluations Policies
-- ============================================================================
drop policy if exists "memory_events_select_member" on public.memory_events;
create policy "memory_events_select_member"
  on public.memory_events for select
  to authenticated
  using (public.is_org_member(org_id));

drop policy if exists "memory_events_insert_engineer" on public.memory_events;
drop policy if exists "memory_events_update_engineer" on public.memory_events;

drop policy if exists "memory_evals_select_member" on public.memory_evaluations;
create policy "memory_evals_select_member"
  on public.memory_evaluations for select
  to authenticated
  using (public.is_org_member(org_id));

drop policy if exists "memory_evals_insert_engineer" on public.memory_evaluations;
create policy "memory_evals_insert_engineer"
  on public.memory_evaluations for insert
  to authenticated
  with check (
    public.has_org_role(org_id, array['owner', 'admin', 'engineer'])
    and evaluated_by = auth.uid()
  );

-- ============================================================================
-- 12. Controlled Workflow RPCs (Bootstrap, Provisioning, Ownership, Verification)
-- ============================================================================

-- 12a. Controlled organization workspace bootstrap (creator becomes initial owner)
create or replace function public.create_organization_workspace(p_name text, p_slug text)
returns public.organizations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_org_id uuid := gen_random_uuid();
  v_bank_id text;
  v_org public.organizations;
begin
  if v_user_id is null then
    raise exception 'Authentication required to create an organization';
  end if;

  if not exists (select 1 from public.profiles p where p.id = v_user_id) then
    raise exception 'User profile must exist before creating an organization';
  end if;

  v_bank_id := 'fixloop-org-' || replace(v_org_id::text, '-', '');

  insert into public.organizations (
    id,
    name,
    slug,
    hindsight_bank_id,
    provisioning_status,
    created_by
  )
  values (
    v_org_id,
    trim(p_name),
    lower(trim(p_slug)),
    v_bank_id,
    'pending',
    v_user_id
  )
  returning * into v_org;

  insert into public.organization_members (org_id, user_id, role)
  values (v_org_id, v_user_id, 'owner');

  return v_org;
end;
$$;

revoke all on function public.create_organization_workspace(text, text) from public, anon;
grant execute on function public.create_organization_workspace(text, text) to authenticated, service_role;

-- 12b. Backend-only provisioning state machine transition
create or replace function public.update_organization_provisioning(
  p_org_id uuid,
  p_status text,
  p_error text default null
)
returns public.organizations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org public.organizations;
begin
  select * into v_org
    from public.organizations o
   where o.id = p_org_id
     for update;

  if not found then
    raise exception 'Organization % not found', p_org_id;
  end if;

  if p_status not in ('pending', 'succeeded', 'failed') then
    raise exception 'Invalid provisioning status %', p_status;
  end if;

  if v_org.provisioning_status = 'succeeded' and p_status <> 'succeeded' then
    raise exception 'Cannot regress a succeeded organization provisioning state';
  end if;

  update public.organizations
     set provisioning_status = p_status,
         provisioning_error = case
           when p_status = 'failed' then nullif(trim(coalesce(p_error, '')), '')
           else null
         end,
         provisioned_at = case
           when p_status = 'succeeded' then coalesce(v_org.provisioned_at, now())
           else null
         end
   where id = p_org_id
   returning * into v_org;

  return v_org;
end;
$$;

revoke all on function public.update_organization_provisioning(uuid, text, text) from public, anon, authenticated;
grant execute on function public.update_organization_provisioning(uuid, text, text) to service_role;

-- 12c. Safe atomic ownership transfer (current owner -> existing member)
create or replace function public.transfer_organization_ownership(
  p_org_id uuid,
  p_new_owner_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller_id uuid := auth.uid();
  v_caller_role text;
  v_target_exists boolean;
begin
  if v_caller_id is null then
    raise exception 'Authentication required to transfer organization ownership';
  end if;

  if p_new_owner_id is null or p_new_owner_id = v_caller_id then
    raise exception 'Target owner must be a different organization member';
  end if;

  -- Lock all membership rows for this org to avoid concurrent ownership races
  perform 1
     from public.organization_members m
    where m.org_id = p_org_id
      for update;

  select m.role
    into v_caller_role
    from public.organization_members m
   where m.org_id = p_org_id
     and m.user_id = v_caller_id;

  if v_caller_role is distinct from 'owner' then
    raise exception 'Only the organization owner can transfer ownership';
  end if;

  select exists (
    select 1
      from public.organization_members m
     where m.org_id = p_org_id
       and m.user_id = p_new_owner_id
  ) into v_target_exists;

  if not v_target_exists then
    raise exception 'Target user % is not a member of organization %', p_new_owner_id, p_org_id;
  end if;

  -- Promote target first so owner count never drops to zero
  update public.organization_members
     set role = 'owner'
   where org_id = p_org_id
     and user_id = p_new_owner_id;

  update public.organization_members
     set role = 'admin'
   where org_id = p_org_id
     and user_id = v_caller_id;
end;
$$;

revoke all on function public.transfer_organization_ownership(uuid, uuid) from public, anon;
grant execute on function public.transfer_organization_ownership(uuid, uuid) to authenticated, service_role;

-- 12d. Controlled resolution verification workflow
create or replace function public.verify_incident_resolution(p_resolution_id uuid)
returns public.incident_resolutions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller_id uuid := auth.uid();
  v_res public.incident_resolutions;
  v_hyp_status text;
begin
  if v_caller_id is null then
    raise exception 'Authentication required to verify an incident resolution';
  end if;

  select *
    into v_res
    from public.incident_resolutions r
   where r.id = p_resolution_id
     for update;

  if not found then
    raise exception 'Resolution % not found', p_resolution_id;
  end if;

  if not public.has_org_role(v_res.org_id, array['owner', 'admin']) then
    raise exception 'Only organization owners or admins can verify incident resolutions';
  end if;

  if v_res.verification_status = 'verified' then
    raise exception 'Resolution % is already verified', p_resolution_id;
  end if;

  if v_res.confirmed_hypothesis_id is null then
    raise exception 'A confirmed hypothesis is required before verifying a resolution';
  end if;

  select h.status
    into v_hyp_status
    from public.investigation_hypotheses h
   where h.id = v_res.confirmed_hypothesis_id
     and h.org_id = v_res.org_id
     and h.incident_id = v_res.incident_id;

  if v_hyp_status is distinct from 'confirmed' then
    raise exception 'Linked hypothesis must have status confirmed before verification';
  end if;

  update public.incident_resolutions
     set verification_status = 'verified',
         verified_by = v_caller_id,
         verified_at = now(),
         invalidated_by = null,
         invalidated_at = null,
         invalidation_reason = null
   where id = p_resolution_id
   returning * into v_res;

  update public.incidents
     set status = case when status in ('resolved', 'closed') then status else 'resolved' end,
         resolved_at = coalesce(resolved_at, now())
   where id = v_res.incident_id
     and org_id = v_res.org_id;

  insert into public.investigation_history (org_id, incident_id, actor_id, event_type, payload)
  values (
    v_res.org_id,
    v_res.incident_id,
    v_caller_id,
    'resolution_verified',
    jsonb_build_object(
      'resolution_id', v_res.id,
      'confirmed_hypothesis_id', v_res.confirmed_hypothesis_id,
      'verified_at', v_res.verified_at
    )
  );

  return v_res;
end;
$$;

revoke all on function public.verify_incident_resolution(uuid) from public, anon;
grant execute on function public.verify_incident_resolution(uuid) to authenticated, service_role;

-- 12e. Controlled resolution invalidation workflow (automatically invalidates retained lessons)
create or replace function public.invalidate_incident_resolution(
  p_resolution_id uuid,
  p_reason text
)
returns public.incident_resolutions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller_id uuid := auth.uid();
  v_res public.incident_resolutions;
  v_clean_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  if v_caller_id is null then
    raise exception 'Authentication required to invalidate a resolution';
  end if;

  if v_clean_reason is null then
    raise exception 'An invalidation reason is required';
  end if;

  select *
    into v_res
    from public.incident_resolutions r
   where r.id = p_resolution_id
     for update;

  if not found then
    raise exception 'Resolution % not found', p_resolution_id;
  end if;

  if not public.has_org_role(v_res.org_id, array['owner', 'admin']) then
    raise exception 'Only organization owners or admins can invalidate verified resolutions';
  end if;

  if v_res.verification_status <> 'verified' then
    raise exception 'Only verified resolutions can be invalidated';
  end if;

  update public.incident_resolutions
     set verification_status = 'invalidated',
         invalidated_by = v_caller_id,
         invalidated_at = now(),
         invalidation_reason = v_clean_reason
   where id = p_resolution_id
   returning * into v_res;

  insert into public.investigation_history (org_id, incident_id, actor_id, event_type, payload)
  values (
    v_res.org_id,
    v_res.incident_id,
    v_caller_id,
    'resolution_invalidated',
    jsonb_build_object(
      'resolution_id', v_res.id,
      'reason', v_clean_reason,
      'invalidated_at', v_res.invalidated_at
    )
  );

  return v_res;
end;
$$;

revoke all on function public.invalidate_incident_resolution(uuid, text) from public, anon;
grant execute on function public.invalidate_incident_resolution(uuid, text) to authenticated, service_role;
