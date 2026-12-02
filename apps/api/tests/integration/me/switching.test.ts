import { createTestApp, type TestApp } from '../../support/app';
import { createTestDatabase, type TestDatabase } from '../../support/db';
import { type Factories, factories } from '../../support/factories';

// One account, two gyms with different roles: US4-2, US4-4, FR-007, FR-021.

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

it('US4-2: admin results in gym A, participant 404s in gym B', async () => {
  const a = await f.gym();
  const b = await f.gym();
  const person = await f.member(a.id, 'admin');
  await f.membership(b.id, person.id, 'participant');
  const { token } = await f.session(person.id);
  const members = (gymId: string) =>
    api.request({ method: 'GET', url: `/api/v1/gyms/${gymId}/members`, token });

  expect((await members(a.id)).statusCode).toBe(200);
  expect((await members(b.id)).statusCode).toBe(404);
});

it('US4-4: after removal from gym A, gym-A requests 404 and Me no longer lists it', async () => {
  const a = await f.gym();
  const b = await f.gym();
  const person = await f.member(a.id, 'admin');
  await f.member(a.id, 'admin');
  await f.membership(b.id, person.id, 'participant');
  const { token } = await f.session(person.id);
  await api.request({
    method: 'PUT',
    url: '/api/v1/me/current-gym',
    payload: { gymId: a.id },
    token,
  });

  await t.platform
    .deleteFrom('memberships')
    .where('gym_id', '=', a.id)
    .where('person_id', '=', person.id)
    .execute();

  const res = await api.request({ method: 'GET', url: `/api/v1/gyms/${a.id}/members`, token });
  expect(res.statusCode).toBe(404);
  const me = (await api.request({ method: 'GET', url: '/api/v1/me', token })).json();
  expect(me.gyms.map((g: { gymId: string }) => g.gymId)).toEqual([b.id]);
  expect(me.lastGymId).toBeNull();
});
