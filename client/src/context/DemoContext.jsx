
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from 'react';

import { demoApiClient } from '../services/demoApiClient';

const DemoContext = createContext(null);

export function DemoProvider({ children }) {
  const [token, setToken] = useState(null);
  const [workspace, setWorkspace] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const sessionRequestRef = useRef(null);

  const clearDemo = useCallback(() => {
    setToken(null);
    setWorkspace(null);
    setError(null);
    setLoading(false);
    sessionRequestRef.current = null;
  }, []);

  const startDemo = useCallback(async () => {
    // Prevent duplicate session creation from repeated clicks.
    if (sessionRequestRef.current) {
      return sessionRequestRef.current;
    }

    setLoading(true);
    setError(null);

    const request = (async () => {
      try {
        const response = await demoApiClient.createSession();
        const nextToken = response?.data?.token;
        const nextWorkspace = response?.data?.workspace;

        if (!nextToken || !nextWorkspace?.id) {
          throw new Error('The demo server returned an invalid session.');
        }

        setToken(nextToken);
        setWorkspace(nextWorkspace);

        return nextWorkspace;
      } catch (err) {
        setError(err);
        throw err;
      } finally {
        setLoading(false);
        sessionRequestRef.current = null;
      }
    })();

    sessionRequestRef.current = request;
    return request;
  }, []);

  const refreshWorkspace = useCallback(async () => {
    if (!token) {
      throw new Error('No active demo session.');
    }

    setLoading(true);
    setError(null);

    try {
      const response = await demoApiClient.get('/workspace', token);
      const nextWorkspace = response?.data;

      if (!nextWorkspace?.id) {
        throw new Error('Unable to load the demo workspace.');
      }

      setWorkspace(nextWorkspace);
      return nextWorkspace;
    } catch (err) {
      if (err.status === 401 || err.status === 404 || err.status === 410) {
        clearDemo();
      }

      setError(err);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [token, clearDemo]);

  const resetWorkspace = useCallback(async () => {
    if (!token) {
      throw new Error('No active demo session.');
    }

    setLoading(true);
    setError(null);

    try {
      const response = await demoApiClient.post('/reset', {}, token);
      const nextWorkspace = response?.data;

      if (!nextWorkspace?.id) {
        throw new Error('Unable to reset the demo workspace.');
      }

      setWorkspace(nextWorkspace);
      return nextWorkspace;
    } catch (err) {
      if (err.status === 401 || err.status === 404 || err.status === 410) {
        clearDemo();
      }

      setError(err);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [token, clearDemo]);

  const isExpired = Boolean(
    workspace?.expiresAt &&
      new Date(workspace.expiresAt).getTime() <= Date.now()
  );

  const value = useMemo(
    () => ({
      token,
      workspace,
      state: workspace?.state ?? null,
      loading,
      error,
      isActive: Boolean(token && workspace && !isExpired),
      isExpired,
      startDemo,
      refreshWorkspace,
      resetWorkspace,
      clearDemo,
    }),
    [
      token,
      workspace,
      loading,
      error,
      isExpired,
      startDemo,
      refreshWorkspace,
      resetWorkspace,
      clearDemo,
    ]
  );

  return (
    <DemoContext.Provider value={value}>
      {children}
    </DemoContext.Provider>
  );
}

export function useDemo() {
  const context = useContext(DemoContext);

  if (!context) {
    throw new Error('useDemo must be used within a DemoProvider');
  }

  return context;
}
