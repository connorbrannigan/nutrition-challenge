import { createTestApp, type TestApp } from '../../support/app';
import { createTestDatabase, type TestDatabase } from '../../support/db';
import { DEFAULT_PASSWORD, type Factories, factories } from '../../support/factories';

// Opening an emailed invitation link: FR-009, FR-010, FR-011.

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

const DAY = 24 * 60 * 60 * 1000;
const url = (token: string, action = '') => `/api/v1/invitations/${token}${action}`;
const membershipsOf = (personId: string) =>
  t.platform
    .selectFrom('memberships')
    .select(['gym_id', 'role'])
    .where('person_id', '=', personId)
    .execute();
const statusOf = async (id: string) =>
  (
    await t.platform
      .selectFrom('invitations')
      .select('status')
      .where('id', '=', id)
      .executeTakeFirstOrThrow()
  ).status;

describe('getInvitation', () => {
  it('shows the gym, role, email and whether the email already has an account', async () => {
    const gym = await f.gym({ name: 'Harbour Gym' });
    const fresh = await f.invitation(gym.id, { email: 'new@harbour.test', role: 'admin' });
    const existing = await f.person({ email: 'old@harbour.test' });
    const forExisting = await f.invitation(gym.id, { email: existing.email });

    const a = await api.request({ method: 'GET', url: url(fresh.token) });
    expect(a.statusCode).toBe(200);
    expect(a.json()).toEqual({
      gymName: 'Harbour Gym',
      role: 'admin',
      email: 'new@harbour.test',
      accountExists: false,
    });
    const b = await api.request({ method: 'GET', url: url(forExisting.token) });
    expect(b.json()).toMatchObject({ accountExists: true });
  });

  it.each([
    ['expired', { expiresAt: new Date(Date.now() - 1000) }],
    ['accepted', { status: 'accepted' as const }],
    ['declined', { status: 'declined' as const }],
    ['revoked', { status: 'revoked' as const }],
  ])('returns 404 for a link that is %s (FR-011)', async (_label, overrides) => {
    const inv = await f.invitation((await f.gym()).id, overrides);
    expect((await api.request({ method: 'GET', url: url(inv.token) })).statusCode).toBe(404);
  });

  it('returns 404 for an unknown token or an inactive gym', async () => {
    const inactive = await f.invitation((await f.gym({ status: 'inactive' })).id);
    expect((await api.request({ method: 'GET', url: url('A'.repeat(43)) })).statusCode).toBe(404);
    expect((await api.request({ method: 'GET', url: url(inactive.token) })).statusCode).toBe(404);
  });

  it.each([
    ['GET', ''],
    ['POST', '/accept'],
    ['POST', '/decline'],
  ] as const)('rejects a malformed token with 400 on %s %s', async (method, action) => {
    const res = await api.request({
      method,
      url: url('short', action),
      payload: method === 'POST' ? {} : undefined,
    });
    expect(res.statusCode).toBe(400);
  });
});

describe('accepting as a new person (FR-009)', () => {
  it('creates a confirmed account, joins with the invited role and signs in', async () => {
    const gym = await f.gym({ name: 'Newcomer Gym' });
    const inv = await f.invitation(gym.id, { email: 'Newbie@Example.test', role: 'admin' });

    const res = await api.request({
      method: 'POST',
      url: url(inv.token, '/accept'),
      payload: { firstName: ' Nia ', lastName: 'Okafor', password: 'quiet-meadow-lantern' },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      profile: { firstName: 'Nia', lastName: 'Okafor', email: 'Newbie@Example.test' },
      gyms: [{ gymId: gym.id, name: 'Newcomer Gym', role: 'admin' }],
      lastGymId: gym.id,
    });
    expect(res.cookies.find((c) => c.name === 'session')?.value).toMatch(/^[\w-]{43}$/);
    const person = await t.platform
      .selectFrom('people')
      .select(['email_confirmed_at', 'signup_source'])
      .where('email', '=', 'newbie@example.test')
      .executeTakeFirstOrThrow();
    expect(person.email_confirmed_at).not.toBeNull();
    expect(person.signup_source).toBe('invitation');
    expect(await statusOf(inv.id)).toBe('accepted');
  });

  it('can sign in afterwards with the chosen password', async () => {
    const inv = await f.invitation((await f.gym()).id, { email: 'later@example.test' });
    await api.request({
      method: 'POST',
      url: url(inv.token, '/accept'),
      payload: { firstName: 'Lee', lastName: 'Later', password: 'quiet-meadow-lantern' },
    });
    const res = await api.request({
      method: 'POST',
      url: '/api/v1/auth/sign-in',
      payload: { email: 'later@example.test', password: 'quiet-meadow-lantern' },
    });
    expect(res.statusCode).toBe(200);
  });

  it('works only once', async () => {
    const inv = await f.invitation((await f.gym()).id);
    const body = { firstName: 'A', lastName: 'B', password: 'quiet-meadow-lantern' };
    await api.request({ method: 'POST', url: url(inv.token, '/accept'), payload: body });
    const again = await api.request({
      method: 'POST',
      url: url(inv.token, '/accept'),
      payload: body,
    });
    expect(again.statusCode).toBe(404);
  });

  it.each([
    ['a short password', { firstName: 'A', lastName: 'B', password: 'short' }, 'password'],
    ['a common password', { firstName: 'A', lastName: 'B', password: 'password1234' }, 'password'],
    [
      'a blank first name',
      { firstName: '  ', lastName: 'B', password: 'quiet-meadow-lantern' },
      'firstName',
    ],
    ['a missing last name', { firstName: 'A', password: 'quiet-meadow-lantern' }, 'body'],
  ])('rejects %s with 400 and leaves the invitation usable', async (_label, payload, field) => {
    const inv = await f.invitation((await f.gym()).id);
    const res = await api.request({ method: 'POST', url: url(inv.token, '/accept'), payload });
    expect(res.statusCode).toBe(400);
    if (field !== 'body') expect(res.json().fieldErrors).toHaveProperty(field);
    expect(await statusOf(inv.id)).toBe('pending');
  });

  it('refuses the new-account form when the email already has an account', async () => {
    const existing = await f.person();
    const inv = await f.invitation((await f.gym()).id, { email: existing.email });
    const res = await api.request({
      method: 'POST',
      url: url(inv.token, '/accept'),
      payload: { firstName: 'A', lastName: 'B', password: 'quiet-meadow-lantern' },
    });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ code: 'ACCOUNT_EXISTS' });
    expect(await membershipsOf(existing.id)).toEqual([]);
  });
});

describe('accepting with an existing account (FR-010)', () => {
  it('joins only when the invited person, signed in, accepts', async () => {
    const gym = await f.gym();
    const p = await f.person({ email: 'member@example.test' });
    const inv = await f.invitation(gym.id, { email: 'MEMBER@example.test', role: 'participant' });
    expect(await membershipsOf(p.id)).toEqual([]); // not added before accepting

    const res = await api.request({
      method: 'POST',
      url: url(inv.token, '/accept'),
      payload: {},
      token: (await f.session(p.id)).token,
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().gyms).toEqual([{ gymId: gym.id, name: gym.name, role: 'participant' }]);
    expect(await statusOf(inv.id)).toBe('accepted');
  });

  it('requires signing in', async () => {
    const p = await f.person();
    const inv = await f.invitation((await f.gym()).id, { email: p.email });
    const res = await api.request({ method: 'POST', url: url(inv.token, '/accept'), payload: {} });
    expect(res.statusCode).toBe(401);
    expect(await statusOf(inv.id)).toBe('pending');
  });

  it('refuses a different signed-in account with 409 WRONG_ACCOUNT', async () => {
    const invited = await f.person();
    const someoneElse = await f.person();
    const inv = await f.invitation((await f.gym()).id, { email: invited.email });
    const res = await api.request({
      method: 'POST',
      url: url(inv.token, '/accept'),
      payload: {},
      token: (await f.session(someoneElse.id)).token,
    });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ code: 'WRONG_ACCOUNT' });
    expect(await membershipsOf(someoneElse.id)).toEqual([]);
  });

  it('does not duplicate a membership the person already has', async () => {
    const gym = await f.gym();
    const p = await f.member(gym.id, 'participant');
    const inv = await f.invitation(gym.id, { email: p.email, role: 'admin' });
    const res = await api.request({
      method: 'POST',
      url: url(inv.token, '/accept'),
      payload: {},
      token: (await f.session(p.id)).token,
    });
    expect(res.statusCode).toBe(200);
    expect(await membershipsOf(p.id)).toEqual([{ gym_id: gym.id, role: 'participant' }]);
  });
});

describe('declining (FR-010)', () => {
  it('declines without creating a membership, and the link stops working', async () => {
    const p = await f.person();
    const inv = await f.invitation((await f.gym()).id, { email: p.email });
    const res = await api.request({ method: 'POST', url: url(inv.token, '/decline') });
    expect(res.statusCode).toBe(204);
    expect(await statusOf(inv.id)).toBe('declined');
    expect(await membershipsOf(p.id)).toEqual([]);
    expect((await api.request({ method: 'GET', url: url(inv.token) })).statusCode).toBe(404);
  });

  it('returns 404 for an expired invitation', async () => {
    const inv = await f.invitation((await f.gym()).id, {
      expiresAt: new Date(Date.now() - DAY),
    });
    expect(
      (await api.request({ method: 'POST', url: url(inv.token, '/decline') })).statusCode,
    ).toBe(404);
  });
});

it('the default factory password still signs in (sanity check for this file)', async () => {
  const p = await f.person();
  const res = await api.request({
    method: 'POST',
    url: '/api/v1/auth/sign-in',
    payload: { email: p.email, password: DEFAULT_PASSWORD },
  });
  expect(res.statusCode).toBe(200);
});
