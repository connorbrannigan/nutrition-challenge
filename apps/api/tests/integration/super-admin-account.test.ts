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

const profile = '/super-admin/profile';
const password = '/super-admin/password';

describe("a super-admin's own account (FR-023, FR-024)", () => {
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

  const putProfile = (cookie: string | undefined, payload: unknown) =>
    app.inject({
      method: 'PUT',
      url: `/api/v1${profile}`,
      headers: cookie === undefined ? {} : { cookie },
      payload: payload as object,
    });
  const changePassword = (cookie: string | undefined, payload: unknown, source = newSource()) =>
    app.inject({
      method: 'POST',
      url: `/api/v1${password}`,
      headers: { 'x-forwarded-for': source, ...(cookie === undefined ? {} : { cookie }) },
      payload: payload as object,
    });
  const isSignedIn = async (cookie: string) =>
    (await app.inject({ url: '/api/v1/super-admin/session', headers: { cookie } })).statusCode ===
    200;

  describe('own details', () => {
    it('saves them, and the new email signs in (US1-11)', async () => {
      const { email } = await addSuperAdmin(db);
      const cookie = await sessionCookie(app, email);
      const changed = { firstName: 'Augusta', lastName: 'King', email: `new-${email}` };

      const response = await putProfile(cookie, {
        ...changed,
        email: ` ${changed.email.toUpperCase()}`,
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual(changed);
      expectToMatchContract({ method: 'put', path: profile }, response);
      expect(await isSignedIn(cookie)).toBe(true);
      expect((await signIn(app, changed.email)).statusCode).toBe(200);
      expect((await signIn(app, email)).statusCode).toBe(401);
    });

    it("refuses another super-admin's email, in any letter case (US1-12)", async () => {
      const me = await addSuperAdmin(db);
      const other = await addSuperAdmin(db);
      const cookie = await sessionCookie(app, me.email);

      const response = await putProfile(cookie, { ...me, email: other.email.toUpperCase() });

      expect(response.statusCode).toBe(409);
      expect(response.json().error.code).toBe('email_taken');
      expectToMatchContract({ method: 'put', path: profile }, response);
      expect((await signIn(app, me.email)).statusCode).toBe(200);
    });

    it('keeps its own email when only the name changes', async () => {
      const me = await addSuperAdmin(db);
      const cookie = await sessionCookie(app, me.email);
      expect((await putProfile(cookie, { ...me, firstName: 'Ada Augusta' })).statusCode).toBe(200);
    });

    it('refuses details that break the rules', async () => {
      const me = await addSuperAdmin(db);
      const cookie = await sessionCookie(app, me.email);
      const response = await putProfile(cookie, { firstName: '', lastName: 'L', email: 'nope' });
      expect(response.statusCode).toBe(400);
      expect(Object.keys(response.json().error.fields).sort()).toEqual(['email', 'firstName']);
      expectToMatchContract({ method: 'put', path: profile }, response);
    });

    it('refuses anyone not signed in', async () => {
      const response = await putProfile(undefined, {
        firstName: 'A',
        lastName: 'B',
        email: 'a@b.co',
      });
      expect(response.statusCode).toBe(401);
      expectToMatchContract({ method: 'put', path: profile }, response);
    });
  });

  describe('own password', () => {
    it('changes it, ends other sessions and keeps this one (US1-13)', async () => {
      const { email } = await addSuperAdmin(db);
      const here = await sessionCookie(app, email);
      const elsewhere = await sessionCookie(app, email);

      const response = await changePassword(here, {
        currentPassword: PASSWORD,
        newPassword: 'Brand-New-Pass-7',
      });

      expect(response.statusCode).toBe(204);
      expect(await isSignedIn(here)).toBe(true);
      expect(await isSignedIn(elsewhere)).toBe(false);
      expect((await signIn(app, email)).statusCode).toBe(401);
      expect((await signIn(app, email, 'Brand-New-Pass-7')).statusCode).toBe(200);
    });

    it('refuses a wrong current password, and counts it toward the block (US1-14)', async () => {
      const { email } = await addSuperAdmin(db);
      const cookie = await sessionCookie(app, email);
      const wrong = { currentPassword: 'not my password', newPassword: 'Brand-New-Pass-7' };

      for (let i = 0; i < 5; i++) {
        const response = await changePassword(cookie, wrong);
        expect(response.statusCode).toBe(400);
        expect(response.json().error.fields).toHaveProperty('currentPassword');
        expectToMatchContract({ method: 'post', path: password }, response);
      }
      const blocked = await changePassword(cookie, { ...wrong, currentPassword: PASSWORD });
      expect(blocked.statusCode).toBe(429);
      expect(blocked.headers['retry-after']).toBeDefined();
      expectToMatchContract({ method: 'post', path: password }, blocked);
      expect((await signIn(app, email)).statusCode).toBe(429);
    });

    it('refuses a new password that breaks the rules, and changes nothing (US1-14)', async () => {
      const { email } = await addSuperAdmin(db);
      const cookie = await sessionCookie(app, email);
      const response = await changePassword(cookie, {
        currentPassword: PASSWORD,
        newPassword: 'no capitals or numbers',
      });
      expect(response.statusCode).toBe(400);
      expect(response.json().error.fields).toHaveProperty('newPassword');
      expect((await signIn(app, email)).statusCode).toBe(200);
    });

    it('refuses anyone not signed in', async () => {
      const response = await changePassword(undefined, {
        currentPassword: PASSWORD,
        newPassword: 'Brand-New-Pass-7',
      });
      expect(response.statusCode).toBe(401);
      expectToMatchContract({ method: 'post', path: password }, response);
    });
  });
});
