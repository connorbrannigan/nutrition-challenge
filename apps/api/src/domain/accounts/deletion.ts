import { ConflictError, WrongPasswordError } from '../errors';

export interface AccountDeletionPorts {
  passwordHashOf(personId: string): Promise<string>;
  verifyPassword(hash: string, password: string): Promise<boolean>;
  /**
   * In one transaction: locks the admin memberships of the person's active gyms; if they are
   * the only admin of any, changes nothing and returns those gym names. Otherwise revokes
   * pending invitations to their email and deletes the person (memberships, join requests,
   * sessions and tokens go with them).
   */
  deleteAccount(personId: string, now: Date): Promise<'deleted' | { onlyAdminOf: string[] }>;
  now(): Date;
}

/** Deleting your own account (FR-033, FR-034). */
export class AccountDeletionService {
  constructor(private readonly ports: AccountDeletionPorts) {}

  async delete(personId: string, password: string): Promise<void> {
    const hash = await this.ports.passwordHashOf(personId);
    if (!(await this.ports.verifyPassword(hash, password))) throw new WrongPasswordError();
    const result = await this.ports.deleteAccount(personId, this.ports.now());
    if (result !== 'deleted') {
      throw new ConflictError(
        'ONLY_ADMIN',
        `You are the only admin of ${result.onlyAdminOf.join(', ')}. Make someone else admin first.`,
      );
    }
  }
}
