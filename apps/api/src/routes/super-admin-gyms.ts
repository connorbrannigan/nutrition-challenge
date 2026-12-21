import type { Gym, GymList } from '@nc/contracts';
import type { FastifyInstance } from 'fastify';

import type { Database } from '../db/connection.ts';
import { DomainError } from '../domain/errors.ts';
import { parseGymStatus, parseNewGym } from '../domain/gyms.ts';
import { addGym, listGyms } from '../gyms/store.ts';
import { requireSuperAdmin } from './super-admin-session.ts';

// Adding and listing gyms (FR-015, FR-016, FR-021).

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
    return reply.code(201).send(added);
  });
}
