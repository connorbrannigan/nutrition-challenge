import { runCli } from '../support/cli.ts';

describe('starting the API (FR-008)', () => {
  it('refuses to start without a required setting, and names it', async () => {
    const result = await runCli('../server.ts', [], {
      DATABASE_URL: 'postgres://app_user:top-secret@localhost:5433/nutrition',
      EMAIL_FROM: 'no-reply@localhost',
    });
    expect(result.code).toBe(1);
    expect(result.output).toContain('SMTP_URL is not set');
    expect(result.output).not.toContain('top-secret');
  });
});
