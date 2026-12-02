import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';

import { api, type Me } from '../api/client';

interface Auth {
  /** The signed-in person, or null when signed out. */
  me: Me | null;
  loading: boolean;
  /** Re-reads GET /v1/me (after sign-in, switching gym, joining a gym…). */
  refresh(): Promise<void>;
  signOut(): Promise<void>;
  /** Records the gym the person works in as their last-used gym (FR-019, FR-020). */
  chooseGym(gymId: string): Promise<void>;
}

/** A gym-scoped request answered 404: the person may have been removed (US4-4). */
const isGymNotFound = (request: Request, response: Response) =>
  response.status === 404 && new URL(request.url).pathname.startsWith('/api/v1/gyms/');

const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const { data } = await api.GET('/v1/me');
    setMe(data ?? null); // 401 → signed out
    setLoading(false);
  }, []);

  const signOut = useCallback(async () => {
    await api.POST('/v1/auth/sign-out');
    setMe(null);
  }, []);

  const chooseGym = useCallback(
    async (gymId: string) => {
      await api.PUT('/v1/me/current-gym', { body: { gymId } });
      await refresh();
    },
    [refresh],
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Re-read Me so the routes move the person out of a gym they no longer belong to.
  useEffect(() => {
    const middleware = {
      onResponse({ request, response }: { request: Request; response: Response }) {
        if (isGymNotFound(request, response)) void refresh();
      },
    };
    api.use(middleware);
    return () => api.eject(middleware);
  }, [refresh]);

  return (
    <AuthContext.Provider value={{ me, loading, refresh, signOut, chooseGym }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth must be used inside <AuthProvider>');
  return auth;
}
