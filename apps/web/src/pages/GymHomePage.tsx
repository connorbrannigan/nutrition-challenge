import { Navigate, useParams } from 'react-router';

import { useAuth } from '../auth/AuthProvider';
import { Link, Notice, Page, Row } from '../components';
import { AppHeader } from '../components/AppHeader';

export function GymHomePage() {
  const { me } = useAuth();
  const { gymId } = useParams();
  const gym = me?.gyms.find((g) => g.gymId === gymId);
  if (!me || !gym) return <Navigate to="/" replace />;
  const waiting = me.invitations.length + me.joinRequests.length;

  return (
    <Page title={gym.name} header={<AppHeader title={gym.name} />}>
      <p>
        Welcome, {me.profile.firstName}. You are{' '}
        {gym.role === 'admin' ? 'an admin' : 'a participant'} in this gym.
      </p>
      {gym.role === 'admin' && (
        <Row>
          <Link to={`/g/${gym.gymId}/members`}>Members</Link>
          <Link to={`/g/${gym.gymId}/join-requests`}>Join requests</Link>
        </Row>
      )}
      {waiting > 0 && (
        <Notice>
          You have invitations or join requests to check in <Link to="/my-gyms">My gyms</Link>.
        </Notice>
      )}
    </Page>
  );
}
