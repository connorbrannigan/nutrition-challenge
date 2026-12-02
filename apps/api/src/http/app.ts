import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyError, type FastifyInstance, type FastifyRequest } from 'fastify';
import * as glue from 'fastify-openapi-glue';

import {
  ConflictError,
  DomainError,
  EmailFailedError,
  ForbiddenError,
  NotFoundError,
  RateLimitedError,
  UnauthenticatedError,
  ValidationError,
  WrongPasswordError,
} from '../domain/errors';
import { createSecurityHandlers } from './auth';
import type { AppDeps } from './deps';
import { createHandlers } from './handlers';

const STATE_CHANGING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** Replaces one-time tokens in URLs (invitation, join and reset links) so they never reach logs. */
export const redactUrl = (url: string): string =>
  url.replace(/\/[A-Za-z0-9_-]{43}(?=[/?#]|$)/g, '/[token]');

// FR-032: request logs carry no personal data, passwords, tokens or cookies. Bodies are never
// logged; headers are not serialized; URLs have tokens removed.
const loggerSerializers = {
  req: (req: FastifyRequest) => ({ method: req.method, url: redactUrl(req.url) }),
};

type AjvError = {
  keyword: string;
  instancePath: string;
  message?: string;
  params: Record<string, unknown>;
};

/** Turns schema validation errors into { field: message } for the contract's Error schema. */
function fieldErrorsFrom(errors: AjvError[], context: string | undefined): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const e of errors) {
    let field = e.instancePath.replace(/^\//, '').replace(/\//g, '.');
    let message = e.message ?? 'Is not valid.';
    if (e.keyword === 'required') {
      field = [field, String(e.params.missingProperty)].filter(Boolean).join('.');
      message = 'This field is required.';
    } else if (e.keyword === 'additionalProperties') {
      field = [field, String(e.params.additionalProperty)].filter(Boolean).join('.');
      message = 'Unknown field.';
    } else if (e.keyword === 'format' && e.params.format === 'email') {
      message = 'Enter a valid email address.';
    } else {
      message = `${message.charAt(0).toUpperCase()}${message.slice(1)}.`;
    }
    fieldErrors[field || context || 'body'] ??= message;
  }
  return fieldErrors;
}

function statusFor(err: DomainError): number {
  if (err instanceof NotFoundError) return 404;
  if (err instanceof ConflictError) return 409;
  if (err instanceof ValidationError) return 400;
  if (err instanceof UnauthenticatedError) return 401;
  if (err instanceof ForbiddenError || err instanceof WrongPasswordError) return 403;
  if (err instanceof RateLimitedError) return 429;
  if (err instanceof EmailFailedError) return 502;
  return 500;
}

export async function buildApp(deps: AppDeps): Promise<FastifyInstance> {
  const app = Fastify({
    logger: deps.logger
      ? { ...(typeof deps.logger === 'object' ? deps.logger : {}), serializers: loggerSerializers }
      : false,
    ajv: { customOptions: { removeAdditional: false, allErrors: true, coerceTypes: 'array' } },
    // Trust exactly one proxy (Caddy), so per-source rate limits see the real client address and
    // a client cannot spoof it with its own X-Forwarded-For.
    trustProxy: (_address, hop) => hop === 0,
  });

  app.decorateRequest('caller', null);
  await app.register(cookie);
  await app.register(rateLimit, {
    global: false, // routes opt in (sign-in, reset, join-link sign-up: FR-017, FR-025, FR-043)
    errorResponseBuilder: (_req, ctx) => {
      const err = new RateLimitedError(Math.ceil(ctx.ttl / 1000));
      return Object.assign(err, { statusCode: 429 });
    },
  });

  // CSRF defence (research R9): browsers cannot send application/json cross-site without a
  // CORS preflight, which this API never approves.
  app.addHook('onRequest', async (req, reply) => {
    if (!STATE_CHANGING.has(req.method)) return;
    if (!req.headers['content-type']?.toLowerCase().startsWith('application/json')) {
      return reply.code(415).send({
        code: 'UNSUPPORTED_MEDIA_TYPE',
        message: 'Requests that change data must be sent as application/json.',
      });
    }
  });

  // Operations without a request body still send the JSON content type; allow an empty body.
  const parseJson = app.getDefaultJsonParser('error', 'error');
  app.removeContentTypeParser('application/json');
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (req, body, done) => {
    if (body === '') return done(null, undefined);
    parseJson(req, body as string, done);
  });

  app.setErrorHandler((err: FastifyError | DomainError, req, reply) => {
    if ('validation' in err && err.validation) {
      return reply.code(400).send({
        code: 'VALIDATION_FAILED',
        message: 'Some fields are not valid.',
        fieldErrors: fieldErrorsFrom(err.validation as AjvError[], err.validationContext),
      });
    }
    if (err instanceof DomainError) {
      const status = statusFor(err);
      if (err instanceof RateLimitedError) reply.header('retry-after', err.retryAfterSeconds);
      const body: Record<string, unknown> = { code: err.code, message: err.message };
      if (err instanceof ValidationError) body.fieldErrors = err.fieldErrors;
      return reply.code(status).send(body);
    }
    const status = (err as FastifyError).statusCode ?? 500;
    if (status === 401) {
      return reply.code(401).send({ code: 'UNAUTHENTICATED', message: 'Please sign in.' });
    }
    if (status >= 400 && status < 500) {
      return reply.code(status).send({ code: 'BAD_REQUEST', message: 'The request is not valid.' });
    }
    req.log.error({ err }, 'Unhandled error');
    return reply.code(500).send({ code: 'INTERNAL', message: 'Something went wrong.' });
  });

  app.setNotFoundHandler((_req, reply) =>
    reply.code(404).send({ code: 'NOT_FOUND', message: 'Not found.' }),
  );

  const handlers = createHandlers(deps);
  await app.register(glue.default, {
    specification: require.resolve('@nc/contracts/openapi.yaml'),
    prefix: 'api',
    securityHandlers: createSecurityHandlers(deps),
    operationResolver: (operationId: string) =>
      handlers[operationId] ??
      (async (_req, reply) =>
        reply
          .code(501)
          .send({ code: 'NOT_IMPLEMENTED', message: `${operationId} is not built yet.` })),
  });

  return app;
}
