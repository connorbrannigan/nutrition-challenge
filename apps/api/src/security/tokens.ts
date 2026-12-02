import { createHash, randomBytes } from 'node:crypto';

/** SHA-256 of a token. Only hashes are stored, so a database leak gives out no live links. */
export const hashToken = (token: string): Buffer => createHash('sha256').update(token).digest();

/** A random 256-bit token (43 base64url characters) and its hash. */
export function generateToken(): { token: string; hash: Buffer } {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: hashToken(token) };
}
