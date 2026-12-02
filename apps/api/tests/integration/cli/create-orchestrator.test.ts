import { bootstrapOrchestrator } from '../../../src/cli/bootstrap';
import { verifyPassword } from '../../../src/security/passwords';
import { createTestDatabase, type TestDatabase } from '../../support/db';

// FR-014: the very first orchestrator is created from the command line.

let t: TestDatabase;
beforeEach(async () => {
  t = await createTestDatabase();
});
afterEach(() => t.destroy());

const input = {
  email: 'Founder@Platform.test',
  firstName: ' Fran ',
  lastName: 'Founder',
  password: 'quiet-meadow-lantern',
};

it('creates a confirmed orchestrator when none exist', async () => {
  await expect(bootstrapOrchestrator(t.platform, input)).resolves.toEqual({ created: true });
  const p = await t.platform
    .selectFrom('people')
    .selectAll()
    .where('email', '=', 'founder@platform.test')
    .executeTakeFirstOrThrow();
  expect(p).toMatchObject({
    first_name: 'Fran',
    last_name: 'Founder',
    is_orchestrator: true,
    signup_source: 'bootstrap',
  });
  expect(p.email_confirmed_at).not.toBeNull();
  expect(await verifyPassword(p.password_hash, input.password)).toBe(true);
});

it('refuses when an orchestrator already exists', async () => {
  await bootstrapOrchestrator(t.platform, input);
  await expect(
    bootstrapOrchestrator(t.platform, { ...input, email: 'second@platform.test' }),
  ).resolves.toEqual({ created: false, reason: 'An orchestrator already exists.' });
});

it.each([
  ['a weak password', { password: 'password1234' }, 'This password is too common.'],
  ['a short password', { password: 'short' }, 'Use at least 12 characters.'],
  ['a blank name', { firstName: '  ' }, 'First and last name are required (up to 100 characters).'],
  ['an invalid email', { email: 'nope' }, 'Enter a valid email address.'],
])('rejects %s', async (_label, overrides, reason) => {
  await expect(bootstrapOrchestrator(t.platform, { ...input, ...overrides })).resolves.toEqual({
    created: false,
    reason,
  });
  expect(await t.platform.selectFrom('people').select('id').execute()).toEqual([]);
});
