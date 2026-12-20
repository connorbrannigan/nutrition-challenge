import { sql } from 'kysely';

import { buildApp } from '../../src/app.ts';
import { connect, type Database } from '../../src/db/connection.ts';
import { DomainError } from '../../src/domain/errors.ts';
import { expectToMatchSchema } from '../support/contract.ts';
import { memoryLog } from '../support/log.ts';

// One error shape for every operation; outages and bugs answer without details (research.md R10).
describe('error answers (FR-018)', () => {
  let unreachable: Database;
  beforeAll(() => {
    unreachable = connect('postgres://app_user:top-secret@127.0.0.1:1/nutrition');
  });
  afterAll(() => unreachable.destroy());

  const appWithRoute = (handler: () => Promise<unknown>) => {
    const log = memoryLog();
    const app = buildApp({ db: unreachable, logStream: log.stream });
    app.get('/test', handler);
    return { app, log };
  };

  it('answers a domain error with its status, code, message and field messages', async () => {
    const { app } = appWithRoute(async () => {
      throw new DomainError('validation_failed', 'Check the form.', {
        fields: { name: 'Enter a name.' },
      });
    });
    const response = await app.inject('/test');
    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      error: {
        code: 'validation_failed',
        message: 'Check the form.',
        fields: { name: 'Enter a name.' },
      },
    });
    expectToMatchSchema('Error', response.json());
  });

  it('sends Retry-After when a domain error says when to try again', async () => {
    const { app } = appWithRoute(async () => {
      throw new DomainError('too_many_attempts', 'Try again later.', { retryAfterSeconds: 90 });
    });
    const response = await app.inject('/test');
    expect(response.statusCode).toBe(429);
    expect(response.headers['retry-after']).toBe('90');
  });

  it('answers 503 without details when the database is unreachable', async () => {
    const { app, log } = appWithRoute(() => sql`SELECT 1`.execute(unreachable));
    const response = await app.inject('/test');
    expect(response.statusCode).toBe(503);
    expect(response.json().error.code).toBe('unavailable');
    expectToMatchSchema('Error', response.json());
    expect(response.body + log.text()).not.toMatch(/top-secret|ECONNREFUSED|127\.0\.0\.1/);
  });

  it('answers 500 for anything else, and logs only the error code', async () => {
    const { app, log } = appWithRoute(async () => {
      throw Object.assign(new Error('secret detail ada@example.com'), { code: 'EBROKEN' });
    });
    const response = await app.inject('/test');
    expect(response.statusCode).toBe(500);
    expect(response.json().error.code).toBe('internal');
    expectToMatchSchema('Error', response.json());
    expect(log.text()).toContain('EBROKEN');
    expect(response.body + log.text()).not.toContain('ada@example.com');
  });

  it('answers 400 when the body is not valid JSON', async () => {
    const { app } = appWithRoute(async () => ({}));
    app.post('/test', async () => ({}));
    const response = await app.inject({
      method: 'POST',
      url: '/test',
      headers: { 'content-type': 'application/json' },
      payload: '{not json',
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('validation_failed');
    expectToMatchSchema('Error', response.json());
  });
});
