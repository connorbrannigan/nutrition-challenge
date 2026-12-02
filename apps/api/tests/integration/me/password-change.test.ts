import { createTestApp, type TestApp } from '../../support/app';
import { createTestDatabase, type TestDatabase } from '../../support/db';
import { DEFAULT_PASSWORD, type Factories, factories } from '../../support/factories';

// Changing the password while signed in: US6-4, FR-024, FR-026.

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

const NEW_PASSWORD = 'amber-falcon-river';
const change = (token: string | undefined, payload: object) =>
  api.request({ method: 'POST', url: '/api/v1/me/password', payload, token });
const me = (token: string) => api.request({ method: 'GET', url: '/api/v1/me', token });
const signIn = (email: string, password: string) =>
  api.request({ method: 'POST', url: '/api/v1/auth/sign-in', payload: { email, password } });

it('changes the password, keeps this session and ends the others (FR-024)', async () => {
  const person = await f.person();
  const current = await f.session(person.id);
  const other = await f.session(person.id);

  const res = await change(current.token, {
    currentPassword: DEFAULT_PASSWORD,
    newPassword: NEW_PASSWORD,
  });
  expect(res.statusCode).toBe(204);
  expect((await me(current.token)).statusCode).toBe(200);
  expect((await me(other.token)).statusCode).toBe(401);
  expect((await signIn(person.email, DEFAULT_PASSWORD)).statusCode).toBe(401);
  expect((await signIn(person.email, NEW_PASSWORD)).statusCode).toBe(200);
});

it('a wrong current password → 403 and nothing changes', async () => {
  const person = await f.person();
  const { token } = await f.session(person.id);
  const res = await change(token, {
    currentPassword: 'not-my-password',
    newPassword: NEW_PASSWORD,
  });
  expect(res.statusCode).toBe(403);
  expect(res.json()).toMatchObject({ code: 'WRONG_PASSWORD' });
  expect((await signIn(person.email, DEFAULT_PASSWORD)).statusCode).toBe(200);
});

it('enforces the password rules (FR-026)', async () => {
  const { token } = await f.session((await f.person()).id);
  for (const newPassword of ['short', 'passwordpassword']) {
    const res = await change(token, { currentPassword: DEFAULT_PASSWORD, newPassword });
    expect(res.statusCode).toBe(400);
    expect(res.json().fieldErrors).toHaveProperty('newPassword');
  }
});

it('requires a session', async () => {
  const res = await change(undefined, { currentPassword: 'x', newPassword: NEW_PASSWORD });
  expect(res.statusCode).toBe(401);
});
