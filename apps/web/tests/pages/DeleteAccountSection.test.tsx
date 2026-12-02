import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { AppRoutes } from '../../src/routes';
import { me, mockApi, type Routes, unauthenticated } from '../support/api';
import { renderApp } from '../support/render';

function render(deletion: Routes[string]) {
  let deleted = false;
  const api = mockApi({
    'GET /v1/me': () => (deleted ? unauthenticated : { status: 200, body: me() }),
    'POST /v1/me/deletion': async (req) => {
      const reply = typeof deletion === 'function' ? await deletion(req) : deletion;
      deleted = reply.status === 204;
      return reply;
    },
  });
  renderApp(<AppRoutes />, { route: '/profile' });
  return api;
}

async function confirmWith(password: string) {
  const card = (await screen.findByRole('heading', { name: 'Delete account' })).closest(
    'article',
  ) as HTMLElement;
  await userEvent.click(within(card).getByRole('button', { name: 'Delete account…' }));
  await userEvent.type(within(card).getByLabelText('Password'), password);
  await userEvent.click(within(card).getByRole('button', { name: 'Delete my account' }));
  return card;
}

it('deletes after the password is confirmed and returns to sign-in (US7-1)', async () => {
  const api = render({ status: 204 });
  await confirmWith('my-password-123');
  expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  expect(api.calls.find((c) => c.path === '/v1/me/deletion')?.body).toEqual({
    password: 'my-password-123',
  });
});

it('explains the only-admin refusal (US7-2)', async () => {
  render({
    status: 409,
    body: {
      code: 'ONLY_ADMIN',
      message: 'You are the only admin of Demo Gym. Make someone else admin first.',
    },
  });
  const card = await confirmWith('my-password-123');
  expect(await within(card).findByRole('alert')).toHaveTextContent('only admin of Demo Gym');
});

it('shows a wrong password and can be cancelled', async () => {
  render({
    status: 403,
    body: { code: 'WRONG_PASSWORD', message: 'The password is not correct.' },
  });
  const card = await confirmWith('nope');
  expect(await within(card).findByRole('alert')).toHaveTextContent('password is not correct');
  await userEvent.click(within(card).getByRole('button', { name: 'Cancel' }));
  expect(within(card).queryByLabelText('Password')).toBeNull();
});
