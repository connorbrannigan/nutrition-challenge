import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';

import { buildApp } from '../../src/app.ts';
import { connect, type Database } from '../../src/db/connection.ts';
import { expectToMatchContract } from '../support/contract.ts';
import { createTestDatabase, migrateDatabase, type TestDatabase } from '../support/db.ts';
import { addSuperAdmin, sessionCookie } from '../support/super-admin.ts';

const gyms = '/api/v1/super-admin/gyms';
const removePath = '/super-admin/gyms/{gymId}/remove';
const restorePath = '/super-admin/gyms/{gymId}/restore';

interface SignedIn {
  id: string;
  cookie: string;
}

describe('removing and restoring gyms (FR-012, FR-014, FR-021)', () => {
  let database: TestDatabase;
  let db: Database;
  let app: FastifyInstance;
  let ada: SignedIn;
  let grace: SignedIn;

  const signedIn = async (): Promise<SignedIn> => {
    const { email } = await addSuperAdmin(db);
    const { id } = await db
      .selectFrom('super_admins')
      .select('id')
      .where('email', '=', email)
      .executeTakeFirstOrThrow();
    return { id, cookie: await sessionCookie(app, email) };
  };

  beforeAll(async () => {
    database = await createTestDatabase();
    await migrateDatabase(database);
    db = connect(database.url);
    app = buildApp({ db });
    ada = await signedIn();
    grace = await signedIn();
  });
  afterAll(async () => {
    await app.close();
    await db.destroy();
    await database.drop();
  });

  // Each test starts with no gyms (as admin: the API can't delete).
  beforeEach(async () => {
    const admin = connect(database.adminUrl);
    await sql`TRUNCATE gyms, gym_state_changes`.execute(admin);
    await admin.destroy();
  });

  const add = async (name: string, who = ada) =>
    (
      await app.inject({
        method: 'POST',
        url: gyms,
        headers: { cookie: who.cookie },
        payload: { name },
      })
    ).json();
  // null: no session at all.
  const act = (action: 'remove' | 'restore', id: string, cookie: string | null = ada.cookie) =>
    app.inject({
      method: 'POST',
      url: `${gyms}/${id}/${action}`,
      headers: cookie === null ? {} : { cookie },
    });
  const names = async (status: 'active' | 'removed') =>
    (await app.inject({ url: `${gyms}?status=${status}`, headers: { cookie: ada.cookie } }))
      .json()
      .gyms.map((gym: { name: string }) => gym.name);
  const changes = () =>
    db
      .selectFrom('gym_state_changes')
      .select(['gym_id', 'changed_by', 'old_state', 'new_state', 'changed_at'])
      .orderBy('id')
      .execute();

  it('removes a gym: it leaves the active list and joins the removed list (US3-3)', async () => {
    const gym = await add('Barbell Club');
    await add('Iron Works');

    const response = await act('remove', gym.id);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ ...gym, removedAt: expect.any(String) });
    expectToMatchContract({ method: 'post', path: removePath }, response);
    expect(await names('active')).toEqual(['Iron Works']);
    expect(await names('removed')).toEqual(['Barbell Club']);
  });

  it('restores a gym, unchanged apart from its removal (US3-4)', async () => {
    const gym = await add('Barbell Club');
    await act('remove', gym.id);

    const response = await act('restore', gym.id);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(gym);
    expectToMatchContract({ method: 'post', path: restorePath }, response);
    expect(await names('active')).toEqual(['Barbell Club']);
    expect(await names('removed')).toEqual([]);
  });

  it('refuses to remove a gym already removed (US3-5)', async () => {
    const gym = await add('Barbell Club');
    await act('remove', gym.id, grace.cookie);

    const response = await act('remove', gym.id);

    expect(response.statusCode).toBe(409);
    expect(response.json().error.code).toBe('gym_already_removed');
    expectToMatchContract({ method: 'post', path: removePath }, response);
  });

  it('refuses to restore an active gym', async () => {
    const gym = await add('Barbell Club');
    const response = await act('restore', gym.id);
    expect(response.statusCode).toBe(409);
    expect(response.json().error.code).toBe('gym_already_active');
    expectToMatchContract({ method: 'post', path: restorePath }, response);
  });

  it.each([
    ['an unknown ID', '00000000-0000-4000-8000-000000000000'],
    ['an ID that is not a UUID', 'not-a-uuid'],
  ])('answers 404 for %s', async (_case, id) => {
    for (const [action, path] of [
      ['remove', removePath],
      ['restore', restorePath],
    ] as const) {
      const response = await act(action, id);
      expect(response.statusCode).toBe(404);
      expect(response.json().error.code).toBe('gym_not_found');
      expectToMatchContract({ method: 'post', path }, response);
    }
  });

  it("refuses a removed gym's name, suggesting it be restored (US3-6)", async () => {
    const gym = await add('Iron Works');
    await act('remove', gym.id);

    const response = await app.inject({
      method: 'POST',
      url: gyms,
      headers: { cookie: ada.cookie },
      payload: { name: ' IRON works ' },
    });

    expect(response.statusCode).toBe(409);
    expect(response.json().error.code).toBe('gym_name_taken_by_removed_gym');
    expect(response.json().error.message).toMatch(/removed.*restore/i);
    expectToMatchContract({ method: 'post', path: '/super-admin/gyms' }, response);
  });

  it('records each change in order, with who made it and when (US3-7)', async () => {
    const gym = await add('Barbell Club');
    const removed = (await act('remove', gym.id, ada.cookie)).json();
    await act('restore', gym.id, grace.cookie);

    const [added, removal, restoral] = await changes();

    expect(added).toMatchObject({ old_state: null, new_state: 'active', changed_by: ada.id });
    expect(removal).toEqual({
      gym_id: gym.id,
      changed_by: ada.id,
      old_state: 'active',
      new_state: 'removed',
      changed_at: new Date(removed.removedAt),
    });
    expect(restoral).toMatchObject({
      gym_id: gym.id,
      changed_by: grace.id,
      old_state: 'removed',
      new_state: 'active',
    });
    expect(Number(restoral?.changed_at)).toBeGreaterThanOrEqual(Number(removal?.changed_at));
  });

  it('records nothing for a refused change', async () => {
    const gym = await add('Barbell Club');
    await act('restore', gym.id);
    await act('remove', '00000000-0000-4000-8000-000000000000');
    await act('remove', gym.id, null);
    expect(await changes()).toHaveLength(1);
  });

  it.each([
    ['no cookie', null],
    ['an unknown session', '__Host-nc_super_admin=made-up'],
  ])('refuses both operations with %s (FR-012)', async (_case, cookie) => {
    const gym = await add('Barbell Club');
    for (const [action, path] of [
      ['remove', removePath],
      ['restore', restorePath],
    ] as const) {
      const response = await act(action, gym.id, cookie);
      expect(response.statusCode).toBe(401);
      expectToMatchContract({ method: 'post', path }, response);
    }
    expect(await names('active')).toEqual(['Barbell Club']);
  });
});
