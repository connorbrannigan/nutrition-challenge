import { hashToken } from '../../security/tokens';
import { ValidationError } from '../errors';

export interface EmailConfirmationPorts {
  /** Uses the token: confirms a sign-up or applies an email change. */
  confirm(tokenHash: Buffer, now: Date): Promise<'ok' | 'invalid' | 'email_taken'>;
  now(): Date;
}

/**
 * Emailed confirmation links: a join-link sign-up, after which admins see the join request
 * (FR-037), or a change of email, which takes effect only now (FR-030).
 */
export class EmailConfirmationService {
  constructor(private readonly ports: EmailConfirmationPorts) {}

  async confirm(token: string): Promise<void> {
    const result = await this.ports.confirm(hashToken(token), this.ports.now());
    if (result === 'ok') return;
    // Only the owner of the new address sees this, so it reveals nothing to the requester.
    const message =
      result === 'email_taken'
        ? 'This email address is already used by another account.'
        : 'This link is invalid, expired or already used.';
    throw new ValidationError({ token: message }, 'This confirmation link is not valid.');
  }
}
