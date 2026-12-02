import { useNavigate, useParams } from 'react-router';

import { useAuth } from '../auth/AuthProvider';
import { Button, Link } from '.';
import styles from './components.module.css';
import { GymSwitcher } from './GymSwitcher';

/**
 * Top bar on every signed-in page: the current gym's name (US4-3), the person's gyms (US3) and
 * profile (US6), a
 * link to the platform pages for orchestrators, and sign out (US1-3).
 */
export function AppHeader({ title }: { title?: string }) {
  const { me, signOut } = useAuth();
  const navigate = useNavigate();
  const { gymId } = useParams();
  return (
    <header className={styles.header}>
      {gymId && (me?.gyms.length ?? 0) > 1 ? (
        <GymSwitcher gymId={gymId} />
      ) : (
        <p className={styles.headerTitle}>{title ?? 'Nutrition Challenge'}</p>
      )}
      <Link to="/my-gyms">My gyms</Link>
      <Link to="/profile">Profile</Link>
      {me?.isOrchestrator && <Link to="/platform/gyms">Platform</Link>}
      <Button
        variant="secondary"
        onClick={async () => {
          await signOut();
          navigate('/sign-in', { replace: true });
        }}
      >
        Sign out
      </Button>
    </header>
  );
}
