import { useState } from 'react';
import { useParams } from 'react-router';

import { api } from '../api/client';
import { formErrorsFrom } from '../api/errors';
import { Button, FormError, Link, Notice, Page } from '../components';

/**
 * Confirms a join-link sign-up (FR-037). A button rather than on page load, so email link
 * scanners that open pages do not use up the single-use link.
 */
export function ConfirmEmailPage() {
  const token = useParams().token as string;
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
    setConfirmed(true);
  }

  return (
    <Page title="Confirm your email">
      {confirmed ? (
        <>
          <Notice>
            Your email is confirmed. A gym admin will review your request; you can sign in now.
          </Notice>
          <Link to="/sign-in">Sign in</Link>
        </>
      ) : (
        <Button onClick={() => void confirm()}>Confirm my email</Button>
      )}
      <FormError>{error}</FormError>
    </Page>
  );
}
