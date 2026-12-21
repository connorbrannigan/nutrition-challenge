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

export type Profile = Omit<NewSuperAdmin, 'password'>;

export interface PasswordChange {
  currentPassword: string;
  newPassword: string;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_EMAIL = 254;

const messages = {
  firstName: 'Enter a first name of 1 to 100 characters.',
  lastName: 'Enter a last name of 1 to 100 characters.',
  email: 'Enter a valid email address.',
  password:
    'Use 12 to 128 characters, with an uppercase letter, a lowercase letter and a number. ' +
    'You can also use - ! @ # $ % ^ & * _ + = . ? , : ; ~',
  currentPassword: 'Enter your current password.',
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

// FR-005: only these characters, so a password types the same on any keyboard (research.md R1).
const PASSWORD_CHARACTERS = /^[A-Za-z0-9\-!@#$%^&*_+=.?,:;~]{12,128}$/;

function cleanPassword(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const valid =
    PASSWORD_CHARACTERS.test(raw) && /[A-Z]/.test(raw) && /[a-z]/.test(raw) && /[0-9]/.test(raw);
  return valid ? raw : null;
}

const asRecord = (body: unknown): Record<string, unknown> =>
  typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};

/** Throws every broken rule at once; otherwise returns the clean values. */
function allValid<T extends object>(
  values: { [K in keyof T]: T[K] | null },
  message: (field: keyof T) => string,
): T {
  const fields: Record<string, string> = {};
  for (const [name, value] of Object.entries(values)) {
    if (value === null) fields[name] = message(name as keyof T);
  }
  if (Object.keys(fields).length > 0) throw invalid(fields);
  return values as T;
}

export function invalid(fields: Record<string, string>): DomainError {
  return new DomainError('validation_failed', 'Check the highlighted details.', { fields });
}

/** Checks a new account, reporting every broken rule at once. Messages never echo the input. */
export function parseNewSuperAdmin(input: Record<keyof NewSuperAdmin, unknown>): NewSuperAdmin {
  return allValid<NewSuperAdmin>(
    {
      firstName: cleanName(input.firstName),
      lastName: cleanName(input.lastName),
      email: cleanEmail(input.email),
      password: cleanPassword(input.password),
    },
    (field) => messages[field as keyof NewSuperAdmin],
  );
}

/** A super-admin's own details (FR-023). Anything else in the body is ignored. */
export function parseProfile(body: unknown): Profile {
  const { firstName, lastName, email } = asRecord(body);
  return allValid<Profile>(
    { firstName: cleanName(firstName), lastName: cleanName(lastName), email: cleanEmail(email) },
    (field) => messages[field as keyof Profile],
  );
}

/** The current password is taken as typed; only the new one must meet FR-005 (FR-024). */
export function parsePasswordChange(body: unknown): PasswordChange {
  const { currentPassword, newPassword } = asRecord(body);
  return allValid<PasswordChange>(
    {
      currentPassword:
        typeof currentPassword === 'string' && currentPassword !== '' ? currentPassword : null,
      newPassword: cleanPassword(newPassword),
    },
    (field) => (field === 'newPassword' ? messages.password : messages.currentPassword),
  );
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
  const { email, password } = asRecord(body);
  const fields: Record<string, string> = {};
  if (typeof email !== 'string' || email.trim() === '') fields.email = messages.signIn;
  if (typeof password !== 'string' || password === '') fields.password = messages.signIn;
  if (Object.keys(fields).length > 0) throw invalid(fields);
  return { email: normalizeEmail(email as string), password: password as string };
}
