import { Navigate, useParams } from 'react-router';

import { useAuth } from '../auth/AuthProvider';
import { Page } from '../components';
import { AppHeader } from '../components/AppHeader';

export function GymHomePage() {
  const { me } = useAuth();
  const { gymId } = useParams();
  const gym = me?.gyms.find((g) => g.gymId === gymId);
  if (!me || !gym) return <Navigate to="/" replace />;

  return (
    <Page title={gym.name} header={<AppHeader gymName={gym.name} />}>
      <p>
        Welcome, {me.profile.firstName}. You are{' '}
        {gym.role === 'admin' ? 'an admin' : 'a participant'} in this gym.
      </p>
    </Page>
  );
}
