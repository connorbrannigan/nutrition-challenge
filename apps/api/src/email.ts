import nodemailer from 'nodemailer';

import type { EmailConfig } from './config.ts';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

const TIMEOUT_MS = 10_000;

export async function sendEmail(config: EmailConfig, message: EmailMessage): Promise<void> {
  const transport = nodemailer.createTransport({
    url: config.smtpUrl,
    connectionTimeout: TIMEOUT_MS,
    greetingTimeout: TIMEOUT_MS,
    socketTimeout: TIMEOUT_MS,
  });
  await transport.sendMail({ from: config.from, ...message });
}

/** Why sending failed, for an operator. Never includes the SMTP URL. */
export function describeEmailError(err: unknown): string {
  if (!(err instanceof Error)) return 'unknown error';
  const { code, response } = err as Error & { code?: string; response?: string };
  const reason = `${code ?? err.name}: ${response ?? err.message}`;
  return reason.includes('ETIMEDOUT')
    ? `${reason}. The hosting provider may have blocked outgoing email on this port.`
    : reason;
}
