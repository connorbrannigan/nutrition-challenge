import { describeEmailError } from '../../src/email.ts';

describe('email failure reasons (FR-005)', () => {
  it('suggests a blocked port when the connection times out', () => {
    const error = Object.assign(new Error('Connection timeout'), { code: 'ETIMEDOUT' });
    expect(describeEmailError(error)).toMatch(/ETIMEDOUT.*blocked/s);
  });

  it("includes the mail server's reply", () => {
    const error = Object.assign(new Error('Invalid login'), {
      code: 'EAUTH',
      response: '535 Authentication failed',
    });
    expect(describeEmailError(error)).toBe('EAUTH: 535 Authentication failed');
  });

  it('copes with anything else', () => {
    expect(describeEmailError('odd')).toBe('unknown error');
  });
});
