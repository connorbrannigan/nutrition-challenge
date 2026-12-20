import type { ApiError } from '@nc/contracts';
import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';

import { DomainError, type ErrorCode } from '../domain/errors.ts';

const CONNECTION_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ENOTFOUND',
  'ETIMEDOUT',
  'EHOSTUNREACH',
  '57P01', // the server is shutting down
  '57P03', // the server is starting up
]);

/** Errors from pg when PostgreSQL can't be reached or drops the connection. */
function isDatabaseUnreachable(err: Error & { code?: unknown }): boolean {
  const code = typeof err.code === 'string' ? err.code : '';
  return (
    CONNECTION_CODES.has(code) ||
    code.startsWith('08') || // connection exceptions
    /timeout exceeded when trying to connect|Connection terminated/.test(err.message)
  );
}

function send(reply: FastifyReply, status: number, error: ApiError['error']): FastifyReply {
  return reply.code(status).send({ error } satisfies ApiError);
}

const message = (code: ErrorCode): string =>
  ({
    unavailable: 'The service is busy or restarting. Try again shortly.',
    internal: 'Something went wrong. Try again, and if it keeps happening, tell the operator.',
    validation_failed: 'The request could not be read.',
  })[code as 'unavailable' | 'internal' | 'validation_failed'];

/** One error shape for every operation (research.md R10). Logs codes, never messages (FR-018). */
export function handleError(
  err: FastifyError,
  request: FastifyRequest,
  reply: FastifyReply,
): FastifyReply {
  if (err instanceof DomainError) {
    const { fields, retryAfterSeconds } = err.details;
    if (retryAfterSeconds !== undefined) reply.header('retry-after', String(retryAfterSeconds));
    return send(reply, err.status, {
      code: err.code,
      message: err.message,
      ...(fields && { fields }),
    });
  }
  if (isDatabaseUnreachable(err)) {
    request.log.warn({ code: 'unavailable' }, 'database unreachable');
    return send(reply, 503, { code: 'unavailable', message: message('unavailable') });
  }
  // Fastify's own client errors, such as a body that isn't JSON.
  if (err.statusCode !== undefined && err.statusCode < 500) {
    return send(reply, 400, { code: 'validation_failed', message: message('validation_failed') });
  }
  request.log.error({ code: err.code ?? err.name }, 'request failed');
  return send(reply, 500, { code: 'internal', message: message('internal') });
}
