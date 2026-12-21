import type { SuperAdmin } from '@nc/contracts';
import { useCallback, useEffect, useState } from 'react';

import { api, type Failure } from '../api.ts';
import { Button } from '../components/Button.tsx';
import { Notice } from '../components/Notice.tsx';
import { SignInPage } from './SignInPage.tsx';

type State =
  | { kind: 'checking' }
  | { kind: 'signed-out' }
  | { kind: 'signed-in'; superAdmin: SuperAdmin }
  | { kind: 'failed'; failure: Failure };

/** The super-admin area: signed in or not (FR-008, FR-011, FR-012). */
export function SuperAdminApp() {
  const [state, setState] = useState<State>({ kind: 'checking' });

  const check = useCallback(async () => {
    setState({ kind: 'checking' });
    const result = await api.currentSuperAdmin();
    if (result.ok) setState({ kind: 'signed-in', superAdmin: result.body });
    else if (result.status === 401) setState({ kind: 'signed-out' });
    else setState({ kind: 'failed', failure: result.error });
  }, []);

  useEffect(() => {
    void check();
  }, [check]);

  async function signOut() {
    await api.signOut();
    setState({ kind: 'signed-out' });
  }

  switch (state.kind) {
    case 'checking':
      return (
        <main>
          <p role="status">Loading…</p>
        </main>
      );
    case 'failed':
      return (
        <main>
          <h1>Super-admin</h1>
          <Notice tone="error">{state.failure.message}</Notice>
          <Button onClick={() => void check()}>Try again</Button>
        </main>
      );
    case 'signed-out':
      return (
        <SignInPage onSignedIn={(superAdmin) => setState({ kind: 'signed-in', superAdmin })} />
      );
    case 'signed-in':
      return (
        <main>
          <header className="bar">
            <p>
              Signed in as {state.superAdmin.firstName} {state.superAdmin.lastName}
            </p>
            <Button variant="secondary" onClick={() => void signOut()}>
              Sign out
            </Button>
          </header>
          <h1>Super-admin</h1>
        </main>
      );
  }
}
