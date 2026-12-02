import { runCleanup } from '../../../src/platform/cleanup';
import { generateToken } from '../../../src/security/tokens';
import { createTestDatabase, type TestDatabase } from '../../support/db';
import { type Factories, factories } from '../../support/factories';

// The hourly cleanup: FR-045, research R12.

let t: TestDatabase;
let f: Factories;
beforeAll(async () => {
  t = await createTestDatabase();
  f = factories(t.platform);
});
afterAll(() => t.destroy());

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const now = new Date();
const ago = (ms: number) => new Date(now.getTime() - ms);
const exists = async (
  table: 'people' | 'sessions' | 'email_tokens' | 'join_requests',
  id: string,
) => !!(await t.platform.selectFrom(table).select('id').where('id', '=', id).executeTakeFirst());

async function token(personId: string, values: { used_at?: Date; expires_at: Date }) {
  return t.platform
    .insertInto('email_tokens')
    .values({
      person_id: personId,
      purpose: 'password_reset',
      token_hash: generateToken().hash,
      ...values,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
}

it('deletes stale unconfirmed join-link accounts and their requests, keeping the rest', async () => {
  const gym = await f.gym();
  const stale = await f.person({
    confirmed: false,
    signupSource: 'join_link',
    createdAt: ago(8 * DAY),
  });
  const staleRequest = await f.joinRequest(gym.id, stale.id);
  const recent = await f.person({
    confirmed: false,
    signupSource: 'join_link',
    createdAt: ago(6 * DAY),
  });
  const confirmed = await f.person({ signupSource: 'join_link', createdAt: ago(30 * DAY) });
  const invited = await f.person({
    confirmed: false,
    signupSource: 'invitation',
    createdAt: ago(30 * DAY),
  });

  await runCleanup(t.platform, now);

  expect(await exists('people', stale.id)).toBe(false);
  expect(await exists('join_requests', staleRequest.id)).toBe(false);
  for (const kept of [recent, confirmed, invited])
    expect(await exists('people', kept.id)).toBe(true);
});

it('purges expired sessions, used or expired tokens, and old auth attempts', async () => {
  const p = await f.person();
  const idle = await f.session(p.id, { lastSeenAt: ago(8 * DAY) });
  const old = await f.session(p.id, { createdAt: ago(31 * DAY), lastSeenAt: ago(HOUR) });
  const live = await f.session(p.id);
  const used = await token(p.id, {
    used_at: ago(HOUR),
    expires_at: new Date(now.getTime() + HOUR),
  });
  const expired = await token(p.id, { expires_at: ago(HOUR) });
  const valid = await token(p.id, { expires_at: new Date(now.getTime() + HOUR) });
  await t.platform
    .insertInto('auth_attempts')
    .values([
      { kind: 'sign_in_failure', email: 'old@x.test', created_at: ago(25 * HOUR) },
      { kind: 'sign_in_failure', email: 'new@x.test', created_at: ago(HOUR) },
    ])
    .execute();

  await runCleanup(t.platform, now);

  expect(await exists('sessions', idle.id)).toBe(false);
  expect(await exists('sessions', old.id)).toBe(false);
  expect(await exists('sessions', live.id)).toBe(true);
  expect(await exists('email_tokens', used.id)).toBe(false);
  expect(await exists('email_tokens', expired.id)).toBe(false);
  expect(await exists('email_tokens', valid.id)).toBe(true);
  const attempts = await t.platform.selectFrom('auth_attempts').select('email').execute();
  expect(attempts).toEqual([{ email: 'new@x.test' }]);
});
