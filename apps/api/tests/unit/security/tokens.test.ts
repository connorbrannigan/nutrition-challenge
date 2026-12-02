import { generateToken, hashToken } from '../../../src/security/tokens';

describe('tokens', () => {
  it('generates a 256-bit token as 43 base64url characters', () => {
    const { token } = generateToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(token, 'base64url')).toHaveLength(32);
  });

  it('generates a different token every time', () => {
    expect(generateToken().token).not.toBe(generateToken().token);
  });

  it('returns the SHA-256 hash of the token alongside it', () => {
    const { token, hash } = generateToken();
    expect(hash).toEqual(hashToken(token));
    expect(hash).toHaveLength(32);
  });

  it('hashes deterministically and never returns the token itself', () => {
    const hash = hashToken('abc');
    expect(hash).toEqual(hashToken('abc'));
    expect(hash.toString('hex')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
});
