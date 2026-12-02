import { type FormEvent, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';

import { api } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { Button, FormError, Link, Page, PasswordField, Stack, TextField } from '../components';

export function SignInPage() {
  const { me, refresh } = useAuth();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string>();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  if (me) return <Navigate to={from} replace />;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError(undefined);
    setFieldErrors({});
    const {
      data,
      error: apiError,
      response,
    } = await api.POST('/v1/auth/sign-in', {
      body: { email, password },
    });
    setSubmitting(false);
    if (data) {
      await refresh();
      navigate(from, { replace: true });
      return;
    }
    if (response.status === 429) {
      const minutes = Math.ceil(Number(response.headers.get('retry-after') ?? 900) / 60);
      setError(
        `Too many attempts. Please try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`,
      );
      return;
    }
    setFieldErrors(apiError?.fieldErrors ?? {});
    setError(apiError?.fieldErrors ? undefined : (apiError?.message ?? 'Something went wrong.'));
  }

  return (
    <Page title="Sign in">
      <form onSubmit={onSubmit} noValidate>
        <Stack>
          <TextField
            label="Email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={fieldErrors.email}
          />
          <PasswordField
            label="Password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={fieldErrors.password}
          />
          <FormError>{error}</FormError>
          <Button type="submit" disabled={submitting}>
            Sign in
          </Button>
        </Stack>
      </form>
      <Link to="/forgot-password">Forgot your password?</Link>
    </Page>
  );
}
