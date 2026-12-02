import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import argon2 from 'argon2';

// OWASP-recommended argon2id parameters (research R8).
const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;
const MIN_LENGTH = 12;

const commonPasswords = new Set(
  readFileSync(join(__dirname, 'common-passwords.txt'), 'utf8').split('\n').filter(Boolean),
);

export const hashPassword = (password: string): Promise<string> =>
  argon2.hash(password, ARGON2_OPTIONS);

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false; // malformed hash
  }
}

export type PasswordPolicyError = 'PASSWORD_TOO_SHORT' | 'PASSWORD_TOO_COMMON';

/** FR-026: at least 12 characters and not a commonly used password. */
export function checkPasswordPolicy(password: string): PasswordPolicyError | null {
  if ([...password].length < MIN_LENGTH) return 'PASSWORD_TOO_SHORT';
  if (commonPasswords.has(password.toLowerCase())) return 'PASSWORD_TOO_COMMON';
  return null;
}

/** What to tell the person, per policy error. */
export const PASSWORD_POLICY_MESSAGES: Record<PasswordPolicyError, string> = {
  PASSWORD_TOO_SHORT: 'Use at least 12 characters.',
  PASSWORD_TOO_COMMON: 'This password is too common.',
};
