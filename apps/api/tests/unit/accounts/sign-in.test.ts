import { type SignInPorts, SignInService } from '../../../src/domain/accounts/sign-in';
import { RateLimitedError, UnauthenticatedError } from '../../../src/domain/errors';

const MINUTE = 60_000;

function setup(person?: Partial<{ passwordHash: string; confirmed: boolean }>) {
  const now = new Date('2026-12-01T10:00:00Z');
  const failures: Date[] = [];
  const verified: string[] = [];
  const ports: SignInPorts = {
    findPerson: async (email) =>
      email === 'pat@example.com'
        ? { id: 'p1', passwordHash: 'hash-of-right', confirmed: true, ...person }
        : undefined,
    recentFailures: async (_email, since) => failures.filter((d) => d > since),
    recordFailure: async (_email, at) => void failures.push(at),
    verifyPassword: async (hash, password) => {
      verified.push(hash);
      return hash === 'hash-of-right' && password === 'right';
    },
    dummyHash: async () => 'dummy-hash',
    createSession: async () => 's1',
    now: () => now,
  };
  return { service: new SignInService(ports), failures, verified, now };
}

it('returns the person and a new session token on success', async () => {
  const { service } = setup();
  const result = await service.signIn('pat@example.com', 'right');
  expect(result.personId).toBe('p1');
  expect(result.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
});

it('fails generically and records the failure for a wrong password', async () => {
  const { service, failures } = setup();
  await expect(service.signIn('pat@example.com', 'wrong')).rejects.toBeInstanceOf(
    UnauthenticatedError,
  );
  expect(failures).toHaveLength(1);
});

it('still verifies a password for unknown emails, to keep timing similar', async () => {
  const { service, verified, failures } = setup();
  await expect(service.signIn('ghost@example.com', 'right')).rejects.toBeInstanceOf(
    UnauthenticatedError,
  );
  expect(verified).toEqual(['dummy-hash']);
  expect(failures).toHaveLength(1);
});

it('fails generically for an unconfirmed account even with the right password', async () => {
  const { service } = setup({ confirmed: false });
  await expect(service.signIn('pat@example.com', 'right')).rejects.toThrow(
    new UnauthenticatedError('Email or password is not correct.'),
  );
});

describe('lockout window (FR-017)', () => {
  it('blocks the 6th attempt for 15 minutes from the 5th failure', async () => {
    const { service, failures, now } = setup();
    for (let i = 5; i >= 1; i--) failures.push(new Date(now.getTime() - i * MINUTE));
    // The latest failure was 1 minute ago, so 14 minutes remain.
    await expect(service.signIn('pat@example.com', 'right')).rejects.toEqual(
      new RateLimitedError(14 * 60),
    );
  });

  it('does not record attempts made while blocked (the block does not keep growing)', async () => {
    const { service, failures, now } = setup();
    for (let i = 0; i < 5; i++) failures.push(new Date(now.getTime() - MINUTE));
    await expect(service.signIn('pat@example.com', 'wrong')).rejects.toBeInstanceOf(
      RateLimitedError,
    );
    expect(failures).toHaveLength(5);
  });

  it('allows 4 recent failures', async () => {
    const { service, failures, now } = setup();
    for (let i = 0; i < 4; i++) failures.push(new Date(now.getTime() - MINUTE));
    await expect(service.signIn('pat@example.com', 'right')).resolves.toMatchObject({
      personId: 'p1',
    });
  });
});
