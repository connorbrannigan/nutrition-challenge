import { DomainError } from './errors.ts';

// Rules from specs/002-super-admin/data-model.md (SuperAdmin) and FR-001, FR-002, FR-005.

export interface NewSuperAdmin {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}

export interface SignInDetails {
  email: string;
  password: string;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_EMAIL = 254;

const messages = {
  firstName: 'Enter a first name of 1 to 100 characters.',
  lastName: 'Enter a last name of 1 to 100 characters.',
  email: 'Enter a valid email address.',
  password: 'Use a password of 12 to 128 characters.',
  signIn: 'Enter your email and password.',
};

/** Code points, so "é" and "😀" each count as one character. */
export const characterCount = (text: string): number => [...text].length;

export const normalizeEmail = (raw: string): string => raw.trim().toLowerCase();

/** Trimmed and NFC-normalized, or null if it breaks the 1-to-100-character rule. */
export function cleanName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.trim().normalize('NFC');
  const length = characterCount(name);
  return length >= 1 && length <= 100 ? name : null;
}

function cleanEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const email = normalizeEmail(raw);
  return email.length <= MAX_EMAIL && EMAIL.test(email) ? email : null;
}

function cleanPassword(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const length = characterCount(raw);
  return length >= 12 && length <= 128 ? raw : null;
}

export function invalid(fields: Record<string, string>): DomainError {
  return new DomainError('validation_failed', 'Check the highlighted details.', { fields });
}

/** Checks a new account, reporting every broken rule at once. Messages never echo the input. */
export function parseNewSuperAdmin(input: Record<keyof NewSuperAdmin, unknown>): NewSuperAdmin {
  const values = {
    firstName: cleanName(input.firstName),
    lastName: cleanName(input.lastName),
    email: cleanEmail(input.email),
    password: cleanPassword(input.password),
  };
  const fields: Record<string, string> = {};
  for (const [name, value] of Object.entries(values)) {
    if (value === null) fields[name] = messages[name as keyof NewSuperAdmin];
  }
  if (Object.keys(fields).length > 0) throw invalid(fields);
  return values as NewSuperAdmin;
}

export function parseEmail(raw: unknown): string {
  const email = cleanEmail(raw);
  if (email === null) throw invalid({ email: messages.email });
  return email;
}

export function parsePassword(raw: unknown): string {
  const password = cleanPassword(raw);
  if (password === null) throw invalid({ password: messages.password });
  return password;
}

/**
 * Only checks that both are present. The password rules aren't applied, so sign-in reveals
 * nothing about them; a wrong one simply fails.
 */
export function parseSignIn(body: unknown): SignInDetails {
  const { email, password } = (typeof body === 'object' && body !== null ? body : {}) as Record<
    string,
    unknown
  >;
  const fields: Record<string, string> = {};
  if (typeof email !== 'string' || email.trim() === '') fields.email = messages.signIn;
  if (typeof password !== 'string' || password === '') fields.password = messages.signIn;
  if (Object.keys(fields).length > 0) throw invalid(fields);
  return { email: normalizeEmail(email as string), password: password as string };
}
