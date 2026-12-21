export type Env = Record<string, string | undefined>;

export interface EmailConfig {
  smtpUrl: string;
  from: string;
}

export interface ApiConfig {
  databaseUrl: string;
  email: EmailConfig;
}

export interface DatabaseConfig {
  databaseUrl: string;
}

export interface MigrationConfig {
  databaseAdminUrl: string;
}

const isUrl =
  (...protocols: string[]) =>
  (value: string): boolean =>
    URL.canParse(value) && protocols.includes(new URL(value).protocol);

const isPostgresUrl = isUrl('postgres:', 'postgresql:');
const isSmtpUrl = isUrl('smtp:', 'smtps:');
const isSender = (value: string): boolean => /\S@\S/.test(value);

/**
 * Reads settings and reports every problem at once. Messages name the setting but never include
 * its value, which may hold a password.
 */
function read<Name extends string>(
  env: Env,
  checks: Record<Name, (value: string) => boolean>,
): Record<Name, string> {
  const problems: string[] = [];
  const values = {} as Record<Name, string>;
  for (const name of Object.keys(checks) as Name[]) {
    const value = env[name];
    if (!value) problems.push(`${name} is not set`);
    else if (!checks[name](value)) problems.push(`${name} is not valid`);
    else values[name] = value;
  }
  if (problems.length > 0) {
    throw new Error(`Check your settings (see .env.example): ${problems.join('; ')}.`);
  }
  return values;
}

const emailChecks = { SMTP_URL: isSmtpUrl, EMAIL_FROM: isSender };

export function loadEmailConfig(env: Env): EmailConfig {
  const values = read(env, emailChecks);
  return { smtpUrl: values.SMTP_URL, from: values.EMAIL_FROM };
}

export function loadApiConfig(env: Env): ApiConfig {
  const values = read(env, { DATABASE_URL: isPostgresUrl, ...emailChecks });
  return {
    databaseUrl: values.DATABASE_URL,
    email: { smtpUrl: values.SMTP_URL, from: values.EMAIL_FROM },
  };
}

/** For commands that only need the API's own database connection. */
export function loadDatabaseConfig(env: Env): DatabaseConfig {
  return { databaseUrl: read(env, { DATABASE_URL: isPostgresUrl }).DATABASE_URL };
}

export function loadMigrationConfig(env: Env): MigrationConfig {
  return { databaseAdminUrl: read(env, { DATABASE_ADMIN_URL: isPostgresUrl }).DATABASE_ADMIN_URL };
}
