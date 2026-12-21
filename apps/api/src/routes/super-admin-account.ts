import type { SuperAdmin as SuperAdminBody } from '@nc/contracts';
import type { FastifyInstance } from 'fastify';

import { changePassword } from '../auth/change-password.ts';
import type { Database } from '../db/connection.ts';
import { parsePasswordChange, parseProfile } from '../domain/accounts.ts';
import { DomainError } from '../domain/errors.ts';
import { updateProfile } from '../super-admins/store.ts';
import { requireSuperAdmin, tokenOf } from './super-admin-session.ts';

// A super-admin's own details and password (FR-023, FR-024; research.md R15).

export function superAdminAccountRoutes(app: FastifyInstance, db: Database): void {
  app.put('/api/v1/super-admin/profile', async (request): Promise<SuperAdminBody> => {
    const me = await requireSuperAdmin(db, request);
    const saved = await updateProfile(db, me.id, parseProfile(request.body));
    if (saved === 'email_taken') {
      throw new DomainError('email_taken', 'Another super-admin uses that email.');
    }
    return { firstName: saved.firstName, lastName: saved.lastName, email: saved.email };
  });

  app.post('/api/v1/super-admin/password', async (request, reply) => {
    const me = await requireSuperAdmin(db, request);
    const change = parsePasswordChange(request.body);
    // requireSuperAdmin succeeded, so the request carries a session token.
    await changePassword(db, me, change, { token: tokenOf(request) ?? '', source: request.ip });
    return reply.code(204).send();
  });
}
