import { createTestApp, type TestApp } from '../../support/app';
import { createTestDatabase, type TestDatabase } from '../../support/db';
import { type Factories, factories } from '../../support/factories';

// One profile across all gyms: FR-027 to FR-029.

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

const update = (payload: object, token?: string) =>
  api.request({ method: 'PATCH', url: '/api/v1/me/profile', payload, token });

it('US6-1: a name change shows in every gym', async () => {
  const a = await f.gym();
  const b = await f.gym();
  const person = await f.member(a.id, 'participant', { firstName: 'Sam', lastName: 'Old' });
  await f.membership(b.id, person.id);
  const { token } = await f.session(person.id);

  const res = await update({ lastName: '  New ' }, token);
  expect(res.statusCode).toBe(200);
  expect(res.json()).toEqual({ firstName: 'Sam', lastName: 'New', email: person.email });

  for (const gymId of [a.id, b.id]) {
    const admin = await f.member(gymId, 'admin');
    const { token: adminToken } = await f.session(admin.id);
    const member = await api.request({
      method: 'GET',
      url: `/api/v1/gyms/${gymId}/members/${person.id}`,
      token: adminToken,
    });
    expect(member.json()).toMatchObject({ firstName: 'Sam', lastName: 'New' });
  }
});

it.each([
  ['an empty first name', { firstName: '' }, 'firstName'],
  ['a whitespace-only last name', { lastName: '   ' }, 'lastName'],
  ['a first name over 100 characters', { firstName: 'x'.repeat(101) }, 'firstName'],
  ['an email (changed through email-change)', { email: 'a@b.test' }, 'email'],
])('US6-2 / FR-028: rejects %s with a per-field error', async (_label, payload, field) => {
  const person = await f.person();
  const { token } = await f.session(person.id);
  const res = await update(payload, token);
  expect(res.statusCode).toBe(400);
  expect(res.json().fieldErrors).toHaveProperty(field);
});

it('rejects an empty change and requires a session', async () => {
  const { token } = await f.session((await f.person()).id);
  expect((await update({}, token)).statusCode).toBe(400);
  expect((await update({ firstName: 'A' })).statusCode).toBe(401);
});

it('changes only the caller’s own profile', async () => {
  const other = await f.person({ firstName: 'Other' });
  const { token } = await f.session((await f.person()).id);
  await update({ firstName: 'Changed' }, token);
  const row = await t.platform
    .selectFrom('people')
    .select('first_name')
    .where('id', '=', other.id)
    .executeTakeFirstOrThrow();
  expect(row.first_name).toBe('Other');
});
