import { createTestApp, type TestApp } from '../../support/app';
import { createTestDatabase, type TestDatabase } from '../../support/db';
import { type Factories, factories } from '../../support/factories';

// Answering invitations in the app (FR-010) and leaving a gym (FR-044).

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

async function signedIn(overrides: Parameters<Factories['person']>[0] = {}) {
  const person = await f.person(overrides);
  const { token } = await f.session(person.id);
  const me = async () => (await api.request({ method: 'GET', url: '/api/v1/me', token })).json();
  const post = (url: string) => api.request({ method: 'POST', url: `/api/v1${url}`, token });
  const leave = (gymId: string) =>
    api.request({ method: 'DELETE', url: `/api/v1/me/memberships/${gymId}`, token });
  return { person, token, me, post, leave };
}

describe('invitations in the app (FR-010)', () => {
  it('lists pending invitations to the person’s email, and accepting joins the gym', async () => {
    const gym = await f.gym({ name: 'Inbox Gym' });
    const { me, post } = await signedIn({ email: 'inbox@person.test' });
    const inv = await f.invitation(gym.id, { email: 'INBOX@person.test', role: 'admin' });
    await f.invitation(gym.id, { email: 'inbox@person.test', status: 'revoked' });
    await f.invitation(gym.id, { email: 'someone@else.test' });
    await f.invitation((await f.gym()).id, {
      email: 'inbox@person.test',
      expiresAt: new Date(Date.now() - DAY),
    });

    expect((await me()).invitations).toEqual([
      { id: inv.id, gymName: 'Inbox Gym', role: 'admin', expiresAt: inv.expires_at.toISOString() },
    ]);
    expect((await post(`/me/invitations/${inv.id}/accept`)).statusCode).toBe(204);
    const after = await me();
    expect(after.invitations).toEqual([]);
    expect(after.gyms).toEqual([{ gymId: gym.id, name: 'Inbox Gym', role: 'admin' }]);
    expect(after.lastGymId).toBe(gym.id);
    expect((await post(`/me/invitations/${inv.id}/accept`)).statusCode).toBe(404);
  });

  it('declining adds no membership', async () => {
    const gym = await f.gym();
    const { person, me, post } = await signedIn();
    const inv = await f.invitation(gym.id, { email: person.email });
    expect((await post(`/me/invitations/${inv.id}/decline`)).statusCode).toBe(204);
    expect(await me()).toMatchObject({ gyms: [], invitations: [] });
  });

  it('an invitation to a different email gives 404 and changes nothing', async () => {
    const gym = await f.gym();
    const { me, post } = await signedIn();
    const inv = await f.invitation(gym.id, { email: 'other@person.test' });
    expect((await post(`/me/invitations/${inv.id}/accept`)).statusCode).toBe(404);
    expect((await post(`/me/invitations/${inv.id}/decline`)).statusCode).toBe(404);
    expect((await me()).gyms).toEqual([]);
    const row = await t.platform
      .selectFrom('invitations')
      .select('status')
      .where('id', '=', inv.id)
      .executeTakeFirstOrThrow();
    expect(row.status).toBe('pending');
  });

  it('validates ids and requires a session', async () => {
    const { post } = await signedIn();
    expect((await post('/me/invitations/nope/accept')).statusCode).toBe(400);
    const anon = await api.request({
      method: 'POST',
      url: `/api/v1/me/invitations/${crypto.randomUUID()}/decline`,
    });
    expect(anon.statusCode).toBe(401);
  });
});

describe('leaving a gym (FR-044)', () => {
  it('US3-12: a participant leaves; only that membership ends and lastGymId clears', async () => {
    const gym = await f.gym();
    const other = await f.gym();
    const { person, me, leave } = await signedIn();
    await f.membership(gym.id, person.id);
    await f.membership(other.id, person.id);
    await t.platform
      .updateTable('people')
      .set({ last_gym_id: gym.id })
      .where('id', '=', person.id)
      .execute();

    expect((await leave(gym.id)).statusCode).toBe(204);
    const after = await me();
    expect(after.gyms.map((g: { gymId: string }) => g.gymId)).toEqual([other.id]);
    expect(after.lastGymId).toBeNull();
    const stored = await t.platform
      .selectFrom('people')
      .select('last_gym_id')
      .where('id', '=', person.id)
      .executeTakeFirstOrThrow();
    expect(stored.last_gym_id).toBeNull();
  });

  it('US3-13: an admin cannot leave', async () => {
    const gym = await f.gym();
    const { person, leave } = await signedIn();
    await f.membership(gym.id, person.id, 'admin');
    const res = await leave(gym.id);
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ code: 'ADMIN_CANNOT_LEAVE' });
  });

  it('a gym the person does not belong to gives 404; bad ids 400; no session 401', async () => {
    const { leave } = await signedIn();
    expect((await leave((await f.gym()).id)).statusCode).toBe(404);
    expect((await leave('nope')).statusCode).toBe(400);
    const anon = await api.request({
      method: 'DELETE',
      url: `/api/v1/me/memberships/${crypto.randomUUID()}`,
    });
    expect(anon.statusCode).toBe(401);
  });
});
