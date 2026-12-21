import type { Writable } from 'node:stream';

import type { Health } from '@nc/contracts';
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';

import { type Database, isReachable } from './db/connection.ts';
import { handleError } from './routes/errors.ts';
import { superAdminAccountRoutes } from './routes/super-admin-account.ts';
import { superAdminGymRoutes } from './routes/super-admin-gyms.ts';
import { superAdminSessionRoutes } from './routes/super-admin-session.ts';

export interface AppDeps {
  db: Database;
  /** Log to standard output. */
  logger?: boolean;
  /** Log here instead, for tests. */
  logStream?: Writable;
}

export function buildApp({ db, logger = false, logStream }: AppDeps): FastifyInstance {
  const app = Fastify({
    // Requests are logged without addresses or headers (Constitution IV).
    logger: (logger || logStream !== undefined) && {
      serializers: { req: ({ method, url }: FastifyRequest) => ({ method, url }) },
      ...(logStream && { stream: logStream }),
    },
    // Caddy replaces any client-sent X-Forwarded-For, and the API's port isn't public (R4).
    trustProxy: true,
  });

  app.setErrorHandler(handleError);

  // Checked every few seconds in production, so only problems are logged.
  app.get('/api/v1/health', { logLevel: 'warn' }, async (_request, reply) => {
    const reachable = await isReachable(db);
    const health: Health = { api: 'ok', database: reachable ? 'ok' : 'unavailable' };
    return reply.code(reachable ? 200 : 503).send(health);
  });

  superAdminSessionRoutes(app, db);
  superAdminAccountRoutes(app, db);
  superAdminGymRoutes(app, db);

  return app;
}
