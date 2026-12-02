import { type FormEvent, useState } from 'react';

import { api } from '../api/client';
import { type FormErrors, formErrorsFrom, noErrors } from '../api/errors';
import { Button, FormError, Link, Notice, Page, Stack, TextField } from '../components';

/** FR-022: the same message whether or not the email has an account. */
export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string>();
  const [errors, setErrors] = useState<FormErrors>(noErrors);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const { response, error } = await api.POST('/v1/auth/password-reset-requests', {
      body: { email },
    });
    if (!response.ok) return setErrors(formErrorsFrom(error));
    setErrors(noErrors);
    setSentTo(email);
  }

  return (
    <Page title="Reset your password">
      {sentTo ? (
        <Notice>
          If there is an account for {sentTo}, we have sent it a link to reset the password. The
          link works once and expires in 1 hour.
        </Notice>
      ) : (
        <form onSubmit={submit} noValidate>
          <Stack>
            <TextField
              label="Email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={errors.fields.email}
            />
            <FormError>{errors.form}</FormError>
            <Button type="submit">Send reset link</Button>
          </Stack>
        </form>
      )}
      <Link to="/sign-in">Back to sign in</Link>
    </Page>
  );
}
