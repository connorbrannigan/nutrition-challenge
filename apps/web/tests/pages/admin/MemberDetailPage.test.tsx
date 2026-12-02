import { screen } from '@testing-library/react';

import { AppRoutes } from '../../../src/routes';
import { me, mockApi } from '../../support/api';
import { renderApp } from '../../support/render';

const GYM = '00000000-0000-4000-8000-00000000000a';
const PAT = '00000000-0000-4000-8000-0000000000b1';

it('shows a member’s profile read-only (US6-5)', async () => {
  mockApi({
    'GET /v1/me': { status: 200, body: me() },
    [`GET /v1/gyms/${GYM}/members/${PAT}`]: {
      status: 200,
      body: {
        personId: PAT,
        firstName: 'Pat',
        lastName: 'Lee',
        email: 'pat@gym.test',
        role: 'participant',
        joinedAt: '2026-01-01T00:00:00Z',
      },
    },
  });
  renderApp(<AppRoutes />, { route: `/g/${GYM}/members/${PAT}` });

  expect(await screen.findByRole('heading', { name: 'Pat Lee' })).toBeInTheDocument();
  expect(screen.getByText('pat@gym.test')).toBeInTheDocument();
  expect(screen.getByText('Participant')).toBeInTheDocument();
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(screen.queryByRole('button', { name: /save|edit/i })).toBeNull();
});

it('says when the person is not a member', async () => {
  mockApi({
    'GET /v1/me': { status: 200, body: me() },
    [`GET /v1/gyms/${GYM}/members/${PAT}`]: {
      status: 404,
      body: { code: 'NOT_FOUND', message: 'Not found.' },
    },
  });
  renderApp(<AppRoutes />, { route: `/g/${GYM}/members/${PAT}` });
  expect(await screen.findByText('This person is not a member of this gym.')).toBeInTheDocument();
});
