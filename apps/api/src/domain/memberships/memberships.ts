import type { Schemas } from '@nc/contracts';

import type { GymRole } from '../../db/types';
import { ConflictError, NotFoundError } from '../errors';
import type { GymCaller, InGym } from '../gym-scope';

export type Member = Omit<Schemas['Member'], 'joinedAt'> & { joinedAt: Date };

export interface MembershipRepo {
  list(): Promise<Member[]>;
  get(personId: string): Promise<Member | undefined>;
  /** Admin ids, locked until the transaction ends so two changes cannot race. */
  lockAdminIds(): Promise<string[]>;
  setRole(personId: string, role: GymRole): Promise<void>;
  remove(personId: string): Promise<void>;
  clearOwnLastGym(personId: string): Promise<void>;
}

export interface MembershipPorts {
  inGym: InGym<MembershipRepo>;
}

const lastAdmin = () =>
  new ConflictError(
    'LAST_ADMIN',
    'The gym must keep at least one admin. Make someone else admin first.',
  );

/** Member management (FR-009, FR-012, FR-021) and leaving a gym (FR-044). */
export class MembershipService {
  constructor(private readonly ports: MembershipPorts) {}

  list(admin: GymCaller): Promise<Member[]> {
    return this.ports.inGym({ ...admin, requiredRole: 'admin' }, (repo) => repo.list());
  }

  get(admin: GymCaller, personId: string): Promise<Member> {
    return this.ports.inGym({ ...admin, requiredRole: 'admin' }, (repo) => mustGet(repo, personId));
  }

  changeRole(admin: GymCaller, personId: string, role: GymRole): Promise<Member> {
    return this.ports.inGym({ ...admin, requiredRole: 'admin' }, async (repo) => {
      const member = await mustGet(repo, personId);
      if (member.role === role) return member;
      if (role === 'participant') await keepAnotherAdmin(repo, personId);
      await repo.setRole(personId, role);
      return { ...member, role };
    });
  }

  async remove(admin: GymCaller, personId: string): Promise<void> {
    if (personId === admin.personId) {
      throw new ConflictError(
        'CANNOT_REMOVE_SELF',
        'You cannot remove yourself. Ask another admin to remove you.',
      );
    }
    return this.ports.inGym({ ...admin, requiredRole: 'admin' }, async (repo) => {
      const member = await mustGet(repo, personId);
      if (member.role === 'admin') await keepAnotherAdmin(repo, personId);
      await repo.remove(personId);
    });
  }

  /** Participants only; an admin must be demoted or removed by another admin first. */
  leave(member: GymCaller): Promise<void> {
    return this.ports.inGym(member, async (repo, role) => {
      if (role === 'admin') {
        throw new ConflictError(
          'ADMIN_CANNOT_LEAVE',
          'Admins cannot leave a gym. Ask another admin to change your role first.',
        );
      }
      await repo.remove(member.personId);
      await repo.clearOwnLastGym(member.personId);
    });
  }
}

async function mustGet(repo: MembershipRepo, personId: string): Promise<Member> {
  const member = await repo.get(personId);
  if (!member) throw new NotFoundError();
  return member;
}

/** FR-012: an active gym always keeps at least one admin. */
async function keepAnotherAdmin(repo: MembershipRepo, losingAdmin: string): Promise<void> {
  const admins = await repo.lockAdminIds();
  if (!admins.some((id) => id !== losingAdmin)) throw lastAdmin();
}
