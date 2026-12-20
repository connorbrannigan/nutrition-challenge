import { render, screen } from '@testing-library/react';

import { StatusPage } from '../src/StatusPage.tsx';

const respondWith = (status: number, body: string) => {
  globalThis.fetch = jest.fn(async () => ({
    status,
    json: async () => JSON.parse(body),
  })) as unknown as typeof fetch;
};

describe('status page (FR-003)', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('says it is checking until the API answers', () => {
    globalThis.fetch = jest.fn(() => new Promise<Response>(() => undefined));
    render(<StatusPage />);
    expect(screen.getByRole('status')).toHaveTextContent('Checking');
  });

  it('shows that everything is working', async () => {
    respondWith(200, '{"api":"ok","database":"ok"}');
    render(<StatusPage />);
    expect(await screen.findByText('The API and database are working.')).toBeVisible();
    expect(globalThis.fetch).toHaveBeenCalledWith('/api/v1/health', expect.anything());
  });

  it('shows that the database is unavailable', async () => {
    respondWith(503, '{"api":"ok","database":"unavailable"}');
    render(<StatusPage />);
    expect(await screen.findByText(/database is unavailable/)).toBeVisible();
  });

  it.each([
    ['a proxy error page', 502, '<html>Bad gateway</html>'],
    ['unexpected JSON', 500, '{"message":"oops"}'],
    ['null', 200, 'null'],
  ])('shows that the API is unavailable when it gets %s', async (_name, status, body) => {
    respondWith(status, body);
    render(<StatusPage />);
    expect(await screen.findByText(/API is unavailable/)).toBeVisible();
  });

  it('shows that the API is unavailable when there is no answer', async () => {
    globalThis.fetch = jest.fn(() => Promise.reject(new TypeError('Failed to fetch')));
    render(<StatusPage />);
    expect(await screen.findByText(/API is unavailable/)).toBeVisible();
  });
});
