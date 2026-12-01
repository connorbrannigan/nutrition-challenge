import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';

import { api, type Me } from '../api/client';

interface Auth {
  /** The signed-in person, or null when signed out. */
  me: Me | null;
  loading: boolean;
  /** Re-reads GET /v1/me (after sign-in, switching gym, joining a gym…). */
  refresh(): Promise<void>;
  signOut(): Promise<void>;
}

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

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <AuthContext.Provider value={{ me, loading, refresh, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth must be used inside <AuthProvider>');
  return auth;
}
