import { createTestApp, type TestApp } from '../../support/app';
import { createTestDatabase, type TestDatabase } from '../../support/db';
import { type Factories, factories } from '../../support/factories';

// Join requests from existing accounts and admin decisions: FR-038 to FR-041, FR-043.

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

async function setup() {
  const gym = await f.gym({ name: `Join Gym ${Math.random()}` });
  const admin = await f.member(gym.id, 'admin');
  const adminToken = (await f.session(admin.id)).token;
  const link = await f.joinLink(gym.id);
  const person = await f.person({ firstName: 'Quinn' });
  const token = (await f.session(person.id)).token;
  const request = (as = token) =>
    api.request({ method: 'POST', url: `/api/v1/join/${link.token}/requests`, token: as });
  const asAdmin = (method: 'GET' | 'POST', path: string) =>
    api.request({ method, url: `/api/v1/gyms/${gym.id}/join-requests${path}`, token: adminToken });
  const me = async () => (await api.request({ method: 'GET', url: '/api/v1/me', token })).json();
  return { gym, person, token, request, asAdmin, me };
}

it('US3-8: a signed-in person requests to join; duplicates and members are refused', async () => {
  const { gym, request } = await setup();
  const res = await request();
  expect(res.statusCode).toBe(201);
  expect(res.json()).toEqual({
    id: expect.any(String),
    gymName: gym.name,
    status: 'pending',
    createdAt: expect.any(String),
  });

  const again = await request();
  expect(again.statusCode).toBe(409);
  expect(again.json()).toMatchObject({ code: 'ALREADY_PENDING' });

  const member = await f.member(gym.id);
  const memberRes = await request((await f.session(member.id)).token);
  expect(memberRes.statusCode).toBe(409);
  expect(memberRes.json()).toMatchObject({ code: 'ALREADY_MEMBER' });
});

it('US3-9: a pending requester sees no gym data, only their request', async () => {
  const { gym, token, request, me } = await setup();
  await request();
  const res = await api.request({ method: 'GET', url: `/api/v1/gyms/${gym.id}/members`, token });
  expect(res.statusCode).toBe(404);
  expect((await me()).joinRequests).toEqual([
    expect.objectContaining({ gymName: gym.name, status: 'pending' }),
  ]);
  expect((await me()).gyms).toEqual([]);
});

it('US3-10 / FR-040: approving adds a participant membership and emails the requester', async () => {
  const { gym, person, request, asAdmin, me } = await setup();
  const { id } = (await request()).json();
  expect((await asAdmin('GET', '')).json()).toEqual([
    {
      id,
      personId: person.id,
      firstName: 'Quinn',
      lastName: person.last_name,
      email: person.email,
      createdAt: expect.any(String),
    },
  ]);

  expect((await asAdmin('POST', `/${id}/approve`)).statusCode).toBe(204);
  expect((await me()).gyms).toEqual([{ gymId: gym.id, name: gym.name, role: 'participant' }]);
  expect((await me()).joinRequests).toEqual([]);
  expect(api.email.to(person.email).at(-1)?.subject).toBe(`You've joined ${gym.name}`);
  expect((await asAdmin('GET', '')).json()).toEqual([]);
  expect((await asAdmin('POST', `/${id}/approve`)).statusCode).toBe(404);
});

it('approval changes nothing and returns 502 when the email cannot be sent', async () => {
  const { request, asAdmin, me } = await setup();
  const { id } = (await request()).json();
  api.email.failNext = true;
  const res = await asAdmin('POST', `/${id}/approve`);
  expect(res.statusCode).toBe(502);
  expect((await me()).gyms).toEqual([]);
  expect((await asAdmin('GET', '')).json()).toHaveLength(1);
});

it('US3-10: rejecting adds no membership, sends no email, and shows for 30 days', async () => {
  const { gym, person, request, asAdmin, me } = await setup();
  const { id } = (await request()).json();
  const sentBefore = api.email.to(person.email).length;

  expect((await asAdmin('POST', `/${id}/reject`)).statusCode).toBe(204);
  expect(api.email.to(person.email)).toHaveLength(sentBefore);
  expect((await me()).gyms).toEqual([]);
  expect((await me()).joinRequests).toEqual([
    expect.objectContaining({ id, gymName: gym.name, status: 'rejected' }),
  ]);
  expect((await asAdmin('POST', `/${id}/reject`)).statusCode).toBe(404);

  await t.platform
    .updateTable('join_requests')
    .set({ decided_at: new Date(api.clock.now.getTime() - 31 * DAY) })
    .where('id', '=', id)
    .execute();
  expect((await me()).joinRequests).toEqual([]);

  // FR-041: a rejected person may ask again.
  expect((await request()).statusCode).toBe(201);
});

it('validates ids, and only admins decide', async () => {
  const { gym, token, request, asAdmin } = await setup();
  const { id } = (await request()).json();
  expect((await asAdmin('POST', '/nope/approve')).statusCode).toBe(400);
  for (const path of ['', `/${id}/approve`, `/${id}/reject`]) {
    const method = path ? ('POST' as const) : ('GET' as const);
    const url = `/api/v1/gyms/${gym.id}/join-requests${path}`;
    expect((await api.request({ method, url, token })).statusCode).toBe(404);
    expect((await api.request({ method, url })).statusCode).toBe(401);
  }
});

it('requesting needs a session and an active link', async () => {
  const disabled = await f.joinLink((await f.gym()).id, { disabledAt: new Date() });
  const person = await f.person();
  const { token } = await f.session(person.id);
  const url = `/api/v1/join/${disabled.token}/requests`;
  expect((await api.request({ method: 'POST', url, token })).statusCode).toBe(404);
  expect(
    (await api.request({ method: 'POST', url: '/api/v1/join/short/requests', token })).statusCode,
  ).toBe(400);
  const anon = await api.request({ method: 'POST', url });
  expect(anon.statusCode).toBe(401);
});
