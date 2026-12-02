import { createTestApp, type TestApp } from '../../support/app';
import { createTestDatabase, type TestDatabase } from '../../support/db';
import { DEFAULT_PASSWORD, type Factories, factories } from '../../support/factories';

// Deleting your own account: US7-1, US7-2, FR-033, FR-034.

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

const remove = (token: string | undefined, password = DEFAULT_PASSWORD) =>
  api.request({ method: 'POST', url: '/api/v1/me/deletion', payload: { password }, token });
const rows = (
  table: 'people' | 'memberships' | 'join_requests' | 'sessions' | 'email_tokens',
  personId: string,
) =>
  t.platform
    .selectFrom(table)
    .select('id')
    .where(table === 'people' ? 'id' : 'person_id', '=', personId)
    .execute();

it('US7-1: removes the person and everything personal, and signs them out', async () => {
  const a = await f.gym();
  const b = await f.gym();
  const person = await f.member(a.id, 'participant', { email: 'leaving@x.test' });
  await f.membership(b.id, person.id, 'admin');
  await f.member(b.id, 'admin'); // another admin, so deletion is allowed
  await f.joinRequest((await f.gym()).id, person.id);
  const invitation = await f.invitation((await f.gym()).id, { email: 'LEAVING@x.test' });
  const { token } = await f.session(person.id);
  await f.session(person.id);
  await api.request({
    method: 'POST',
    url: '/api/v1/auth/password-reset-requests',
    payload: { email: person.email },
  });

  const res = await remove(token);
  expect(res.statusCode).toBe(204);
  expect(res.headers['set-cookie']).toMatch(/^session=;/);

  for (const table of [
    'people',
    'memberships',
    'join_requests',
    'sessions',
    'email_tokens',
  ] as const) {
    expect(await rows(table, person.id)).toEqual([]);
  }
  const inv = await t.platform
    .selectFrom('invitations')
    .select('status')
    .where('id', '=', invitation.id)
    .executeTakeFirstOrThrow();
  expect(inv.status).toBe('revoked');
  expect((await api.request({ method: 'GET', url: '/api/v1/me', token })).statusCode).toBe(401);
  const signIn = await api.request({
    method: 'POST',
    url: '/api/v1/auth/sign-in',
    payload: { email: person.email, password: DEFAULT_PASSWORD },
  });
  expect(signIn.statusCode).toBe(401);

  for (const gymId of [a.id, b.id]) {
    const admin = await f.member(gymId, 'admin');
    const list = await api.request({
      method: 'GET',
      url: `/api/v1/gyms/${gymId}/members`,
      token: (await f.session(admin.id)).token,
    });
    expect(list.body).not.toContain(person.id);
  }
});

it('a wrong password → 403 and nothing is deleted', async () => {
  const person = await f.person();
  const { token } = await f.session(person.id);
  const res = await remove(token, 'not-my-password');
  expect(res.statusCode).toBe(403);
  expect(res.json()).toMatchObject({ code: 'WRONG_PASSWORD' });
  expect(await rows('people', person.id)).toHaveLength(1);
});

it('US7-2: the only admin of an active gym is refused, naming the gym', async () => {
  const gym = await f.gym({ name: 'Solo Gym' });
  const person = await f.member(gym.id, 'admin');
  await f.member(gym.id, 'participant');
  const { token } = await f.session(person.id);

  const res = await remove(token);
  expect(res.statusCode).toBe(409);
  expect(res.json()).toEqual({ code: 'ONLY_ADMIN', message: expect.stringContaining('Solo Gym') });
  expect(await rows('people', person.id)).toHaveLength(1);
});

it('being the only admin of an inactive gym does not block deletion', async () => {
  const gym = await f.gym({ status: 'inactive' });
  const person = await f.member(gym.id, 'admin');
  const { token } = await f.session(person.id);
  expect((await remove(token)).statusCode).toBe(204);
});

it('validates the body and requires a session', async () => {
  const { token } = await f.session((await f.person()).id);
  const bad = await remove(token, '');
  expect(bad.statusCode).toBe(400);
  expect(bad.json().fieldErrors).toHaveProperty('password');
  expect((await remove(undefined)).statusCode).toBe(401);
});
