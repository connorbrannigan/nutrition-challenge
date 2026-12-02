import { generateToken, hashToken } from '../../security/tokens';
import { NotFoundError } from '../errors';
import type { GymCaller, InGym } from '../gym-scope';

export interface JoinLinkRepo {
  active(): Promise<{ createdAt: Date } | undefined>;
  disable(): Promise<void>;
  insert(tokenHash: Buffer, createdBy: string): Promise<{ createdAt: Date }>;
}

export interface JoinLinkPorts {
  inGym: InGym<JoinLinkRepo>;
  /** Active link of an active gym, by token hash. */
  findActiveLink(tokenHash: Buffer): Promise<{ gymId: string; gymName: string } | undefined>;
  appBaseUrl: string;
}

/** A gym's join link (FR-036, FR-042). */
export class JoinLinkService {
  constructor(private readonly ports: JoinLinkPorts) {}

  /** The link itself is shown only when created; only its hash is stored. */
  status(admin: GymCaller): Promise<{ active: boolean; createdAt?: Date }> {
    return this.asAdmin(admin, async (repo) => {
      const link = await repo.active();
      return link ? { active: true, createdAt: link.createdAt } : { active: false };
    });
  }

  /** Turns the link on, or replaces it; the old link stops working at once. */
  create(admin: GymCaller): Promise<{ url: string; createdAt: Date }> {
    return this.asAdmin(admin, async (repo) => {
      await repo.disable();
      const { token, hash } = generateToken();
      const { createdAt } = await repo.insert(hash, admin.personId);
      return { url: `${this.ports.appBaseUrl}/join/${token}`, createdAt };
    });
  }

  disable(admin: GymCaller): Promise<void> {
    return this.asAdmin(admin, (repo) => repo.disable());
  }

  /** Public: invalid, turned-off, replaced and inactive-gym links all look alike (FR-042). */
  async preview(token: string): Promise<{ gymName: string }> {
    const link = await this.ports.findActiveLink(hashToken(token));
    if (!link) throw new NotFoundError('This join link is not valid.');
    return { gymName: link.gymName };
  }

  private asAdmin<T>(admin: GymCaller, fn: (repo: JoinLinkRepo) => Promise<T>) {
    return this.ports.inGym({ ...admin, requiredRole: 'admin' }, fn);
  }
}
