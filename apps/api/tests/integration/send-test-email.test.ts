import { randomUUID } from 'node:crypto';

import { runCli } from '../support/cli.ts';

const MAILPIT = 'http://localhost:8025';
const settings = { SMTP_URL: process.env.SMTP_URL, EMAIL_FROM: process.env.EMAIL_FROM };

async function messagesTo(address: string): Promise<{ Subject: string }[]> {
  const query = encodeURIComponent(`to:${address}`);
  const response = await fetch(`${MAILPIT}/api/v1/search?query=${query}`);
  return ((await response.json()) as { messages: { Subject: string }[] }).messages;
}

describe('test email command (FR-005)', () => {
  it('delivers a message to the configured mail server', async () => {
    const to = `${randomUUID()}@example.com`;
    const result = await runCli('send-test-email.ts', ['--to', to], settings);
    expect(result).toEqual({ code: 0, output: `Test email sent to ${to}.\n` });
    expect(await messagesTo(to)).toEqual([
      expect.objectContaining({ Subject: 'Nutrition Challenge test email' }),
    ]);
  });

  it.each([[[]], [['--to']], [['--to', 'not-an-address']], [['--unknown', 'a@example.com']]])(
    'explains how to use it when called with %j',
    async (args) => {
      const result = await runCli('send-test-email.ts', args, settings);
      expect(result.code).toBe(1);
      expect(result.output).toContain('--to <address>');
    },
  );

  it('names a missing setting', async () => {
    const result = await runCli('send-test-email.ts', ['--to', 'a@example.com'], {
      ...settings,
      SMTP_URL: undefined,
    });
    expect(result.code).toBe(1);
    expect(result.output).toContain('SMTP_URL is not set');
  });

  it('gives a reason without the password when the mail server is unreachable', async () => {
    const result = await runCli('send-test-email.ts', ['--to', 'a@example.com'], {
      ...settings,
      SMTP_URL: 'smtp://user:top-secret@127.0.0.1:1',
    });
    expect(result.code).toBe(1);
    expect(result.output).toContain('ECONNREFUSED');
    expect(result.output).not.toContain('top-secret');
  });
});
