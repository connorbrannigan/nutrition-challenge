import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { AppRoutes } from '../../src/routes';
import { mockApi, type Routes, unauthenticated } from '../support/api';
import { renderApp } from '../support/render';

function render(reply: Routes[string] = { status: 202 }, route = '/forgot-password') {
  const api = mockApi({
    'GET /v1/me': unauthenticated,
    'POST /v1/auth/password-reset-requests': reply,
  });
  renderApp(<AppRoutes />, { route });
  return api;
}

it('is linked from the sign-in page', async () => {
  render(undefined, '/sign-in');
  await userEvent.click(await screen.findByRole('link', { name: 'Forgot your password?' }));
  expect(await screen.findByRole('heading', { name: 'Reset your password' })).toBeInTheDocument();
});

it('shows the same message for any email (US5-1)', async () => {
  const api = render();
  await userEvent.type(await screen.findByLabelText('Email'), 'anyone@x.test');
  await userEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
  expect(await screen.findByRole('status')).toHaveTextContent(
    'If there is an account for anyone@x.test',
  );
  expect(api.calls.find((c) => c.method === 'POST')?.body).toEqual({ email: 'anyone@x.test' });
});

it('shows the rate-limit message (US5-5)', async () => {
  render({
    status: 429,
    body: { code: 'RATE_LIMITED', message: 'Too many attempts. Please try again later.' },
  });
  await userEvent.type(await screen.findByLabelText('Email'), 'a@x.test');
  await userEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Too many attempts');
});
