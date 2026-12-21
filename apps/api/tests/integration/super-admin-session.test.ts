import { sql } from 'kysely';
import type { FastifyInstance } from 'fastify';

import { buildApp } from '../../src/app.ts';
import { connect, type Database } from '../../src/db/connection.ts';
import { expectToMatchContract } from '../support/contract.ts';
import { createTestDatabase, migrateDatabase, type TestDatabase } from '../support/db.ts';
import {
  addSuperAdmin,
  newSource,
  PASSWORD,
  sessionCookie,
  signIn,
} from '../support/super-admin.ts';

const session = '/super-admin/session';
const url = `/api/v1${session}`;

describe('super-admin sign-in and sessions (FR-008 to FR-012)', () => {
  let database: TestDatabase;
  let db: Database;
  let admin: Database;
  let app: FastifyInstance;

  beforeAll(async () => {
    database = await createTestDatabase();
    await migrateDatabase(database);
    db = connect(database.url);
    admin = connect(database.adminUrl);
    app = buildApp({ db });
  });
  afterAll(async () => {
    await app.close();
    await db.destroy();
    await admin.destroy();
    await database.drop();
  });

  const whoAmI = (cookie?: string) =>
    app.inject({ url, headers: cookie === undefined ? {} : { cookie } });

  describe('signing in', () => {
    it('signs in with the right details and sets a secure session cookie (US1-2)', async () => {
      const account = await addSuperAdmin(db, { firstName: 'Søren' });
      const response = await signIn(app, ` ${account.email.toUpperCase()} `);

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual(account);
      expectToMatchContract({ method: 'post', path: session }, response);
      const cookie = String(response.headers['set-cookie']);
      expect(cookie).toMatch(/^__Host-nc_super_admin=[A-Za-z0-9_-]{43};/);
      for (const part of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/', 'Max-Age=43200']) {
        expect(cookie).toContain(part);
      }
    });

    it('gives a wrong password and an unknown email the same answer (US1-3)', async () => {
      const { email } = await addSuperAdmin(db);
      const wrong = await signIn(app, email, 'not the password at all');
      const unknown = await signIn(app, 'nobody@example.com');

      expect(wrong.statusCode).toBe(401);
      expect(unknown.statusCode).toBe(401);
      expect(wrong.body).toBe(unknown.body);
      expect(wrong.json().error.code).toBe('sign_in_failed');
      expect(wrong.headers['set-cookie']).toBeUndefined();
      expectToMatchContract({ method: 'post', path: session }, wrong);
    });

    it.each([undefined, {}, { email: 'a@b.co' }, { email: 3, password: 'x' }])(
      'refuses the body %p with 400',
      async (payload) => {
        const response = await app.inject({ method: 'POST', url, payload });
        expect(response.statusCode).toBe(400);
        expect(response.json().error.code).toBe('validation_failed');
        expectToMatchContract({ method: 'post', path: session }, response);
      },
    );
  });

  describe('throttling (US1-4, FR-010)', () => {
    it('blocks an email after 5 failures, even with the right password', async () => {
      const { email } = await addSuperAdmin(db);
      for (let i = 0; i < 5; i++) {
        expect((await signIn(app, email, 'wrong password!')).statusCode).toBe(401);
      }
      const blocked = await signIn(app, email);
      expect(blocked.statusCode).toBe(429);
      expect(blocked.json().error.code).toBe('too_many_attempts');
      expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(14 * 60);
      expectToMatchContract({ method: 'post', path: session }, blocked);
    });

    it('blocks unknown emails the same way, so a block reveals nothing', async () => {
      for (let i = 0; i < 5; i++) await signIn(app, 'ghost@example.com', 'wrong password!');
      expect((await signIn(app, 'ghost@example.com')).statusCode).toBe(429);
    });

    it('blocks a source after 20 failures, whatever the email', async () => {
      const source = newSource();
      const { email } = await addSuperAdmin(db);
      for (let i = 0; i < 20; i++) {
        await signIn(app, `guess-${i}@example.com`, 'wrong password!', source);
      }
      expect((await signIn(app, email, PASSWORD, source)).statusCode).toBe(429);
      expect((await signIn(app, email, PASSWORD, newSource())).statusCode).toBe(200);
    });

    it("clears an email's failures when it signs in", async () => {
      const { email } = await addSuperAdmin(db);
      for (let i = 0; i < 4; i++) await signIn(app, email, 'wrong password!');
      expect((await signIn(app, email)).statusCode).toBe(200);
      for (let i = 0; i < 4; i++) await signIn(app, email, 'wrong password!');
      expect((await signIn(app, email)).statusCode).toBe(200);
    });
  });

  describe('the session', () => {
    it('returns the signed-in super-admin', async () => {
      const account = await addSuperAdmin(db);
      const response = await whoAmI(await sessionCookie(app, account.email));
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual(account);
      expectToMatchContract({ method: 'get', path: session }, response);
    });

    const expectNotSignedIn = async (cookie?: string) => {
      const response = await whoAmI(cookie);
      expect(response.statusCode).toBe(401);
      expect(response.json().error.code).toBe('not_signed_in');
      expectToMatchContract({ method: 'get', path: session }, response);
    };

    it('refuses no cookie or an unknown token (US1-6)', async () => {
      await expectNotSignedIn();
      await expectNotSignedIn('__Host-nc_super_admin=made-up-token');
      await expectNotSignedIn('other=cookie');
    });

    it('refuses a session 12 hours after sign-in (FR-011)', async () => {
      const { email } = await addSuperAdmin(db);
      const cookie = await sessionCookie(app, email);
      await sql`UPDATE super_admin_sessions SET expires_at = now() - interval '1 second'
                WHERE super_admin_id = (SELECT id FROM super_admins WHERE email = ${email})`.execute(
        admin,
      );
      await expectNotSignedIn(cookie);
    });

    it('signs out: ends the session and clears the cookie (US1-5)', async () => {
      const { email } = await addSuperAdmin(db);
      const cookie = await sessionCookie(app, email);

      const response = await app.inject({ method: 'DELETE', url, headers: { cookie } });

      expect(response.statusCode).toBe(204);
      expect(String(response.headers['set-cookie'])).toMatch(/^__Host-nc_super_admin=;.*Max-Age=0/);
      await expectNotSignedIn(cookie);
    });

    it('signs out without a session too', async () => {
      expect((await app.inject({ method: 'DELETE', url })).statusCode).toBe(204);
    });

    it("refuses the session of an account that's been removed", async () => {
      const { email } = await addSuperAdmin(db);
      const cookie = await sessionCookie(app, email);
      await sql`DELETE FROM super_admins WHERE email = ${email}`.execute(db);
      await expectNotSignedIn(cookie);
    });
  });

  it('answers 503 without details when the database is unreachable', async () => {
    const unreachable = connect('postgres://app_user:top-secret@127.0.0.1:1/nutrition');
    const down = buildApp({ db: unreachable });
    try {
      const response = await signIn(down, 'ada@example.com');
      expect(response.statusCode).toBe(503);
      expectToMatchContract({ method: 'post', path: session }, response);
      expect(
        (await down.inject({ url, headers: { cookie: '__Host-nc_super_admin=x' } })).statusCode,
      ).toBe(503);
    } finally {
      await down.close();
      await unreachable.destroy();
    }
  });
});
