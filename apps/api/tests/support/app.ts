import { readFileSync } from 'node:fs';

import Ajv2020 from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import type { FastifyInstance, InjectOptions, LightMyRequestResponse } from 'fastify';
import YAML from 'yaml';

import { InMemoryEmailSender } from '../../src/email/sender';
import { buildApp } from '../../src/http/app';
import type { TestDatabase } from './db';

// ---------------------------------------------------------------- contract validation

type OpenApi = {
  paths: Record<string, Record<string, { responses: Record<string, ResponseObject> }>>;
  components: { responses: Record<string, ResponseObject> };
};
type ResponseObject = { $ref?: string; content?: Record<string, unknown> };

const doc = YAML.parse(
  readFileSync(require.resolve('@nc/contracts/openapi.yaml'), 'utf8'),
) as OpenApi;
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema(doc, 'openapi');

const escapePointer = (s: string) => s.replace(/~/g, '~0').replace(/\//g, '~1');
const routes = Object.keys(doc.paths).map((template) => ({
  template,
  regex: new RegExp(`^/api${template.replace(/\{[^}]+\}/g, '[^/]+')}$`),
}));

/** Checks a response against the contract. Returns an error message, or null if it matches. */
export function contractViolation(
  method: string,
  url: string,
  status: number,
  body: string,
): string | null {
  const path = url.split('?')[0] ?? url;
  const route = routes.find((r) => r.regex.test(path));
  const op = route && doc.paths[route.template]?.[method.toLowerCase()];
  if (!route || !op) return null; // not a contract route (e.g. the unknown-route 404 test)
  if (status === 501) return null; // handler stub during implementation (see handlers/index.ts)

  let pointer = `#/paths/${escapePointer(route.template)}/${method.toLowerCase()}/responses/${status}`;
  let response = op.responses[String(status)];
  if (!response)
    return `${method} ${route.template} returned ${status}, which is not in the contract`;
  if (response.$ref) {
    pointer = response.$ref;
    response = doc.components.responses[response.$ref.split('/').pop() ?? ''];
  }
  if (!response?.content?.['application/json']) {
    return body === '' ? null : `${method} ${route.template} ${status} must have no body`;
  }
  const validate = ajv.getSchema(`openapi${pointer}/content/application~1json/schema`);
  if (!validate) return `No schema at ${pointer}`;
  if (validate(body === '' ? undefined : JSON.parse(body))) return null;
  return `${method} ${route.template} ${status} does not match the contract: ${ajv.errorsText(validate.errors)}\n${body}`;
}

// ---------------------------------------------------------------- app under test

export interface TestApp {
  app: FastifyInstance;
  email: InMemoryEmailSender;
  /** The clock the app reads; tests move it forward. */
  clock: { now: Date; advance(ms: number): void };
  /** inject() that fails the test if the response does not match the contract. */
  request(opts: InjectOptions & { token?: string }): Promise<LightMyRequestResponse>;
  close(): Promise<void>;
}

export async function createTestApp(
  t: TestDatabase,
  options: { logger?: Parameters<typeof buildApp>[0]['logger'] } = {},
): Promise<TestApp> {
  const email = new InMemoryEmailSender();
  const clock = {
    now: new Date(),
    advance(ms: number) {
      this.now = new Date(this.now.getTime() + ms);
    },
  };
  const app = await buildApp({
    db: t.db,
    platform: t.platform,
    email,
    config: { appBaseUrl: 'http://localhost:5173', cookieSecure: true },
    now: () => clock.now,
    logger: options.logger ?? false,
  });

  async function request({ token, ...opts }: InjectOptions & { token?: string }) {
    const method = (opts.method ?? 'GET').toUpperCase();
    const headers: Record<string, string> = {};
    if (method !== 'GET' && method !== 'HEAD') headers['content-type'] = 'application/json';
    if (token) headers.cookie = `session=${token}`;
    const res = await app.inject({ ...opts, headers: { ...headers, ...opts.headers } });
    const violation = contractViolation(method, String(opts.url), res.statusCode, res.body);
    if (violation) throw new Error(violation);
    return res;
  }

  return { app, email, clock, request, close: () => app.close() };
}
