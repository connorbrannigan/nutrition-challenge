import { checkPasswordPolicy, hashPassword, verifyPassword } from '../../../src/security/passwords';

describe('password hashing (research R8)', () => {
  it('hashes with argon2id using the OWASP parameters', async () => {
    const hash = await hashPassword('a long enough password');
    expect(hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
  });

  it('verifies the right password and rejects a wrong one', async () => {
    const hash = await hashPassword('correct horse battery');
    await expect(verifyPassword(hash, 'correct horse battery')).resolves.toBe(true);
    await expect(verifyPassword(hash, 'wrong horse battery')).resolves.toBe(false);
  });

  it('returns false for a malformed hash instead of throwing', async () => {
    await expect(verifyPassword('not-a-hash', 'anything')).resolves.toBe(false);
  });
});

describe('password policy (FR-026)', () => {
  it('accepts a 12+ character password that is not common', () => {
    expect(checkPasswordPolicy('plum-orbit-candle-9')).toBeNull();
  });

  it('rejects passwords shorter than 12 characters', () => {
    expect(checkPasswordPolicy('short-pass1')).toBe('PASSWORD_TOO_SHORT');
  });

  it('counts characters, not bytes', () => {
    expect(checkPasswordPolicy('ééééééééééé')).toBe('PASSWORD_TOO_SHORT'); // 11 chars, 22 bytes
  });

  it('rejects common passwords, ignoring case', () => {
    expect(checkPasswordPolicy('password1234')).toBe('PASSWORD_TOO_COMMON');
    expect(checkPasswordPolicy('PassWord1234')).toBe('PASSWORD_TOO_COMMON');
  });
});
