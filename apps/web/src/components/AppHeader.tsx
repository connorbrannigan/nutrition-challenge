import { useNavigate } from 'react-router';

import { useAuth } from '../auth/AuthProvider';
import { Button, Link } from '.';
import styles from './components.module.css';

/**
 * Top bar on every signed-in page: the current gym's name (US4-3), the person's gyms (US3), a
 * link to the platform pages for orchestrators, and sign out (US1-3).
 */
export function AppHeader({ title }: { title?: string }) {
  const { me, signOut } = useAuth();
  const navigate = useNavigate();
  return (
    <header className={styles.header}>
      <p className={styles.headerTitle}>{title ?? 'Nutrition Challenge'}</p>
      <Link to="/my-gyms">My gyms</Link>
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
