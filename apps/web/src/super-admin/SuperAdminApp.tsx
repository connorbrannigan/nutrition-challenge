import type { SuperAdmin } from '@nc/contracts';
import { Heading, Text } from '@radix-ui/themes';
import { useCallback, useEffect, useState } from 'react';

import { api, type Failure } from '../api.ts';
import { Button } from '../components/Button.tsx';
import { Notice } from '../components/Notice.tsx';
import { AccountPage } from './AccountPage.tsx';
import { GymsPage } from './GymsPage.tsx';
import { SignInPage } from './SignInPage.tsx';

type State =
  | { kind: 'checking' }
  | { kind: 'signed-out' }
  | { kind: 'signed-in'; superAdmin: SuperAdmin; view: 'home' | 'account' }
  | { kind: 'failed'; failure: Failure };

/** The super-admin area: signed in or not (FR-008, FR-011, FR-012). */
export function SuperAdminApp() {
  const [state, setState] = useState<State>({ kind: 'checking' });

  const check = useCallback(async () => {
    setState({ kind: 'checking' });
    const result = await api.currentSuperAdmin();
    if (result.ok) setState({ kind: 'signed-in', superAdmin: result.body, view: 'home' });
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
          <Text as="p" role="status">
            Loading…
          </Text>
        </main>
      );
    case 'failed':
      return (
        <main>
          <Heading as="h1" size="6">
            Nutrition Challenge Management Portal
          </Heading>
          <Notice tone="error">{state.failure.message}</Notice>
          <Button onClick={() => void check()}>Try again</Button>
        </main>
      );
    case 'signed-out':
      return (
        <SignInPage
          onSignedIn={(superAdmin) => setState({ kind: 'signed-in', superAdmin, view: 'home' })}
        />
      );
    case 'signed-in': {
      const show = (view: 'home' | 'account') => setState({ ...state, view });
      return (
        <main>
          <header className="bar">
            <Text as="p" size="2" color="gray">
              Signed in as {state.superAdmin.firstName} {state.superAdmin.lastName}
            </Text>
            {state.view === 'home' && (
              <Button variant="secondary" onClick={() => show('account')}>
                Your account
              </Button>
            )}
            <Button variant="secondary" onClick={() => void signOut()}>
              Sign out
            </Button>
          </header>
          {state.view === 'account' ? (
            <AccountPage
              superAdmin={state.superAdmin}
              onSaved={(superAdmin) => setState({ ...state, superAdmin })}
              onBack={() => show('home')}
            />
          ) : (
            <>
              <Heading as="h1" size="6">
                Nutrition Challenge Management Portal
              </Heading>
              <GymsPage />
            </>
          )}
        </main>
      );
    }
  }
}
