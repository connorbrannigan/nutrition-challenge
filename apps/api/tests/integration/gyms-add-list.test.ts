import { sql } from 'kysely';
import type { FastifyInstance } from 'fastify';

import { buildApp } from '../../src/app.ts';
import { connect, type Database } from '../../src/db/connection.ts';
import { expectToMatchContract } from '../support/contract.ts';
import { createTestDatabase, migrateDatabase, type TestDatabase } from '../support/db.ts';
import { addSuperAdmin, sessionCookie } from '../support/super-admin.ts';

const gyms = '/super-admin/gyms';
const url = `/api/v1${gyms}`;

describe('adding and listing gyms (FR-012, FR-015, FR-016, FR-021)', () => {
  let database: TestDatabase;
  let db: Database;
  let app: FastifyInstance;
  let cookie: string;
  let superAdminId: string;

  beforeAll(async () => {
    database = await createTestDatabase();
    await migrateDatabase(database);
    db = connect(database.url);
    app = buildApp({ db });
    const { email } = await addSuperAdmin(db);
    cookie = await sessionCookie(app, email);
    superAdminId = (
      await db
        .selectFrom('super_admins')
        .select('id')
        .where('email', '=', email)
        .executeTakeFirstOrThrow()
    ).id;
  });
  afterAll(async () => {
    await app.close();
    await db.destroy();
    await database.drop();
  });

  // Each test empties the gyms, so lists and counts are its own (as admin: the API can't delete).
  beforeEach(async () => {
    const admin = connect(database.adminUrl);
    await sql`TRUNCATE gyms, gym_state_changes`.execute(admin);
    await admin.destroy();
  });

  const add = (name: unknown, withCookie = cookie) =>
    app.inject({ method: 'POST', url, headers: { cookie: withCookie }, payload: { name } });
  const list = (query = '') => app.inject({ url: `${url}${query}`, headers: { cookie } });
  const changes = () => db.selectFrom('gym_state_changes').selectAll().orderBy('id').execute();

  it('adds a gym, which is listed at once (US2-1)', async () => {
    const added = await add('  Iron Works ');

    expect(added.statusCode).toBe(201);
    expect(added.json()).toEqual({
      id: expect.any(String),
      name: 'Iron Works',
      createdAt: expect.any(String),
      removedAt: null,
    });
    expectToMatchContract({ method: 'post', path: gyms }, added);

    const listed = await list();
    expect(listed.json()).toEqual({ gyms: [added.json()] });
    expectToMatchContract({ method: 'get', path: gyms }, listed);
  });

  it('refuses a name already used, ignoring case and spaces (US2-2)', async () => {
    await add('Iron Works');
    const response = await add(' iron works ');
    expect(response.statusCode).toBe(409);
    expect(response.json().error.code).toBe('gym_name_taken');
    expectToMatchContract({ method: 'post', path: gyms }, response);
    expect((await list()).json().gyms).toHaveLength(1);
  });

  it.each([
    ['an empty name', '   '],
    ['a 101-character name', 'x'.repeat(101)],
    ['no name', undefined],
  ])('refuses %s (US2-3)', async (_case, name) => {
    const response = await add(name);
    expect(response.statusCode).toBe(400);
    expect(response.json().error.fields).toHaveProperty('name');
    expectToMatchContract({ method: 'post', path: gyms }, response);
  });

  it('lists active gyms by name, ignoring case, with the date added (US2-4)', async () => {
    for (const name of ['barbell Club', 'Iron Works', 'Apex', 'Zenith']) await add(name);
    await sql`UPDATE gyms SET removed_at = now() WHERE name = 'Zenith'`.execute(db);

    const response = await list();

    expect(response.json().gyms.map((gym: { name: string }) => gym.name)).toEqual([
      'Apex',
      'barbell Club',
      'Iron Works',
    ]);
    for (const gym of response.json().gyms) {
      expect(Date.parse(gym.createdAt)).toBeGreaterThan(Date.now() - 60_000);
    }
    expect(
      (await list('?status=removed')).json().gyms.map((gym: { name: string }) => gym.name),
    ).toEqual(['Zenith']);
  });

  it('refuses an unknown list filter', async () => {
    const response = await list('?status=everything');
    expect(response.statusCode).toBe(400);
    expectToMatchContract({ method: 'get', path: gyms }, response);
  });

  it('lets only one of two adds of the same name succeed', async () => {
    const answers = await Promise.all([add('Twin Peaks'), add('twin peaks')]);
    expect(answers.map((answer) => answer.statusCode).sort()).toEqual([201, 409]);
    expect(await changes()).toHaveLength(1);
  });

  it('records who added the gym, from no state to active, at the time it was added (US2-5)', async () => {
    const added = (await add('Iron Works')).json();

    expect(await changes()).toEqual([
      {
        id: expect.any(String),
        gym_id: added.id,
        changed_by: superAdminId,
        old_state: null,
        new_state: 'active',
        changed_at: new Date(added.createdAt),
      },
    ]);
  });

  it('records nothing when an add is refused', async () => {
    await add('Iron Works');
    await add('IRON WORKS');
    await add('');
    expect(await changes()).toHaveLength(1);
  });

  describe('not signed in (FR-012)', () => {
    it.each([
      ['no cookie', undefined],
      ['an unknown session', '__Host-nc_super_admin=made-up'],
    ])('refuses both operations with %s', async (_case, badCookie) => {
      const headers = badCookie === undefined ? {} : { cookie: badCookie };
      const listed = await app.inject({ url, headers });
      const added = await app.inject({
        method: 'POST',
        url,
        headers,
        payload: { name: 'Sneaky Gym' },
      });
      expect(listed.statusCode).toBe(401);
      expect(added.statusCode).toBe(401);
      expectToMatchContract({ method: 'get', path: gyms }, listed);
      expectToMatchContract({ method: 'post', path: gyms }, added);
      expect(await changes()).toHaveLength(0);
    });
  });
});
