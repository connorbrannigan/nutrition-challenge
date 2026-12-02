import type { GymRole } from '../../db/types';
import { checkPasswordPolicy, PASSWORD_POLICY_MESSAGES } from '../../security/passwords';
import { generateToken, hashToken } from '../../security/tokens';
import { ConflictError, NotFoundError, UnauthenticatedError, ValidationError } from '../errors';

export interface PendingInvitation {
  id: string;
  gymId: string;
  gymName: string;
  email: string;
  role: GymRole;
}

export interface InvitationPorts {
  /** A pending, unexpired invitation to an active gym. */
  findPendingInvitation(tokenHash: Buffer, now: Date): Promise<PendingInvitation | undefined>;
  findPendingInvitationById(id: string, now: Date): Promise<PendingInvitation | undefined>;
  personIdByEmail(email: string): Promise<string | undefined>;
  emailOf(personId: string): Promise<string>;
  /** Each returns 'gone' if the invitation stopped being pending (single use). */
  createAccountAndAccept(input: {
    invitationId: string;
    gymId: string;
    role: GymRole;
    email: string;
    firstName: string;
    lastName: string;
    passwordHash: string;
    now: Date;
  }): Promise<{ personId: string } | 'gone' | 'account_exists'>;
  acceptForExisting(input: {
    invitationId: string;
    gymId: string;
    role: GymRole;
    personId: string;
    now: Date;
  }): Promise<'ok' | 'gone'>;
  decline(invitationId: string, now: Date): Promise<'ok' | 'gone'>;
  hashPassword(password: string): Promise<string>;
  createSession(personId: string, tokenHash: Buffer, now: Date): Promise<unknown>;
  now(): Date;
}

const accountExists = () =>
  new ConflictError(
    'ACCOUNT_EXISTS',
    'An account already uses this email. Sign in to accept the invitation.',
  );

/** Opening an emailed invitation link: FR-009, FR-010, FR-011. */
export class InvitationAcceptanceService {
  constructor(private readonly ports: InvitationPorts) {}

  async preview(token: string) {
    const inv = await this.find(token);
    return {
      gymName: inv.gymName,
      role: inv.role,
      email: inv.email,
      accountExists: (await this.ports.personIdByEmail(inv.email)) !== undefined,
    };
  }

  /** New person: creates a confirmed account (the link proves the email) and signs in. */
  async acceptAsNewPerson(
    token: string,
    input: { firstName: string; lastName: string; password: string },
  ): Promise<{ personId: string; token: string }> {
    const policy = checkPasswordPolicy(input.password);
    if (policy) throw new ValidationError({ password: PASSWORD_POLICY_MESSAGES[policy] });

    const inv = await this.find(token);
    if (await this.ports.personIdByEmail(inv.email)) throw accountExists();

    const now = this.ports.now();
    const result = await this.ports.createAccountAndAccept({
      invitationId: inv.id,
      gymId: inv.gymId,
      role: inv.role,
      email: inv.email,
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      passwordHash: await this.ports.hashPassword(input.password),
      now,
    });
    if (result === 'gone') throw new NotFoundError();
    if (result === 'account_exists') throw accountExists();

    const session = generateToken();
    await this.ports.createSession(result.personId, session.hash, now);
    return { personId: result.personId, token: session.token };
  }

  /** Existing account: joins only when the invited person, signed in, accepts (FR-010). */
  async acceptAsSignedInPerson(token: string, personId: string | null): Promise<void> {
    if (!personId) throw new UnauthenticatedError('Sign in to accept this invitation.');
    const inv = await this.find(token);
    const email = await this.ports.emailOf(personId);
    if (email.toLowerCase() !== inv.email.toLowerCase()) {
      throw new ConflictError(
        'WRONG_ACCOUNT',
        'This invitation is for a different email address. Sign in with that account to accept.',
      );
    }
    const result = await this.ports.acceptForExisting({
      invitationId: inv.id,
      gymId: inv.gymId,
      role: inv.role,
      personId,
      now: this.ports.now(),
    });
    if (result === 'gone') throw new NotFoundError();
  }

  async decline(token: string): Promise<void> {
    const inv = await this.find(token);
    if ((await this.ports.decline(inv.id, this.ports.now())) === 'gone') {
      throw new NotFoundError();
    }
  }

  /** In the app (FR-010): only invitations to the signed-in person's own email. */
  async acceptInApp(invitationId: string, personId: string): Promise<void> {
    const inv = await this.findOwn(invitationId, personId);
    const result = await this.ports.acceptForExisting({
      invitationId: inv.id,
      gymId: inv.gymId,
      role: inv.role,
      personId,
      now: this.ports.now(),
    });
    if (result === 'gone') throw new NotFoundError();
  }

  async declineInApp(invitationId: string, personId: string): Promise<void> {
    const inv = await this.findOwn(invitationId, personId);
    if ((await this.ports.decline(inv.id, this.ports.now())) === 'gone') {
      throw new NotFoundError();
    }
  }

  /** Someone else's invitation looks the same as one that does not exist (FR-002). */
  private async findOwn(invitationId: string, personId: string): Promise<PendingInvitation> {
    const inv = await this.ports.findPendingInvitationById(invitationId, this.ports.now());
    const email = inv && (await this.ports.emailOf(personId));
    if (!inv || email?.toLowerCase() !== inv.email.toLowerCase()) throw new NotFoundError();
    return inv;
  }

  private async find(token: string): Promise<PendingInvitation> {
    const inv = await this.ports.findPendingInvitation(hashToken(token), this.ports.now());
    if (!inv) throw new NotFoundError('This invitation is no longer valid.');
    return inv;
  }
}
