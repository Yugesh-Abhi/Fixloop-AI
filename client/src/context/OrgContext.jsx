import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import { clearActiveOrganization, setActiveOrganization } from '../services/apiClient';
import { createOrg, fetchMe } from '../services/orgService';
import {
  readPersistedOrgId,
  removePersistedOrgId,
  resolveActiveOrganizationId,
  writePersistedOrgId,
} from './orgWorkspaceUtils';

const OrgContext = createContext(null);

export function OrgProvider({ children }) {
  const { user, loading: authLoading } = useAuth();
  const currentUserId = user?.id || null;

  const [workspaceUser, setWorkspaceUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [organizations, setOrganizations] = useState([]);
  const [activeOrganizationId, setActiveOrganizationId] = useState(null);
  const [hydratedUserId, setHydratedUserId] = useState(null);
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState(null);

  const requestCounterRef = useRef(0);
  const activeUserIdRef = useRef(currentUserId);
  activeUserIdRef.current = currentUserId;
  const userRef = useRef(user);
  userRef.current = user;

  const loadWorkspace = useCallback(
    async ({ preferredOrgId = null } = {}) => {
      const targetUserId = activeUserIdRef.current;

      if (!targetUserId) {
        clearActiveOrganization();
        setWorkspaceUser(null);
        setProfile(null);
        setOrganizations([]);
        setActiveOrganizationId(null);
        setHydratedUserId(null);
        setError(null);
        setFetching(false);
        return null;
      }

      const requestId = ++requestCounterRef.current;
      setFetching(true);
      setError(null);

      try {
        const me = await fetchMe();

        // Discard stale responses if user changed or a newer hydration started
        if (requestId !== requestCounterRef.current || activeUserIdRef.current !== targetUserId) {
          return null;
        }

        const nextOrgs = Array.isArray(me?.organizations) ? me.organizations : [];
        const persistedId = readPersistedOrgId(targetUserId);
        const nextActiveId = resolveActiveOrganizationId(nextOrgs, {
          persistedOrgId: persistedId,
          preferredOrgId,
        });

        if (nextActiveId) {
          writePersistedOrgId(targetUserId, nextActiveId);
          setActiveOrganization(nextActiveId, targetUserId);
        } else {
          removePersistedOrgId(targetUserId);
          clearActiveOrganization();
        }

        setWorkspaceUser(me?.user || userRef.current);
        setProfile(me?.profile || null);
        setOrganizations(nextOrgs);
        setActiveOrganizationId(nextActiveId);
        setHydratedUserId(targetUserId);
        return me;
      } catch (err) {
        if (requestId !== requestCounterRef.current || activeUserIdRef.current !== targetUserId) {
          return null;
        }

        clearActiveOrganization();
        setError(err);
        setHydratedUserId(targetUserId);
        return null;
      } finally {
        if (requestId === requestCounterRef.current && activeUserIdRef.current === targetUserId) {
          setFetching(false);
        }
      }
    },
    []
  );

  // React cleanly to auth readiness, sign-in, sign-out, and user transitions
  useEffect(() => {
    if (authLoading) {
      return;
    }

    // Clear previous user's organization state immediately before hydrating new user
    requestCounterRef.current += 1;
    clearActiveOrganization();
    setWorkspaceUser(null);
    setProfile(null);
    setOrganizations([]);
    setActiveOrganizationId(null);
    setError(null);

    if (!currentUserId) {
      setHydratedUserId(null);
      setFetching(false);
      return;
    }

    setHydratedUserId(null);
    loadWorkspace();
  }, [authLoading, currentUserId, loadWorkspace]);

  const refreshWorkspace = useCallback(
    (options = {}) => {
      return loadWorkspace(options);
    },
    [loadWorkspace]
  );

  const switchOrganization = useCallback(
    (orgId) => {
      if (!currentUserId) return null;

      const targetOrg = organizations.find((org) => org.id === orgId);
      if (!targetOrg) {
        throw new Error('Selected organization is not part of your verified memberships.');
      }

      writePersistedOrgId(currentUserId, targetOrg.id);
      setActiveOrganization(targetOrg.id, currentUserId);
      setActiveOrganizationId(targetOrg.id);
      return targetOrg;
    },
    [currentUserId, organizations]
  );

  const createOrganization = useCallback(
    async ({ name, slug }) => {
      if (!currentUserId) {
        throw new Error('Authentication session is required to create a workspace.');
      }

      const created = await createOrg({ name, slug });

      // Ensure active header & storage immediately target the newly created org
      if (activeUserIdRef.current === currentUserId && created?.id) {
        writePersistedOrgId(currentUserId, created.id);
        setActiveOrganization(created.id, currentUserId);
      }

      await loadWorkspace({ preferredOrgId: created?.id || null });
      return created;
    },
    [currentUserId, loadWorkspace]
  );

  const activeOrganization = useMemo(
    () => organizations.find((org) => org.id === activeOrganizationId) || null,
    [organizations, activeOrganizationId]
  );

  // Loading stays true during auth initialization and until current user's workspace is hydrated
  const loading = Boolean(
    authLoading || (currentUserId && (fetching || hydratedUserId !== currentUserId))
  );

  const value = useMemo(
    () => ({
      user: workspaceUser || user || null,
      profile,
      organizations,
      activeOrganization,
      activeOrganizationId: activeOrganization?.id || null,
      activeOrganizationRole: activeOrganization?.role || null,
      loading,
      error,
      refreshWorkspace,
      createOrganization,
      switchOrganization,
    }),
    [
      workspaceUser,
      user,
      profile,
      organizations,
      activeOrganization,
      loading,
      error,
      refreshWorkspace,
      createOrganization,
      switchOrganization,
    ]
  );

  return <OrgContext.Provider value={value}>{children}</OrgContext.Provider>;
}

export function useOrg() {
  const context = useContext(OrgContext);
  if (!context) {
    throw new Error('useOrg must be used within an OrgProvider');
  }
  return context;
}
