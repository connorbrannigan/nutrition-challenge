import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { AppRoutes } from '../../src/routes';
import { me, mockApi, unauthenticated } from '../support/api';
import { renderApp } from '../support/render';

const GYM_ID = '00000000-0000-4000-8000-00000000000a';

async function fillAndSubmit(email = 'pat@example.com', password = 'plum-orbit-candle-9') {
  await userEvent.type(await screen.findByLabelText('Email'), email);
  await userEvent.type(screen.getByLabelText('Password'), password);
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
}

it('signs in with email and password and goes to the gym home (US1-1)', async () => {
  let signedIn = false;
  const api = mockApi({
    'GET /v1/me': () => (signedIn ? { status: 200, body: me() } : unauthenticated),
    'POST /v1/auth/sign-in': () => {
      signedIn = true;
      return { status: 200, body: me() };
    },
  });
  renderApp(<AppRoutes />, { route: '/sign-in' });

  await fillAndSubmit();

  expect(await screen.findByRole('heading', { name: 'Demo Gym' })).toBeInTheDocument();
  expect(api.calls).toContainEqual({
    method: 'POST',
    path: '/v1/auth/sign-in',
    body: { email: 'pat@example.com', password: 'plum-orbit-candle-9' },
  });
});

it('shows the generic error for wrong credentials (US1-2)', async () => {
  mockApi({
    'GET /v1/me': unauthenticated,
    'POST /v1/auth/sign-in': {
      status: 401,
      body: { code: 'UNAUTHENTICATED', message: 'Email or password is not correct.' },
    },
  });
  renderApp(<AppRoutes />, { route: '/sign-in' });

  await fillAndSubmit();

  expect(await screen.findByRole('alert')).toHaveTextContent('Email or password is not correct.');
});

it('shows how long to wait when locked out (US1-4)', async () => {
  mockApi({
    'GET /v1/me': unauthenticated,
    'POST /v1/auth/sign-in': () => ({
      status: 429,
      body: { code: 'RATE_LIMITED', message: 'Too many attempts. Please try again later.' },
    }),
  });
  global.fetch = wrapRetryAfter(global.fetch, '840');
  renderApp(<AppRoutes />, { route: '/sign-in' });

  await fillAndSubmit();

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Too many attempts. Please try again in 14 minutes.',
  );
});

it('sends signed-out people to sign in, then back to where they were going', async () => {
  let signedIn = false;
  mockApi({
    'GET /v1/me': () => (signedIn ? { status: 200, body: me() } : unauthenticated),
    'POST /v1/auth/sign-in': () => {
      signedIn = true;
      return { status: 200, body: me() };
    },
  });
  renderApp(<AppRoutes />, { route: `/g/${GYM_ID}` });

  expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  await fillAndSubmit();
  expect(await screen.findByRole('heading', { name: 'Demo Gym' })).toBeInTheDocument();
});

/** Adds a Retry-After header to every response from the mocked fetch. */
function wrapRetryAfter(inner: typeof fetch, seconds: string): typeof fetch {
  return (async (...args: Parameters<typeof fetch>) => {
    const res = await inner(...args);
    const headers = new Headers(res.headers);
    headers.set('retry-after', seconds);
    return new Response(res.body, { status: res.status, headers });
  }) as typeof fetch;
}
