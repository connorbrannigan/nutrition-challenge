import { hashPassword, verifyPassword } from '../../src/auth/passwords.ts';

describe('password hashing (FR-005, research.md R1)', () => {
  it('stores an argon2id PHC string with the OWASP parameters', async () => {
    expect(await hashPassword('correct horse battery')).toMatch(
      /^\$argon2id\$v=19\$m=19456,t=2,p=1\$[A-Za-z0-9+/]{22}\$[A-Za-z0-9+/]{43}$/,
    );
  });

  it('verifies the right password and refuses a wrong one', async () => {
    const stored = await hashPassword('correct horse battery');
    expect(await verifyPassword('correct horse battery', stored)).toBe(true);
    expect(await verifyPassword('correct horse batterz', stored)).toBe(false);
  });

  it('salts each hash differently', async () => {
    expect(await hashPassword('same password')).not.toBe(await hashPassword('same password'));
  });

  it('verifies with the parameters stored in the hash, so they can be raised later', async () => {
    const stored = await hashPassword('correct horse battery');
    const older = stored.replace('m=19456,t=2', 'm=19456,t=3');
    expect(await verifyPassword('correct horse battery', older)).toBe(false);
  });

  it.each(['', 'not a hash', '$argon2id$v=19$m=x,t=2,p=1$abc$def', '$bcrypt$whatever'])(
    'treats the malformed stored hash %p as a wrong password',
    async (stored) => {
      expect(await verifyPassword('anything at all', stored)).toBe(false);
    },
  );
});
