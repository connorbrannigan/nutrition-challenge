import { useState } from 'react';
import { useParams } from 'react-router';

import { api } from '../api/client';
import { formErrorsFrom } from '../api/errors';
import { useAuth } from '../auth/AuthProvider';
import { Button, FormError, Link, Notice, Page } from '../components';

/**
 * Confirms an email address: a join-link sign-up (FR-037) or a change of email (FR-030). A button rather than on page load, so email link
 * scanners that open pages do not use up the single-use link.
 */
export function ConfirmEmailPage() {
  const token = useParams().token as string;
  const { refresh } = useAuth();
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string>();

  async function confirm() {
    const { response, error } = await api.POST('/v1/auth/email-confirmations', {
      body: { token },
    });
    if (!response.ok) {
      return setError(
        error?.fieldErrors?.token ?? formErrorsFrom(error).form ?? 'Something went wrong.',
      );
    }
    await refresh(); // a signed-in person's email may have changed
    setConfirmed(true);
  }

  return (
    <Page title="Confirm your email">
      {confirmed ? (
        <>
          <Notice>
            Your email address is confirmed. If you asked to join a gym, an admin will review your
            request.
          </Notice>
          <Link to="/">Continue</Link>
        </>
      ) : (
        <Button onClick={() => void confirm()}>Confirm my email</Button>
      )}
      <FormError>{error}</FormError>
    </Page>
  );
}
