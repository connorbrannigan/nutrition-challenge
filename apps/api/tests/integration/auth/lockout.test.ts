import { createTestApp, type TestApp } from '../../support/app';
import { createTestDatabase, type TestDatabase } from '../../support/db';
import { DEFAULT_PASSWORD, type Factories, factories } from '../../support/factories';

// US1-4 / FR-017: 5 failures for one email in 15 minutes → blocked for 15 minutes.

const MINUTE = 60_000;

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

const signIn = (email: string, password: string, remoteAddress = '10.1.0.1') =>
  api.request({
    method: 'POST',
    url: '/api/v1/auth/sign-in',
    payload: { email, password },
    remoteAddress,
  });

it('blocks an account after 5 failures, even with the right password, for 15 minutes', async () => {
  const p = await f.person();
  // Failures from different addresses still count: the limit is per account.
  for (let i = 0; i < 5; i++) {
    expect((await signIn(p.email, 'wrong-password', `10.1.1.${i}`)).statusCode).toBe(401);
  }

  const blocked = await signIn(p.email, DEFAULT_PASSWORD);
  expect(blocked.statusCode).toBe(429);
  expect(blocked.json()).toMatchObject({ code: 'RATE_LIMITED' });
  expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(14 * 60);
  expect(Number(blocked.headers['retry-after'])).toBeLessThanOrEqual(15 * 60);

  api.clock.advance(14 * MINUTE);
  expect((await signIn(p.email, DEFAULT_PASSWORD)).statusCode).toBe(429);

  api.clock.advance(MINUTE + 1000);
  expect((await signIn(p.email, DEFAULT_PASSWORD)).statusCode).toBe(200);
});

it('does not count failures older than 15 minutes', async () => {
  const p = await f.person();
  for (let i = 0; i < 4; i++) await signIn(p.email, 'wrong-password');
  api.clock.advance(16 * MINUTE);
  await signIn(p.email, 'wrong-password');
  expect((await signIn(p.email, DEFAULT_PASSWORD)).statusCode).toBe(200);
});

it('locks an unknown email the same way, so lockout does not reveal accounts', async () => {
  for (let i = 0; i < 5; i++) await signIn('ghost@example.com', 'whatever-password');
  expect((await signIn('ghost@example.com', 'whatever-password')).statusCode).toBe(429);
});

it('limits requests per source address (100 per 15 minutes)', async () => {
  const address = '10.9.9.9';
  for (let i = 0; i < 100; i++) {
    const res = await api.request({
      method: 'POST',
      url: '/api/v1/auth/sign-in',
      payload: {}, // invalid bodies are cheap and still count
      remoteAddress: address,
    });
    expect(res.statusCode).toBe(400);
  }
  const limited = await signIn('a@example.com', 'x', address);
  expect(limited.statusCode).toBe(429);
  expect(limited.json()).toMatchObject({ code: 'RATE_LIMITED' });
  expect(limited.headers['retry-after']).toBeDefined();
});
