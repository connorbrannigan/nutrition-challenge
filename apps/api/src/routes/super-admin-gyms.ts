import type { Gym, GymList } from '@nc/contracts';
import type { FastifyInstance } from 'fastify';

import type { Database } from '../db/connection.ts';
import { DomainError } from '../domain/errors.ts';
import type { GymState } from '../db/connection.ts';
import { gymNotFound, parseGymId, parseGymStatus, parseNewGym } from '../domain/gyms.ts';
import { addGym, changeGymState, listGyms } from '../gyms/store.ts';
import { requireSuperAdmin } from './super-admin-session.ts';

// Adding, listing, removing and restoring gyms (FR-014 to FR-016, FR-021).

const refusals = {
  removed: { code: 'gym_already_removed', message: 'That gym is already removed.' },
  active: { code: 'gym_already_active', message: 'That gym is already active.' },
} as const;

export function superAdminGymRoutes(app: FastifyInstance, db: Database): void {
  const url = '/api/v1/super-admin/gyms';

  app.get(url, async (request): Promise<GymList> => {
    await requireSuperAdmin(db, request);
    const status = parseGymStatus((request.query as { status?: unknown }).status);
    return { gyms: await listGyms(db, status) };
  });

  app.post(url, async (request, reply): Promise<Gym> => {
    const me = await requireSuperAdmin(db, request);
    const added = await addGym(db, parseNewGym(request.body).name, me.id);
    if (added === 'name_taken') {
      throw new DomainError('gym_name_taken', 'A gym with that name already exists.');
    }
    if (added === 'name_taken_by_removed_gym') {
      throw new DomainError(
        'gym_name_taken_by_removed_gym',
        'A removed gym has that name. Restore it from Removed gyms instead.',
      );
    }
    return reply.code(201).send(added);
  });

  for (const [action, to] of [
    ['remove', 'removed'],
    ['restore', 'active'],
  ] as const satisfies [string, GymState][]) {
    app.post(`${url}/:gymId/${action}`, async (request): Promise<Gym> => {
      const me = await requireSuperAdmin(db, request);
      const id = parseGymId((request.params as { gymId?: unknown }).gymId);
      const result = await changeGymState(db, id, to, me.id);
      if (result === 'not_found') throw gymNotFound();
      if (result === 'unchanged') throw new DomainError(refusals[to].code, refusals[to].message);
      return result;
    });
  }
}
