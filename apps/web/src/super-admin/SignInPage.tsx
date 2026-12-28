import type { SuperAdmin } from '@nc/contracts';
import { Card, Heading } from '@radix-ui/themes';
import { type FormEvent, useState } from 'react';

import { api, type Failure } from '../api.ts';
import { Button } from '../components/Button.tsx';
import { Field } from '../components/Field.tsx';
import { Notice } from '../components/Notice.tsx';

/** Super-admin sign-in (FR-008, FR-009). Every refusal shows the API's message as it is. */
export function SignInPage({ onSignedIn }: { onSignedIn: (superAdmin: SuperAdmin) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [failure, setFailure] = useState<Failure>();
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const result = await api.signIn({ email, password });
    setBusy(false);
    if (result.ok) onSignedIn(result.body);
    else setFailure(result.error);
  }

  return (
    <main>
      <Heading as="h1" size="6">
        Nutrition Challenge Management Portal
      </Heading>
      <Card size="3">
        <form onSubmit={submit} noValidate>
          {failure && <Notice tone="error">{failure.message}</Notice>}
          <Field
            label="Email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={setEmail}
            error={failure?.fields?.email}
          />
          <Field
            label="Password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={setPassword}
            error={failure?.fields?.password}
          />
          <Button type="submit" disabled={busy}>
            Sign in
          </Button>
        </form>
      </Card>
    </main>
  );
}
