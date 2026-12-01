import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { useAuth } from '../../src/auth/AuthProvider';
import { me, mockApi, unauthenticated } from '../support/api';
import { renderApp } from '../support/render';

function Probe() {
  const { me: current, loading, signOut } = useAuth();
  if (loading) return <p>loading</p>;
  return (
    <>
      <p>{current ? `signed in as ${current.profile.firstName}` : 'signed out'}</p>
      <button onClick={() => void signOut()}>sign out</button>
    </>
  );
}

it('loads the signed-in person from GET /v1/me', async () => {
  mockApi({ 'GET /v1/me': { status: 200, body: me() } });
  renderApp(<Probe />);
  expect(await screen.findByText('signed in as Pat')).toBeInTheDocument();
});

it('treats 401 as signed out', async () => {
  mockApi({ 'GET /v1/me': unauthenticated });
  renderApp(<Probe />);
  expect(await screen.findByText('signed out')).toBeInTheDocument();
});

it('signs out through the API and forgets the person', async () => {
  const api = mockApi({
    'GET /v1/me': { status: 200, body: me() },
    'POST /v1/auth/sign-out': { status: 204 },
  });
  renderApp(<Probe />);
  await userEvent.click(await screen.findByRole('button', { name: 'sign out' }));
  await waitFor(() => expect(screen.getByText('signed out')).toBeInTheDocument());
  expect(api.calls.map((c) => `${c.method} ${c.path}`)).toContain('POST /v1/auth/sign-out');
});
