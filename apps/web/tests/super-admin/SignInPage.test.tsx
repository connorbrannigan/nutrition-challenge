import { fireEvent, render, screen } from '@testing-library/react';

import { SuperAdminApp } from '../../src/super-admin/SuperAdminApp.tsx';
import { ada, apiError, type FakeAnswer, fakeApi } from '../support/api.ts';

const SESSION = '/api/v1/super-admin/session';
const notSignedIn = apiError(401, 'not_signed_in', 'Sign in to continue.');

function showSignIn(signInAnswers: FakeAnswer[], extra: Record<string, FakeAnswer[]> = {}) {
  const api = fakeApi({
    [`GET ${SESSION}`]: [notSignedIn],
    [`POST ${SESSION}`]: signInAnswers,
    ...extra,
  });
  render(<SuperAdminApp />);
  return api;
}

async function submit(email = 'ada@example.com', password = 'correct horse battery') {
  fireEvent.change(await screen.findByLabelText('Email'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
}

describe('super-admin sign-in (FR-008, FR-009, FR-019)', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('shows the sign-in form when signed out', async () => {
    showSignIn([]);
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeVisible();
    expect(
      screen.getByRole('heading', { name: 'Nutrition Challenge Management Portal' }),
    ).toBeVisible();
    expect(screen.getByLabelText('Email')).toHaveAttribute('autocomplete', 'username');
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password');
  });

  it('signs in and shows the super-admin by name (US1-2)', async () => {
    const api = showSignIn([{ status: 200, body: ada }]);
    await submit();
    expect(await screen.findByText(/Signed in as Ada Lovelace/)).toBeVisible();
    expect(api.calls).toContainEqual({
      route: `POST ${SESSION}`,
      body: { email: 'ada@example.com', password: 'correct horse battery' },
    });
  });

  it.each([
    [
      'a wrong email or password (US1-3)',
      apiError(401, 'sign_in_failed', "That email and password don't match an account."),
    ],
    [
      'too many attempts (US1-4)',
      apiError(429, 'too_many_attempts', 'Too many failed attempts. Try again in 15 minutes.'),
    ],
    [
      'an outage',
      apiError(503, 'unavailable', 'The service is busy or restarting. Try again shortly.'),
    ],
  ])('shows the message for %s, and stays signed out', async (_case, answer) => {
    showSignIn([answer]);
    await submit();
    expect(await screen.findByRole('alert')).toHaveTextContent(answer.body.error.message);
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  });

  it('shows field messages next to their fields', async () => {
    showSignIn([
      apiError(400, 'validation_failed', 'Check the highlighted details.', {
        email: 'Enter your email and password.',
      }),
    ]);
    await submit();
    await screen.findByRole('alert');
    const email = screen.getByLabelText('Email');
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(email).toHaveAccessibleDescription('Enter your email and password.');
    expect(screen.getByLabelText('Password')).toHaveAttribute('aria-invalid', 'false');
  });

  it('says so when the API cannot be reached', async () => {
    showSignIn(['network-error']);
    await submit();
    expect(await screen.findByRole('alert')).toHaveTextContent(/can't be reached/);
  });

  it('signs out and returns to the form (US1-5)', async () => {
    const api = fakeApi({
      [`GET ${SESSION}`]: [{ status: 200, body: ada }],
      [`DELETE ${SESSION}`]: [{ status: 204 }],
    });
    render(<SuperAdminApp />);
    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeVisible();
    expect(api.calls.map((call) => call.route)).toContain(`DELETE ${SESSION}`);
  });

  it('offers to try again when the session check fails', async () => {
    fakeApi({ [`GET ${SESSION}`]: ['network-error', notSignedIn] });
    render(<SuperAdminApp />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/can't be reached/);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeVisible();
  });
});
