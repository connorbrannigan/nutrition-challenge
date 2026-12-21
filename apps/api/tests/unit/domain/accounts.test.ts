import {
  normalizeEmail,
  parseEmail,
  parseNewSuperAdmin,
  parsePassword,
  parseSignIn,
} from '../../../src/domain/accounts.ts';
import { DomainError } from '../../../src/domain/errors.ts';

const valid = {
  firstName: 'Ada',
  lastName: 'Lovelace',
  email: 'ada@example.com',
  password: 'correct horse battery',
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

  it('accepts passwords of 12 to 128 characters only', () => {
    expect(() => parseNewSuperAdmin({ ...valid, password: 'x'.repeat(12) })).not.toThrow();
    expect(() => parseNewSuperAdmin({ ...valid, password: 'x'.repeat(128) })).not.toThrow();
    expect(fieldErrors(() => parsePassword('x'.repeat(11)))).toHaveProperty('password');
    expect(fieldErrors(() => parsePassword('x'.repeat(129)))).toHaveProperty('password');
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
