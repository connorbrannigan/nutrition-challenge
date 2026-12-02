import { createTestApp, type TestApp } from '../../support/app';
import { createTestDatabase, type TestDatabase } from '../../support/db';
import { type Factories, factories } from '../../support/factories';

// Admins invite people by email and role: FR-009, FR-010, FR-011.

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
const linkIn = (text = '') => /\/invitations\/([A-Za-z0-9_-]{43})/.exec(text)?.[1] ?? '';

async function adminOf() {
  const gym = await f.gym({ name: `Gym ${Math.random()}` });
  const admin = await f.member(gym.id, 'admin');
  const { token } = await f.session(admin.id);
  const call = (method: 'GET' | 'POST' | 'DELETE', path = '', payload?: object) =>
    api.request({ method, url: `/api/v1/gyms/${gym.id}/invitations${path}`, payload, token });
  return { gym, admin, token, call };
}

describe('US3-1: invite by email and role (FR-009)', () => {
  it('sends an invitation and lists it with email and status', async () => {
    const { gym, call } = await adminOf();
    const res = await call('POST', '', { email: 'sam@new.test', role: 'participant' });

    expect(res.statusCode).toBe(201);
    expect(res.json()).toEqual({
      id: expect.any(String),
      email: 'sam@new.test',
      role: 'participant',
      status: 'pending',
      expiresAt: new Date(api.clock.now.getTime() + 7 * DAY).toISOString(),
    });
    const [mail] = api.email.to('sam@new.test');
    expect(mail?.subject).toBe(`You're invited to join ${gym.name}`);
    expect(linkIn(mail?.text)).not.toBe('');
    expect((await call('GET')).json()).toEqual([res.json()]);
  });

  it('rejects an invalid email or role, and unknown fields', async () => {
    const { call } = await adminOf();
    for (const [payload, field] of [
      [{ email: 'nope', role: 'participant' }, 'email'],
      [{ email: 'a@b.test', role: 'owner' }, 'role'],
      [{ email: 'a@b.test', role: 'admin', firstName: 'A' }, 'firstName'],
    ] as const) {
      const res = await call('POST', '', payload);
      expect(res.statusCode).toBe(400);
      expect(res.json().fieldErrors).toHaveProperty(field);
    }
  });

  it('saves nothing and returns 502 when the email cannot be sent (research R11)', async () => {
    const { call } = await adminOf();
    api.email.failNext = true;
    const res = await call('POST', '', { email: 'down@mail.test', role: 'participant' });
    expect(res.statusCode).toBe(502);
    expect(res.json()).toMatchObject({ code: 'EMAIL_FAILED' });
    expect((await call('GET')).json()).toEqual([]);
  });
});

describe('US3-2: inviting an existing account (FR-010)', () => {
  it('creates no membership and shows only the email, never the profile', async () => {
    const { gym, call } = await adminOf();
    const existing = await f.person({ email: 'kim@exists.test', firstName: 'Kimberly' });

    await call('POST', '', { email: 'kim@exists.test', role: 'admin' });

    const memberships = await t.platform
      .selectFrom('memberships')
      .where('person_id', '=', existing.id)
      .where('gym_id', '=', gym.id)
      .execute();
    expect(memberships).toEqual([]);
    const listed = (await call('GET')).body;
    expect(listed).toContain('kim@exists.test');
    expect(listed).not.toContain('Kimberly');
  });

  it('refuses members (409 ALREADY_MEMBER) and pending invitees (409 ALREADY_INVITED)', async () => {
    const { gym, call } = await adminOf();
    await f.member(gym.id, 'participant', { email: 'member@gym.test' });
    await f.invitation(gym.id, { email: 'pending@gym.test' });

    const member = await call('POST', '', { email: 'MEMBER@gym.test', role: 'admin' });
    expect(member.statusCode).toBe(409);
    expect(member.json()).toMatchObject({ code: 'ALREADY_MEMBER' });
    const pending = await call('POST', '', { email: 'pending@gym.test', role: 'admin' });
    expect(pending.statusCode).toBe(409);
    expect(pending.json()).toMatchObject({ code: 'ALREADY_INVITED' });
  });

  it('replaces an expired invitation with a new one', async () => {
    const { gym, call } = await adminOf();
    const old = await f.invitation(gym.id, {
      email: 'late@gym.test',
      expiresAt: new Date(Date.now() - DAY),
    });
    expect((await call('GET')).json()).toEqual([expect.objectContaining({ status: 'expired' })]);

    const res = await call('POST', '', { email: 'late@gym.test', role: 'participant' });
    expect(res.statusCode).toBe(201);
    const statuses = Object.fromEntries(
      (await call('GET'))
        .json()
        .map((i: { id: string; status: string }) => [i.id === old.id ? 'old' : 'new', i.status]),
    );
    expect(statuses).toEqual({ new: 'pending', old: 'revoked' });
  });
});

describe('FR-011: resend and revoke', () => {
  it('resend issues a new link and expiry; the old link stops working', async () => {
    const { gym, call } = await adminOf();
    const inv = await f.invitation(gym.id, { expiresAt: new Date(Date.now() - DAY) });

    const res = await call('POST', `/${inv.id}/resend`);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      status: 'pending',
      expiresAt: new Date(api.clock.now.getTime() + 7 * DAY).toISOString(),
    });
    const newToken = linkIn(api.email.to(inv.email).at(-1)?.text);
    expect(newToken).not.toBe(inv.token);
    const old = await api.request({ method: 'GET', url: `/api/v1/invitations/${inv.token}` });
    expect(old.statusCode).toBe(404);
    const fresh = await api.request({ method: 'GET', url: `/api/v1/invitations/${newToken}` });
    expect(fresh.statusCode).toBe(200);
  });

  it('cannot resend or revoke an invitation that was already answered', async () => {
    const { gym, call } = await adminOf();
    const accepted = await f.invitation(gym.id, { status: 'accepted' });
    expect((await call('POST', `/${accepted.id}/resend`)).statusCode).toBe(404);
    expect((await call('DELETE', `/${accepted.id}`)).statusCode).toBe(404);
  });

  it('resend returns 502 and keeps the old link when the email cannot be sent', async () => {
    const { gym, call } = await adminOf();
    const inv = await f.invitation(gym.id);
    api.email.failNext = true;
    expect((await call('POST', `/${inv.id}/resend`)).statusCode).toBe(502);
    const old = await api.request({ method: 'GET', url: `/api/v1/invitations/${inv.token}` });
    expect(old.statusCode).toBe(200);
  });

  it('revoke makes the link stop working', async () => {
    const { gym, call } = await adminOf();
    const inv = await f.invitation(gym.id);
    expect((await call('DELETE', `/${inv.id}`)).statusCode).toBe(204);
    const link = await api.request({ method: 'GET', url: `/api/v1/invitations/${inv.token}` });
    expect(link.statusCode).toBe(404);
    expect((await call('GET')).json()).toEqual([expect.objectContaining({ status: 'revoked' })]);
  });

  it('rejects a malformed invitation id with 400', async () => {
    const { call } = await adminOf();
    expect((await call('POST', '/not-a-uuid/resend')).statusCode).toBe(400);
    expect((await call('DELETE', '/not-a-uuid')).statusCode).toBe(400);
  });
});

describe('authorization', () => {
  it('participants and signed-out callers cannot manage invitations', async () => {
    const { gym } = await adminOf();
    const participant = await f.member(gym.id, 'participant');
    const { token } = await f.session(participant.id);
    const url = `/api/v1/gyms/${gym.id}/invitations`;

    expect((await api.request({ method: 'GET', url, token })).statusCode).toBe(404);
    const post = { method: 'POST' as const, url, payload: { email: 'x@y.test', role: 'admin' } };
    expect((await api.request({ ...post, token })).statusCode).toBe(404);
    expect((await api.request(post)).statusCode).toBe(401);
  });
});
