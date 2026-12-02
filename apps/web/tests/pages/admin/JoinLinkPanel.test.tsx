import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { JoinLinkPanel } from '../../../src/pages/admin/JoinLinkPanel';
import { me, mockApi } from '../../support/api';
import { renderApp } from '../../support/render';

const GYM = '00000000-0000-4000-8000-00000000000a';
const URL1 = `http://localhost:5173/join/${'a'.repeat(43)}`;
const URL2 = `http://localhost:5173/join/${'b'.repeat(43)}`;

it('turns the link on, copies it, replaces it and turns it off (US3-11)', async () => {
  const urls = [URL1, URL2];
  mockApi({
    'GET /v1/me': { status: 200, body: me() },
    [`GET /v1/gyms/${GYM}/join-link`]: { status: 200, body: { active: false } },
    [`POST /v1/gyms/${GYM}/join-link`]: () => ({
      status: 201,
      body: { url: urls.shift(), createdAt: '2026-01-01T00:00:00Z' },
    }),
    [`DELETE /v1/gyms/${GYM}/join-link`]: { status: 204 },
  });
  const user = userEvent.setup();
  renderApp(<JoinLinkPanel gymId={GYM} />);

  expect(await screen.findByText('The join link is off.')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Turn on' }));
  expect(await screen.findByLabelText('Join link')).toHaveValue(URL1);

  await user.click(screen.getByRole('button', { name: 'Copy link' }));
  expect(await navigator.clipboard.readText()).toBe(URL1);
  expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Replace link' }));
  expect(await screen.findByLabelText('Join link')).toHaveValue(URL2);

  await user.click(screen.getByRole('button', { name: 'Turn off' }));
  expect(await screen.findByText('The join link is off.')).toBeInTheDocument();
  expect(screen.queryByLabelText('Join link')).toBeNull();
});

it('explains that an active link is shown only once', async () => {
  mockApi({
    'GET /v1/me': { status: 200, body: me() },
    [`GET /v1/gyms/${GYM}/join-link`]: {
      status: 200,
      body: { active: true, createdAt: '2026-01-01T00:00:00Z' },
    },
  });
  renderApp(<JoinLinkPanel gymId={GYM} />);
  expect(await screen.findByText(/shown only once/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Replace link' })).toBeInTheDocument();
});
