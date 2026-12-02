import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { AppRoutes } from '../../src/routes';
import { me, mockApi, type Routes } from '../support/api';
import { renderApp } from '../support/render';

const GYM_A = '00000000-0000-4000-8000-0000000000a1';
const GYM_B = '00000000-0000-4000-8000-0000000000a2';
const twoGyms = me({
  gyms: [
    { gymId: GYM_A, name: 'Alpha Gym', role: 'admin' },
    { gymId: GYM_B, name: 'Beta Gym', role: 'participant' },
  ],
  lastGymId: GYM_A,
});

function render(routes: Routes = {}, route = `/g/${GYM_A}`) {
  let current = twoGyms;
  const api = mockApi({
    'GET /v1/me': () => ({ status: 200, body: current }),
    'PUT /v1/me/current-gym': async (req) => {
      current = { ...current, lastGymId: (await req.json()).gymId };
      return { status: 204 };
    },
    ...routes,
  });
  renderApp(<AppRoutes />, { route });
  return { api, set: (next: typeof twoGyms) => (current = next) };
}

it('US4-2: switching takes 2 taps, records the gym and shows its data and role', async () => {
  const { api } = render();
  const switcher = await screen.findByLabelText('Current gym');
  expect(switcher).toHaveValue(GYM_A);
  expect(screen.getByRole('option', { name: 'Alpha Gym · Admin' })).toBeInTheDocument();

  await userEvent.selectOptions(switcher, GYM_B); // open + pick (SC-003)

  expect(await screen.findByRole('heading', { name: 'Beta Gym' })).toBeInTheDocument();
  expect(screen.getByText(/You are a participant/)).toBeInTheDocument();
  expect(screen.getByLabelText('Current gym')).toHaveValue(GYM_B);
  expect(api.calls.find((c) => c.method === 'PUT')?.body).toEqual({ gymId: GYM_B });
});

it('US4-3: a single-gym person sees the gym name and no switcher', async () => {
  mockApi({ 'GET /v1/me': { status: 200, body: me() } });
  renderApp(<AppRoutes />, { route: '/g/00000000-0000-4000-8000-00000000000a' });
  expect(await screen.findByRole('banner')).toHaveTextContent('Demo Gym');
  expect(screen.queryByLabelText('Current gym')).toBeNull();
});

it('US4-4: a 404 in the current gym re-reads Me and moves the person on', async () => {
  const { set } = render(
    {
      [`GET /v1/gyms/${GYM_A}/members`]: () => {
        set(me({ gyms: twoGyms.gyms.slice(1), lastGymId: null }));
        return { status: 404, body: { code: 'NOT_FOUND', message: 'Not found.' } };
      },
      [`GET /v1/gyms/${GYM_A}/invitations`]: {
        status: 404,
        body: { code: 'NOT_FOUND', message: 'Not found.' },
      },
      [`GET /v1/gyms/${GYM_A}/join-link`]: {
        status: 404,
        body: { code: 'NOT_FOUND', message: 'Not found.' },
      },
    },
    `/g/${GYM_A}/members`,
  );
  expect(await screen.findByRole('heading', { name: 'Beta Gym' })).toBeInTheDocument();
});
