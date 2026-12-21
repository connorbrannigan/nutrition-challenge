import type { FastifyInstance } from 'fastify';

import { buildApp } from '../../src/app.ts';
import { connect, type Database } from '../../src/db/connection.ts';
import { runCli } from '../support/cli.ts';
import { createTestDatabase, migrateDatabase, type TestDatabase } from '../support/db.ts';
import { addSuperAdmin, PASSWORD, sessionCookie, signIn } from '../support/super-admin.ts';

// Outputs from specs/002-super-admin/contracts/commands.md.
describe('the super-admin command (FR-004 to FR-007, FR-013)', () => {
  let database: TestDatabase;
  let db: Database;
  let app: FastifyInstance;

  beforeAll(async () => {
    database = await createTestDatabase();
    db = connect(database.url);
    await migrateDatabase(database);
    app = buildApp({ db });
  });
  afterAll(async () => {
    await app.close();
    await db.destroy();
    await database.drop();
  });

  const command = (args: string[], input = `${PASSWORD}\n`) =>
    runCli('super-admin.ts', args, { DATABASE_URL: database.url }, input);
  const create = (email: string, input?: string) =>
    command(['create', '--first-name', 'Grace', '--last-name', 'Hopper', '--email', email], input);
  const isSignedIn = async (cookie: string) =>
    (await app.inject({ url: '/api/v1/super-admin/session', headers: { cookie } })).statusCode ===
    200;

  describe('create', () => {
    it('creates an account that can sign in (US1-1)', async () => {
      const result = await create(' Grace@Example.com ');
      expect(result).toEqual({ code: 0, output: 'Super-admin grace@example.com created.\n' });
      expect((await signIn(app, 'grace@example.com')).statusCode).toBe(200);
    });

    it('refuses an email already used, in any letter case, and keeps the account (US1-7)', async () => {
      const { email } = await addSuperAdmin(db);
      const result = await create(email.toUpperCase(), 'another password here\n');
      expect(result.code).toBe(1);
      expect(result.output).toContain('A super-admin with that email already exists.');
      expect((await signIn(app, email)).statusCode).toBe(200);
    });

    it('lists every broken rule by option name', async () => {
      const result = await command(
        ['create', '--first-name', ' ', '--last-name', 'Hopper', '--email', 'not-an-email'],
        'short\n',
      );
      expect(result.code).toBe(1);
      expect(result.output).toContain('--first-name');
      expect(result.output).toContain('--email');
      expect(result.output).toContain('password');
      expect(result.output).not.toContain('--last-name');
    });

    it('never prints the password', async () => {
      const result = await create('hidden@example.com', 'a very secret phrase\n');
      expect(result.code).toBe(0);
      expect(result.output).not.toContain('secret phrase');
    });
  });

  describe('reset-password', () => {
    it('makes only the new password work and ends their sessions (US1-8)', async () => {
      const { email } = await addSuperAdmin(db);
      const cookie = await sessionCookie(app, email);

      const result = await command(['reset-password', '--email', email], 'a brand new password\n');

      expect(result).toEqual({
        code: 0,
        output: `Password changed for ${email}. Their sessions have ended.\n`,
      });
      expect(await isSignedIn(cookie)).toBe(false);
      expect((await signIn(app, email)).statusCode).toBe(401);
      expect((await signIn(app, email, 'a brand new password')).statusCode).toBe(200);
    });

    it('refuses an unknown email', async () => {
      const result = await command(['reset-password', '--email', 'nobody@example.com']);
      expect(result.code).toBe(1);
      expect(result.output).toContain('No super-admin has that email.');
    });

    it('refuses a password that breaks the rules', async () => {
      const { email } = await addSuperAdmin(db);
      const result = await command(['reset-password', '--email', email], 'short\n');
      expect(result.code).toBe(1);
      expect(result.output).toContain('password');
    });
  });

  describe('remove', () => {
    it('removes the account and ends its sessions (US1-9)', async () => {
      const { email } = await addSuperAdmin(db);
      const cookie = await sessionCookie(app, email);

      const result = await command(['remove', '--email', email], '');

      expect(result).toEqual({
        code: 0,
        output: `Super-admin ${email} removed. Their sessions have ended.\n`,
      });
      expect(await isSignedIn(cookie)).toBe(false);
      expect((await signIn(app, email)).statusCode).toBe(401);
    });

    it('refuses an unknown email', async () => {
      const result = await command(['remove', '--email', 'nobody@example.com'], '');
      expect(result.code).toBe(1);
      expect(result.output).toContain('No super-admin has that email.');
    });

    it('never removes the last super-admin (FR-013)', async () => {
      const solo = await createTestDatabase();
      try {
        await migrateDatabase(solo);
        const only = await runCli(
          'super-admin.ts',
          ['create', '--first-name', 'Only', '--last-name', 'One', '--email', 'only@example.com'],
          { DATABASE_URL: solo.url },
          `${PASSWORD}\n`,
        );
        expect(only.code).toBe(0);
        const result = await runCli('super-admin.ts', ['remove', '--email', 'only@example.com'], {
          DATABASE_URL: solo.url,
        });
        expect(result.code).toBe(1);
        expect(result.output).toContain("This is the only super-admin, so it can't be removed.");
      } finally {
        await solo.drop();
      }
    });
  });

  describe('usage', () => {
    it.each([[[]], [['explode']], [['create', '--email', 'a@b.co']], [['remove']]])(
      'explains how to use it when given %p',
      async (args) => {
        const result = await command(args);
        expect(result.code).toBe(1);
        expect(result.output).toMatch(/create --first-name/);
      },
    );

    it('names the missing setting, without values', async () => {
      const result = await runCli('super-admin.ts', ['remove', '--email', 'a@b.co'], {});
      expect(result.code).toBe(1);
      expect(result.output).toContain('DATABASE_URL is not set');
    });
  });
});
