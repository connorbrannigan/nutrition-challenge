import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { AppRoutes } from '../../src/routes';
import { me, mockApi, type Routes } from '../support/api';
import { renderApp } from '../support/render';

function render(routes: Routes = {}) {
  const api = mockApi({ 'GET /v1/me': { status: 200, body: me() }, ...routes });
  renderApp(<AppRoutes />, { route: '/profile' });
  return api;
}

const card = async (title: string) =>
  (await screen.findByRole('heading', { name: title })).closest('article') as HTMLElement;
const invalid = (fieldErrors: Record<string, string>) => ({
  status: 400,
  body: { code: 'VALIDATION_FAILED', message: 'Some fields are not valid.', fieldErrors },
});

it('is linked from the header and shows the current names and email', async () => {
  mockApi({ 'GET /v1/me': { status: 200, body: me() } });
  renderApp(<AppRoutes />, { route: '/my-gyms' });
  await userEvent.click(await screen.findByRole('link', { name: 'Profile' }));
  expect(await screen.findByLabelText('First name')).toHaveValue('Pat');
  expect(screen.getByText('Your email is pat@example.com.')).toBeInTheDocument();
});

it('saves names (US6-1)', async () => {
  const api = render({
    'PATCH /v1/me/profile': {
      status: 200,
      body: { firstName: 'Pat', lastName: 'Newname', email: 'pat@example.com' },
    },
  });
  const names = await card('Your name');
  await userEvent.clear(within(names).getByLabelText('Last name'));
  await userEvent.type(within(names).getByLabelText('Last name'), 'Newname');
  await userEvent.click(within(names).getByRole('button', { name: 'Save name' }));
  expect(await screen.findByText('Your name was saved.')).toBeInTheDocument();
  expect(api.calls.find((c) => c.method === 'PATCH')?.body).toEqual({
    firstName: 'Pat',
    lastName: 'Newname',
  });
});

it('shows per-field name errors (US6-2)', async () => {
  render({ 'PATCH /v1/me/profile': invalid({ firstName: 'Enter your first name.' }) });
  const names = await card('Your name');
  await userEvent.clear(within(names).getByLabelText('First name'));
  await userEvent.click(within(names).getByRole('button', { name: 'Save name' }));
  expect(await within(names).findByText('Enter your first name.')).toBeInTheDocument();
});

it('requests an email change and explains it waits for confirmation (US6-3)', async () => {
  const api = render({ 'POST /v1/me/email-change': { status: 202 } });
  const email = await card('Email');
  await userEvent.type(within(email).getByLabelText('New email'), 'new@x.test');
  await userEvent.type(within(email).getByLabelText('Current password'), 'my-password-123');
  await userEvent.click(within(email).getByRole('button', { name: 'Change email' }));
  expect(await within(email).findByRole('status')).toHaveTextContent(
    'We sent a link to new@x.test',
  );
  expect(api.calls.find((c) => c.path === '/v1/me/email-change')?.body).toEqual({
    newEmail: 'new@x.test',
    currentPassword: 'my-password-123',
  });
});

it('shows a wrong current password on email change', async () => {
  render({
    'POST /v1/me/email-change': {
      status: 403,
      body: { code: 'WRONG_PASSWORD', message: 'The password is not correct.' },
    },
  });
  const email = await card('Email');
  await userEvent.type(within(email).getByLabelText('New email'), 'new@x.test');
  await userEvent.type(within(email).getByLabelText('Current password'), 'wrong');
  await userEvent.click(within(email).getByRole('button', { name: 'Change email' }));
  expect(await within(email).findByRole('alert')).toHaveTextContent('password is not correct');
});

it('changes the password (US6-4) and shows rule errors', async () => {
  let attempt = 0;
  render({
    'POST /v1/me/password': () =>
      ++attempt === 1 ? invalid({ newPassword: 'Use at least 12 characters.' }) : { status: 204 },
  });
  const password = await card('Password');
  await userEvent.type(within(password).getByLabelText('Current password'), 'old-password-1');
  await userEvent.type(within(password).getByLabelText('New password'), 'short');
  await userEvent.click(within(password).getByRole('button', { name: 'Change password' }));
  expect(await within(password).findByText('Use at least 12 characters.')).toBeInTheDocument();

  await userEvent.click(within(password).getByRole('button', { name: 'Change password' }));
  expect(await within(password).findByRole('status')).toHaveTextContent(
    'Other devices were signed out.',
  );
});
