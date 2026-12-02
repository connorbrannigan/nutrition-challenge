import type { GymRole } from '../db/types';

/** Who is acting in which gym. */
export interface GymCaller {
  gymId: string;
  personId: string;
}

/**
 * Runs fn in one transaction scoped to the gym, with a repository bound to it. Throws
 * NotFoundError unless the caller is a member of the active gym with the required role
 * (FR-002, FR-021).
 */
export type InGym<Repo> = <T>(
  caller: GymCaller & { requiredRole?: 'admin' },
  fn: (repo: Repo, role: GymRole) => Promise<T>,
) => Promise<T>;
