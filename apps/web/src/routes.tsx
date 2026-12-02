import type { ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router';

import { useAuth } from './auth/AuthProvider';
import { AcceptInvitationPage } from './pages/AcceptInvitationPage';
import { JoinRequestsPage } from './pages/admin/JoinRequestsPage';
import { MemberDetailPage } from './pages/admin/MemberDetailPage';
import { MembersPage } from './pages/admin/MembersPage';
import { ChooseGymPage } from './pages/ChooseGymPage';
import { ConfirmEmailPage } from './pages/ConfirmEmailPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { GymHomePage } from './pages/GymHomePage';
import { JoinPage } from './pages/JoinPage';
import { MyGymsPage } from './pages/MyGymsPage';
import { GymsPage } from './pages/platform/GymsPage';
import { OrchestratorsPage } from './pages/platform/OrchestratorsPage';
import { ProfilePage } from './pages/ProfilePage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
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

/**
 * FR-020: the last-used gym if still available, otherwise the only one, otherwise ask. With no
 * gym: the platform for orchestrators, otherwise My gyms (invitations, request statuses, US1-5).
 */
function Home() {
  const { me } = useAuth();
  const gyms = me?.gyms ?? [];
  const gymId = me?.lastGymId ?? (gyms.length === 1 ? gyms[0]?.gymId : undefined);
  if (gymId) return <Navigate to={`/g/${gymId}`} replace />;
  if (gyms.length > 1) return <Navigate to="/choose-gym" replace />;
  if (me?.isOrchestrator) return <Navigate to="/platform/gyms" replace />;
  return <Navigate to="/my-gyms" replace />;
}

/** Gym pages only for the person's current gyms; after a removal, go home (US4-4). */
function RequireGym({ children }: { children: ReactNode }) {
  const { me } = useAuth();
  const { gymId } = useParams();
  return me?.gyms.some((g) => g.gymId === gymId) ? children : <Navigate to="/" replace />;
}

const signedIn = (page: ReactNode) => <RequireAuth>{page}</RequireAuth>;
const inGym = (page: ReactNode) => signedIn(<RequireGym>{page}</RequireGym>);
const orchestrator = (page: ReactNode) =>
  signedIn(<RequireOrchestrator>{page}</RequireOrchestrator>);

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/sign-in" element={<SignInPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password/:token" element={<ResetPasswordPage />} />
      <Route path="/invitations/:token" element={<AcceptInvitationPage />} />
      <Route path="/join/:token" element={<JoinPage />} />
      <Route path="/confirm-email/:token" element={<ConfirmEmailPage />} />
      <Route path="/my-gyms" element={signedIn(<MyGymsPage />)} />
      <Route path="/profile" element={signedIn(<ProfilePage />)} />
      <Route path="/choose-gym" element={signedIn(<ChooseGymPage />)} />
      <Route path="/g/:gymId" element={inGym(<GymHomePage />)} />
      <Route path="/g/:gymId/members" element={inGym(<MembersPage />)} />
      <Route path="/g/:gymId/members/:personId" element={inGym(<MemberDetailPage />)} />
      <Route path="/g/:gymId/join-requests" element={inGym(<JoinRequestsPage />)} />
      <Route path="/platform/gyms" element={orchestrator(<GymsPage />)} />
      <Route path="/platform/orchestrators" element={orchestrator(<OrchestratorsPage />)} />
      <Route path="*" element={signedIn(<Home />)} />
    </Routes>
  );
}
