import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { AppRoutes } from '../../../src/routes';
import { me, mockApi } from '../../support/api';
import { renderApp } from '../../support/render';

const P1 = '00000000-0000-4000-8000-0000000000b1';
const P2 = '00000000-0000-4000-8000-0000000000b2';

function render(routes = {}) {
  const api = mockApi({
    'GET /v1/me': { status: 200, body: me({ isOrchestrator: true, gyms: [] }) },
    'GET /v1/platform/orchestrators': {
      status: 200,
      body: [
        { personId: P1, email: 'first@platform.test' },
        { personId: P2, email: 'second@platform.test' },
      ],
    },
    ...routes,
  });
  renderApp(<AppRoutes />, { route: '/platform/orchestrators' });
  return api;
}

it('lists orchestrators and adds one by email', async () => {
  const api = render({
    'POST /v1/platform/orchestrators': {
      status: 201,
      body: { personId: '00000000-0000-4000-8000-0000000000b3', email: 'third@platform.test' },
    },
  });
  expect(await screen.findByText('first@platform.test')).toBeInTheDocument();
  await userEvent.type(
    screen.getByLabelText('Email of an existing account'),
    'third@platform.test',
  );
  await userEvent.click(screen.getByRole('button', { name: 'Add orchestrator' }));
  expect(await screen.findByText('third@platform.test')).toBeInTheDocument();
  expect(api.calls).toContainEqual({
    method: 'POST',
    path: '/v1/platform/orchestrators',
    body: { email: 'third@platform.test' },
  });
});

it('explains when no confirmed account uses the email', async () => {
  render({
    'POST /v1/platform/orchestrators': {
      status: 404,
      body: { code: 'NOT_FOUND', message: 'No confirmed account uses this email.' },
    },
  });
  await userEvent.type(await screen.findByLabelText('Email of an existing account'), 'x@a.test');
  await userEvent.click(screen.getByRole('button', { name: 'Add orchestrator' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'No confirmed account uses this email.',
  );
});

it('removes an orchestrator, and explains when it is the last one', async () => {
  render({
    [`DELETE /v1/platform/orchestrators/${P2}`]: { status: 204 },
    [`DELETE /v1/platform/orchestrators/${P1}`]: {
      status: 409,
      body: { code: 'LAST_ORCHESTRATOR', message: 'The platform needs at least one orchestrator.' },
    },
  });
  const second = (await screen.findByText('second@platform.test')).closest('li') as HTMLElement;
  await userEvent.click(within(second).getByRole('button', { name: 'Remove' }));
  expect(screen.queryByText('second@platform.test')).toBeNull();

  const first = screen.getByText('first@platform.test').closest('li') as HTMLElement;
  await userEvent.click(within(first).getByRole('button', { name: 'Remove' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'The platform needs at least one orchestrator.',
  );
});
