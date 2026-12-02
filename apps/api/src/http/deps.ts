import type { FastifyServerOptions } from 'fastify';

import type { Database } from '../db/connection';
import type { EmailSender } from '../email/sender';
import type { PlatformDatabase } from '../platform/connection';

/** Everything the HTTP layer needs, passed in so tests can supply their own. */
export interface AppDeps {
  db: Database;
  platform: PlatformDatabase;
  email: EmailSender;
  config: { appBaseUrl: string; cookieSecure: boolean };
  now: () => Date;
  logger?: FastifyServerOptions['logger'];
}

/** The signed-in caller, set by the authentication hook. */
export interface Caller {
  personId: string;
  sessionId: string;
  isOrchestrator: boolean;
}

declare module 'fastify' {
  interface FastifyRequest {
    caller: Caller | null;
  }
}
