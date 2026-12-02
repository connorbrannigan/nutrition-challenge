import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { AppRoutes } from '../../src/routes';
import { mockApi, type Routes, unauthenticated } from '../support/api';
import { renderApp } from '../support/render';

const TOKEN = 'r'.repeat(43);
const invalid = (fieldErrors: Record<string, string>) => ({
  status: 400,
  body: { code: 'VALIDATION_FAILED', message: 'Some fields are not valid.', fieldErrors },
});

function render(reply: Routes[string]) {
  const api = mockApi({ 'GET /v1/me': unauthenticated, 'POST /v1/auth/password-resets': reply });
  renderApp(<AppRoutes />, { route: `/reset-password/${TOKEN}` });
  return api;
}

async function submit(password = 'amber-falcon-river') {
  await userEvent.type(await screen.findByLabelText('New password'), password);
  await userEvent.click(screen.getByRole('button', { name: 'Set new password' }));
}

it('sets the new password and offers sign-in (US5-3)', async () => {
  const api = render({ status: 204 });
  await submit();
  expect(await screen.findByText(/signed out everywhere/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Sign in' })).toBeInTheDocument();
  expect(api.calls.find((c) => c.method === 'POST')?.body).toEqual({
    token: TOKEN,
    newPassword: 'amber-falcon-river',
  });
});

it('shows password rule errors on the field (FR-026)', async () => {
  render(invalid({ newPassword: 'Use at least 12 characters.' }));
  await submit('short');
  expect(await screen.findByText('Use at least 12 characters.')).toBeInTheDocument();
});

it('explains an expired or used link and offers a new one (US5-4)', async () => {
  render(invalid({ token: 'This reset link is invalid, expired or already used.' }));
  await submit();
  expect(await screen.findByRole('alert')).toHaveTextContent('expired or already used');
  expect(screen.getByRole('link', { name: 'Request a new link' })).toHaveAttribute(
    'href',
    '/forgot-password',
  );
  expect(screen.queryByLabelText('New password')).toBeNull();
});
