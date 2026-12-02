import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { AppRoutes } from '../../../src/routes';
import { me, mockApi } from '../../support/api';
import { renderApp } from '../../support/render';

const GYM = '00000000-0000-4000-8000-00000000000a';
const request = (id: string, firstName: string) => ({
  id,
  personId: `00000000-0000-4000-8000-0000000000${id}`,
  firstName,
  lastName: 'Ray',
  email: `${firstName.toLowerCase()}@x.test`,
  createdAt: '2026-01-01T00:00:00Z',
});

function render() {
  const api = mockApi({
    'GET /v1/me': { status: 200, body: me() },
    [`GET /v1/gyms/${GYM}/join-requests`]: {
      status: 200,
      body: [request('d1', 'Quinn'), request('d2', 'Remy')],
    },
    [`POST /v1/gyms/${GYM}/join-requests/d1/approve`]: { status: 204 },
    [`POST /v1/gyms/${GYM}/join-requests/d2/reject`]: {
      status: 404,
      body: { code: 'NOT_FOUND', message: 'Not found.' },
    },
  });
  renderApp(<AppRoutes />, { route: `/g/${GYM}/join-requests` });
  return api;
}

const row = async (name: string) =>
  (await screen.findByText(new RegExp(name))).closest('li') as HTMLElement;

it('approves a request (US3-10)', async () => {
  render();
  await userEvent.click(within(await row('Quinn Ray')).getByRole('button', { name: 'Approve' }));
  expect(await screen.findByText('Quinn Ray joined the gym.')).toBeInTheDocument();
  expect(screen.queryByText(/quinn@x.test/)).toBeNull();
});

it('rejects a request and shows errors', async () => {
  const api = render();
  await userEvent.click(within(await row('Remy Ray')).getByRole('button', { name: 'Reject' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Not found.');
  expect(api.calls.map((c) => c.path)).toContain(`/v1/gyms/${GYM}/join-requests/d2/reject`);
});

it('says when nothing is waiting', async () => {
  mockApi({
    'GET /v1/me': { status: 200, body: me() },
    [`GET /v1/gyms/${GYM}/join-requests`]: { status: 200, body: [] },
  });
  renderApp(<AppRoutes />, { route: `/g/${GYM}/join-requests` });
  expect(await screen.findByText('No requests are waiting.')).toBeInTheDocument();
});
