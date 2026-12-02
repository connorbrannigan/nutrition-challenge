import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { AppRoutes } from '../../src/routes';
import { me, mockApi, type Routes, unauthenticated } from '../support/api';
import { renderApp } from '../support/render';

const TOKEN = 'j'.repeat(43);

function render(routes: Routes = {}) {
  const api = mockApi({
    'GET /v1/me': unauthenticated,
    [`GET /v1/join/${TOKEN}`]: { status: 200, body: { gymName: 'Join Gym' } },
    ...routes,
  });
  renderApp(<AppRoutes />, { route: `/join/${TOKEN}` });
  return api;
}

it('signs up a new person and says to check their email (US3-7)', async () => {
  const api = render({ [`POST /v1/join/${TOKEN}/sign-up`]: { status: 202 } });
  await userEvent.type(await screen.findByLabelText('First name'), 'Robin');
  await userEvent.type(screen.getByLabelText('Last name'), 'Hood');
  await userEvent.type(screen.getByLabelText('Email'), 'robin@new.test');
  await userEvent.type(screen.getByLabelText('Choose a password'), 'quiet-meadow-lantern');
  await userEvent.click(screen.getByRole('button', { name: 'Sign up and ask to join' }));

  expect(await screen.findByText(/Check your email \(robin@new.test\)/)).toBeInTheDocument();
  expect(api.calls.find((c) => c.method === 'POST')?.body).toEqual({
    firstName: 'Robin',
    lastName: 'Hood',
    email: 'robin@new.test',
    password: 'quiet-meadow-lantern',
  });
});

it('shows field errors from sign-up', async () => {
  render({
    [`POST /v1/join/${TOKEN}/sign-up`]: {
      status: 400,
      body: {
        code: 'VALIDATION_FAILED',
        message: 'Some fields are not valid.',
        fieldErrors: { password: 'Choose a less common password.' },
      },
    },
  });
  await userEvent.click(await screen.findByRole('button', { name: 'Sign up and ask to join' }));
  expect(await screen.findByText('Choose a less common password.')).toBeInTheDocument();
});

it('offers sign-in to people who already have an account', async () => {
  render();
  expect(await screen.findByRole('link', { name: 'Sign in to join' })).toHaveAttribute(
    'href',
    '/sign-in',
  );
});

it('a signed-in person requests to join (US3-8)', async () => {
  render({
    'GET /v1/me': { status: 200, body: me() },
    [`POST /v1/join/${TOKEN}/requests`]: {
      status: 201,
      body: {
        id: '00000000-0000-4000-8000-0000000000d1',
        gymName: 'Join Gym',
        status: 'pending',
        createdAt: '2026-01-01T00:00:00Z',
      },
    },
  });
  await userEvent.click(await screen.findByRole('button', { name: 'Request to join' }));
  expect(await screen.findByText(/request to join Join Gym was sent/)).toBeInTheDocument();
});

it.each([
  ['ALREADY_PENDING', 'Your request to join this gym is waiting for approval.'],
  ['ALREADY_MEMBER', 'You are already a member of this gym.'],
])('shows %s', async (code, message) => {
  render({
    'GET /v1/me': { status: 200, body: me() },
    [`POST /v1/join/${TOKEN}/requests`]: { status: 409, body: { code, message } },
  });
  await userEvent.click(await screen.findByRole('button', { name: 'Request to join' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(message);
});

it('says when the link is not valid', async () => {
  render({
    [`GET /v1/join/${TOKEN}`]: { status: 404, body: { code: 'NOT_FOUND', message: 'x' } },
  });
  expect(await screen.findByText(/join link is not valid/)).toBeInTheDocument();
});
