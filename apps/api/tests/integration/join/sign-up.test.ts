import { createTestApp, type TestApp } from '../../support/app';
import { createTestDatabase, type TestDatabase } from '../../support/db';
import { type Factories, factories } from '../../support/factories';

// Signing up through a join link: FR-037, FR-043, research R11.

let t: TestDatabase;
let f: Factories;
let api: TestApp;
let gymId: string;
let adminToken: string;
let linkToken: string;
beforeAll(async () => {
  t = await createTestDatabase();
  f = factories(t.platform);
  api = await createTestApp(t);
  const gym = await f.gym({ name: 'Signup Gym' });
  gymId = gym.id;
  adminToken = (await f.session((await f.member(gym.id, 'admin')).id)).token;
  linkToken = (await f.joinLink(gym.id)).token;
});
afterAll(async () => {
  await api.close();
  await t.destroy();
});

const PASSWORD = 'quiet-meadow-lantern';
const signUp = (payload: object, token = linkToken) =>
  api.request({ method: 'POST', url: `/api/v1/join/${token}/sign-up`, payload });
const person = (email: string) => ({
  firstName: ' Robin ',
  lastName: 'Hood',
  email,
  password: PASSWORD,
});
const signIn = (email: string) =>
  api.request({
    method: 'POST',
    url: '/api/v1/auth/sign-in',
    payload: { email, password: PASSWORD },
  });
const pendingRequests = () =>
  api.request({ method: 'GET', url: `/api/v1/gyms/${gymId}/join-requests`, token: adminToken });
const confirmLink = (email: string) =>
  /\/confirm-email\/([A-Za-z0-9_-]{43})/.exec(api.email.to(email).at(-1)?.text ?? '')?.[1] ?? '';
const confirm = (token: string) =>
  api.request({ method: 'POST', url: '/api/v1/auth/email-confirmations', payload: { token } });

it('US3-7 / FR-035: creates an unconfirmed account and request, usable only after confirming', async () => {
  const res = await signUp(person('robin@new.test'));
  expect(res.statusCode).toBe(202);
  expect(res.body).toBe('');

  const row = await t.platform
    .selectFrom('people')
    .select(['first_name', 'signup_source', 'email_confirmed_at'])
    .where('email', '=', 'robin@new.test')
    .executeTakeFirstOrThrow();
  expect(row).toEqual({
    first_name: 'Robin',
    signup_source: 'join_link',
    email_confirmed_at: null,
  });
  expect(api.email.to('robin@new.test').at(-1)?.subject).toBe('Confirm your email address');

  // Edge Cases: unconfirmed requests are hidden from admins and the account cannot sign in.
  expect((await signIn('robin@new.test')).statusCode).toBe(401);
  expect((await pendingRequests()).json()).toEqual([]);

  const token = confirmLink('robin@new.test');
  expect((await confirm(token)).statusCode).toBe(204);
  expect((await signIn('robin@new.test')).statusCode).toBe(200);
  expect((await pendingRequests()).json()).toEqual([
    expect.objectContaining({ firstName: 'Robin', email: 'robin@new.test' }),
  ]);

  const reused = await confirm(token);
  expect(reused.statusCode).toBe(400);
  expect(reused.json().fieldErrors).toHaveProperty('token');
});

it('an existing email gets the same 202, no new account, and a "sign in to join" email', async () => {
  const existing = await f.person({ email: 'taken@exists.test', firstName: 'Original' });
  const res = await signUp(person('TAKEN@exists.test'));
  expect(res.statusCode).toBe(202);
  expect(res.body).toBe('');

  const rows = await t.platform
    .selectFrom('people')
    .select(['id', 'first_name'])
    .where('email', '=', 'taken@exists.test')
    .execute();
  expect(rows).toEqual([{ id: existing.id, first_name: 'Original' }]);
  const [mail] = api.email.to('TAKEN@exists.test');
  expect(mail?.subject).toBe('Sign in to join Signup Gym');
  expect(mail?.text).toContain(`/join/${linkToken}`);
});

it('saves nothing, still answers 202, when the confirmation email cannot be sent', async () => {
  api.email.failNext = true;
  expect((await signUp(person('nomail@new.test'))).statusCode).toBe(202);
  const rows = await t.platform
    .selectFrom('people')
    .where('email', '=', 'nomail@new.test')
    .execute();
  expect(rows).toEqual([]);
});

it('validates the body and the password rules', async () => {
  const missing = await signUp({ firstName: 'A', lastName: 'B', email: 'x@y.test' });
  expect(missing.statusCode).toBe(400);
  expect(missing.json().fieldErrors).toHaveProperty('password');
  const common = await signUp({ ...person('c@y.test'), password: 'passwordpassword' });
  expect(common.statusCode).toBe(400);
  expect(common.json().fieldErrors).toHaveProperty('password');
  const bad = await confirm('short');
  expect(bad.statusCode).toBe(400);
});

it('a disabled link gives 404', async () => {
  const disabled = await f.joinLink((await f.gym()).id, { disabledAt: new Date() });
  expect((await signUp(person('late@new.test'), disabled.token)).statusCode).toBe(404);
});

// Runs last: it uses up this source address's allowance.
it('FR-043: rate-limits sign-ups per source address', async () => {
  let res;
  for (let i = 0; i < 31; i++) res = await signUp({});
  expect(res?.statusCode).toBe(429);
  expect(res?.json()).toMatchObject({ code: 'RATE_LIMITED' });
  expect(res?.headers['retry-after']).toBeDefined();
});
