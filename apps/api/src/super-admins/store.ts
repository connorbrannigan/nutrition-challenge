import type { Database } from '../db/connection.ts';

// Super-admin accounts in the database (data-model.md SuperAdmin). Callers pass normalized emails
// and password hashes, never passwords.

export interface SuperAdmin {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
}

const UNIQUE_VIOLATION = '23505';

const columns = ['id', 'first_name as firstName', 'last_name as lastName', 'email'] as const;

export async function createSuperAdmin(
  db: Database,
  account: { firstName: string; lastName: string; email: string; passwordHash: string },
): Promise<'created' | 'email_taken'> {
  try {
    await db
      .insertInto('super_admins')
      .values({
        first_name: account.firstName,
        last_name: account.lastName,
        email: account.email,
        password_hash: account.passwordHash,
      })
      .execute();
    return 'created';
  } catch (err) {
    if ((err as { code?: string }).code === UNIQUE_VIOLATION) return 'email_taken';
    throw err;
  }
}

export function findForSignIn(
  db: Database,
  email: string,
): Promise<(SuperAdmin & { passwordHash: string }) | undefined> {
  return db
    .selectFrom('super_admins')
    .select([...columns, 'password_hash as passwordHash'])
    .where('email', '=', email)
    .executeTakeFirst();
}

/** Sets a new password and ends every session, together (FR-007). False if there's no account. */
export function setPassword(db: Database, email: string, passwordHash: string): Promise<boolean> {
  return db.transaction().execute(async (trx) => {
    const updated = await trx
      .updateTable('super_admins')
      .set({ password_hash: passwordHash })
      .where('email', '=', email)
      .returning('id')
      .executeTakeFirst();
    if (!updated) return false;
    await trx.deleteFrom('super_admin_sessions').where('super_admin_id', '=', updated.id).execute();
    return true;
  });
}

/**
 * Removes an account; its sessions go with it (foreign key). Every row is locked first, so two
 * removals at once can't both pass the count and leave no super-admin (FR-013, research.md R9).
 */
export function removeSuperAdmin(
  db: Database,
  email: string,
): Promise<'removed' | 'not_found' | 'last_one'> {
  return db.transaction().execute(async (trx) => {
    const all = await trx.selectFrom('super_admins').select(['id', 'email']).forUpdate().execute();
    const target = all.find((row) => row.email === email);
    if (!target) return 'not_found';
    if (all.length === 1) return 'last_one';
    await trx.deleteFrom('super_admins').where('id', '=', target.id).execute();
    return 'removed';
  });
}

/** Saves a super-admin's own details (FR-023). */
export async function updateProfile(
  db: Database,
  id: string,
  profile: { firstName: string; lastName: string; email: string },
): Promise<SuperAdmin | 'email_taken'> {
  try {
    const updated = await db
      .updateTable('super_admins')
      .set({ first_name: profile.firstName, last_name: profile.lastName, email: profile.email })
      .where('id', '=', id)
      .returning(columns)
      .executeTakeFirstOrThrow();
    return updated;
  } catch (err) {
    if ((err as { code?: string }).code === UNIQUE_VIOLATION) return 'email_taken';
    throw err;
  }
}

export async function findPasswordHash(db: Database, id: string): Promise<string | undefined> {
  const row = await db
    .selectFrom('super_admins')
    .select('password_hash')
    .where('id', '=', id)
    .executeTakeFirst();
  return row?.password_hash;
}

export async function setPasswordById(db: Database, id: string, passwordHash: string) {
  await db
    .updateTable('super_admins')
    .set({ password_hash: passwordHash })
    .where('id', '=', id)
    .execute();
}
