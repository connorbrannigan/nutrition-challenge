import type { ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router';

import { useAuth } from './auth/AuthProvider';
import { GymHomePage } from './pages/GymHomePage';
import { NoGymPage } from './pages/NoGymPage';
import { SignInPage } from './pages/SignInPage';

/** Sends signed-out people to sign in, remembering where they were going. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { me, loading } = useAuth();
  const location = useLocation();
  if (loading) return null;
  if (!me) return <Navigate to="/sign-in" replace state={{ from: location.pathname }} />;
  return children;
}

/** FR-020: the last-used gym if still available, otherwise the first one. */
function Home() {
  const { me } = useAuth();
  const gymId = me?.lastGymId ?? me?.gyms[0]?.gymId;
  if (!gymId) return <NoGymPage />;
  return <Navigate to={`/g/${gymId}`} replace />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/sign-in" element={<SignInPage />} />
      <Route
        path="/g/:gymId"
        element={
          <RequireAuth>
            <GymHomePage />
          </RequireAuth>
        }
      />
      <Route
        path="*"
        element={
          <RequireAuth>
            <Home />
          </RequireAuth>
        }
      />
    </Routes>
  );
}
