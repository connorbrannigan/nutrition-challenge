import { createTestApp, type TestApp } from '../../support/app';
import { createTestDatabase, type TestDatabase } from '../../support/db';
import { type Factories, factories } from '../../support/factories';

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

it('US1-3: ends the session, clears the cookie, and the old token stops working', async () => {
  const p = await f.person();
  const { token } = await f.session(p.id);
  const other = await f.session(p.id); // another device stays signed in

  const res = await api.request({ method: 'POST', url: '/api/v1/auth/sign-out', token });
  expect(res.statusCode).toBe(204);
  const cleared = res.cookies.find((c) => c.name === 'session');
  expect(cleared?.value).toBe('');
  expect(cleared?.expires?.getTime()).toBeLessThanOrEqual(Date.now());

  expect((await api.request({ method: 'GET', url: '/api/v1/me', token })).statusCode).toBe(401);
  const stillIn = await api.request({ method: 'GET', url: '/api/v1/me', token: other.token });
  expect(stillIn.statusCode).toBe(200);
});

it('requires a session', async () => {
  const res = await api.request({ method: 'POST', url: '/api/v1/auth/sign-out' });
  expect(res.statusCode).toBe(401);
});
