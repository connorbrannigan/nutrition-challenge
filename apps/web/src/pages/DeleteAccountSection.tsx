import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router';

import { api } from '../api/client';
import { type FormErrors, formErrorsFrom, noErrors } from '../api/errors';
import { useAuth } from '../auth/AuthProvider';
import { Button, Card, FormError, Muted, PasswordField, Stack } from '../components';

/** Deleting your own account, confirmed with your password (FR-033, FR-034). */
export function DeleteAccountSection() {
  const { refresh } = useAuth();
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<FormErrors>(noErrors);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const { response, error } = await api.POST('/v1/me/deletion', { body: { password } });
    if (!response.ok) return setErrors(formErrorsFrom(error));
    await refresh(); // now signed out
    navigate('/sign-in', { replace: true });
  }

  return (
    <Card title="Delete account">
      <Muted>This removes your profile and your place in every gym. It cannot be undone.</Muted>
      {confirming ? (
        <form onSubmit={submit} noValidate>
          <Stack>
            <PasswordField
              label="Password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={errors.fields.password}
            />
            <FormError>{errors.form}</FormError>
            <Button type="submit">Delete my account</Button>
            <Button variant="secondary" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
          </Stack>
        </form>
      ) : (
        <Button variant="secondary" onClick={() => setConfirming(true)}>
          Delete account…
        </Button>
      )}
    </Card>
  );
}
