import type { PlatformDatabase } from '../platform/connection';
import { checkPasswordPolicy, hashPassword, PASSWORD_POLICY_MESSAGES } from '../security/passwords';

// FR-014: the first orchestrator cannot be created by another orchestrator, so it is created
// once from the command line on the server. Refuses if any orchestrator exists.

export type BootstrapResult = { created: true } | { created: false; reason: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const validName = (name: string) => name.length >= 1 && name.length <= 100;

export async function bootstrapOrchestrator(
  platform: PlatformDatabase,
  input: { email: string; firstName: string; lastName: string; password: string },
  now = new Date(),
): Promise<BootstrapResult> {
  const email = input.email.trim();
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  if (!EMAIL.test(email) || email.length > 254) {
    return { created: false, reason: 'Enter a valid email address.' };
  }
  if (!validName(firstName) || !validName(lastName)) {
    return {
      created: false,
      reason: 'First and last name are required (up to 100 characters).',
    };
  }
  const policy = checkPasswordPolicy(input.password);
  if (policy) return { created: false, reason: PASSWORD_POLICY_MESSAGES[policy] };

  const existing = await platform
    .selectFrom('people')
    .select('id')
    .where('is_orchestrator', '=', true)
    .executeTakeFirst();
  if (existing) return { created: false, reason: 'An orchestrator already exists.' };

  await platform
    .insertInto('people')
    .values({
      email,
      first_name: firstName,
      last_name: lastName,
      password_hash: await hashPassword(input.password),
      email_confirmed_at: now,
      is_orchestrator: true,
      signup_source: 'bootstrap',
    })
    .execute();
  return { created: true };
}
