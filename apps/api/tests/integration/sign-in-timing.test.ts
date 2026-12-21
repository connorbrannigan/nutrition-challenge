import type { FastifyInstance } from 'fastify';

import { buildApp } from '../../src/app.ts';
import { connect, type Database } from '../../src/db/connection.ts';
import { createTestDatabase, migrateDatabase, type TestDatabase } from '../support/db.ts';
import { addSuperAdmin, signIn } from '../support/super-admin.ts';

// An unknown email still costs one password check, so timing doesn't reveal accounts (R5).
describe('sign-in timing (FR-009, SC-005)', () => {
  let database: TestDatabase;
  let db: Database;
  let app: FastifyInstance;

  beforeAll(async () => {
    database = await createTestDatabase();
    await migrateDatabase(database);
    db = connect(database.url);
    app = buildApp({ db });
  });
  afterAll(async () => {
    await app.close();
    await db.destroy();
    await database.drop();
  });

  const averageMs = async (attempt: () => Promise<unknown>): Promise<number> => {
    let total = 0;
    for (let i = 0; i < 10; i++) {
      const started = performance.now();
      await attempt();
      total += performance.now() - started;
    }
    return total / 10;
  };

  it('takes about as long for a wrong password as for an unknown email', async () => {
    // Fresh emails each time, so the 5-failure block never kicks in.
    const emails = await Promise.all(Array.from({ length: 10 }, () => addSuperAdmin(db)));
    await signIn(app, 'warm-up@example.com');

    let i = 0;
    const wrong = await averageMs(() => signIn(app, emails[i++]?.email ?? '', 'wrong password!'));
    let j = 0;
    const unknown = await averageMs(() =>
      signIn(app, `nobody-${j++}@example.com`, 'wrong password!'),
    );

    expect(Math.abs(wrong - unknown)).toBeLessThan(100);
  });
});
