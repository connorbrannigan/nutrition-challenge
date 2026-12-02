import { createTestApp, type TestApp } from '../../support/app';
import { createTestDatabase, type TestDatabase } from '../../support/db';
import { type Factories, factories } from '../../support/factories';

// US2-5: platform operations are for orchestrators only.

let t: TestDatabase;
let f: Factories;
let api: TestApp;
beforeAll(async () => {
  t = await createTestDatabase();
  f = factories(t.platform);
  api = await createTestApp(t);
});
afterAll(async () => {
  await api.close();
  await t.destroy();
});

const ID = '00000000-0000-4000-8000-000000000001';
const operations = [
  { method: 'GET', url: '/api/v1/platform/gyms' },
  { method: 'POST', url: '/api/v1/platform/gyms', payload: { name: 'X', adminEmail: 'a@b.test' } },
  { method: 'PATCH', url: `/api/v1/platform/gyms/${ID}`, payload: { name: 'X' } },
  {
    method: 'POST',
    url: `/api/v1/platform/gyms/${ID}/admin-invitations`,
    payload: { email: 'a@b.test' },
  },
  { method: 'GET', url: '/api/v1/platform/orchestrators' },
  { method: 'POST', url: '/api/v1/platform/orchestrators', payload: { email: 'a@b.test' } },
  { method: 'DELETE', url: `/api/v1/platform/orchestrators/${ID}` },
] as const;

describe.each(['admin', 'participant'] as const)(
  'FR-006: a gym %s (not an orchestrator)',
  (role) => {
    it.each(operations)('gets 403 FORBIDDEN on $method $url', async (op) => {
      const gym = await f.gym();
      const p = await f.member(gym.id, role);
      const { token } = await f.session(p.id);
      const res = await api.request({ ...op, token });
      expect(res.statusCode).toBe(403);
      expect(res.json()).toMatchObject({ code: 'FORBIDDEN' });
    });
  },
);

it.each(operations)('signed-out callers get 401 on $method $url', async (op) => {
  expect((await api.request(op)).statusCode).toBe(401);
});
