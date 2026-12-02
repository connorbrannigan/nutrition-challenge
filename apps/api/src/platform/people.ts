import type { PlatformDatabase } from './connection';
import { isUniqueViolation } from './errors';

/** Sign-in lookup by email, before anyone is known. Returns only what sign-in needs. */
export const findPersonForSignIn = (platform: PlatformDatabase, email: string) =>
  platform
    .selectFrom('people')
    .select(['id', 'password_hash', 'email_confirmed_at'])
    .where('email', '=', email)
    .executeTakeFirst();

export const personIdByEmail = async (platform: PlatformDatabase, email: string) =>
  (await platform.selectFrom('people').select('id').where('email', '=', email).executeTakeFirst())
    ?.id;

/**
 * Join-link sign-up (FR-037): an unconfirmed account, its pending join request and a
 * confirmation token, all or nothing. beforeCommit sends the email; if it throws, nothing is
 * saved. 'exists' if the email was registered in the meantime.
 */
export async function createJoinLinkSignUp(
  platform: PlatformDatabase,
  input: {
    gymId: string;
    email: string;
    firstName: string;
    lastName: string;
    passwordHash: string;
    tokenHash: Buffer;
    tokenExpiresAt: Date;
    now: Date;
  },
  beforeCommit: () => Promise<void>,
): Promise<'ok' | 'exists'> {
  try {
    return await platform.transaction().execute(async (trx) => {
      const person = await trx
        .insertInto('people')
        .values({
          email: input.email,
          first_name: input.firstName,
          last_name: input.lastName,
          password_hash: input.passwordHash,
          signup_source: 'join_link',
          created_at: input.now,
          updated_at: input.now,
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      await trx
        .insertInto('join_requests')
        .values({ gym_id: input.gymId, person_id: person.id, created_at: input.now })
        .execute();
      await trx
        .insertInto('email_tokens')
        .values({
          person_id: person.id,
          purpose: 'email_confirmation',
          token_hash: input.tokenHash,
          created_at: input.now,
          expires_at: input.tokenExpiresAt,
        })
        .execute();
      await beforeCommit();
      return 'ok' as const;
    });
  } catch (err) {
    if (isUniqueViolation(err, 'people_email_key')) return 'exists';
    throw err;
  }
}

/**
 * Uses an emailed confirmation link (FR-030, FR-037): confirms a join-link sign-up, or applies
 * an email change. 'email_taken' if the new address now belongs to another account; the token
 * is then left unused (the transaction rolls back).
 */
export async function confirmEmailToken(
  platform: PlatformDatabase,
  tokenHash: Buffer,
  now: Date,
): Promise<'ok' | 'invalid' | 'email_taken'> {
  try {
    return await platform.transaction().execute(async (trx) => {
      const token = await trx
        .updateTable('email_tokens')
        .set({ used_at: now })
        .where('token_hash', '=', tokenHash)
        .where('purpose', 'in', ['email_confirmation', 'email_change'])
        .where('used_at', 'is', null)
        .where('expires_at', '>', now)
        .returning(['person_id', 'new_email'])
        .executeTakeFirst();
      if (!token) return 'invalid' as const;
      await trx
        .updateTable('people')
        .set((eb) => ({
          ...(token.new_email ? { email: token.new_email } : {}),
          email_confirmed_at: eb.fn.coalesce('email_confirmed_at', eb.val(now)),
          updated_at: now,
        }))
        .where('id', '=', token.person_id)
        .execute();
      return 'ok' as const;
    });
  } catch (err) {
    if (isUniqueViolation(err, 'people_email_key')) return 'email_taken';
    throw err;
  }
}

/** For re-entering a password (email change, password change, deletion). */
export const passwordHashOf = async (platform: PlatformDatabase, personId: string) =>
  (
    await platform
      .selectFrom('people')
      .select('password_hash')
      .where('id', '=', personId)
      .executeTakeFirstOrThrow()
  ).password_hash;

/**
 * Completes a password reset (FR-023, FR-024): uses the token, sets the password and ends all
 * sessions. The emailed link proves the address, so it also confirms an unconfirmed sign-up.
 */
export const completePasswordReset = (
  platform: PlatformDatabase,
  tokenHash: Buffer,
  passwordHash: string,
  now: Date,
) =>
  platform.transaction().execute(async (trx) => {
    const token = await trx
      .updateTable('email_tokens')
      .set({ used_at: now })
      .where('token_hash', '=', tokenHash)
      .where('purpose', '=', 'password_reset')
      .where('used_at', 'is', null)
      .where('expires_at', '>', now)
      .returning('person_id')
      .executeTakeFirst();
    if (!token) return false;
    await trx
      .updateTable('people')
      .set((eb) => ({
        password_hash: passwordHash,
        email_confirmed_at: eb.fn.coalesce('email_confirmed_at', eb.val(now)),
        updated_at: now,
      }))
      .where('id', '=', token.person_id)
      .execute();
    await trx.deleteFrom('sessions').where('person_id', '=', token.person_id).execute();
    return true;
  });
