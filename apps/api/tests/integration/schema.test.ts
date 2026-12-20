import { randomBytes } from 'node:crypto';

import { sql } from 'kysely';

import { connect, type Database } from '../../src/db/connection.ts';
import { migrateToLatest } from '../../src/db/migrate.ts';
import { migrations } from '../../src/db/migrations.ts';
import { createTestDatabase, type TestDatabase } from '../support/db.ts';

// The database repeats the rules in data-model.md, so a bug in the code can't store bad rows.
describe('schema (data-model.md; FR-003, FR-014, FR-021)', () => {
  let database: TestDatabase;
  let admin: Database;
  let app: Database;

  beforeAll(async () => {
    database = await createTestDatabase();
    admin = connect(database.adminUrl);
    app = connect(database.url);
    await migrateToLatest(admin, migrations);
  });
  afterAll(async () => {
    await app.destroy();
    await admin.destroy();
    await database.drop();
  });

  const unique = () => randomBytes(4).toString('hex');

  const addSuperAdmin = async (db: Database, email = `${unique()}@example.com`) => {
    const { rows } = await sql<{ id: string }>`
      INSERT INTO super_admins (first_name, last_name, email, password_hash)
      VALUES ('Ada', 'Lovelace', ${email}, 'hash') RETURNING id`.execute(db);
    return rows[0]?.id ?? '';
  };
  const addGym = async (db: Database, name = `Gym ${unique()}`) => {
    const { rows } = await sql<{ id: string }>`
      INSERT INTO gyms (name) VALUES (${name}) RETURNING id`.execute(db);
    return rows[0]?.id ?? '';
  };
  const addStateChange = async (db: Database, gymId: string, by: string, from: string | null) =>
    sql`INSERT INTO gym_state_changes (gym_id, changed_by, old_state, new_state)
        VALUES (${gymId}, ${by}, ${from}, ${from === 'active' ? 'removed' : 'active'})`.execute(db);

  it('creates the five tables', async () => {
    const names = (await admin.introspection.getTables()).map((table) => table.name);
    expect(names).toEqual(
      expect.arrayContaining([
        'super_admins',
        'super_admin_sessions',
        'sign_in_failures',
        'gyms',
        'gym_state_changes',
      ]),
    );
  });

  describe('refuses rows that break the rules', () => {
    it('keeps emails trimmed, lower-case and unique', async () => {
      await expect(addSuperAdmin(admin, 'Ada@Example.com')).rejects.toThrow();
      await expect(addSuperAdmin(admin, ' ada@example.com')).rejects.toThrow();
      const email = `${unique()}@example.com`;
      await addSuperAdmin(admin, email);
      await expect(addSuperAdmin(admin, email)).rejects.toThrow();
    });

    it('limits names to 1 to 100 characters, trimmed', async () => {
      for (const name of ['', ' Ada', 'x'.repeat(101)]) {
        await expect(
          sql`INSERT INTO super_admins (first_name, last_name, email, password_hash)
              VALUES (${name}, 'Lovelace', ${`${unique()}@example.com`}, 'hash')`.execute(admin),
        ).rejects.toThrow();
      }
      await expect(addGym(admin, '')).rejects.toThrow();
      await expect(addGym(admin, ' Iron')).rejects.toThrow();
      await expect(addGym(admin, 'x'.repeat(101))).rejects.toThrow();
      await expect(addGym(admin, 'é'.repeat(100))).resolves.toBeDefined();
    });

    it('refuses a gym name that differs only in letter case', async () => {
      await addGym(admin, 'Iron Works');
      await expect(addGym(admin, 'IRON works')).rejects.toThrow();
    });

    it('refuses a state change to the same or an unknown state', async () => {
      const gymId = await addGym(admin);
      const by = await addSuperAdmin(admin);
      for (const [from, to] of [
        ['active', 'active'],
        [null, 'closed'],
        ['paused', 'active'],
      ]) {
        await expect(
          sql`INSERT INTO gym_state_changes (gym_id, changed_by, old_state, new_state)
              VALUES (${gymId}, ${by}, ${from}, ${to})`.execute(admin),
        ).rejects.toThrow();
      }
    });
  });

  it('deletes sessions with their super-admin, but keeps their gym state changes', async () => {
    const by = await addSuperAdmin(admin);
    const gymId = await addGym(admin);
    await addStateChange(admin, gymId, by, null);
    await sql`INSERT INTO super_admin_sessions (token_hash, super_admin_id, expires_at)
              VALUES (${randomBytes(32)}, ${by}, now() + interval '12 hours')`.execute(admin);

    await sql`DELETE FROM super_admins WHERE id = ${by}`.execute(admin);

    const sessions =
      await sql`SELECT 1 FROM super_admin_sessions WHERE super_admin_id = ${by}`.execute(admin);
    const changes = await sql`SELECT 1 FROM gym_state_changes WHERE changed_by = ${by}`.execute(
      admin,
    );
    expect(sessions.rows).toHaveLength(0);
    expect(changes.rows).toHaveLength(1);
  });

  describe("the API's role (research.md R11)", () => {
    it('can do what the feature needs', async () => {
      const by = await addSuperAdmin(app);
      const gymId = await addGym(app);
      await sql`UPDATE gyms SET removed_at = now() WHERE id = ${gymId}`.execute(app);
      await addStateChange(app, gymId, by, null);
      await sql`SELECT * FROM gym_state_changes`.execute(app);
      await sql`INSERT INTO super_admin_sessions (token_hash, super_admin_id, expires_at)
                VALUES (${randomBytes(32)}, ${by}, now())`.execute(app);
      await sql`DELETE FROM super_admin_sessions WHERE super_admin_id = ${by}`.execute(app);
      await sql`INSERT INTO sign_in_failures (key_hash) VALUES (${randomBytes(32)})`.execute(app);
      await sql`DELETE FROM sign_in_failures`.execute(app);
      await sql`UPDATE super_admins SET password_hash = 'new' WHERE id = ${by}`.execute(app);
      await sql`DELETE FROM super_admins WHERE id = ${by}`.execute(app);
    });

    it('cannot delete a gym', async () => {
      const gymId = await addGym(app);
      await expect(sql`DELETE FROM gyms WHERE id = ${gymId}`.execute(app)).rejects.toThrow(
        'permission denied',
      );
    });

    it('cannot change or delete a gym state change', async () => {
      const by = await addSuperAdmin(app);
      await addStateChange(app, await addGym(app), by, null);
      await expect(
        sql`UPDATE gym_state_changes SET new_state = 'removed'`.execute(app),
      ).rejects.toThrow('permission denied');
      await expect(sql`DELETE FROM gym_state_changes`.execute(app)).rejects.toThrow(
        'permission denied',
      );
    });
  });
});
