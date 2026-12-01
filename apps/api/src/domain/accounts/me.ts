import type { Schemas } from '@nc/contracts';

export type Me = Schemas['Me'];

export interface MeData {
  profile: Me['profile'];
  isOrchestrator: boolean;
  /** Active gyms the person belongs to. */
  gyms: Me['gyms'];
  lastGymId: string | null;
}

export interface MePorts {
  load(personId: string): Promise<MeData>;
}

export class MeService {
  constructor(private readonly ports: MePorts) {}

  async get(personId: string): Promise<Me> {
    const data = await this.ports.load(personId);
    return {
      personId,
      profile: data.profile,
      isOrchestrator: data.isOrchestrator,
      gyms: data.gyms,
      // FR-020: only offer the last-used gym while it is still one of the person's gyms.
      lastGymId: data.gyms.some((g) => g.gymId === data.lastGymId) ? data.lastGymId : null,
      invitations: [], // US3
      joinRequests: [], // US3
    };
  }
}
