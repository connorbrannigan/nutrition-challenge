import { render, screen } from '@testing-library/react';

import { App } from '../src/App.tsx';
import { apiError, fakeApi } from './support/api.ts';

describe('choosing the area by address (research.md R12)', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('shows the status page at /', async () => {
    fakeApi({ 'GET /api/v1/health': [{ status: 200, body: { api: 'ok', database: 'ok' } }] });
    render(<App path="/" />);
    expect(await screen.findByText('The API and database are working.')).toBeVisible();
  });

  it.each(['/super-admin', '/super-admin/', '/super-admin/anything'])(
    'shows the super-admin area at %s',
    async (path) => {
      fakeApi({
        'GET /api/v1/super-admin/session': [apiError(401, 'not_signed_in', 'Sign in to continue.')],
      });
      render(<App path={path} />);
      expect(await screen.findByRole('heading', { name: 'Super-admin sign-in' })).toBeVisible();
    },
  );
});
