import type { Health } from '@nc/contracts';
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';

export interface AppDeps {
  isDatabaseReachable: () => Promise<boolean>;
  logger?: boolean;
}

export function buildApp({ isDatabaseReachable, logger = false }: AppDeps): FastifyInstance {
  const app = Fastify({
    // Requests are logged without addresses or headers (Constitution IV).
    logger: logger && {
      serializers: { req: ({ method, url }: FastifyRequest) => ({ method, url }) },
    },
  });

  // Checked every few seconds in production, so only problems are logged.
  app.get('/api/v1/health', { logLevel: 'warn' }, async (_request, reply) => {
    const reachable = await isDatabaseReachable();
    const health: Health = { api: 'ok', database: reachable ? 'ok' : 'unavailable' };
    return reply.code(reachable ? 200 : 503).send(health);
  });

  return app;
}
