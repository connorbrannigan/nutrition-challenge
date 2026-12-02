import type { Schemas } from '@nc/contracts';

// Mocks the API at the fetch level. Keys are "METHOD /v1/path" (path without /api).

type Reply = { status: number; body?: unknown };
export type Routes = Record<string, Reply | ((req: Request) => Reply | Promise<Reply>)>;

export interface MockApi {
  calls: { method: string; path: string; body: unknown }[];
}

export function mockApi(routes: Routes): MockApi {
  const calls: MockApi['calls'] = [];
  global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = input instanceof Request ? input : new Request(input, init);
    const path = new URL(req.url).pathname.replace(/^\/api/, '');
    const text = await req.clone().text();
    calls.push({ method: req.method, path, body: text ? JSON.parse(text) : undefined });
    const route = routes[`${req.method} ${path}`];
    if (!route) throw new Error(`Unmocked request: ${req.method} ${path}`);
    const { status, body } = typeof route === 'function' ? await route(req) : route;
    return new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
    });
  }) as typeof fetch;
  return { calls };
}

export const unauthenticated: Reply = {
  status: 401,
  body: { code: 'UNAUTHENTICATED', message: 'Please sign in.' },
};

/** A signed-in person with sensible defaults. */
export function me(overrides: Partial<Schemas['Me']> = {}): Schemas['Me'] {
  return {
    personId: '00000000-0000-4000-8000-000000000001',
    profile: { firstName: 'Pat', lastName: 'Example', email: 'pat@example.com' },
    isOrchestrator: false,
    gyms: [{ gymId: '00000000-0000-4000-8000-00000000000a', name: 'Demo Gym', role: 'admin' }],
    lastGymId: null,
    invitations: [],
    joinRequests: [],
    ...overrides,
  };
}
