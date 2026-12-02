import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { AppRoutes } from '../../src/routes';
import { mockApi, type Routes, unauthenticated } from '../support/api';
import { renderApp } from '../support/render';

const TOKEN = 'c'.repeat(43);

function render(reply: Routes[string]) {
  const api = mockApi({
    'GET /v1/me': unauthenticated,
    'POST /v1/auth/email-confirmations': reply,
  });
  renderApp(<AppRoutes />, { route: `/confirm-email/${TOKEN}` });
  return api;
}

it('confirms only when the person clicks, then continues (FR-030, FR-037)', async () => {
  const api = render({ status: 204 });
  const button = await screen.findByRole('button', { name: 'Confirm my email' });
  expect(api.calls.filter((c) => c.method === 'POST')).toEqual([]);
  await userEvent.click(button);
  expect(await screen.findByText(/Your email address is confirmed/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Continue' })).toHaveAttribute('href', '/');
  expect(api.calls.find((c) => c.method === 'POST')?.body).toEqual({ token: TOKEN });
});

it('explains an invalid or used link', async () => {
  render({
    status: 400,
    body: {
      code: 'VALIDATION_FAILED',
      message: 'This confirmation link is not valid.',
      fieldErrors: { token: 'This link is invalid, expired or already used.' },
    },
  });
  await userEvent.click(await screen.findByRole('button', { name: 'Confirm my email' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('already used');
});
