import { createTestApp, type TestApp } from '../../support/app';
import { createTestDatabase, type TestDatabase } from '../../support/db';

// Behind Caddy the API trusts exactly one proxy hop (research R15): per-source limits use the
// address Caddy saw, and a client cannot dodge them by sending its own X-Forwarded-For.

let t: TestDatabase;
let api: TestApp;
beforeAll(async () => {
  t = await createTestDatabase();
  api = await createTestApp(t);
});
afterAll(async () => {
  await api.close();
  await t.destroy();
});

const requestReset = (i: number, forwardedFor: string) =>
  api.request({
    method: 'POST',
    url: '/api/v1/auth/password-reset-requests',
    payload: { email: `p${i}@unknown.test` },
    remoteAddress: '172.18.0.5', // Caddy
    headers: { 'x-forwarded-for': forwardedFor },
  });

it('a spoofed X-Forwarded-For does not reset the per-source limit', async () => {
  let res;
  for (let i = 0; i < 31; i++) res = await requestReset(i, `10.0.0.${i}, 203.0.113.7`);
  expect(res?.statusCode).toBe(429);
});

it('different real clients behind the same proxy have their own limits', async () => {
  expect((await requestReset(100, '198.51.100.9')).statusCode).toBe(202);
});
