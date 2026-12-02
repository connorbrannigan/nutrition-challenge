import { createTestApp, type TestApp } from '../../support/app';
import { createTestDatabase, type TestDatabase } from '../../support/db';
import { type Factories, factories } from '../../support/factories';

// Who may see a profile: US6-5, FR-008, FR-031.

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

it('an admin of the gym sees the profile; an admin of another gym gets 404', async () => {
  const gym = await f.gym();
  const pat = await f.member(gym.id, 'participant', { firstName: 'Patience' });
  const admin = await f.member(gym.id, 'admin');
  const outsider = await f.member((await f.gym()).id, 'admin');
  const url = `/api/v1/gyms/${gym.id}/members/${pat.id}`;

  const own = await api.request({ method: 'GET', url, token: (await f.session(admin.id)).token });
  expect(own.json()).toMatchObject({ firstName: 'Patience', email: pat.email });
  const other = await api.request({
    method: 'GET',
    url,
    token: (await f.session(outsider.id)).token,
  });
  expect(other.statusCode).toBe(404);
});

it('the contract has no way for an admin to edit a member’s profile', async () => {
  const gym = await f.gym();
  const pat = await f.member(gym.id);
  const admin = await f.member(gym.id, 'admin');
  const res = await api.request({
    method: 'PATCH',
    url: `/api/v1/gyms/${gym.id}/members/${pat.id}`,
    payload: { firstName: 'Hacked' },
    token: (await f.session(admin.id)).token,
  });
  expect(res.statusCode).toBe(400); // only { role } is accepted
});

it('orchestrators never receive member names through platform endpoints (FR-008)', async () => {
  const gym = await f.gym();
  await f.member(gym.id, 'admin', { firstName: 'Zebulon', lastName: 'Quasar' });
  await f.member(gym.id, 'participant', { firstName: 'Xanthe', lastName: 'Umbra' });
  const orchestrator = await f.person({ isOrchestrator: true });
  const { token } = await f.session(orchestrator.id);

  const gyms = await api.request({ method: 'GET', url: '/api/v1/platform/gyms', token });
  for (const name of ['Zebulon', 'Quasar', 'Xanthe', 'Umbra']) {
    expect(gyms.body).not.toContain(name);
  }
});
