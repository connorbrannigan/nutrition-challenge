import type { Schemas } from '@nc/contracts';

import { EMAIL_TOKEN_LIFETIME } from '../../db/repositories/email-tokens';
import type { EmailMessage } from '../../email/sender';
import { emailChangeConfirmationEmail } from '../../email/templates';
import { checkPasswordPolicy, PASSWORD_POLICY_MESSAGES } from '../../security/passwords';
import { generateToken } from '../../security/tokens';
import { EmailFailedError, ValidationError, WrongPasswordError } from '../errors';

type Profile = Schemas['Profile'];

export interface ProfilePorts {
  updateNames(personId: string, names: { firstName?: string; lastName?: string }): Promise<Profile>;
  passwordHashOf(personId: string): Promise<string>;
  verifyPassword(hash: string, password: string): Promise<boolean>;
  hashPassword(password: string): Promise<string>;
  /** Issues an email-change token; earlier unused ones stop working. */
  issueEmailChange(
    personId: string,
    newEmail: string,
    tokenHash: Buffer,
    expiresAt: Date,
  ): Promise<void>;
  /** Sets the password and ends every session except the current one (FR-024). */
  setPassword(personId: string, keepSessionId: string, passwordHash: string): Promise<void>;
  sendEmail(message: EmailMessage): Promise<void>;
  appBaseUrl: string;
  now(): Date;
}

/** One profile across all gyms (FR-027 to FR-030), and changing the password (FR-024). */
export class ProfileService {
  constructor(private readonly ports: ProfilePorts) {}

  updateNames(personId: string, names: { firstName?: string; lastName?: string }) {
    return this.ports.updateNames(personId, {
      ...(names.firstName !== undefined && { firstName: names.firstName.trim() }),
      ...(names.lastName !== undefined && { lastName: names.lastName.trim() }),
    });
  }

  /**
   * FR-030: nothing changes until the link sent to the new address is used. Whether the new
   * address is already registered is checked only then, so this does not reveal it.
   */
  async requestEmailChange(personId: string, newEmail: string, currentPassword: string) {
    await this.checkPassword(personId, currentPassword);
    const { token, hash } = generateToken();
    const expiresAt = new Date(this.ports.now().getTime() + EMAIL_TOKEN_LIFETIME.email_change);
    await this.ports.issueEmailChange(personId, newEmail, hash, expiresAt);
    const link = `${this.ports.appBaseUrl}/confirm-email/${token}`;
    await this.ports
      .sendEmail({ to: newEmail, ...emailChangeConfirmationEmail(link) })
      .catch(() => {
        throw new EmailFailedError(); // the unused token expires; a retry replaces it
      });
  }

  async changePassword(
    personId: string,
    sessionId: string,
    currentPassword: string,
    newPassword: string,
  ) {
    const policy = checkPasswordPolicy(newPassword);
    if (policy) throw new ValidationError({ newPassword: PASSWORD_POLICY_MESSAGES[policy] });
    await this.checkPassword(personId, currentPassword);
    await this.ports.setPassword(personId, sessionId, await this.ports.hashPassword(newPassword));
  }

  private async checkPassword(personId: string, password: string) {
    const hash = await this.ports.passwordHashOf(personId);
    if (!(await this.ports.verifyPassword(hash, password))) throw new WrongPasswordError();
  }
}
