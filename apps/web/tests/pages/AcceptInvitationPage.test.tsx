import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { AppRoutes } from '../../src/routes';
import { me, mockApi, unauthenticated } from '../support/api';
import { renderApp } from '../support/render';

const TOKEN = 'A'.repeat(43);
const ROUTE = `/invitations/${TOKEN}`;
const preview = (accountExists: boolean) => ({
  status: 200,
  body: { gymName: 'Harbour Gym', role: 'participant', email: 'pat@example.com', accountExists },
});

it('shows a sign-up form for a new person and joins the gym (FR-009)', async () => {
  let signedIn = false;
  const joined = me({ lastGymId: '00000000-0000-4000-8000-00000000000a' });
  const api = mockApi({
    'GET /v1/me': () => (signedIn ? { status: 200, body: joined } : unauthenticated),
    [`GET /v1/invitations/${TOKEN}`]: preview(false),
    [`POST /v1/invitations/${TOKEN}/accept`]: () => {
      signedIn = true;
      return { status: 200, body: joined };
    },
  });
  renderApp(<AppRoutes />, { route: ROUTE });

  expect(await screen.findByText(/join Harbour Gym as a participant/i)).toBeInTheDocument();
  await userEvent.type(screen.getByLabelText('First name'), 'Pat');
  await userEvent.type(screen.getByLabelText('Last name'), 'Lee');
  await userEvent.type(screen.getByLabelText('Choose a password'), 'quiet-meadow-lantern');
  await userEvent.click(screen.getByRole('button', { name: 'Accept and join' }));

  expect(await screen.findByRole('heading', { name: 'Demo Gym' })).toBeInTheDocument();
  expect(api.calls).toContainEqual({
    method: 'POST',
    path: `/v1/invitations/${TOKEN}/accept`,
    body: { firstName: 'Pat', lastName: 'Lee', password: 'quiet-meadow-lantern' },
  });
});

it('shows password rule errors from the API', async () => {
  mockApi({
    'GET /v1/me': unauthenticated,
    [`GET /v1/invitations/${TOKEN}`]: preview(false),
    [`POST /v1/invitations/${TOKEN}/accept`]: {
      status: 400,
      body: {
        code: 'VALIDATION_FAILED',
        message: 'Some fields are not valid.',
        fieldErrors: { password: 'This password is too common.' },
      },
    },
  });
  renderApp(<AppRoutes />, { route: ROUTE });
  await userEvent.type(await screen.findByLabelText('First name'), 'Pat');
  await userEvent.type(screen.getByLabelText('Last name'), 'Lee');
  await userEvent.type(screen.getByLabelText('Choose a password'), 'password1234');
  await userEvent.click(screen.getByRole('button', { name: 'Accept and join' }));
  expect(await screen.findByText('This password is too common.')).toBeInTheDocument();
});

it('asks an existing account holder to sign in first (FR-010)', async () => {
  mockApi({ 'GET /v1/me': unauthenticated, [`GET /v1/invitations/${TOKEN}`]: preview(true) });
  renderApp(<AppRoutes />, { route: ROUTE });
  expect(
    await screen.findByText(/already have an account for pat@example.com/i),
  ).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Sign in to accept' })).toBeInTheDocument();
});

it('lets the signed-in invited person accept', async () => {
  const api = mockApi({
    'GET /v1/me': { status: 200, body: me() },
    [`GET /v1/invitations/${TOKEN}`]: preview(true),
    [`POST /v1/invitations/${TOKEN}/accept`]: { status: 200, body: me() },
  });
  renderApp(<AppRoutes />, { route: ROUTE });
  await userEvent.click(await screen.findByRole('button', { name: 'Accept' }));
  expect(await screen.findByRole('heading', { name: 'Demo Gym' })).toBeInTheDocument();
  expect(api.calls).toContainEqual({
    method: 'POST',
    path: `/v1/invitations/${TOKEN}/accept`,
    body: {},
  });
});

it('explains when signed in as a different account', async () => {
  mockApi({
    'GET /v1/me': {
      status: 200,
      body: me({ profile: { firstName: 'Sam', lastName: 'X', email: 'sam@example.com' } }),
    },
    [`GET /v1/invitations/${TOKEN}`]: preview(true),
  });
  renderApp(<AppRoutes />, { route: ROUTE });
  expect(
    await screen.findByText(/signed in as sam@example.com.*for pat@example.com/i),
  ).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull();
});

it('declines', async () => {
  mockApi({
    'GET /v1/me': unauthenticated,
    [`GET /v1/invitations/${TOKEN}`]: preview(false),
    [`POST /v1/invitations/${TOKEN}/decline`]: { status: 204 },
  });
  renderApp(<AppRoutes />, { route: ROUTE });
  await userEvent.click(await screen.findByRole('button', { name: 'Decline' }));
  expect(await screen.findByRole('status')).toHaveTextContent('You declined the invitation.');
});

it('explains an expired or invalid link', async () => {
  mockApi({
    'GET /v1/me': unauthenticated,
    [`GET /v1/invitations/${TOKEN}`]: {
      status: 404,
      body: { code: 'NOT_FOUND', message: 'This invitation is no longer valid.' },
    },
  });
  renderApp(<AppRoutes />, { route: ROUTE });
  expect(await screen.findByText(/invalid or has expired/i)).toBeInTheDocument();
});
