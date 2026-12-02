import type { Schemas } from '@nc/contracts';

import type { GymRole } from '../../db/types';

export type Me = Schemas['Me'];

const REJECTION_VISIBLE_MS = 30 * 24 * 60 * 60 * 1000; // FR-039

export interface MeData {
  profile: Me['profile'];
  isOrchestrator: boolean;
  /** Active gyms the person belongs to. */
  gyms: Me['gyms'];
  lastGymId: string | null;
  /** Pending invitations to the person's email, for active gyms. */
  invitations: { id: string; gymName: string; role: GymRole; expiresAt: Date }[];
  /** The person's pending and rejected join requests. */
  joinRequests: {
    id: string;
    gymName: string;
    status: 'pending' | 'approved' | 'rejected';
    createdAt: Date;
    decidedAt: Date | null;
  }[];
}

export interface MePorts {
  load(personId: string): Promise<MeData>;
  /** Saves the last-used gym; NotFoundError unless a member of that active gym. */
  saveLastGym(personId: string, gymId: string): Promise<void>;
  now(): Date;
}

export class MeService {
  constructor(private readonly ports: MePorts) {}

  /** FR-019, FR-020: remembers the gym the person works in. No membership changes. */
  setCurrentGym(personId: string, gymId: string): Promise<void> {
    return this.ports.saveLastGym(personId, gymId);
  }

  async get(personId: string): Promise<Me> {
    const data = await this.ports.load(personId);
    const now = this.ports.now();
    const rejectedSince = now.getTime() - REJECTION_VISIBLE_MS;
    return {
      personId,
      profile: data.profile,
      isOrchestrator: data.isOrchestrator,
      gyms: data.gyms,
      // FR-020: only offer the last-used gym while it is still one of the person's gyms.
      lastGymId: data.gyms.some((g) => g.gymId === data.lastGymId) ? data.lastGymId : null,
      invitations: data.invitations
        .filter((i) => i.expiresAt > now)
        .map((i) => ({ ...i, expiresAt: i.expiresAt.toISOString() })),
      joinRequests: data.joinRequests.flatMap(({ decidedAt, createdAt, status, ...r }) =>
        status === 'pending' ||
        (status === 'rejected' && (decidedAt?.getTime() ?? 0) > rejectedSince)
          ? [{ ...r, status, createdAt: createdAt.toISOString() }]
          : [],
      ),
    };
  }
}
