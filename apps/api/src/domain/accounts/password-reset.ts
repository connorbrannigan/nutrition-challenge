import type { EmailMessage } from '../../email/sender';
import { passwordResetEmail } from '../../email/templates';
import { checkPasswordPolicy, PASSWORD_POLICY_MESSAGES } from '../../security/passwords';
import { generateToken, hashToken } from '../../security/tokens';
import { RateLimitedError, ValidationError } from '../errors';

const LIMIT_WINDOW_MS = 60 * 60_000; // FR-025
const MAX_REQUESTS = 3;

export interface PasswordResetPorts {
  /** Reset requests for this email after `since`, oldest first. */
  recentRequests(email: string, since: Date): Promise<Date[]>;
  recordRequest(email: string, at: Date): Promise<void>;
  personIdByEmail(email: string): Promise<string | undefined>;
  /** Issues a reset token; earlier unused ones stop working. */
  issueToken(personId: string, tokenHash: Buffer, now: Date): Promise<void>;
  /**
   * Uses the token, sets the password and ends every session, all or nothing. False if the
   * token is invalid, expired or used.
   */
  completeReset(tokenHash: Buffer, passwordHash: string, now: Date): Promise<boolean>;
  hashPassword(password: string): Promise<string>;
  sendEmail(message: EmailMessage): Promise<void>;
  appBaseUrl: string;
  now(): Date;
}

/** Self-service password reset by email (FR-022 to FR-026). */
export class PasswordResetService {
  constructor(private readonly ports: PasswordResetPorts) {}

  /**
   * Same outcome for registered and unknown emails (FR-022): the limit counts every email, so
   * a 429 does not reveal an account either. Returns 'email_failed' only for logging.
   */
  async request(email: string): Promise<'done' | 'email_failed'> {
    const now = this.ports.now();
    const recent = await this.ports.recentRequests(
      email,
      new Date(now.getTime() - LIMIT_WINDOW_MS),
    );
    if (recent.length >= MAX_REQUESTS) {
      const oldest = recent[0] as Date;
      const retryMs = oldest.getTime() + LIMIT_WINDOW_MS - now.getTime();
      throw new RateLimitedError(Math.ceil(retryMs / 1000));
    }
    await this.ports.recordRequest(email, now);

    const personId = await this.ports.personIdByEmail(email);
    if (!personId) return 'done';
    const { token, hash } = generateToken();
    await this.ports.issueToken(personId, hash, now);
    const link = `${this.ports.appBaseUrl}/reset-password/${token}`;
    return this.ports.sendEmail({ to: email, ...passwordResetEmail(link) }).then(
      () => 'done' as const,
      () => 'email_failed' as const,
    );
  }

  /** FR-023, FR-024, FR-026. */
  async complete(token: string, newPassword: string): Promise<void> {
    const policy = checkPasswordPolicy(newPassword);
    if (policy) throw new ValidationError({ newPassword: PASSWORD_POLICY_MESSAGES[policy] });
    const passwordHash = await this.ports.hashPassword(newPassword);
    if (!(await this.ports.completeReset(hashToken(token), passwordHash, this.ports.now()))) {
      throw new ValidationError(
        { token: 'This reset link is invalid, expired or already used. Request a new one.' },
        'This reset link is not valid.',
      );
    }
  }
}
