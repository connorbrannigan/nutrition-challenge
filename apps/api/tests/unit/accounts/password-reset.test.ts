import {
  type PasswordResetPorts,
  PasswordResetService,
} from '../../../src/domain/accounts/password-reset';
import { RateLimitedError, ValidationError } from '../../../src/domain/errors';

const NOW = new Date('2026-01-01T12:00:00Z');
const minutesAgo = (m: number) => new Date(NOW.getTime() - m * 60_000);

function setup(overrides: Partial<PasswordResetPorts> = {}) {
  const calls: string[] = [];
  const ports: PasswordResetPorts = {
    recentRequests: async () => [],
    recordRequest: async () => void calls.push('record'),
    personIdByEmail: async () => 'p1',
    issueToken: async () => void calls.push('issue'),
    completeReset: async () => true,
    hashPassword: async (p) => `hash(${p})`,
    sendEmail: async (m) => void calls.push(`email ${m.to}`),
    appBaseUrl: 'https://app.test',
    now: () => NOW,
    ...overrides,
  };
  return { service: new PasswordResetService(ports), calls };
}

describe('request', () => {
  it('records the request, issues a token and emails a link', async () => {
    let link = '';
    const { service, calls } = setup({
      sendEmail: async (m) => {
        link = m.text;
        calls.push('email');
      },
    });
    await expect(service.request('a@x.test')).resolves.toBe('done');
    expect(calls).toEqual(['record', 'issue', 'email']);
    expect(link).toMatch(/https:\/\/app\.test\/reset-password\/[A-Za-z0-9_-]{43}/);
  });

  it('records but sends nothing for an unknown email', async () => {
    const { service, calls } = setup({ personIdByEmail: async () => undefined });
    await expect(service.request('x@x.test')).resolves.toBe('done');
    expect(calls).toEqual(['record']);
  });

  it('blocks a 4th request within an hour until the oldest is an hour old', async () => {
    const { service, calls } = setup({
      recentRequests: async () => [minutesAgo(50), minutesAgo(20), minutesAgo(5)],
    });
    const err = await service.request('a@x.test').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(RateLimitedError);
    expect((err as RateLimitedError).retryAfterSeconds).toBe(10 * 60);
    expect(calls).toEqual([]);
  });

  it('reports a failed email instead of throwing', async () => {
    const { service } = setup({ sendEmail: async () => Promise.reject(new Error('smtp')) });
    await expect(service.request('a@x.test')).resolves.toBe('email_failed');
  });
});

describe('complete', () => {
  it('checks the password rules before touching the token', async () => {
    const completeReset = jest.fn(async () => true);
    const { service } = setup({ completeReset });
    await expect(service.complete('t', 'short')).rejects.toBeInstanceOf(ValidationError);
    expect(completeReset).not.toHaveBeenCalled();
  });

  it('passes the hashed password and refuses an invalid token', async () => {
    const completeReset = jest.fn(async () => true);
    await setup({ completeReset }).service.complete('t', 'amber-falcon-river');
    expect(completeReset).toHaveBeenCalledWith(expect.any(Buffer), 'hash(amber-falcon-river)', NOW);

    const invalid = setup({ completeReset: async () => false }).service;
    await expect(invalid.complete('t', 'amber-falcon-river')).rejects.toMatchObject({
      fieldErrors: { token: expect.any(String) },
    });
  });
});
