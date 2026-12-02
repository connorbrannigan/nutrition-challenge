import { type FormEvent, useState } from 'react';
import { useParams } from 'react-router';

import { api } from '../api/client';
import { type FormErrors, formErrorsFrom, noErrors } from '../api/errors';
import { Button, FormError, Link, Notice, Page, PasswordField, Stack } from '../components';

/** Setting a new password from the emailed link (FR-023, FR-024, FR-026). */
export function ResetPasswordPage() {
  const token = useParams().token as string;
  const [password, setPassword] = useState('');
  const [done, setDone] = useState(false);
  const [errors, setErrors] = useState<FormErrors>(noErrors);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const { response, error } = await api.POST('/v1/auth/password-resets', {
      body: { token, newPassword: password },
    });
    if (!response.ok) return setErrors(formErrorsFrom(error));
    setDone(true);
  }

  if (done) {
    return (
      <Page title="Password changed">
        <Notice>Your password was changed and you were signed out everywhere.</Notice>
        <Link to="/sign-in">Sign in</Link>
      </Page>
    );
  }

  const linkProblem = errors.fields.token;
  return (
    <Page title="Choose a new password">
      {linkProblem ? (
        <Stack>
          <FormError>{linkProblem}</FormError>
          <Link to="/forgot-password">Request a new link</Link>
        </Stack>
      ) : (
        <form onSubmit={submit} noValidate>
          <Stack>
            <PasswordField
              label="New password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={errors.fields.newPassword}
            />
            <FormError>{errors.form}</FormError>
            <Button type="submit">Set new password</Button>
          </Stack>
        </form>
      )}
    </Page>
  );
}
