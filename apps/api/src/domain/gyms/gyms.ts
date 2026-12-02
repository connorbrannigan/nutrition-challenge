import type { Schemas } from '@nc/contracts';

import { INVITATION_LIFETIME_MS } from '../../db/repositories/invitations';
import type { EmailMessage } from '../../email/sender';
import { invitationEmail } from '../../email/templates';
import { generateToken } from '../../security/tokens';
import { ConflictError, EmailFailedError, NotFoundError } from '../errors';

export type GymSummary = Schemas['GymSummary'];
type InvitationInput = { email: string; tokenHash: Buffer; expiresAt: Date; now: Date };
/** Called inside the database transaction; throwing rolls everything back. */
type BeforeCommit = (gymName: string) => Promise<void>;

export interface GymPorts {
  listGyms(): Promise<GymSummary[]>;
  getGym(id: string): Promise<GymSummary | undefined>;
  createGymWithAdminInvitation(
    input: InvitationInput & { name: string },
    beforeCommit: BeforeCommit,
  ): Promise<{ id: string } | 'name_taken'>;
  updateGym(
    id: string,
    changes: { name?: string; status?: 'active' | 'inactive' },
    now: Date,
  ): Promise<'ok' | 'not_found' | 'name_taken'>;
  inviteAdmin(
    gymId: string,
    input: InvitationInput,
    beforeCommit: BeforeCommit,
  ): Promise<'ok' | 'not_found' | 'has_admin'>;
  sendEmail(message: EmailMessage): Promise<void>;
  appBaseUrl: string;
  now(): Date;
}

const nameTaken = () => new ConflictError('GYM_NAME_TAKEN', 'A gym with this name already exists.');

/** Orchestrator gym management: FR-003, FR-004, FR-005, FR-046. */
export class GymService {
  constructor(private readonly ports: GymPorts) {}

  list(): Promise<GymSummary[]> {
    return this.ports.listGyms();
  }

  async create(name: string, adminEmail: string): Promise<GymSummary> {
    const invite = this.newInvitation(adminEmail);
    const result = await this.ports.createGymWithAdminInvitation(
      { ...invite.input, name: name.trim() },
      invite.send,
    );
    if (result === 'name_taken') throw nameTaken();
    return this.mustGet(result.id);
  }

  async update(
    id: string,
    changes: { name?: string; status?: 'active' | 'inactive' },
  ): Promise<GymSummary> {
    const trimmed =
      changes.name === undefined ? changes : { ...changes, name: changes.name.trim() };
    const result = await this.ports.updateGym(id, trimmed, this.ports.now());
    if (result === 'not_found') throw new NotFoundError();
    if (result === 'name_taken') throw nameTaken();
    return this.mustGet(id);
  }

  /** FR-046: only while the gym has no admin, e.g. the first admin never accepted. */
  async inviteAdmin(gymId: string, email: string): Promise<void> {
    const invite = this.newInvitation(email);
    const result = await this.ports.inviteAdmin(gymId, invite.input, invite.send);
    if (result === 'not_found') throw new NotFoundError();
    if (result === 'has_admin') {
      throw new ConflictError('GYM_HAS_ADMIN', 'This gym already has an admin.');
    }
  }

  private newInvitation(email: string) {
    const now = this.ports.now();
    const { token, hash } = generateToken();
    const link = `${this.ports.appBaseUrl}/invitations/${token}`;
    return {
      input: {
        email,
        tokenHash: hash,
        now,
        expiresAt: new Date(now.getTime() + INVITATION_LIFETIME_MS),
      },
      send: async (gymName: string) => {
        try {
          await this.ports.sendEmail({ to: email, ...invitationEmail(gymName, 'admin', link) });
        } catch {
          throw new EmailFailedError(); // research R11: nothing is saved, the caller can retry
        }
      },
    };
  }

  private async mustGet(id: string): Promise<GymSummary> {
    const gym = await this.ports.getGym(id);
    if (!gym) throw new NotFoundError();
    return gym;
  }
}
