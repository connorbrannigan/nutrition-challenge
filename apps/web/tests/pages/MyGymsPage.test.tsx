import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { Me } from '../../src/api/client';
import { AppRoutes } from '../../src/routes';
import { me, mockApi, type Routes } from '../support/api';
import { renderApp } from '../support/render';

const GYM_A = '00000000-0000-4000-8000-0000000000a1';
const GYM_B = '00000000-0000-4000-8000-0000000000a2';
const INV = '00000000-0000-4000-8000-0000000000c1';

function render(person: Me, routes: Routes = {}) {
  let current = person;
  const api = mockApi({
    'GET /v1/me': () => ({ status: 200, body: current }),
    ...routes,
  });
  renderApp(<AppRoutes />, { route: '/my-gyms' });
  return { api, set: (next: Me) => (current = next) };
}

it('a person with no gym lands here and is told so (US1-5)', async () => {
  mockApi({ 'GET /v1/me': { status: 200, body: me({ gyms: [] }) } });
  renderApp(<AppRoutes />, { route: '/' });
  expect(await screen.findByText(/not a member of any active gym/i)).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'My gyms' })).toBeInTheDocument();
});

it('accepts a pending invitation (FR-010)', async () => {
  const invited = me({
    gyms: [],
    invitations: [
      { id: INV, gymName: 'Beta Gym', role: 'participant', expiresAt: '2026-01-08T00:00:00Z' },
    ],
  });
  const joined = me({ gyms: [{ gymId: GYM_B, name: 'Beta Gym', role: 'participant' }] });
  const { set } = render(invited, {
    [`POST /v1/me/invitations/${INV}/accept`]: () => {
      set(joined);
      return { status: 204 };
    },
  });
  const card = (await screen.findByRole('heading', { name: 'Invitation to Beta Gym' })).closest(
    'article',
  ) as HTMLElement;
  await userEvent.click(within(card).getByRole('button', { name: 'Accept' }));
  expect(await screen.findByRole('link', { name: 'Beta Gym' })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Invitation to Beta Gym' })).toBeNull();
});

it('declines a pending invitation', async () => {
  const { api } = render(
    me({
      gyms: [],
      invitations: [
        { id: INV, gymName: 'Beta Gym', role: 'admin', expiresAt: '2026-01-08T00:00:00Z' },
      ],
    }),
    { [`POST /v1/me/invitations/${INV}/decline`]: { status: 204 } },
  );
  expect(await screen.findByText('You are invited as an admin.')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Decline' }));
  expect(api.calls.map((c) => c.path)).toContain(`/v1/me/invitations/${INV}/decline`);
});

it('shows waiting and rejected join requests (US3-9, FR-039)', async () => {
  render(
    me({
      gyms: [],
      joinRequests: [
        { id: 'r1', gymName: 'Wait Gym', status: 'pending', createdAt: '2026-01-01T00:00:00Z' },
        { id: 'r2', gymName: 'No Gym', status: 'rejected', createdAt: '2026-01-01T00:00:00Z' },
      ],
    }),
  );
  expect(await screen.findByText(/join Wait Gym is waiting/)).toBeInTheDocument();
  expect(screen.getByText(/join No Gym was not approved/)).toBeInTheDocument();
});

it('a participant leaves a gym; an admin is told they cannot (US3-12, US3-13)', async () => {
  const both = me({
    gyms: [
      { gymId: GYM_A, name: 'Alpha Gym', role: 'admin' },
      { gymId: GYM_B, name: 'Beta Gym', role: 'participant' },
    ],
  });
  const { set } = render(both, {
    [`DELETE /v1/me/memberships/${GYM_B}`]: () => {
      set(me({ gyms: both.gyms.slice(0, 1) }));
      return { status: 204 };
    },
  });
  const alpha = (await screen.findByRole('link', { name: 'Alpha Gym' })).closest(
    'li',
  ) as HTMLElement;
  expect(within(alpha).queryByRole('button')).toBeNull();
  expect(alpha).toHaveTextContent('ask another admin');

  const beta = screen.getByRole('link', { name: 'Beta Gym' }).closest('li') as HTMLElement;
  await userEvent.click(within(beta).getByRole('button', { name: 'Leave' }));
  await screen.findByText(/ask another admin/);
  expect(screen.queryByRole('link', { name: 'Beta Gym' })).toBeNull();
});

it('shows an error when leaving fails', async () => {
  render(me({ gyms: [{ gymId: GYM_B, name: 'Beta Gym', role: 'participant' }] }), {
    [`DELETE /v1/me/memberships/${GYM_B}`]: {
      status: 409,
      body: { code: 'ADMIN_CANNOT_LEAVE', message: 'Admins cannot leave a gym.' },
    },
  });
  await userEvent.click(await screen.findByRole('button', { name: 'Leave' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Admins cannot leave');
});
