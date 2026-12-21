import type { GymState } from '../db/connection.ts';
import { cleanName, invalid } from './accounts.ts';
import { DomainError } from './errors.ts';

// Gym rules (FR-015, FR-016; research.md R7). Messages never repeat what was typed.

export interface NewGym {
  name: string;
}

/** Trimmed, NFC-normalized, 1 to 100 characters. Anything else in the body is ignored. */
export function parseNewGym(body: unknown): NewGym {
  const raw = typeof body === 'object' && body !== null ? (body as { name?: unknown }).name : null;
  const name = cleanName(raw);
  if (name === null) throw invalid({ name: 'Enter a gym name of 1 to 100 characters.' });
  return { name };
}

export interface GymListQuery {
  status: GymState;
  page: number;
  /** Show the page holding this gym instead (R16). */
  gymId?: string;
}

const PAGE = /^[1-9][0-9]{0,5}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** One page of the gym table: active gyms, page 1, unless asked otherwise (FR-016). */
export function parseGymListQuery(query: unknown): GymListQuery {
  const { status = 'active', page = '1', gymId } = (query ?? {}) as Record<string, unknown>;
  const fields: Record<string, string> = {};
  if (status !== 'active' && status !== 'removed') fields.status = 'Choose active or removed gyms.';
  if (typeof page !== 'string' || !PAGE.test(page)) fields.page = 'Choose a page from 1.';
  if (gymId !== undefined && !(typeof gymId === 'string' && UUID.test(gymId))) {
    fields.gymId = 'Choose a gym by its ID.';
  }
  if (Object.keys(fields).length > 0) throw invalid(fields);
  return {
    status: status as GymState,
    page: Number(page),
    ...(gymId !== undefined && { gymId: gymId as string }),
  };
}

export const gymNotFound = () => new DomainError('gym_not_found', 'That gym no longer exists.');

/** An ID that can't be a gym's is simply not found, as an unknown one is. */
export function parseGymId(raw: unknown): string {
  if (typeof raw === 'string' && UUID.test(raw)) return raw;
  throw gymNotFound();
}
