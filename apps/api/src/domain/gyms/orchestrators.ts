import type { Schemas } from '@nc/contracts';

import { ConflictError, NotFoundError } from '../errors';

export type Orchestrator = Schemas['Orchestrator'];

export interface OrchestratorPorts {
  list(): Promise<Orchestrator[]>;
  findConfirmedPerson(email: string): Promise<Orchestrator | undefined>;
  grant(personId: string): Promise<void>;
  /** Revokes under a lock so two removals cannot leave zero orchestrators. */
  revoke(personId: string): Promise<'ok' | 'not_found' | 'last'>;
}

/** FR-013, FR-014. */
export class OrchestratorService {
  constructor(private readonly ports: OrchestratorPorts) {}

  list(): Promise<Orchestrator[]> {
    return this.ports.list();
  }

  async add(email: string): Promise<Orchestrator> {
    const person = await this.ports.findConfirmedPerson(email);
    if (!person) throw new NotFoundError('No confirmed account uses this email.');
    await this.ports.grant(person.personId);
    return person;
  }

  async remove(personId: string): Promise<void> {
    const result = await this.ports.revoke(personId);
    if (result === 'not_found') throw new NotFoundError();
    if (result === 'last') {
      throw new ConflictError('LAST_ORCHESTRATOR', 'The platform needs at least one orchestrator.');
    }
  }
}
