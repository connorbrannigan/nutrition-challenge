import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { AppRoutes } from '../../../src/routes';
import { me, mockApi, type Routes } from '../../support/api';
import { renderApp } from '../../support/render';

const GYM = '00000000-0000-4000-8000-00000000000a';
const SELF = me().personId;
const PAT = '00000000-0000-4000-8000-0000000000b1';
const INV = '00000000-0000-4000-8000-0000000000c1';
const member = (personId: string, firstName: string, role: 'admin' | 'participant') => ({
  personId,
  firstName,
  lastName: 'Lee',
  email: `${firstName.toLowerCase()}@gym.test`,
  role,
  joinedAt: '2026-01-01T00:00:00Z',
});
const invitation = (status = 'pending') => ({
  id: INV,
  email: 'sam@new.test',
  role: 'participant',
  status,
  expiresAt: '2026-01-08T00:00:00Z',
});

function render(routes: Routes = {}) {
  const api = mockApi({
    'GET /v1/me': { status: 200, body: me() },
    [`GET /v1/gyms/${GYM}/members`]: {
      status: 200,
      body: [member(SELF, 'Ada', 'admin'), member(PAT, 'Pat', 'participant')],
    },
    [`GET /v1/gyms/${GYM}/invitations`]: { status: 200, body: [] },
    [`GET /v1/gyms/${GYM}/join-link`]: { status: 200, body: { active: false } },
    ...routes,
  });
  renderApp(<AppRoutes />, { route: `/g/${GYM}/members` });
  return api;
}

const row = async (text: string) =>
  (await screen.findByText(new RegExp(text))).closest('li') as HTMLElement;

it('lists members; no role or remove buttons on yourself (US3-3)', async () => {
  render();
  const self = await row('Ada Lee');
  expect(within(self).queryByRole('button')).toBeNull();
  const pat = await row('Pat Lee');
  expect(pat).toHaveTextContent('Participant');
  expect(within(pat).getByRole('button', { name: 'Make admin' })).toBeInTheDocument();
  expect(within(pat).getByRole('link', { name: 'Pat Lee' })).toHaveAttribute(
    'href',
    `/g/${GYM}/members/${PAT}`,
  );
});

it('invites by email and role, then shows the invitation (US3-1)', async () => {
  let invited = false;
  const api = render({
    [`POST /v1/gyms/${GYM}/invitations`]: () => {
      invited = true;
      return { status: 201, body: invitation() };
    },
    [`GET /v1/gyms/${GYM}/invitations`]: () => ({
      status: 200,
      body: invited ? [invitation()] : [],
    }),
  });
  await userEvent.type(await screen.findByLabelText('Email'), 'sam@new.test');
  await userEvent.selectOptions(screen.getByLabelText('Role'), 'admin');
  await userEvent.click(screen.getByRole('button', { name: 'Send invitation' }));

  expect(await screen.findByText('An invitation was sent to sam@new.test.')).toBeInTheDocument();
  expect(api.calls.find((c) => c.method === 'POST')?.body).toEqual({
    email: 'sam@new.test',
    role: 'admin',
  });
  expect(await row('sam@new.test · ')).toHaveTextContent('Pending');
});

it('shows invite errors from the API', async () => {
  render({
    [`POST /v1/gyms/${GYM}/invitations`]: {
      status: 409,
      body: { code: 'ALREADY_MEMBER', message: 'This person is already a member of the gym.' },
    },
  });
  await userEvent.type(await screen.findByLabelText('Email'), 'pat@gym.test');
  await userEvent.click(screen.getByRole('button', { name: 'Send invitation' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('already a member');
});

it('resends and revokes invitations', async () => {
  const api = render({
    [`GET /v1/gyms/${GYM}/invitations`]: { status: 200, body: [invitation()] },
    [`POST /v1/gyms/${GYM}/invitations/${INV}/resend`]: { status: 200, body: invitation() },
    [`DELETE /v1/gyms/${GYM}/invitations/${INV}`]: { status: 204 },
  });
  const inv = await row('sam@new.test');
  await userEvent.click(within(inv).getByRole('button', { name: 'Resend' }));
  expect(
    await screen.findByText('The invitation was sent again to sam@new.test.'),
  ).toBeInTheDocument();
  await userEvent.click(within(inv).getByRole('button', { name: 'Revoke' }));
  expect(api.calls.map((c) => `${c.method} ${c.path}`)).toContain(
    `DELETE /v1/gyms/${GYM}/invitations/${INV}`,
  );
});

it('changes a role (US3-4)', async () => {
  const api = render({
    [`PATCH /v1/gyms/${GYM}/members/${PAT}`]: {
      status: 200,
      body: member(PAT, 'Pat', 'admin'),
    },
  });
  await userEvent.click(within(await row('Pat Lee')).getByRole('button', { name: 'Make admin' }));
  expect(await row('Pat Lee')).toHaveTextContent('Admin');
  expect(api.calls.find((c) => c.method === 'PATCH')?.body).toEqual({ role: 'admin' });
});

it('removes a member (US3-5)', async () => {
  render({ [`DELETE /v1/gyms/${GYM}/members/${PAT}`]: { status: 204 } });
  await userEvent.click(within(await row('Pat Lee')).getByRole('button', { name: 'Remove' }));
  expect(await screen.findByText('Pat Lee was removed.')).toBeInTheDocument();
  expect(screen.queryByText(/Pat Lee ·/)).toBeNull();
});

it('shows the last-admin error (US3-6)', async () => {
  render({
    [`GET /v1/gyms/${GYM}/members`]: {
      status: 200,
      body: [member(SELF, 'Ada', 'admin'), member(PAT, 'Pat', 'admin')],
    },
    [`PATCH /v1/gyms/${GYM}/members/${PAT}`]: {
      status: 409,
      body: { code: 'LAST_ADMIN', message: 'The gym must keep at least one admin.' },
    },
  });
  await userEvent.click(
    within(await row('Pat Lee')).getByRole('button', { name: 'Make participant' }),
  );
  expect(await screen.findByRole('alert')).toHaveTextContent('at least one admin');
});
