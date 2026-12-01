import type { operations } from '@nc/contracts';
import type { FastifyRequest } from 'fastify';

import type { Caller } from '../deps';

type Json<T> = T extends { content: { 'application/json': infer B } } ? B : never;

/** The request body of a contract operation (already validated against the contract). */
export type Body<Op extends keyof operations> = Json<operations[Op]['requestBody']>;

/** The signed-in caller; only for operations whose contract requires a session. */
export function callerOf(req: FastifyRequest): Caller {
  if (!req.caller) throw new Error('No caller: the operation must require a session');
  return req.caller;
}
