import { hashToken } from '../../security/tokens';
import { ValidationError } from '../errors';

export interface EmailConfirmationPorts {
  /** Uses the token and marks the email confirmed; false if the link is not valid. */
  confirmSignUp(tokenHash: Buffer, now: Date): Promise<boolean>;
  now(): Date;
}

/** Confirms a join-link sign-up, after which admins see the join request (FR-037). */
export class EmailConfirmationService {
  constructor(private readonly ports: EmailConfirmationPorts) {}

  async confirm(token: string): Promise<void> {
    if (!(await this.ports.confirmSignUp(hashToken(token), this.ports.now()))) {
      throw new ValidationError(
        { token: 'This link is invalid, expired or already used.' },
        'This confirmation link is not valid.',
      );
    }
  }
}
