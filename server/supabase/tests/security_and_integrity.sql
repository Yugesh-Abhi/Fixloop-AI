
-- ============================================================================
-- FixLoop AI
-- Phase 2 Step 1.1
-- Security & Integrity Verification
--
-- Verifies:
--   1. Cross-organization incident isolation
--   2. Engineer cannot promote themselves to owner
--   3. Admin cannot grant owner privileges directly
--   4. Last owner cannot be removed
--   5. Resolution verification authorization
--   6. Unverified resolution cannot be retained
--   7. Cross-organization resolution cannot be retained
--   8. Organization bank ID protection
--   9. Memory event client-write protection
--  10. Investigation history immutability
--  Extra: Cross-org references, memory evaluation integrity,
--         automatic retained-memory invalidation.
--
-- Requirements:
--   Apply migrations 001..004 before running.
--   Run with a Supabase database administrator connection.
--
-- IMPORTANT:
--   All test records are rolled back at the end.
-- ============================================================================

BEGIN;

DO $$
DECLARE
  v_user_a UUID := '11111111-1111-1111-1111-111111111111';
  v_user_b UUID := '22222222-2222-2222-2222-222222222222';
  v_admin_a UUID := '33333333-3333-3333-3333-333333333333';
  v_eng_a UUID := '44444444-4444-4444-4444-444444444444';

  v_org_a public.organizations;
  v_org_b public.organizations;

  v_inc_a UUID;
  v_inc_b UUID;
  v_obs_a UUID;
  v_hyp_a UUID;
  v_res_a UUID;
  v_res_b UUID;
  v_mem_recall_a UUID;

  v_count INTEGER;
  v_rows BIGINT;
  v_denied BOOLEAN;

BEGIN

  RAISE NOTICE 'Starting FixLoop AI security and integrity verification...';

  -- ==========================================================================
  -- 1. Seed test authentication users
  -- ==========================================================================

  INSERT INTO auth.users (
    id,
    email,
    raw_user_meta_data
  )
  VALUES
    (
      v_user_a,
      'owner-a@example.com',
      '{"full_name":"Owner A"}'::jsonb
    ),
    (
      v_user_b,
      'owner-b@example.com',
      '{"full_name":"Owner B"}'::jsonb
    ),
    (
      v_admin_a,
      'admin-a@example.com',
      '{"full_name":"Admin A"}'::jsonb
    ),
    (
      v_eng_a,
      'eng-a@example.com',
      '{"full_name":"Engineer A"}'::jsonb
    );

  RAISE NOTICE 'Test users created.';

  -- ==========================================================================
  -- 2. Create Organization A as Owner A
  -- ==========================================================================

  PERFORM set_config(
    'request.jwt.claim.sub',
    v_user_a::text,
    true
  );

  PERFORM set_config(
    'request.jwt.claim.role',
    'authenticated',
    true
  );

  EXECUTE 'SET LOCAL ROLE authenticated';

  v_org_a := public.create_organization_workspace(
    'Org Alpha',
    'org-alpha-test'
  );

  -- Add Admin A and Engineer A as organization members.
  INSERT INTO public.organization_members (
    org_id,
    user_id,
    role
  )
  VALUES
    (v_org_a.id, v_admin_a, 'admin'),
    (v_org_a.id, v_eng_a, 'engineer');

  RAISE NOTICE 'Organization A created with owner, admin and engineer.';

  -- ==========================================================================
  -- 3. Create incident and investigation records as Engineer A
  -- ==========================================================================

  PERFORM set_config(
    'request.jwt.claim.sub',
    v_eng_a::text,
    true
  );

  INSERT INTO public.incidents (
    org_id,
    incident_key,
    title,
    service_name,
    environment,
    severity,
    summary,
    created_by,
    assigned_to
  )
  VALUES (
    v_org_a.id,
    'INC-1',
    'API Latency Spike',
    'edge-api',
    'production',
    'high',
    'p99 > 3s',
    v_eng_a,
    v_eng_a
  )
  RETURNING id INTO v_inc_a;

  UPDATE public.incidents
  SET
    status = 'investigating',
    assigned_to = v_admin_a
  WHERE id = v_inc_a;

  INSERT INTO public.incident_observations (
    org_id,
    incident_id,
    observation_type,
    source,
    content,
    created_by
  )
  VALUES (
    v_org_a.id,
    v_inc_a,
    'log_snippet',
    'postgres',
    'remaining connection slots are reserved',
    v_eng_a
  )
  RETURNING id INTO v_obs_a;

  INSERT INTO public.investigation_hypotheses (
    org_id,
    incident_id,
    statement,
    status,
    created_by,
    tested_by
  )
  VALUES (
    v_org_a.id,
    v_inc_a,
    'DB connection pool saturated',
    'proposed',
    v_eng_a,
    v_eng_a
  )
  RETURNING id INTO v_hyp_a;

  UPDATE public.investigation_hypotheses
  SET
    status = 'confirmed',
    tested_by = v_admin_a
  WHERE id = v_hyp_a;

  INSERT INTO public.incident_resolutions (
    org_id,
    incident_id,
    root_cause,
    resolution_steps,
    confirmed_hypothesis_id,
    created_by
  )
  VALUES (
    v_org_a.id,
    v_inc_a,
    'Missing composite index',
    'Added concurrent index',
    v_hyp_a,
    v_eng_a
  )
  RETURNING id INTO v_res_a;

  UPDATE public.incident_resolutions
  SET preventive_actions = 'Add migration index check in CI'
  WHERE id = v_res_a;

  INSERT INTO public.investigation_history (
    org_id,
    incident_id,
    actor_id,
    event_type,
    payload
  )
  VALUES (
    v_org_a.id,
    v_inc_a,
    v_eng_a,
    'incident_created',
    '{}'::jsonb
  );

  RAISE NOTICE 'Organization A investigation records created.';

  -- ==========================================================================
  -- 4. Cross-organization reference protection
  -- ==========================================================================

  EXECUTE 'RESET ROLE';

  v_denied := false;

  BEGIN
    INSERT INTO public.incident_observations (
      org_id,
      incident_id,
      observation_type,
      content,
      created_by
    )
    VALUES (
      v_org_a.id,
      v_inc_a,
      'user_note',
      'Cross-org creator test',
      v_user_b
    );

  EXCEPTION
    WHEN foreign_key_violation OR raise_exception THEN
      v_denied := true;
  END;

  IF NOT v_denied THEN
    RAISE EXCEPTION
      'CROSS-ORG REF CHECK FAILED: Non-member created_by allowed on incident_observations';
  END IF;

  v_denied := false;

  BEGIN
    INSERT INTO public.investigation_history (
      org_id,
      incident_id,
      actor_id,
      event_type,
      payload
    )
    VALUES (
      v_org_a.id,
      v_inc_a,
      v_user_b,
      'status_changed',
      '{}'::jsonb
    );

  EXCEPTION
    WHEN foreign_key_violation OR raise_exception THEN
      v_denied := true;
  END;

  IF NOT v_denied THEN
    RAISE EXCEPTION
      'CROSS-ORG REF CHECK FAILED: Non-member actor_id allowed on investigation_history';
  END IF;

  RAISE NOTICE 'Cross-organization reference checks passed.';

  -- ==========================================================================
  -- 5. Create Organization B and its incident as User B
  -- ==========================================================================

  EXECUTE 'SET LOCAL ROLE authenticated';

  PERFORM set_config(
    'request.jwt.claim.sub',
    v_user_b::text,
    true
  );

  v_org_b := public.create_organization_workspace(
    'Org Beta',
    'org-beta-test'
  );

  INSERT INTO public.incidents (
    org_id,
    incident_key,
    title,
    service_name,
    environment,
    severity,
    summary,
    created_by
  )
  VALUES (
    v_org_b.id,
    'INC-1',
    'Worker OOMKilled',
    'billing-worker',
    'production',
    'critical',
    'Exit 137',
    v_user_b
  )
  RETURNING id INTO v_inc_b;

  INSERT INTO public.incident_resolutions (
    org_id,
    incident_id,
    root_cause,
    resolution_steps,
    created_by
  )
  VALUES (
    v_org_b.id,
    v_inc_b,
    'Unbounded prefetch',
    'Capped prefetch to 16',
    v_user_b
  )
  RETURNING id INTO v_res_b;

  RAISE NOTICE 'Organization B and its records created.';

  -- ==========================================================================
  -- TEST 1: User A cannot read User B's organization incidents
  -- ==========================================================================

  PERFORM set_config(
    'request.jwt.claim.sub',
    v_user_a::text,
    true
  );

  SELECT COUNT(*)
  INTO v_count
  FROM public.incidents
  WHERE org_id = v_org_b.id;

  IF v_count <> 0 THEN
    RAISE EXCEPTION
      'TEST 1 FAILED: User A could read Org B incidents';
  END IF;

  RAISE NOTICE 'TEST 1 PASSED: Cross-organization incident isolation.';

  -- ==========================================================================
  -- TEST 2: Engineer cannot promote themselves to owner
  -- ==========================================================================

  PERFORM set_config(
    'request.jwt.claim.sub',
    v_eng_a::text,
    true
  );

  v_denied := false;

  BEGIN
    UPDATE public.organization_members
    SET role = 'owner'
    WHERE org_id = v_org_a.id
      AND user_id = v_eng_a;

    GET DIAGNOSTICS v_rows = ROW_COUNT;

    IF v_rows = 0 THEN
      v_denied := true;
    END IF;

  EXCEPTION
    WHEN insufficient_privilege OR raise_exception THEN
      v_denied := true;
  END;

  IF NOT v_denied THEN
    RAISE EXCEPTION
      'TEST 2 FAILED: Engineer promoted self to owner';
  END IF;

  RAISE NOTICE 'TEST 2 PASSED: Engineer owner escalation denied.';

  -- ==========================================================================
  -- TEST 3: Admin cannot grant owner privileges directly
  -- ==========================================================================

  PERFORM set_config(
    'request.jwt.claim.sub',
    v_admin_a::text,
    true
  );

  v_denied := false;

  BEGIN
    UPDATE public.organization_members
    SET role = 'owner'
    WHERE org_id = v_org_a.id
      AND user_id = v_eng_a;

    GET DIAGNOSTICS v_rows = ROW_COUNT;

    IF v_rows = 0 THEN
      v_denied := true;
    END IF;

  EXCEPTION
    WHEN insufficient_privilege OR raise_exception THEN
      v_denied := true;
  END;

  IF NOT v_denied THEN
    RAISE EXCEPTION
      'TEST 3 FAILED: Admin granted owner role directly';
  END IF;

  RAISE NOTICE 'TEST 3 PASSED: Admin owner escalation denied.';

  -- ==========================================================================
  -- TEST 4: Last owner cannot be removed
  -- ==========================================================================

  EXECUTE 'RESET ROLE';

  v_denied := false;

  BEGIN
    DELETE FROM public.organization_members
    WHERE org_id = v_org_a.id
      AND user_id = v_user_a;

    GET DIAGNOSTICS v_rows = ROW_COUNT;

    IF v_rows = 0 THEN
      RAISE EXCEPTION
        'TEST 4 SETUP FAILED: Owner membership was not found';
    END IF;

  EXCEPTION
    WHEN raise_exception THEN
      v_denied := true;
  END;

  IF NOT v_denied THEN
    RAISE EXCEPTION
      'TEST 4 FAILED: Last owner was removed';
  END IF;

  RAISE NOTICE 'TEST 4 PASSED: Last-owner protection.';

  -- ==========================================================================
  -- TEST 5: Engineer cannot forge resolution verification
  -- ==========================================================================

  EXECUTE 'SET LOCAL ROLE authenticated';

  PERFORM set_config(
    'request.jwt.claim.sub',
    v_eng_a::text,
    true
  );

  -- TEST 5A: Direct verification-field modification

  v_denied := false;

  BEGIN
    UPDATE public.incident_resolutions
    SET
      verification_status = 'verified',
      verified_by = v_user_a,
      verified_at = now()
    WHERE id = v_res_a;

    GET DIAGNOSTICS v_rows = ROW_COUNT;

    IF v_rows = 0 THEN
      v_denied := true;
    END IF;

  EXCEPTION
    WHEN insufficient_privilege OR raise_exception THEN
      v_denied := true;
  END;

  IF NOT v_denied THEN
    RAISE EXCEPTION
      'TEST 5A FAILED: Engineer updated verification fields directly';
  END IF;

  -- TEST 5B: Unauthorized verification RPC

  v_denied := false;

  BEGIN
    PERFORM public.verify_incident_resolution(v_res_a);

  EXCEPTION
    WHEN insufficient_privilege OR raise_exception THEN
      v_denied := true;
  END;

  IF NOT v_denied THEN
    RAISE EXCEPTION
      'TEST 5B FAILED: Engineer invoked verify_incident_resolution';
  END IF;

  RAISE NOTICE 'TEST 5 PASSED: Resolution verification authorization.';

  -- ==========================================================================
  -- TEST 6: Unverified resolution cannot be retained
  -- ==========================================================================

  EXECUTE 'RESET ROLE';

  v_denied := false;

  BEGIN
    INSERT INTO public.memory_events (
      org_id,
      incident_id,
      resolution_id,
      event_kind,
      idempotency_key,
      hindsight_bank_id,
      status
    )
    VALUES (
      v_org_a.id,
      v_inc_a,
      v_res_a,
      'retain',
      'retain-unverified-1',
      v_org_a.hindsight_bank_id,
      'pending'
    );

  EXCEPTION
    WHEN raise_exception OR check_violation THEN
      v_denied := true;
  END;

  IF NOT v_denied THEN
    RAISE EXCEPTION
      'TEST 6 FAILED: Unverified resolution was retained';
  END IF;

  RAISE NOTICE 'TEST 6 PASSED: Unverified retention denied.';

  -- ==========================================================================
  -- TEST 7: Cross-organization resolution cannot be retained under Org A
  -- ==========================================================================

  v_denied := false;

  BEGIN
    INSERT INTO public.memory_events (
      org_id,
      incident_id,
      resolution_id,
      event_kind,
      idempotency_key,
      hindsight_bank_id,
      status
    )
    VALUES (
      v_org_a.id,
      v_inc_a,
      v_res_b,
      'retain',
      'retain-cross-org-1',
      v_org_a.hindsight_bank_id,
      'pending'
    );

  EXCEPTION
    WHEN foreign_key_violation OR raise_exception THEN
      v_denied := true;
  END;

  IF NOT v_denied THEN
    RAISE EXCEPTION
      'TEST 7 FAILED: Cross-org resolution was retained';
  END IF;

  RAISE NOTICE 'TEST 7 PASSED: Cross-organization resolution protection.';

  -- ==========================================================================
  -- TEST 8: Organization bank ID cannot be changed by ordinary user updates
  -- ==========================================================================

  EXECUTE 'SET LOCAL ROLE authenticated';

  PERFORM set_config(
    'request.jwt.claim.sub',
    v_user_a::text,
    true
  );

  v_denied := false;

  BEGIN
    UPDATE public.organizations
    SET hindsight_bank_id = 'fixloop-org-hijacked'
    WHERE id = v_org_a.id;

    GET DIAGNOSTICS v_rows = ROW_COUNT;

    IF v_rows = 0 THEN
      v_denied := true;
    END IF;

  EXCEPTION
    WHEN insufficient_privilege OR raise_exception THEN
      v_denied := true;
  END;

  IF NOT v_denied THEN
    RAISE EXCEPTION
      'TEST 8 FAILED: Owner modified hindsight_bank_id directly';
  END IF;

  RAISE NOTICE 'TEST 8 PASSED: Organization bank ID protection.';

  -- ==========================================================================
  -- TEST 9: Memory events cannot be inserted through ordinary client access
  -- ==========================================================================

  v_denied := false;

  BEGIN
    INSERT INTO public.memory_events (
      org_id,
      incident_id,
      event_kind,
      idempotency_key,
      hindsight_bank_id,
      status
    )
    VALUES (
      v_org_a.id,
      v_inc_a,
      'recall',
      'client-recall-1',
      v_org_a.hindsight_bank_id,
      'pending'
    );

  EXCEPTION
    WHEN insufficient_privilege THEN
      v_denied := true;
  END;

  IF NOT v_denied THEN
    RAISE EXCEPTION
      'TEST 9 FAILED: Ordinary client inserted memory_events row';
  END IF;

  RAISE NOTICE 'TEST 9 PASSED: Memory event client-write protection.';

  -- ==========================================================================
  -- TEST 10: Investigation history cannot be updated or deleted
  -- ==========================================================================

  -- TEST 10A: Update protection

  v_denied := false;

  BEGIN
    UPDATE public.investigation_history
    SET event_type = 'status_changed'
    WHERE incident_id = v_inc_a;

    GET DIAGNOSTICS v_rows = ROW_COUNT;

    IF v_rows = 0 THEN
      v_denied := true;
    END IF;

  EXCEPTION
    WHEN insufficient_privilege OR raise_exception THEN
      v_denied := true;
  END;

  IF NOT v_denied THEN
    RAISE EXCEPTION
      'TEST 10A FAILED: Client edited investigation_history';
  END IF;

  -- TEST 10B: Delete protection

  v_denied := false;

  BEGIN
    DELETE FROM public.investigation_history
    WHERE incident_id = v_inc_a;

    GET DIAGNOSTICS v_rows = ROW_COUNT;

    IF v_rows = 0 THEN
      v_denied := true;
    END IF;

  EXCEPTION
    WHEN insufficient_privilege OR raise_exception THEN
      v_denied := true;
  END;

  IF NOT v_denied THEN
    RAISE EXCEPTION
      'TEST 10B FAILED: Client deleted investigation_history';
  END IF;

  RAISE NOTICE 'TEST 10 PASSED: Investigation history immutability.';

  -- ==========================================================================
  -- EXTRA CHECK 1: Memory event and evaluation integrity
  -- ==========================================================================

  EXECUTE 'RESET ROLE';

  INSERT INTO public.memory_events (
    org_id,
    incident_id,
    event_kind,
    idempotency_key,
    hindsight_bank_id,
    status,
    completed_at
  )
  VALUES (
    v_org_a.id,
    v_inc_a,
    'recall',
    'recall-eval-test-1',
    v_org_a.hindsight_bank_id,
    'succeeded',
    now()
  )
  RETURNING id INTO v_mem_recall_a;

  EXECUTE 'SET LOCAL ROLE authenticated';

  PERFORM set_config(
    'request.jwt.claim.sub',
    v_eng_a::text,
    true
  );

  INSERT INTO public.memory_evaluations (
    org_id,
    incident_id,
    memory_event_id,
    recalled_item_ref,
    rating,
    evaluated_by
  )
  VALUES (
    v_org_a.id,
    v_inc_a,
    v_mem_recall_a,
    'lesson-ref-1',
    'helpful',
    v_eng_a
  );

  EXECUTE 'RESET ROLE';

  v_denied := false;

  BEGIN
    INSERT INTO public.memory_evaluations (
      org_id,
      incident_id,
      memory_event_id,
      recalled_item_ref,
      rating,
      evaluated_by
    )
    VALUES (
      v_org_a.id,
      v_inc_a,
      v_mem_recall_a,
      'lesson-ref-1',
      'helpful',
      v_user_b
    );

  EXCEPTION
    WHEN foreign_key_violation OR raise_exception THEN
      v_denied := true;
  END;

  IF NOT v_denied THEN
    RAISE EXCEPTION
      'EXTRA CHECK FAILED: Non-member evaluated_by allowed on memory_evaluations';
  END IF;

  RAISE NOTICE 'EXTRA CHECK PASSED: Memory evaluation integrity.';

  -- ==========================================================================
  -- EXTRA CHECK 2: Verify resolution through authorized RPC
  -- ==========================================================================

  EXECUTE 'SET LOCAL ROLE authenticated';

  PERFORM set_config(
    'request.jwt.claim.sub',
    v_admin_a::text,
    true
  );

  PERFORM public.verify_incident_resolution(v_res_a);

  RAISE NOTICE 'Resolution verified by authorized organization admin.';

  -- ==========================================================================
  -- EXTRA CHECK 3: Verified resolution can be retained
  -- ==========================================================================

  EXECUTE 'RESET ROLE';

  INSERT INTO public.memory_events (
    org_id,
    incident_id,
    resolution_id,
    event_kind,
    idempotency_key,
    hindsight_bank_id,
    status,
    completed_at
  )
  VALUES (
    v_org_a.id,
    v_inc_a,
    v_res_a,
    'retain',
    'retain-verified-1',
    v_org_a.hindsight_bank_id,
    'succeeded',
    now()
  );

  -- ==========================================================================
  -- EXTRA CHECK 4: Invalidation automatically invalidates retained memory
  -- ==========================================================================

  EXECUTE 'SET LOCAL ROLE authenticated';

  PERFORM set_config(
    'request.jwt.claim.sub',
    v_admin_a::text,
    true
  );

  PERFORM public.invalidate_incident_resolution(
    v_res_a,
    'Regression found after patch'
  );

  EXECUTE 'RESET ROLE';

  SELECT COUNT(*)
  INTO v_count
  FROM public.memory_events
  WHERE resolution_id = v_res_a
    AND status = 'invalidated';

  IF v_count <> 1 THEN
    RAISE EXCEPTION
      'INVALIDATION CHECK FAILED: Retained lesson stayed trusted after resolution invalidation. Expected 1 invalidated event, found %',
      v_count;
  END IF;

  RAISE NOTICE 'EXTRA CHECK PASSED: Retained memory invalidation.';

  -- ==========================================================================
  -- FINAL RESULT
  -- ==========================================================================

  RAISE NOTICE '============================================================';
  RAISE NOTICE 'ALL 10 SECURITY TESTS PASSED.';
  RAISE NOTICE 'ALL EXTRA INTEGRITY CHECKS PASSED.';
  RAISE NOTICE 'No test records will remain after ROLLBACK.';
  RAISE NOTICE '============================================================';

END $$;

ROLLBACK;
