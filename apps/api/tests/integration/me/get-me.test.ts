import { createTestApp, type TestApp } from '../../support/app';
import { createTestDatabase, type TestDatabase } from '../../support/db';
import { type Factories, factories } from '../../support/factories';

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

const getMe = async (personId: string) => {
  const { token } = await f.session(personId);
  return api.request({ method: 'GET', url: '/api/v1/me', token });
};

it('returns the profile, orchestrator flag and active gyms with roles', async () => {
  const a = await f.gym({ name: 'Alpha Gym' });
  const b = await f.gym({ name: 'Beta Gym' });
  const inactive = await f.gym({ name: 'Closed Gym', status: 'inactive' });
  const p = await f.member(a.id, 'admin', { firstName: 'Robin', lastName: 'Lee' });
  await f.membership(b.id, p.id, 'participant');
  await f.membership(inactive.id, p.id, 'admin');

  const res = await getMe(p.id);

  expect(res.statusCode).toBe(200);
  expect(res.json()).toEqual({
    personId: p.id,
    profile: { firstName: 'Robin', lastName: 'Lee', email: p.email },
    isOrchestrator: false,
    gyms: [
      { gymId: a.id, name: 'Alpha Gym', role: 'admin' },
      { gymId: b.id, name: 'Beta Gym', role: 'participant' },
    ],
    lastGymId: null,
    invitations: [],
    joinRequests: [],
  });
});

it('returns lastGymId only while that gym is still one of the active gyms (FR-020)', async () => {
  const gym = await f.gym();
  const gone = await f.gym();
  const p = await f.member(gym.id, 'participant', { lastGymId: gym.id });
  const q = await f.member(gym.id, 'participant', { lastGymId: gone.id });

  expect((await getMe(p.id)).json().lastGymId).toBe(gym.id);
  expect((await getMe(q.id)).json().lastGymId).toBeNull();
});

it('US1-5: an account in no active gym gets an empty gym list', async () => {
  const p = await f.person();
  const res = await getMe(p.id);
  expect(res.json()).toMatchObject({ gyms: [], isOrchestrator: false });
});

it('reports orchestrators', async () => {
  const p = await f.person({ isOrchestrator: true });
  expect((await getMe(p.id)).json().isOrchestrator).toBe(true);
});

it('returns 401 without a session', async () => {
  const res = await api.request({ method: 'GET', url: '/api/v1/me' });
  expect(res.statusCode).toBe(401);
});
