import type { ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router';

import { useAuth } from './auth/AuthProvider';
import { AcceptInvitationPage } from './pages/AcceptInvitationPage';
import { GymHomePage } from './pages/GymHomePage';
import { NoGymPage } from './pages/NoGymPage';
import { GymsPage } from './pages/platform/GymsPage';
import { OrchestratorsPage } from './pages/platform/OrchestratorsPage';
import { SignInPage } from './pages/SignInPage';

/** Sends signed-out people to sign in, remembering where they were going. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { me, loading } = useAuth();
  const location = useLocation();
  if (loading) return null;
  if (!me) return <Navigate to="/sign-in" replace state={{ from: location.pathname }} />;
  return children;
}

/** Platform pages are for orchestrators only (US2-5); others go home. */
function RequireOrchestrator({ children }: { children: ReactNode }) {
  const { me } = useAuth();
  return me?.isOrchestrator ? children : <Navigate to="/" replace />;
}

/** FR-020: the last-used gym if still available, otherwise the first one. */
function Home() {
  const { me } = useAuth();
  const gymId = me?.lastGymId ?? me?.gyms[0]?.gymId;
  if (gymId) return <Navigate to={`/g/${gymId}`} replace />;
  if (me?.isOrchestrator) return <Navigate to="/platform/gyms" replace />;
  return <NoGymPage />;
}

const signedIn = (page: ReactNode) => <RequireAuth>{page}</RequireAuth>;
const orchestrator = (page: ReactNode) =>
  signedIn(<RequireOrchestrator>{page}</RequireOrchestrator>);

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/sign-in" element={<SignInPage />} />
      <Route path="/invitations/:token" element={<AcceptInvitationPage />} />
      <Route path="/g/:gymId" element={signedIn(<GymHomePage />)} />
      <Route path="/platform/gyms" element={orchestrator(<GymsPage />)} />
      <Route path="/platform/orchestrators" element={orchestrator(<OrchestratorsPage />)} />
      <Route path="*" element={signedIn(<Home />)} />
    </Routes>
  );
}
