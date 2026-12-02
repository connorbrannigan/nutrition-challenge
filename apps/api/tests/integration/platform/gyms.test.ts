import { createTestApp, type TestApp } from '../../support/app';
import { createTestDatabase, type TestDatabase } from '../../support/db';
import { type Factories, factories } from '../../support/factories';

let t: TestDatabase;
let f: Factories;
let api: TestApp;
let token: string;
beforeAll(async () => {
  t = await createTestDatabase();
  f = factories(t.platform);
  api = await createTestApp(t);
  token = (await f.session((await f.person({ isOrchestrator: true })).id)).token;
});
afterAll(async () => {
  await api.close();
  await t.destroy();
});

const createGym = (payload: object) =>
  api.request({ method: 'POST', url: '/api/v1/platform/gyms', payload, token });
const updateGym = (gymId: string, payload: object) =>
  api.request({ method: 'PATCH', url: `/api/v1/platform/gyms/${gymId}`, payload, token });
const meOf = async (personId: string) =>
  (
    await api.request({
      method: 'GET',
      url: '/api/v1/me',
      token: (await f.session(personId)).token,
    })
  ).json();

describe('US2-1: create a gym (FR-003, FR-004)', () => {
  it('creates an active gym with no admins yet and invites the first admin', async () => {
    const res = await createGym({ name: '  Riverside Gym ', adminEmail: 'owner@riverside.test' });

    expect(res.statusCode).toBe(201);
    expect(res.json()).toEqual({
      id: expect.any(String),
      name: 'Riverside Gym',
      status: 'active',
      adminCount: 0,
      adminEmails: [],
    });
    const [mail] = api.email.to('owner@riverside.test');
    expect(mail?.subject).toBe("You're invited to join Riverside Gym");
    expect(mail?.text).toMatch(/http:\/\/localhost:5173\/invitations\/[A-Za-z0-9_-]{43}/);
    expect(mail?.text).toContain('as an admin');
  });

  it('FR-001: refuses a name already used, ignoring case (gyms.name)', async () => {
    await createGym({ name: 'Unique Gym', adminEmail: 'a@unique.test' });
    const res = await createGym({ name: 'UNIQUE gym', adminEmail: 'b@unique.test' });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ code: 'GYM_NAME_TAKEN' });
  });

  it('saves nothing and returns 502 when the invitation email cannot be sent', async () => {
    api.email.failNext = true;
    const res = await createGym({ name: 'Mail Down Gym', adminEmail: 'x@mail.test' });
    expect(res.statusCode).toBe(502);
    expect(res.json()).toMatchObject({ code: 'EMAIL_FAILED' });
    const gyms = await t.platform.selectFrom('gyms').where('name', '=', 'Mail Down Gym').execute();
    expect(gyms).toEqual([]);
  });

  it.each([
    ['an empty name', { name: '', adminEmail: 'a@b.test' }, 'name'],
    ['a whitespace-only name', { name: '   ', adminEmail: 'a@b.test' }, 'name'],
    ['a name over 100 characters', { name: 'x'.repeat(101), adminEmail: 'a@b.test' }, 'name'],
    ['an invalid adminEmail', { name: 'Ok Gym', adminEmail: 'nope' }, 'adminEmail'],
    ['an unknown field', { name: 'Ok Gym', adminEmail: 'a@b.test', plan: 'gold' }, 'plan'],
  ])('rejects %s with 400', async (_label, payload, field) => {
    const res = await createGym(payload);
    expect(res.statusCode).toBe(400);
    expect(res.json().fieldErrors).toHaveProperty(field);
  });
});

describe('US2-2 / US2-3: rename, deactivate, reactivate (FR-003, FR-005)', () => {
  it('renames a gym and members see the new name', async () => {
    const gym = await f.gym({ name: 'Old Name' });
    const member = await f.member(gym.id);
    const res = await updateGym(gym.id, { name: 'New Name' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ id: gym.id, name: 'New Name' });
    expect((await meOf(member.id)).gyms).toEqual([
      { gymId: gym.id, name: 'New Name', role: 'participant' },
    ]);
  });

  it('refuses to rename to a name another gym uses', async () => {
    await f.gym({ name: 'Taken Name' });
    const gym = await f.gym();
    const res = await updateGym(gym.id, { name: 'taken name' });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ code: 'GYM_NAME_TAKEN' });
  });

  it('deactivating hides the gym from members and keeps its data; reactivating restores it', async () => {
    const gym = await f.gym();
    const member = await f.member(gym.id, 'admin');

    expect((await updateGym(gym.id, { status: 'inactive' })).json().status).toBe('inactive');
    expect((await meOf(member.id)).gyms).toEqual([]);
    const kept = await t.platform.selectFrom('memberships').where('gym_id', '=', gym.id).execute();
    expect(kept).toHaveLength(1);

    expect((await updateGym(gym.id, { status: 'active' })).json().status).toBe('active');
    expect((await meOf(member.id)).gyms).toHaveLength(1);
  });

  it.each([
    ['an empty object', {}],
    ['a bad status', { status: 'closed' }],
    ['a whitespace-only name', { name: ' ' }],
  ])('rejects %s with 400', async (_label, payload) => {
    const gym = await f.gym();
    expect((await updateGym(gym.id, payload)).statusCode).toBe(400);
  });

  it('returns 404 for an unknown gym', async () => {
    const res = await updateGym('00000000-0000-4000-8000-000000000000', { name: 'X' });
    expect(res.statusCode).toBe(404);
  });
});

describe('US2-4: list gyms (FR-008)', () => {
  it('shows status, admin count and admin emails, and no participant data', async () => {
    const gym = await f.gym({ name: 'Listed Gym', status: 'inactive' });
    const admin = await f.member(gym.id, 'admin', { email: 'boss@listed.test' });
    const participant = await f.member(gym.id, 'participant', { firstName: 'Secretive' });

    const res = await api.request({ method: 'GET', url: '/api/v1/platform/gyms', token });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toContainEqual({
      id: gym.id,
      name: 'Listed Gym',
      status: 'inactive',
      adminCount: 1,
      adminEmails: ['boss@listed.test'],
    });
    expect(res.body).not.toContain(participant.email);
    expect(res.body).not.toContain('Secretive');
    expect(res.body).not.toContain(admin.id);
  });
});

describe('US2-6: invite an admin to a gym that has none (FR-046)', () => {
  const invite = (gymId: string, payload: object) =>
    api.request({
      method: 'POST',
      url: `/api/v1/platform/gyms/${gymId}/admin-invitations`,
      payload,
      token,
    });

  it('invites an admin when the gym has none, replacing an earlier pending one', async () => {
    const created = (await createGym({ name: 'Adminless Gym', adminEmail: 'gone@a.test' })).json();
    const res = await invite(created.id, { email: 'new.boss@a.test' });

    expect(res.statusCode).toBe(201);
    expect(api.email.to('new.boss@a.test')).toHaveLength(1);
    const pending = await t.platform
      .selectFrom('invitations')
      .select(['email', 'role'])
      .where('gym_id', '=', created.id)
      .where('status', '=', 'pending')
      .execute();
    expect(pending).toEqual(expect.arrayContaining([{ email: 'new.boss@a.test', role: 'admin' }]));
  });

  it('re-inviting the same email replaces its pending invitation', async () => {
    const gym = await f.gym();
    await invite(gym.id, { email: 'same@a.test' });
    expect((await invite(gym.id, { email: 'same@a.test' })).statusCode).toBe(201);
    const pending = await t.platform
      .selectFrom('invitations')
      .where('gym_id', '=', gym.id)
      .where('status', '=', 'pending')
      .execute();
    expect(pending).toHaveLength(1);
  });

  it('refuses when the gym already has an admin', async () => {
    const gym = await f.gym();
    await f.member(gym.id, 'admin');
    const res = await invite(gym.id, { email: 'extra@a.test' });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ code: 'GYM_HAS_ADMIN' });
  });

  it('rejects an invalid email with 400 and an unknown gym with 404', async () => {
    const gym = await f.gym();
    expect((await invite(gym.id, { email: 'nope' })).statusCode).toBe(400);
    const unknown = await invite('00000000-0000-4000-8000-000000000000', { email: 'a@b.test' });
    expect(unknown.statusCode).toBe(404);
  });

  it('returns 502 and saves nothing when the email cannot be sent', async () => {
    const gym = await f.gym();
    api.email.failNext = true;
    expect((await invite(gym.id, { email: 'down@a.test' })).statusCode).toBe(502);
    const rows = await t.platform.selectFrom('invitations').where('gym_id', '=', gym.id).execute();
    expect(rows).toEqual([]);
  });
});
