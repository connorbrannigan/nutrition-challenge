import type { Scoped } from '../scope';
import type { EmailTokenPurpose } from '../types';

// Single-use emailed links for an existing person (data-model.md email_tokens).
// Issuing runs in the person's scope; consuming a token from a link happens before anyone is
// signed in, so it lives in src/platform/email-tokens.ts.

const HOUR = 60 * 60 * 1000;
export const EMAIL_TOKEN_LIFETIME: Record<EmailTokenPurpose, number> = {
  password_reset: HOUR, // FR-023
  email_confirmation: 24 * HOUR,
  email_change: 24 * HOUR,
};

/** Issues a token, invalidating earlier unused tokens of the same purpose for the person. */
export async function issueEmailToken(
  trx: Scoped,
  input: {
    personId: string;
    purpose: EmailTokenPurpose;
    tokenHash: Buffer;
    now: Date;
    newEmail?: string;
  },
) {
  await trx
    .updateTable('email_tokens')
    .set({ used_at: input.now })
    .where('person_id', '=', input.personId)
    .where('purpose', '=', input.purpose)
    .where('used_at', 'is', null)
    .execute();
  return trx
    .insertInto('email_tokens')
    .values({
      person_id: input.personId,
      purpose: input.purpose,
      token_hash: input.tokenHash,
      new_email: input.newEmail ?? null,
      created_at: input.now,
      expires_at: new Date(input.now.getTime() + EMAIL_TOKEN_LIFETIME[input.purpose]),
    })
    .returning('id')
    .executeTakeFirstOrThrow();
}
