import type { paths, Schemas } from '@nc/contracts';
import createClient from 'openapi-fetch';

/** Typed API client generated from packages/contracts/openapi.yaml (Principle V). */
export const api = createClient<paths>({
  baseUrl: `${window.location.origin}/api`,
  credentials: 'include',
  // State-changing requests must be JSON (CSRF defence, research R9); harmless on GETs.
  headers: { 'content-type': 'application/json' },
  // Look fetch up on each call (not once at start-up) so tests can replace it.
  fetch: (request) => globalThis.fetch(request),
});

export type Me = Schemas['Me'];
export type ApiError = Schemas['Error'];
