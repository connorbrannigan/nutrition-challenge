import type { GymRole } from '../../db/types';
import type { EmailMessage } from '../../email/sender';
import { invitationEmail } from '../../email/templates';
import { generateToken } from '../../security/tokens';
import { ConflictError, EmailFailedError, NotFoundError } from '../errors';
import type { GymCaller, InGym } from '../gym-scope';

type StoredStatus = 'pending' | 'accepted' | 'declined' | 'revoked';
export interface InvitationRow {
  id: string;
  email: string;
  role: GymRole;
  status: StoredStatus;
  expiresAt: Date;
}
export type Invitation = Omit<InvitationRow, 'status'> & { status: StoredStatus | 'expired' };

export interface InvitationAdminRepo {
  gymName(): Promise<string>;
  list(): Promise<InvitationRow[]>;
  get(id: string): Promise<InvitationRow | undefined>;
  isMember(email: string): Promise<boolean>;
  findPending(email: string): Promise<InvitationRow | undefined>;
  insert(input: {
    email: string;
    role: GymRole;
    tokenHash: Buffer;
    invitedBy: string;
  }): Promise<InvitationRow>;
  renew(id: string, tokenHash: Buffer): Promise<InvitationRow | undefined>;
  revoke(id: string): Promise<boolean>;
}

export interface InvitationAdminPorts {
  inGym: InGym<InvitationAdminRepo>;
  sendEmail(message: EmailMessage): Promise<void>;
  appBaseUrl: string;
  now(): Date;
}

/** Admins invite people by email and role (FR-009, FR-010, FR-011). */
export class InvitationAdminService {
  constructor(private readonly ports: InvitationAdminPorts) {}

  /** Email and status only, never the invitee's profile (FR-010). */
  list(admin: GymCaller): Promise<Invitation[]> {
    return this.asAdmin(admin, async (repo) => (await repo.list()).map((i) => this.withExpiry(i)));
  }

  create(admin: GymCaller, email: string, role: GymRole): Promise<Invitation> {
    return this.asAdmin(admin, async (repo) => {
      if (await repo.isMember(email)) {
        throw new ConflictError('ALREADY_MEMBER', 'This person is already a member of the gym.');
      }
      const pending = await repo.findPending(email);
      if (pending && this.withExpiry(pending).status === 'pending') {
        throw new ConflictError(
          'ALREADY_INVITED',
          'This email already has a pending invitation. Resend it instead.',
        );
      }
      if (pending) await repo.revoke(pending.id); // expired: replaced by the new one
      const { token, hash } = generateToken();
      const invitation = await repo.insert({
        email,
        role,
        tokenHash: hash,
        invitedBy: admin.personId,
      });
      await this.send(email, role, token, await repo.gymName());
      return this.withExpiry(invitation);
    });
  }

  /** New link and new 7-day expiry; the old link stops working (FR-011). */
  resend(admin: GymCaller, invitationId: string): Promise<Invitation> {
    return this.asAdmin(admin, async (repo) => {
      const { token, hash } = generateToken();
      const invitation = await repo.renew(invitationId, hash);
      if (!invitation) throw new NotFoundError();
      await this.send(invitation.email, invitation.role, token, await repo.gymName());
      return this.withExpiry(invitation);
    });
  }

  revoke(admin: GymCaller, invitationId: string): Promise<void> {
    return this.asAdmin(admin, async (repo) => {
      if (!(await repo.revoke(invitationId))) throw new NotFoundError();
    });
  }

  private asAdmin<T>(admin: GymCaller, fn: (repo: InvitationAdminRepo) => Promise<T>) {
    return this.ports.inGym({ ...admin, requiredRole: 'admin' }, fn);
  }

  private withExpiry(row: InvitationRow): Invitation {
    const expired = row.status === 'pending' && row.expiresAt <= this.ports.now();
    return { ...row, status: expired ? 'expired' : row.status };
  }

  /** Sent before the transaction commits: if it fails, nothing is saved (research R11). */
  private async send(email: string, role: GymRole, token: string, gymName: string) {
    const link = `${this.ports.appBaseUrl}/invitations/${token}`;
    try {
      await this.ports.sendEmail({ to: email, ...invitationEmail(gymName, role, link) });
    } catch {
      throw new EmailFailedError();
    }
  }
}
