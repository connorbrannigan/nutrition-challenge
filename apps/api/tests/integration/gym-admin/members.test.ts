import { createTestApp, type TestApp } from '../../support/app';
import { createTestDatabase, type TestDatabase } from '../../support/db';
import { type Factories, factories } from '../../support/factories';

// Member management: FR-009, FR-012, FR-021.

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

async function gymWithAdmin() {
  const gym = await f.gym();
  const admin = await f.member(gym.id, 'admin', { firstName: 'Ada' });
  const { token } = await f.session(admin.id);
  const call = (method: 'GET' | 'PATCH' | 'DELETE', path = '', payload?: object) =>
    api.request({ method, url: `/api/v1/gyms/${gym.id}/members${path}`, payload, token });
  return { gym, admin, token, call };
}

it("US3-3: lists only this gym's members, with their profile", async () => {
  const { gym, admin, call } = await gymWithAdmin();
  const pat = await f.member(gym.id, 'participant', { firstName: 'Pat', lastName: 'Lee' });
  await f.member((await f.gym()).id, 'participant', { firstName: 'Elsewhere' });

  const res = await call('GET');
  expect(res.statusCode).toBe(200);
  expect(res.json()).toEqual([
    expect.objectContaining({ personId: admin.id, firstName: 'Ada', role: 'admin' }),
    {
      personId: pat.id,
      firstName: 'Pat',
      lastName: 'Lee',
      email: pat.email,
      role: 'participant',
      joinedAt: expect.any(String),
    },
  ]);
  expect((await call('GET', `/${pat.id}`)).json()).toMatchObject({ personId: pat.id });
});

it('US3-4: a role change applies on the member’s next request (FR-021)', async () => {
  const { gym, call } = await gymWithAdmin();
  const pat = await f.member(gym.id, 'participant');
  const { token } = await f.session(pat.id);
  const patListsMembers = () =>
    api.request({ method: 'GET', url: `/api/v1/gyms/${gym.id}/members`, token });

  expect((await patListsMembers()).statusCode).toBe(404);
  const res = await call('PATCH', `/${pat.id}`, { role: 'admin' });
  expect(res.statusCode).toBe(200);
  expect(res.json()).toMatchObject({ personId: pat.id, role: 'admin' });
  expect((await patListsMembers()).statusCode).toBe(200);

  await call('PATCH', `/${pat.id}`, { role: 'participant' });
  expect((await patListsMembers()).statusCode).toBe(404);
});

it('US3-5: removing a member ends only that membership', async () => {
  const { gym, call } = await gymWithAdmin();
  const other = await f.gym();
  const pat = await f.member(gym.id);
  await f.membership(other.id, pat.id);
  const { token } = await f.session(pat.id);

  expect((await call('DELETE', `/${pat.id}`)).statusCode).toBe(204);
  const me = (await api.request({ method: 'GET', url: '/api/v1/me', token })).json();
  expect(me.gyms.map((g: { gymId: string }) => g.gymId)).toEqual([other.id]);
  expect((await call('GET', `/${pat.id}`)).statusCode).toBe(404);
  expect((await call('DELETE', `/${pat.id}`)).statusCode).toBe(404);
});

describe('US3-6: the gym always keeps an admin (FR-012)', () => {
  it('refuses to demote the only admin', async () => {
    const { admin, call } = await gymWithAdmin();
    const res = await call('PATCH', `/${admin.id}`, { role: 'participant' });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ code: 'LAST_ADMIN' });
  });

  it('allows demoting an admin while another remains', async () => {
    const { gym, call } = await gymWithAdmin();
    const second = await f.member(gym.id, 'admin');
    expect((await call('PATCH', `/${second.id}`, { role: 'participant' })).statusCode).toBe(200);
  });

  it('refuses to let an admin remove themselves', async () => {
    const { gym, admin, call } = await gymWithAdmin();
    await f.member(gym.id, 'admin');
    const res = await call('DELETE', `/${admin.id}`);
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ code: 'CANNOT_REMOVE_SELF' });
  });

  it('allows removing another admin', async () => {
    const { gym, call } = await gymWithAdmin();
    const second = await f.member(gym.id, 'admin');
    expect((await call('DELETE', `/${second.id}`)).statusCode).toBe(204);
  });
});

describe('validation and authorization', () => {
  it('rejects bad ids and roles with 400', async () => {
    const { gym, call } = await gymWithAdmin();
    const pat = await f.member(gym.id);
    expect((await call('GET', '/nope')).statusCode).toBe(400);
    const bad = await call('PATCH', `/${pat.id}`, { role: 'owner' });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().fieldErrors).toHaveProperty('role');
    const res = await api.request({ method: 'GET', url: '/api/v1/gyms/nope/members' });
    expect(res.statusCode).toBe(400);
  });

  it('participants get 404 on every admin operation; signed-out callers 401', async () => {
    const { gym, admin } = await gymWithAdmin();
    const pat = await f.member(gym.id);
    const { token } = await f.session(pat.id);
    const base = `/api/v1/gyms/${gym.id}/members`;
    for (const req of [
      { method: 'GET' as const, url: base },
      { method: 'GET' as const, url: `${base}/${admin.id}` },
      { method: 'PATCH' as const, url: `${base}/${pat.id}`, payload: { role: 'admin' } },
      { method: 'DELETE' as const, url: `${base}/${admin.id}` },
    ]) {
      expect((await api.request({ ...req, token })).statusCode).toBe(404);
      expect((await api.request(req)).statusCode).toBe(401);
    }
  });

  it('a member of an inactive gym gets 404 (FR-005)', async () => {
    const gym = await f.gym({ status: 'inactive' });
    const admin = await f.member(gym.id, 'admin');
    const { token } = await f.session(admin.id);
    const res = await api.request({ method: 'GET', url: `/api/v1/gyms/${gym.id}/members`, token });
    expect(res.statusCode).toBe(404);
  });
});
