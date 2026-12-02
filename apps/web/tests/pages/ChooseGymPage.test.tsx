import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { AppRoutes } from '../../src/routes';
import { me, mockApi } from '../support/api';
import { renderApp } from '../support/render';

const GYM_A = '00000000-0000-4000-8000-0000000000a1';
const GYM_B = '00000000-0000-4000-8000-0000000000a2';

it('US4-1: several gyms and no last-used one, so the person chooses', async () => {
  let lastGymId: string | null = null;
  const api = mockApi({
    'GET /v1/me': () => ({
      status: 200,
      body: me({
        gyms: [
          { gymId: GYM_A, name: 'Alpha Gym', role: 'admin' },
          { gymId: GYM_B, name: 'Beta Gym', role: 'participant' },
        ],
        lastGymId,
      }),
    }),
    'PUT /v1/me/current-gym': async (req) => {
      lastGymId = (await req.json()).gymId;
      return { status: 204 };
    },
  });
  renderApp(<AppRoutes />, { route: '/' });

  expect(await screen.findByRole('heading', { name: 'Choose a gym' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Beta Gym · Participant' }));

  expect(await screen.findByRole('heading', { name: 'Beta Gym' })).toBeInTheDocument();
  expect(api.calls.find((c) => c.method === 'PUT')?.body).toEqual({ gymId: GYM_B });
});
