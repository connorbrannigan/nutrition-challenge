import { Writable } from 'node:stream';

import { createTestApp } from '../../support/app';
import { createTestDatabase, type TestDatabase } from '../../support/db';

// FR-032: personal data, passwords, tokens and cookies never appear in logs.

let t: TestDatabase;
beforeAll(async () => {
  t = await createTestDatabase();
});
afterAll(() => t.destroy());

it('keeps personal data and secrets out of request logs', async () => {
  const lines: string[] = [];
  const stream = new Writable({
    write(chunk, _enc, done) {
      lines.push(String(chunk));
      done();
    },
  });
  const api = await createTestApp(t, { logger: { level: 'trace', stream } });

  const secrets = {
    email: 'private.person@example.com',
    firstName: 'Zebulon',
    password: 'correct-horse-battery',
    token: 'S3cr3tTokenValueThatIsExactly43CharsLong123',
    cookie: 'CookieTokenValueThatIsExactly43CharsLong12',
  };
  await api.app.inject({
    method: 'POST',
    url: '/api/v1/auth/sign-in',
    headers: { 'content-type': 'application/json', cookie: `session=${secrets.cookie}` },
    payload: { email: secrets.email, password: secrets.password },
  });
  await api.app.inject({
    method: 'POST',
    url: `/api/v1/join/${secrets.token}/sign-up`,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${secrets.cookie}` },
    payload: { firstName: secrets.firstName, lastName: 'X', email: secrets.email, password: 'p' },
  });
  await api.app.inject({ method: 'GET', url: `/api/v1/invitations/${secrets.token}?x=1` });
  await api.close();

  const output = lines.join('');
  expect(output.length).toBeGreaterThan(0);
  for (const value of Object.values(secrets)) expect(output).not.toContain(value);
  expect(output).toContain('/api/v1/join/[token]/sign-up');
});
