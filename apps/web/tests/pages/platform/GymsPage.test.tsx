import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { AppRoutes } from '../../../src/routes';
import { me, mockApi } from '../../support/api';
import { renderApp } from '../../support/render';

const orchestrator = me({ isOrchestrator: true, gyms: [] });
const G1 = '00000000-0000-4000-8000-0000000000a1';
const G2 = '00000000-0000-4000-8000-0000000000a2';
const gym = (overrides = {}) => ({
  id: G1,
  name: 'Alpha Gym',
  status: 'active',
  adminCount: 1,
  adminEmails: ['boss@alpha.test'],
  ...overrides,
});

function render(routes = {}) {
  const api = mockApi({
    'GET /v1/me': { status: 200, body: orchestrator },
    'GET /v1/platform/gyms': {
      status: 200,
      body: [gym(), gym({ id: G2, name: 'Beta Gym', adminCount: 0, adminEmails: [] })],
    },
    ...routes,
  });
  renderApp(<AppRoutes />, { route: '/platform/gyms' });
  return api;
}

const card = async (name: string) =>
  (await screen.findByRole('heading', { name })).closest('article') as HTMLElement;

it('lands an orchestrator with no gyms on the gyms page', async () => {
  render();
  expect(await screen.findByRole('heading', { name: 'Gyms' })).toBeInTheDocument();
});

it('lists gyms with status, admin count and admin emails (US2-4)', async () => {
  render();
  const alpha = await card('Alpha Gym');
  expect(alpha).toHaveTextContent('Active');
  expect(alpha).toHaveTextContent('1 admin');
  expect(alpha).toHaveTextContent('boss@alpha.test');
  expect(await card('Beta Gym')).toHaveTextContent('No admin yet');
});

it('creates a gym and confirms the invitation was sent (US2-1)', async () => {
  const api = render({
    'POST /v1/platform/gyms': {
      status: 201,
      body: gym({
        id: '00000000-0000-4000-8000-0000000000a3',
        name: 'Gamma Gym',
        adminCount: 0,
        adminEmails: [],
      }),
    },
  });
  await userEvent.type(await screen.findByLabelText('Gym name'), 'Gamma Gym');
  await userEvent.type(screen.getByLabelText('First admin email'), 'owner@gamma.test');
  await userEvent.click(screen.getByRole('button', { name: 'Create gym' }));

  expect(await screen.findByRole('status')).toHaveTextContent(
    'Gamma Gym created. An invitation was sent to owner@gamma.test.',
  );
  expect(await card('Gamma Gym')).toBeInTheDocument();
  expect(api.calls).toContainEqual({
    method: 'POST',
    path: '/v1/platform/gyms',
    body: { name: 'Gamma Gym', adminEmail: 'owner@gamma.test' },
  });
});

it('shows field errors and conflicts from the API', async () => {
  render({
    'POST /v1/platform/gyms': {
      status: 409,
      body: { code: 'GYM_NAME_TAKEN', message: 'A gym with this name already exists.' },
    },
  });
  await userEvent.type(await screen.findByLabelText('Gym name'), 'Alpha Gym');
  await userEvent.type(screen.getByLabelText('First admin email'), 'x@alpha.test');
  await userEvent.click(screen.getByRole('button', { name: 'Create gym' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'A gym with this name already exists.',
  );
});

it('shows a field error under the field', async () => {
  render({
    'POST /v1/platform/gyms': {
      status: 400,
      body: {
        code: 'VALIDATION_FAILED',
        message: 'Some fields are not valid.',
        fieldErrors: { adminEmail: 'Enter a valid email address.' },
      },
    },
  });
  await userEvent.type(await screen.findByLabelText('Gym name'), 'Delta');
  await userEvent.type(screen.getByLabelText('First admin email'), 'nope');
  await userEvent.click(screen.getByRole('button', { name: 'Create gym' }));
  expect(await screen.findByText('Enter a valid email address.')).toBeInTheDocument();
});

it('renames a gym (US2-2)', async () => {
  const api = render({
    [`PATCH /v1/platform/gyms/${G1}`]: { status: 200, body: gym({ name: 'Alpha Prime' }) },
  });
  const alpha = await card('Alpha Gym');
  await userEvent.click(within(alpha).getByRole('button', { name: 'Rename' }));
  const input = within(alpha).getByLabelText('New name');
  await userEvent.clear(input);
  await userEvent.type(input, 'Alpha Prime');
  await userEvent.click(within(alpha).getByRole('button', { name: 'Save name' }));

  expect(await screen.findByRole('heading', { name: 'Alpha Prime' })).toBeInTheDocument();
  expect(api.calls).toContainEqual({
    method: 'PATCH',
    path: `/v1/platform/gyms/${G1}`,
    body: { name: 'Alpha Prime' },
  });
});

it('deactivates and reactivates a gym (US2-3)', async () => {
  let status = 'active';
  render({
    [`PATCH /v1/platform/gyms/${G1}`]: async (req: Request) => {
      status = ((await req.json()) as { status: string }).status;
      return { status: 200, body: gym({ status }) };
    },
  });
  const alpha = await card('Alpha Gym');
  await userEvent.click(within(alpha).getByRole('button', { name: 'Deactivate' }));
  expect(await within(alpha).findByText('Inactive')).toBeInTheDocument();
  await userEvent.click(within(alpha).getByRole('button', { name: 'Reactivate' }));
  expect(await within(alpha).findByText('Active')).toBeInTheDocument();
});

it('invites an admin to a gym that has none (US2-6)', async () => {
  const api = render({ [`POST /v1/platform/gyms/${G2}/admin-invitations`]: { status: 201 } });
  const beta = await card('Beta Gym');
  expect(within(await card('Alpha Gym')).queryByLabelText('Admin email')).toBeNull();

  await userEvent.type(within(beta).getByLabelText('Admin email'), 'new@beta.test');
  await userEvent.click(within(beta).getByRole('button', { name: 'Invite admin' }));

  expect(await screen.findByRole('status')).toHaveTextContent(
    'An invitation was sent to new@beta.test.',
  );
  expect(api.calls).toContainEqual({
    method: 'POST',
    path: `/v1/platform/gyms/${G2}/admin-invitations`,
    body: { email: 'new@beta.test' },
  });
});

it('keeps people who are not orchestrators out', async () => {
  mockApi({ 'GET /v1/me': { status: 200, body: me() } });
  renderApp(<AppRoutes />, { route: '/platform/gyms' });
  expect(await screen.findByRole('heading', { name: 'Demo Gym' })).toBeInTheDocument();
});
