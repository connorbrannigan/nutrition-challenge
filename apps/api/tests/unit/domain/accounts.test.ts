import {
  normalizeEmail,
  parseEmail,
  parseNewSuperAdmin,
  parsePassword,
  parsePasswordChange,
  parseProfile,
  parseSignIn,
} from '../../../src/domain/accounts.ts';
import { DomainError } from '../../../src/domain/errors.ts';

const valid = {
  firstName: 'Ada',
  lastName: 'Lovelace',
  email: 'ada@example.com',
  password: 'Correct-Horse-42',
};

/** The field messages of the DomainError that work() throws. */
function fieldErrors(work: () => unknown): Record<string, string> {
  try {
    work();
  } catch (err) {
    expect(err).toBeInstanceOf(DomainError);
    expect((err as DomainError).code).toBe('validation_failed');
    return (err as DomainError).details.fields ?? {};
  }
  throw new Error('Expected a validation error');
}

describe('super-admin account rules (FR-001, FR-002, FR-005)', () => {
  it('trims and NFC-normalizes names, and normalizes the email', () => {
    const decomposed = 'Zoe\u0301'; // "Zoé" as e + combining accent
    expect(
      parseNewSuperAdmin({ ...valid, firstName: `  ${decomposed} `, email: '  Ada@Example.COM ' }),
    ).toEqual({ ...valid, firstName: 'Zoé', email: 'ada@example.com' });
  });

  it.each(["O'Brien", 'Jean-Luc', 'van der Berg', 'Søren', '李', 'Владимир'])(
    'accepts the name %s',
    (name) => {
      expect(parseNewSuperAdmin({ ...valid, lastName: name }).lastName).toBe(name);
    },
  );

  it('counts name length in characters, not bytes: 1 to 100', () => {
    expect(() => parseNewSuperAdmin({ ...valid, firstName: '😀'.repeat(100) })).not.toThrow();
    expect(
      fieldErrors(() => parseNewSuperAdmin({ ...valid, firstName: '😀'.repeat(101) })),
    ).toHaveProperty('firstName');
    expect(fieldErrors(() => parseNewSuperAdmin({ ...valid, lastName: '   ' }))).toHaveProperty(
      'lastName',
    );
  });

  it.each([
    'ada',
    'ada@',
    '@example.com',
    'ada@example',
    'a da@example.com',
    `${'a'.repeat(250)}@x.io`,
  ])('refuses the email %s', (email) => {
    expect(fieldErrors(() => parseNewSuperAdmin({ ...valid, email }))).toHaveProperty('email');
  });

  describe('password rules (FR-005)', () => {
    const accepts = (password: string) => expect(parsePassword(password)).toBe(password);
    const refuses = (password: string) =>
      expect(fieldErrors(() => parsePassword(password))).toHaveProperty('password');

    it('accepts 12 to 128 characters with an uppercase letter, a lowercase letter and a number', () => {
      accepts('Abcdefghij12');
      accepts(`Ab1${'x'.repeat(125)}`);
      refuses('Abcdefghi12');
      refuses(`Ab1${'x'.repeat(126)}`);
    });

    it.each([
      ['no uppercase letter', 'correct-horse-42'],
      ['no lowercase letter', 'CORRECT-HORSE-42'],
      ['no number', 'Correct-Horse-Battery'],
    ])('refuses a password with %s', (_case, password) => refuses(password));

    it('allows hyphens but does not need them', () => {
      accepts('Correct-Horse-42');
      accepts('CorrectHorse42');
    });

    it.each([...'!@#$%^&*_+=.?,:;~'])('allows the symbol %s', (symbol) => {
      accepts(`CorrectHorse42${symbol}`);
    });

    it.each([
      ['a space', 'Correct Horse 42'],
      ['a double quote', 'Correct"Horse42'],
      ['a single quote', "Correct'Horse42"],
      ['a backquote', 'Correct`Horse42'],
      ['a backslash', 'Correct\\Horse42'],
      ['<', 'Correct<Horse42'],
      ['>', 'Correct>Horse42'],
      ['a slash', 'Correct/Horse42'],
      ['brackets', 'Correct(Horse)42'],
      ['an accented letter', 'Corréct-Horse-42'],
      ['a non-Latin letter', 'Correct-Лошадь-42'],
      ['a tab', 'Correct\tHorse42'],
      ['an emoji', 'Correct-Horse-42😀'],
    ])('refuses a password with %s', (_case, password) => refuses(password));

    it('explains the whole rule in its message', () => {
      try {
        parsePassword('short');
      } catch (err) {
        expect((err as DomainError).details.fields?.password).toMatch(
          /12 to 128.*uppercase.*lowercase.*number.*- ! @ # \$ % \^ & \* _ \+ = \. \? , : ; ~/s,
        );
      }
    });
  });

  it('reports every broken rule at once, without repeating the input', () => {
    const input = { firstName: '', lastName: 7, email: 'secret-ada', password: 'secret' };
    const fields = fieldErrors(() => parseNewSuperAdmin(input));
    expect(Object.keys(fields).sort()).toEqual(['email', 'firstName', 'lastName', 'password']);
    expect(JSON.stringify(fields)).not.toMatch(/secret/);
  });

  it('parses one email on its own', () => {
    expect(parseEmail(' Ada@Example.com')).toBe('ada@example.com');
    expect(fieldErrors(() => parseEmail(undefined))).toHaveProperty('email');
    expect(normalizeEmail(' A@B.co ')).toBe('a@b.co');
  });

  describe('own details (FR-023)', () => {
    it('cleans them like a new account', () => {
      expect(
        parseProfile({ firstName: ' Ada ', lastName: 'Lovelace', email: ' ADA@example.com' }),
      ).toEqual({ firstName: 'Ada', lastName: 'Lovelace', email: 'ada@example.com' });
    });

    it('reports every broken rule, and ignores anything extra', () => {
      expect(Object.keys(fieldErrors(() => parseProfile({ email: 'nope' }))).sort()).toEqual([
        'email',
        'firstName',
        'lastName',
      ]);
      expect(
        parseProfile({ firstName: 'Ada', lastName: 'L', email: 'a@b.co', password: 'x' }),
      ).toEqual({ firstName: 'Ada', lastName: 'L', email: 'a@b.co' });
      expect(() => parseProfile(null)).toThrow(DomainError);
    });
  });

  describe('password change (FR-024)', () => {
    it('needs the current password as typed and a new one that meets the rules', () => {
      expect(
        parsePasswordChange({ currentPassword: 'old one', newPassword: 'Correct-Horse-42' }),
      ).toEqual({ currentPassword: 'old one', newPassword: 'Correct-Horse-42' });
    });

    it('reports a missing current password and a weak new one together', () => {
      expect(
        Object.keys(fieldErrors(() => parsePasswordChange({ newPassword: 'weak' }))).sort(),
      ).toEqual(['currentPassword', 'newPassword']);
      expect(() => parsePasswordChange(undefined)).toThrow(DomainError);
    });
  });

  describe('sign-in body', () => {
    it('needs an email and a password, as text', () => {
      expect(parseSignIn({ email: ' Ada@Example.com ', password: 'anything' })).toEqual({
        email: 'ada@example.com',
        password: 'anything',
      });
      for (const body of [
        undefined,
        null,
        'text',
        {},
        { email: 'a@b.co' },
        { email: 1, password: 'x' },
      ]) {
        expect(() => parseSignIn(body)).toThrow(DomainError);
      }
    });

    it("doesn't check the password rules, so it doesn't reveal them", () => {
      expect(parseSignIn({ email: 'a@b.co', password: 'short' }).password).toBe('short');
    });
  });
});
