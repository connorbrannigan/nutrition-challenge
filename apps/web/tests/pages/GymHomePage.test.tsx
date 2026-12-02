import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { AppRoutes } from '../../src/routes';
import { me, mockApi, unauthenticated } from '../support/api';
import { renderApp } from '../support/render';

const GYM_A = '00000000-0000-4000-8000-00000000000a';
const GYM_B = '00000000-0000-4000-8000-00000000000b';

const twoGyms = me({
  gyms: [
    { gymId: GYM_A, name: 'Alpha Gym', role: 'admin' },
    { gymId: GYM_B, name: 'Beta Gym', role: 'participant' },
  ],
});

it('opens the last-used gym and always shows its name', async () => {
  mockApi({ 'GET /v1/me': { status: 200, body: { ...twoGyms, lastGymId: GYM_B } } });
  renderApp(<AppRoutes />, { route: '/' });

  expect(await screen.findByRole('heading', { name: 'Beta Gym' })).toBeInTheDocument();
  expect(screen.getByRole('banner')).toHaveTextContent('Beta Gym');
});

it('opens the only gym when there is no last-used gym', async () => {
  mockApi({ 'GET /v1/me': { status: 200, body: me() } });
  renderApp(<AppRoutes />, { route: '/' });
  expect(await screen.findByRole('heading', { name: 'Demo Gym' })).toBeInTheDocument();
});

it('shows the role in the current gym', async () => {
  mockApi({ 'GET /v1/me': { status: 200, body: twoGyms } });
  renderApp(<AppRoutes />, { route: `/g/${GYM_B}` });
  expect(await screen.findByText(/You are a participant/)).toBeInTheDocument();
});

it('signs out, ending the session, and returns to sign-in (US1-3)', async () => {
  let signedIn = true;
  const api = mockApi({
    'GET /v1/me': () => (signedIn ? { status: 200, body: twoGyms } : unauthenticated),
    'POST /v1/auth/sign-out': () => {
      signedIn = false;
      return { status: 204 };
    },
  });
  renderApp(<AppRoutes />, { route: `/g/${GYM_A}` });

  await userEvent.click(await screen.findByRole('button', { name: 'Sign out' }));

  expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  expect(api.calls.map((c) => `${c.method} ${c.path}`)).toContain('POST /v1/auth/sign-out');
});

it('shows admins links to members and join requests', async () => {
  mockApi({ 'GET /v1/me': { status: 200, body: twoGyms } });
  renderApp(<AppRoutes />, { route: `/g/${GYM_A}` });
  expect(await screen.findByRole('link', { name: 'Members' })).toHaveAttribute(
    'href',
    `/g/${GYM_A}/members`,
  );
  expect(screen.getByRole('link', { name: 'Join requests' })).toBeInTheDocument();
});

it('points to My gyms when invitations or requests are waiting', async () => {
  mockApi({
    'GET /v1/me': {
      status: 200,
      body: {
        ...twoGyms,
        joinRequests: [
          { id: 'r1', gymName: 'X', status: 'rejected', createdAt: '2026-01-01T00:00:00Z' },
        ],
      },
    },
  });
  renderApp(<AppRoutes />, { route: `/g/${GYM_A}` });
  expect(await screen.findByRole('status')).toHaveTextContent('My gyms');
});

it('goes home instead of showing a gym the person does not belong to', async () => {
  mockApi({ 'GET /v1/me': { status: 200, body: twoGyms } });
  renderApp(<AppRoutes />, { route: '/g/00000000-0000-4000-8000-0000000000ff' });
  expect(await screen.findByRole('heading', { name: 'Choose a gym' })).toBeInTheDocument();
});
