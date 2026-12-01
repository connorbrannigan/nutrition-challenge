import { createTestApp, type TestApp } from '../../support/app';
import { createTestDatabase, type TestDatabase } from '../../support/db';

// Principle IV: all input is validated at the API boundary against the contract.
// research R9: state-changing requests must be JSON (CSRF defence).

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

const signIn = (payload: unknown, headers: Record<string, string> = {}) =>
  api.request({ method: 'POST', url: '/api/v1/auth/sign-in', payload: payload as object, headers });

it('rejects a missing required field with 400 VALIDATION_FAILED and field errors', async () => {
  const res = await signIn({ email: 'a@example.com' });
  expect(res.statusCode).toBe(400);
  expect(res.json()).toEqual({
    code: 'VALIDATION_FAILED',
    message: expect.any(String),
    fieldErrors: { password: expect.any(String) },
  });
});

it('rejects a badly formatted field', async () => {
  const res = await signIn({ email: 'not-an-email', password: 'x' });
  expect(res.statusCode).toBe(400);
  expect(res.json().fieldErrors).toHaveProperty('email');
});

it('rejects unknown fields instead of ignoring them', async () => {
  const res = await signIn({ email: 'a@example.com', password: 'x', isAdmin: true });
  expect(res.statusCode).toBe(400);
  expect(res.json().fieldErrors).toHaveProperty('isAdmin');
});

it('rejects malformed JSON with 400', async () => {
  const res = await api.app.inject({
    method: 'POST',
    url: '/api/v1/auth/sign-in',
    headers: { 'content-type': 'application/json' },
    payload: '{"email":',
  });
  expect(res.statusCode).toBe(400);
  expect(res.json()).toMatchObject({ code: 'BAD_REQUEST' });
});

it.each([
  ['no content type', {}],
  ['a form content type', { 'content-type': 'application/x-www-form-urlencoded' }],
  ['text/plain', { 'content-type': 'text/plain' }],
])('rejects a state-changing request with %s with 415', async (_label, headers) => {
  const res = await api.app.inject({
    method: 'POST',
    url: '/api/v1/auth/sign-out',
    headers,
    payload: '',
  });
  expect(res.statusCode).toBe(415);
  expect(res.json()).toMatchObject({ code: 'UNSUPPORTED_MEDIA_TYPE' });
});

it('accepts a JSON request with an empty body for operations without one', async () => {
  const res = await api.request({ method: 'POST', url: '/api/v1/auth/sign-out' });
  expect(res.statusCode).not.toBe(415);
  expect(res.statusCode).not.toBe(400);
});

it('rejects an invalid path parameter', async () => {
  const res = await api.request({ method: 'GET', url: '/api/v1/gyms/not-a-uuid/members' });
  expect([400, 401]).toContain(res.statusCode); // never reaches a handler
});

it('returns 404 NOT_FOUND in the contract shape for an unknown route', async () => {
  const res = await api.request({ method: 'GET', url: '/api/v1/nope' });
  expect(res.statusCode).toBe(404);
  expect(res.json()).toEqual({ code: 'NOT_FOUND', message: expect.any(String) });
});
