import { createTestApp, type TestApp } from '../../support/app';
import { createTestDatabase, type TestDatabase } from '../../support/db';
import { DEFAULT_PASSWORD, type Factories, factories } from '../../support/factories';

// Self-service password reset: FR-022 to FR-026.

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

const HOUR = 60 * 60 * 1000;
const NEW_PASSWORD = 'amber-falcon-river';
const requestReset = (email: string) =>
  api.request({ method: 'POST', url: '/api/v1/auth/password-reset-requests', payload: { email } });
const reset = (token: string, newPassword = NEW_PASSWORD) =>
  api.request({
    method: 'POST',
    url: '/api/v1/auth/password-resets',
    payload: { token, newPassword },
  });
const signIn = (email: string, password: string) =>
  api.request({ method: 'POST', url: '/api/v1/auth/sign-in', payload: { email, password } });
const resetLink = (email: string) =>
  /\/reset-password\/([A-Za-z0-9_-]{43})/.exec(api.email.to(email).at(-1)?.text ?? '')?.[1] ?? '';

it('US5-1 / US5-2: same 202 for any email; only registered accounts get a 1-hour link (FR-023)', async () => {
  const person = await f.person();
  const known = await requestReset(person.email);
  const unknown = await requestReset('nobody@unknown.test');

  expect([known.statusCode, known.body]).toEqual([202, '']);
  expect([unknown.statusCode, unknown.body]).toEqual([202, '']);
  expect(api.email.to('nobody@unknown.test')).toEqual([]);
  expect(api.email.to(person.email).at(-1)?.subject).toBe(
    'Reset your Nutrition Challenge password',
  );
  const token = await t.platform
    .selectFrom('email_tokens')
    .select(['expires_at', 'created_at'])
    .where('person_id', '=', person.id)
    .where('purpose', '=', 'password_reset')
    .executeTakeFirstOrThrow();
  expect(token.expires_at.getTime() - api.clock.now.getTime()).toBe(HOUR);
});

it('US5-3: sets the new password, the old one stops working, and all sessions end', async () => {
  const person = await f.person();
  const session = await f.session(person.id);
  await requestReset(person.email);

  expect((await reset(resetLink(person.email))).statusCode).toBe(204);

  expect((await signIn(person.email, DEFAULT_PASSWORD)).statusCode).toBe(401);
  expect((await signIn(person.email, NEW_PASSWORD)).statusCode).toBe(200);
  const me = await api.request({ method: 'GET', url: '/api/v1/me', token: session.token });
  expect(me.statusCode).toBe(401);
});

it('FR-026: enforces the password rules and leaves the link usable', async () => {
  const person = await f.person();
  await requestReset(person.email);
  const token = resetLink(person.email);
  for (const password of ['short', 'passwordpassword']) {
    const res = await reset(token, password);
    expect(res.statusCode).toBe(400);
    expect(res.json().fieldErrors).toHaveProperty('newPassword');
  }
  expect((await reset(token)).statusCode).toBe(204);
});

describe('US5-4: refused links', () => {
  it('FR-023: a used link is refused', async () => {
    const person = await f.person();
    await requestReset(person.email);
    const token = resetLink(person.email);
    await reset(token);
    const again = await reset(token, 'other-quiet-harbour');
    expect(again.statusCode).toBe(400);
    expect(again.json().fieldErrors).toHaveProperty('token');
  });

  it('an expired link is refused', async () => {
    const person = await f.person();
    await requestReset(person.email);
    const token = resetLink(person.email);
    api.clock.advance(HOUR);
    try {
      expect((await reset(token)).statusCode).toBe(400);
    } finally {
      api.clock.now = new Date();
    }
  });

  it('a newer request makes the older link stop working', async () => {
    const person = await f.person();
    await requestReset(person.email);
    const older = resetLink(person.email);
    await requestReset(person.email);
    const newer = resetLink(person.email);
    expect((await reset(older)).statusCode).toBe(400);
    expect((await reset(newer)).statusCode).toBe(204);
  });

  it('a malformed token is a validation error', async () => {
    expect((await reset('short')).statusCode).toBe(400);
  });
});

it('confirms an unconfirmed join-link sign-up, since the link proves the email', async () => {
  const person = await f.person({ confirmed: false, signupSource: 'join_link' });
  await requestReset(person.email);
  await reset(resetLink(person.email));
  expect((await signIn(person.email, NEW_PASSWORD)).statusCode).toBe(200);
});

it('still answers 202 when the email cannot be sent', async () => {
  const person = await f.person();
  api.email.failNext = true;
  expect((await requestReset(person.email)).statusCode).toBe(202);
});

it('US5-5: more than 3 requests per email per hour → 429, the same for unknown emails (FR-025)', async () => {
  const person = await f.person();
  for (const email of [person.email, 'ghost@unknown.test']) {
    for (let i = 0; i < 3; i++) expect((await requestReset(email)).statusCode).toBe(202);
    const blocked = await requestReset(email);
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json()).toMatchObject({ code: 'RATE_LIMITED' });
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
  }
});

// Runs last: it uses up this source address's allowance.
it('US5-5: limits requests per source address (FR-025)', async () => {
  let res;
  for (let i = 0; i < 31; i++) res = await requestReset(`many-${i}@unknown.test`);
  expect(res?.statusCode).toBe(429);
});
