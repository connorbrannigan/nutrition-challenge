import { createTestApp, type TestApp } from '../support/app';
import { createTestDatabase, type TestDatabase } from '../support/db';
import { type Factories, factories } from '../support/factories';

// Error shapes and headers for signIn/signOut. Bodies are also checked against the contract
// by the request helper on every call.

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

const errorShape = { code: expect.any(String), message: expect.any(String) };

it('signIn 400 carries fieldErrors', async () => {
  const res = await api.request({ method: 'POST', url: '/api/v1/auth/sign-in', payload: {} });
  expect(res.json()).toEqual({
    ...errorShape,
    code: 'VALIDATION_FAILED',
    fieldErrors: expect.any(Object),
  });
});

it('signIn 401 is a plain error with no cookie', async () => {
  const res = await api.request({
    method: 'POST',
    url: '/api/v1/auth/sign-in',
    payload: { email: 'none@example.com', password: 'x' },
  });
  expect(res.statusCode).toBe(401);
  expect(res.json()).toEqual(errorShape);
  expect(res.headers['set-cookie']).toBeUndefined();
});

it('signIn 429 carries Retry-After in whole seconds', async () => {
  for (let i = 0; i < 5; i++) {
    await api.request({
      method: 'POST',
      url: '/api/v1/auth/sign-in',
      payload: { email: 'locked@example.com', password: 'x' },
    });
  }
  const res = await api.request({
    method: 'POST',
    url: '/api/v1/auth/sign-in',
    payload: { email: 'locked@example.com', password: 'x' },
  });
  expect(res.statusCode).toBe(429);
  expect(res.json()).toEqual({ ...errorShape, code: 'RATE_LIMITED' });
  expect(res.headers['retry-after']).toMatch(/^\d+$/);
});

it('signOut 204 has no body and expires the cookie', async () => {
  const p = await f.person();
  const { token } = await f.session(p.id);
  const res = await api.request({ method: 'POST', url: '/api/v1/auth/sign-out', token });
  expect(res.statusCode).toBe(204);
  expect(res.body).toBe('');
  expect(String(res.headers['set-cookie'])).toMatch(/^session=;.*Expires=Thu, 01 Jan 1970/);
});
