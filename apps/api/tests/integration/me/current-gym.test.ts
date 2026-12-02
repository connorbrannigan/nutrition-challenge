import { createTestApp, type TestApp } from '../../support/app';
import { createTestDatabase, type TestDatabase } from '../../support/db';
import { DEFAULT_PASSWORD, type Factories, factories } from '../../support/factories';

// Remembering the gym a person works in: FR-019, FR-020. No membership changes.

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

async function twoGymPerson() {
  const a = await f.gym();
  const b = await f.gym();
  const person = await f.member(a.id, 'admin');
  await f.membership(b.id, person.id, 'participant');
  const { token } = await f.session(person.id);
  const setCurrent = (gymId: unknown, as: string | undefined = token) =>
    api.request({ method: 'PUT', url: '/api/v1/me/current-gym', payload: { gymId }, token: as });
  return { a, b, person, setCurrent };
}

const memberships = (personId: string) =>
  t.platform
    .selectFrom('memberships')
    .select(['gym_id', 'role'])
    .where('person_id', '=', personId)
    .orderBy('gym_id')
    .execute();

it('stores the last-used gym and returns it after the next sign-in (US4-1)', async () => {
  const { b, person, setCurrent } = await twoGymPerson();
  const before = await memberships(person.id);

  expect((await setCurrent(b.id)).statusCode).toBe(204);

  const signIn = await api.request({
    method: 'POST',
    url: '/api/v1/auth/sign-in',
    payload: { email: person.email, password: DEFAULT_PASSWORD },
  });
  expect(signIn.json().lastGymId).toBe(b.id);
  expect(await memberships(person.id)).toEqual(before);
});

it('refuses a gym the person does not belong to, or an inactive one (404)', async () => {
  const { person, setCurrent } = await twoGymPerson();
  const inactive = await f.gym({ status: 'inactive' });
  await f.membership(inactive.id, person.id);
  for (const gymId of [(await f.gym()).id, inactive.id]) {
    expect((await setCurrent(gymId)).statusCode).toBe(404);
  }
  const stored = await t.platform
    .selectFrom('people')
    .select('last_gym_id')
    .where('id', '=', person.id)
    .executeTakeFirstOrThrow();
  expect(stored.last_gym_id).toBeNull();
});

it('validates the body and requires a session', async () => {
  const { a, setCurrent } = await twoGymPerson();
  const bad = await setCurrent('nope');
  expect(bad.statusCode).toBe(400);
  expect(bad.json().fieldErrors).toHaveProperty('gymId');
  expect((await setCurrent(a.id, '')).statusCode).toBe(401);
});
