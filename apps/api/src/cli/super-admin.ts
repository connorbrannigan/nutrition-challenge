import { parseArgs } from 'node:util';

import { hashPassword } from '../auth/passwords.ts';
import { loadDatabaseConfig } from '../config.ts';
import { connect, type Database } from '../db/connection.ts';
import { parseEmail, parseNewSuperAdmin, parsePassword } from '../domain/accounts.ts';
import { DomainError } from '../domain/errors.ts';
import { createSuperAdmin, removeSuperAdmin, setPassword } from '../super-admins/store.ts';
import { readPassword } from './prompt.ts';
import { run } from './run.ts';

// The only way to manage super-admin accounts (FR-004, FR-006, FR-007; contracts/commands.md).

const USAGE = `Use one of:
  super-admin create --first-name <name> --last-name <name> --email <address>
  super-admin reset-password --email <address>
  super-admin remove --email <address>
The password is asked for; it is never an option.`;

const OPTION_NAMES: Record<string, string> = {
  firstName: '--first-name',
  lastName: '--last-name',
  email: '--email',
  password: 'password',
};

const NO_ACCOUNT = 'No super-admin has that email.';

function readArgs(): { command: string | undefined; options: Record<string, string | undefined> } {
  try {
    const { positionals, values } = parseArgs({
      allowPositionals: true,
      options: {
        'first-name': { type: 'string' },
        'last-name': { type: 'string' },
        email: { type: 'string' },
      },
    });
    return { command: positionals[0], options: values };
  } catch {
    throw new Error(USAGE);
  }
}

const password = () =>
  readPassword({
    input: process.stdin,
    output: process.stderr,
    interactive: process.stdin.isTTY === true,
  });

/** Lists every broken rule by the option the operator typed. */
async function checked<T>(work: () => T | Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (err) {
    if (!(err instanceof DomainError) || !err.details.fields) throw err;
    const problems = Object.entries(err.details.fields).map(
      ([field, message]) => `  ${OPTION_NAMES[field] ?? field}: ${message}`,
    );
    throw new Error(`Fix these and try again:\n${problems.join('\n')}`, { cause: err });
  }
}

const commands: Record<
  string,
  (options: Record<string, string | undefined>, db: () => Database) => Promise<string>
> = {
  async create(options, db) {
    const { 'first-name': firstName, 'last-name': lastName, email } = options;
    if (firstName === undefined || lastName === undefined || email === undefined) {
      throw new Error(USAGE);
    }
    const typed = await password().catch((err: Error) => {
      if (err.message === 'No password was given.') return '';
      throw err;
    });
    const account = await checked(() =>
      parseNewSuperAdmin({ firstName, lastName, email, password: typed }),
    );
    const passwordHash = await hashPassword(account.password);
    if ((await createSuperAdmin(db(), { ...account, passwordHash })) === 'email_taken') {
      throw new Error('A super-admin with that email already exists.');
    }
    return `Super-admin ${account.email} created.`;
  },

  async 'reset-password'(options, db) {
    if (options.email === undefined) throw new Error(USAGE);
    const email = await checked(() => parseEmail(options.email));
    const newPassword = await checked(async () => parsePassword(await password()));
    if (!(await setPassword(db(), email, await hashPassword(newPassword))))
      throw new Error(NO_ACCOUNT);
    return `Password changed for ${email}. Their sessions have ended.`;
  },

  async remove(options, db) {
    if (options.email === undefined) throw new Error(USAGE);
    const email = await checked(() => parseEmail(options.email));
    const result = await removeSuperAdmin(db(), email);
    if (result === 'not_found') throw new Error(NO_ACCOUNT);
    if (result === 'last_one') {
      throw new Error("This is the only super-admin, so it can't be removed.");
    }
    return `Super-admin ${email} removed. Their sessions have ended.`;
  },
};

await run(async () => {
  const { command, options } = readArgs();
  const action = command === undefined ? undefined : commands[command];
  if (!action) throw new Error(USAGE);
  let database: Database | undefined;
  // Connect only once the input is known to be usable, so usage errors don't need settings.
  const db = () => (database ??= connect(loadDatabaseConfig(process.env).databaseUrl));
  try {
    return await action(options, db);
  } finally {
    await database?.destroy();
  }
});
