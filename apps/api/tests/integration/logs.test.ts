import type { FastifyInstance } from 'fastify';

import { buildApp } from '../../src/app.ts';
import { connect, type Database } from '../../src/db/connection.ts';
import { createTestDatabase, migrateDatabase, type TestDatabase } from '../support/db.ts';
import { memoryLog } from '../support/log.ts';
import { addSuperAdmin, newSource, PASSWORD, signIn } from '../support/super-admin.ts';

// FR-018, SC-004 (research.md R13): every operation and refusal, with the log captured, then a
// search of the log for every name, email and password the test used.

const secrets = {
  firstName: 'Philippa',
  lastName: 'Quintessa',
  email: 'philippa.quintessa@logcheck.example',
  newFirstName: 'Zebulon',
  newEmail: 'zebulon.marchetti@logcheck.example',
  wrongPassword: 'Wrong-Guess-0451',
  newPassword: 'Fresh-Secret-9137',
  weakPassword: 'weakling password',
  gymName: 'Obsidian Barbell Collective',
};

describe('the log holds no names, emails or passwords (FR-018, SC-004)', () => {
  let database: TestDatabase;
  let db: Database;
  let app: FastifyInstance;
  const log = memoryLog();

  beforeAll(async () => {
    database = await createTestDatabase();
    await migrateDatabase(database);
    db = connect(database.url);
    app = buildApp({ db, logStream: log.stream });
  });
  afterAll(async () => {
    await app.close();
    await db.destroy();
    await database.drop();
  });

  it('after every operation and refusal', async () => {
    const { email, firstName, lastName } = secrets;
    await addSuperAdmin(db, { firstName, lastName, email });
    const json = { 'content-type': 'application/json' };

    // Sign-in: wrong password, unknown email, malformed body, then right, then blocked.
    await signIn(app, email, secrets.wrongPassword);
    await signIn(app, 'nobody@logcheck.example', secrets.wrongPassword);
    await app.inject({
      method: 'POST',
      url: '/api/v1/super-admin/session',
      headers: json,
      payload: '{bad',
    });
    const source = newSource();
    for (let i = 0; i < 6; i++)
      await signIn(app, `blocked@logcheck.example`, secrets.wrongPassword, source);
    const signedIn = await signIn(app, email);
    const cookie = String(signedIn.headers['set-cookie']).split(';')[0] as string;
    const as = { cookie };

    await app.inject({ url: '/api/v1/super-admin/session', headers: as });
    await app.inject({
      method: 'PUT',
      url: '/api/v1/super-admin/profile',
      headers: as,
      payload: { firstName: secrets.newFirstName, lastName, email: secrets.newEmail },
    });
    await app.inject({
      method: 'PUT',
      url: '/api/v1/super-admin/profile',
      headers: as,
      payload: { firstName: '', lastName, email: 'not-an-email' },
    });
    await app.inject({
      method: 'POST',
      url: '/api/v1/super-admin/password',
      headers: as,
      payload: { currentPassword: secrets.wrongPassword, newPassword: secrets.newPassword },
    });
    await app.inject({
      method: 'POST',
      url: '/api/v1/super-admin/password',
      headers: as,
      payload: { currentPassword: PASSWORD, newPassword: secrets.weakPassword },
    });
    await app.inject({
      method: 'POST',
      url: '/api/v1/super-admin/password',
      headers: as,
      payload: { currentPassword: PASSWORD, newPassword: secrets.newPassword },
    });

    const gym = (
      await app.inject({
        method: 'POST',
        url: '/api/v1/super-admin/gyms',
        headers: as,
        payload: { name: secrets.gymName },
      })
    ).json();
    await app.inject({
      method: 'POST',
      url: '/api/v1/super-admin/gyms',
      headers: as,
      payload: { name: secrets.gymName },
    });
    await app.inject({
      url: `/api/v1/super-admin/gyms?status=active&page=1&gymId=${gym.id}`,
      headers: as,
    });
    await app.inject({ url: '/api/v1/super-admin/gyms?page=0', headers: as });
    await app.inject({
      method: 'POST',
      url: `/api/v1/super-admin/gyms/${gym.id}/remove`,
      headers: as,
    });
    await app.inject({
      method: 'POST',
      url: `/api/v1/super-admin/gyms/${gym.id}/remove`,
      headers: as,
    });
    await app.inject({
      method: 'POST',
      url: '/api/v1/super-admin/gyms',
      headers: as,
      payload: { name: secrets.gymName },
    });
    await app.inject({
      method: 'POST',
      url: `/api/v1/super-admin/gyms/${gym.id}/restore`,
      headers: as,
    });
    await app.inject({
      method: 'POST',
      url: '/api/v1/super-admin/gyms/not-a-uuid/restore',
      headers: as,
    });
    await app.inject({ method: 'DELETE', url: '/api/v1/super-admin/session', headers: as });
    await app.inject({ url: '/api/v1/super-admin/gyms', headers: as });

    const written = log.text();
    expect(written).toContain('"statusCode":401'); // the log really was written
    for (const [what, value] of Object.entries(secrets)) {
      expect({ what, found: written.toLowerCase().includes(value.toLowerCase()) }).toEqual({
        what,
        found: false,
      });
    }
    expect(written).not.toContain(PASSWORD);
    expect(written).not.toContain(cookie.split('=')[1]);
  });
});
