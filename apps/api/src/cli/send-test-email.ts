import { parseArgs } from 'node:util';

import { loadEmailConfig } from '../config.ts';
import { describeEmailError, sendEmail } from '../email.ts';
import { run } from './run.ts';

const USAGE = 'Say where to send the test email: --to <address>';

function readAddress(): string {
  let to: string | undefined;
  try {
    to = parseArgs({ options: { to: { type: 'string' } } }).values.to;
  } catch {
    throw new Error(USAGE);
  }
  if (!to || !/^[^\s@,]+@[^\s@,]+$/.test(to)) throw new Error(USAGE);
  return to;
}

await run(async () => {
  const to = readAddress();
  const config = loadEmailConfig(process.env);
  try {
    await sendEmail(config, {
      to,
      subject: 'Nutrition Challenge test email',
      text: 'If you can read this, Nutrition Challenge can send email.',
    });
  } catch (err) {
    throw new Error(`The test email was not sent. ${describeEmailError(err)}`, { cause: err });
  }
  return `Test email sent to ${to}.`;
});
