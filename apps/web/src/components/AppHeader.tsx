import { useNavigate } from 'react-router';

import { useAuth } from '../auth/AuthProvider';
import { Button } from '.';
import styles from './components.module.css';

/** Top bar on every signed-in page: the current gym's name (US4-3) and sign out (US1-3). */
export function AppHeader({ gymName }: { gymName?: string }) {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  return (
    <header className={styles.header}>
      <p className={styles.headerTitle}>{gymName ?? 'Nutrition Challenge'}</p>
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
