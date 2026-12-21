import {
  loadApiConfig,
  loadDatabaseConfig,
  loadEmailConfig,
  loadMigrationConfig,
} from '../../src/config.ts';

const valid = {
  DATABASE_URL: 'postgres://app_user:db-secret@localhost:5433/nutrition',
  DATABASE_ADMIN_URL: 'postgres://postgres:admin-secret@localhost:5433/nutrition',
  SMTP_URL: 'smtps://user:mail-secret@smtp.example.com:465',
  EMAIL_FROM: 'Nutrition Challenge <no-reply@example.com>',
};

describe('settings (FR-007, FR-008)', () => {
  it('returns the settings each program needs', () => {
    const email = { smtpUrl: valid.SMTP_URL, from: valid.EMAIL_FROM };
    expect(loadApiConfig(valid)).toEqual({ databaseUrl: valid.DATABASE_URL, email });
    expect(loadEmailConfig(valid)).toEqual(email);
    expect(loadMigrationConfig(valid)).toEqual({ databaseAdminUrl: valid.DATABASE_ADMIN_URL });
    expect(loadDatabaseConfig(valid)).toEqual({ databaseUrl: valid.DATABASE_URL });
  });

  it('lets the super-admin command run without email settings', () => {
    expect(() => loadDatabaseConfig({ DATABASE_URL: valid.DATABASE_URL })).not.toThrow();
  });

  it('does not ask the API for the admin connection', () => {
    expect(() => loadApiConfig({ ...valid, DATABASE_ADMIN_URL: undefined })).not.toThrow();
  });

  it.each([
    ['DATABASE_URL', loadApiConfig],
    ['SMTP_URL', loadApiConfig],
    ['EMAIL_FROM', loadApiConfig],
    ['SMTP_URL', loadEmailConfig],
    ['EMAIL_FROM', loadEmailConfig],
    ['DATABASE_ADMIN_URL', loadMigrationConfig],
    ['DATABASE_URL', loadDatabaseConfig],
  ])('names %s when it is missing or empty', (name, load) => {
    expect(() => load({ ...valid, [name]: undefined })).toThrow(`${name} is not set`);
    expect(() => load({ ...valid, [name]: '' })).toThrow(`${name} is not set`);
  });

  it('names every problem at once', () => {
    expect(() => loadApiConfig({})).toThrow(/DATABASE_URL.*SMTP_URL.*EMAIL_FROM/s);
  });

  it.each([
    ['DATABASE_URL', 'not a url with top-secret'],
    ['DATABASE_URL', 'https://user:top-secret@localhost/nutrition'],
    ['SMTP_URL', 'smtp://user:top-secret@host:port'],
    ['EMAIL_FROM', 'top-secret'],
  ])('rejects an invalid %s without showing its value', (name, value) => {
    const load = () => loadApiConfig({ ...valid, [name]: value });
    expect(load).toThrow(`${name} is not valid`);
    expect(load).not.toThrow(/top-secret/);
  });
});
